import 'dotenv/config';
import crypto from 'node:crypto';
import fs from 'node:fs';
import http from 'node:http';
import path from 'node:path';
import express from 'express';
import multer from 'multer';
import { z } from 'zod';
import { createServer as createViteServer } from 'vite';
import { db, initDatabase } from './server/db.ts';
import {
  attachAuthUser,
  claimFirstRunAdminPasscode,
  createSession,
  getAdminSetupStatus,
  hashPassword,
  requireAdmin,
  requireAuth,
  revokeAllUserSessions,
  revokeSessionByHash,
  verifyClaimedAdminPasscode,
  verifyEnvAdminPasscode,
  verifyPassword,
} from './server/auth.ts';
import { endLiveStream, setupLiveWebSocket } from './server/live.ts';
import {
  deleteStoredFile,
  IMAGES_DIR,
  moveTempToVideos,
  resolveConfinedPath,
  serveStoredImage,
  streamVideoWithRange,
  TMP_DIR,
  VIDEOS_DIR,
} from './server/storage.ts';

initDatabase();

const app = express();
const PORT = Number(process.env.PORT) || 3000;

app.disable('x-powered-by');
app.use((_req, res, next) => {
  res.setHeader('X-Content-Type-Options', 'nosniff');
  res.setHeader('Referrer-Policy', 'strict-origin-when-cross-origin');
  next();
});
app.use(express.json({ limit: '1mb' }));
app.use(attachAuthUser);

// Allowed upload formats (no SVG to prevent stored XSS)
const ALLOWED_VIDEO_MIMES = new Map<string, string>([
  ['video/mp4', '.mp4'],
  ['video/webm', '.webm'],
  ['video/quicktime', '.mov'],
  ['video/ogg', '.ogv'],
  ['video/x-matroska', '.mkv'],
]);

const ALLOWED_IMAGE_MIMES = new Map<string, string>([
  ['image/jpeg', '.jpg'],
  ['image/jpg', '.jpg'],
  ['image/png', '.png'],
  ['image/webp', '.webp'],
]);

const MAX_LONG_VIDEO_BYTES = 20 * 1024 * 1024 * 1024; // 20 GB for 1h–24h+ long-form videos
const MAX_CHUNK_BYTES = 10 * 1024 * 1024; // 10 MB max per upload chunk

const videoUpload = multer({
  storage: multer.diskStorage({
    destination: (_req, file, cb) => {
      if (file.fieldname === 'video') {
        cb(null, VIDEOS_DIR);
      } else {
        cb(null, IMAGES_DIR);
      }
    },
    filename: (_req, file, cb) => {
      const ext =
        file.fieldname === 'video'
          ? ALLOWED_VIDEO_MIMES.get(file.mimetype) ?? '.mp4'
          : ALLOWED_IMAGE_MIMES.get(file.mimetype) ?? '.jpg';
      cb(null, `${crypto.randomUUID()}${ext}`);
    },
  }),
  limits: {
    fileSize: 512 * 1024 * 1024, // 512 MB for single-request uploads (large files use chunked upload)
    files: 2,
  },
  fileFilter: (_req, file, cb) => {
    if (file.fieldname === 'video') {
      if (ALLOWED_VIDEO_MIMES.has(file.mimetype)) {
        cb(null, true);
      } else {
        cb(new Error('Unsupported video format. Upload MP4, WebM, MOV, or OGG.'));
      }
      return;
    }
    if (file.fieldname === 'thumbnail') {
      if (ALLOWED_IMAGE_MIMES.has(file.mimetype)) {
        cb(null, true);
      } else {
        cb(new Error('Unsupported thumbnail format. Upload JPG, PNG, or WebP.'));
      }
      return;
    }
    cb(new Error('Unexpected upload field.'));
  },
});

const avatarUpload = multer({
  storage: multer.diskStorage({
    destination: (_req, _file, cb) => cb(null, IMAGES_DIR),
    filename: (_req, file, cb) => {
      const ext = ALLOWED_IMAGE_MIMES.get(file.mimetype) ?? '.jpg';
      cb(null, `avatar_${crypto.randomUUID()}${ext}`);
    },
  }),
  limits: {
    fileSize: 5 * 1024 * 1024, // 5 MB cap
    files: 1,
  },
  fileFilter: (_req, file, cb) => {
    if (ALLOWED_IMAGE_MIMES.has(file.mimetype)) {
      cb(null, true);
    } else {
      cb(new Error('Unsupported image format. Upload JPG, PNG, or WebP.'));
    }
  },
});

// Validation schemas
const CATEGORIES = [
  'Film & Travel',
  'Outdoors',
  'Music',
  'Food & Craft',
  'Technology',
  'Education',
  'Sports',
  'Gaming',
  'General',
] as const;

const registerSchema = z.object({
  username: z
    .string()
    .trim()
    .min(3, 'Username must be at least 3 characters.')
    .max(24, 'Username must be at most 24 characters.')
    .regex(/^[a-zA-Z0-9_]+$/, 'Username can only use letters, numbers, and underscores.'),
  email: z.string().trim().email('Please enter a valid email address.').max(120),
  displayName: z
    .string()
    .trim()
    .min(2, 'Display name must be at least 2 characters.')
    .max(50, 'Display name must be at most 50 characters.'),
  password: z
    .string()
    .min(8, 'Password must be at least 8 characters.')
    .max(128, 'Password is too long.'),
});

const loginSchema = z.object({
  identifier: z.string().trim().min(1, 'Enter your email or username.').max(120),
  password: z.string().min(1, 'Enter your password.').max(128),
});

const profileUpdateSchema = z.object({
  displayName: z.string().trim().min(2).max(50).optional(),
  bio: z.string().trim().max(400).optional(),
});

const videoMetaSchema = z.object({
  title: z
    .string()
    .trim()
    .min(3, 'Title must be at least 3 characters.')
    .max(120, 'Title must be at most 120 characters.'),
  description: z.string().trim().max(4000, 'Description is too long.').default(''),
  category: z.enum(CATEGORIES).default('General'),
  durationSeconds: z.coerce.number().int().min(0).max(172800).default(0), // Supports up to 48 hours (24h+ videos)
});

const videoEditSchema = z.object({
  title: z.string().trim().min(3).max(120).optional(),
  description: z.string().trim().max(4000).optional(),
  category: z.enum(CATEGORIES).optional(),
});

const commentSchema = z.object({
  body: z
    .string()
    .trim()
    .min(1, 'Comment cannot be empty.')
    .max(1200, 'Comment must be under 1,200 characters.'),
});

const reportSchema = z.object({
  videoId: z.string().trim().min(1).max(80),
  reason: z.enum([
    'Spam or misleading',
    'Harassment or hate speech',
    'Inappropriate content',
    'Copyright concern',
    'Dangerous acts',
    'Other',
  ]),
  details: z.string().trim().max(1000).default(''),
});

function createUniqueSlug(title: string): string {
  const base = title
    .toLowerCase()
    .replace(/[^a-z0-9]+/g, '-')
    .replace(/^-+|-+$/g, '')
    .slice(0, 48);
  const suffix = crypto.randomBytes(3).toString('hex');
  return `${base || 'video'}-${suffix}`;
}

function serializeVideoRow(row: Record<string, unknown>, likedVideoIds?: Set<string>) {
  return {
    id: row.id,
    slug: row.slug,
    title: row.title,
    description: row.description,
    category: row.category,
    videoUrl: row.video_url,
    thumbnailUrl: row.thumbnail_url,
    durationSeconds: row.duration_seconds,
    fileSizeBytes: row.file_size_bytes,
    viewsCount: row.views_count,
    likesCount: row.likes_count,
    commentsCount: row.comments_count,
    status: row.status,
    createdAt: row.created_at,
    likedByMe: likedVideoIds ? likedVideoIds.has(String(row.id)) : Boolean(row.liked_by_me),
    creator: {
      id: row.creator_id,
      username: row.creator_username,
      displayName: row.creator_display_name,
      avatarUrl: row.creator_avatar_url,
      isVerified: Boolean(row.creator_is_verified),
    },
  };
}

// ============================================================
// MEDIA STREAMING ROUTES (HTTP 206 Partial Content)
// ============================================================
app.get('/api/media/videos/:filename', (req, res) => {
  streamVideoWithRange(req, res, req.params.filename);
});

app.get('/api/media/images/:filename', (req, res) => {
  serveStoredImage(res, req.params.filename);
});

// ============================================================
// AUTHENTICATION ROUTES
// ============================================================
app.post('/api/auth/register', (req, res) => {
  const parsed = registerSchema.safeParse(req.body);
  if (!parsed.success) {
    res.status(400).json({ error: parsed.error.issues[0]?.message ?? 'Invalid registration data.' });
    return;
  }

  const { username, email, displayName, password } = parsed.data;
  const existing = db
    .prepare('SELECT id, username, email FROM users WHERE username = ? OR email = ?')
    .get(username, email) as { id: string; username: string; email: string } | undefined;

  if (existing) {
    if (existing.username.toLowerCase() === username.toLowerCase()) {
      res.status(409).json({ error: 'That username is already taken.' });
      return;
    }
    res.status(409).json({ error: 'An account with that email already exists.' });
    return;
  }

  const id = `usr_${crypto.randomUUID()}`;
  const passwordHash = hashPassword(password);

  db.prepare(
    `INSERT INTO users (id, username, email, display_name, password_hash, role, status)
     VALUES (?, ?, ?, ?, ?, 'user', 'active')`
  ).run(id, username.toLowerCase(), email.toLowerCase(), displayName, passwordHash);

  const session = createSession(id);
  const user = db
    .prepare(
      'SELECT id, username, email, display_name, avatar_url, bio, role, status, is_verified, created_at FROM users WHERE id = ?'
    )
    .get(id) as Record<string, unknown>;

  res.status(201).json({
    token: session.token,
    user: {
      id: user.id,
      username: user.username,
      email: user.email,
      displayName: user.display_name,
      avatarUrl: user.avatar_url,
      bio: user.bio,
      role: user.role,
      status: user.status,
      isVerified: Boolean(user.is_verified),
      createdAt: user.created_at,
    },
  });
});

app.post('/api/auth/login', (req, res) => {
  const parsed = loginSchema.safeParse(req.body);
  if (!parsed.success) {
    res.status(400).json({ error: parsed.error.issues[0]?.message ?? 'Invalid login credentials.' });
    return;
  }

  const { identifier, password } = parsed.data;
  const user = db
    .prepare(
      `SELECT id, username, email, display_name, password_hash, avatar_url, bio, role, status, is_verified, created_at
       FROM users
       WHERE email = ? OR username = ?`
    )
    .get(identifier.toLowerCase(), identifier.toLowerCase()) as
    | (Record<string, unknown> & { id: string; password_hash: string; status: string })
    | undefined;

  if (!user || !verifyPassword(password, user.password_hash)) {
    res.status(401).json({ error: 'Incorrect email/username or password.' });
    return;
  }

  if (user.status === 'suspended') {
    res.status(403).json({ error: 'This account has been suspended by an administrator.' });
    return;
  }

  const session = createSession(user.id);
  res.json({
    token: session.token,
    user: {
      id: user.id,
      username: user.username,
      email: user.email,
      displayName: user.display_name,
      avatarUrl: user.avatar_url,
      bio: user.bio,
      role: user.role,
      status: user.status,
      isVerified: Boolean(user.is_verified),
      createdAt: user.created_at,
    },
  });
});

app.post('/api/auth/logout', (req, res) => {
  if (req.sessionTokenHash) {
    revokeSessionByHash(req.sessionTokenHash);
  }
  res.json({ ok: true });
});

app.get('/api/auth/me', (req, res) => {
  const adminSetup = getAdminSetupStatus();
  if (!req.user) {
    res.json({ user: null, adminSetup });
    return;
  }
  res.json({
    user: {
      id: req.user.id,
      username: req.user.username,
      email: req.user.email,
      displayName: req.user.display_name,
      avatarUrl: req.user.avatar_url,
      bio: req.user.bio,
      role: req.user.role,
      status: req.user.status,
      isVerified: Boolean(req.user.is_verified),
      createdAt: req.user.created_at,
    },
    adminSetup,
  });
});

// First-run admin claim / env passcode unlock
app.post('/api/auth/admin-access', requireAuth, (req, res) => {
  const schema = z.object({
    passcode: z.string().min(8, 'Admin passcode must be at least 8 characters.').max(128),
    mode: z.enum(['claim', 'verify']).default('verify'),
  });
  const parsed = schema.safeParse(req.body);
  if (!parsed.success) {
    res.status(400).json({ error: parsed.error.issues[0]?.message ?? 'Invalid passcode.' });
    return;
  }

  const { passcode, mode } = parsed.data;
  const status = getAdminSetupStatus();

  if (status.hasEnvPasscode) {
    if (!verifyEnvAdminPasscode(passcode)) {
      res.status(403).json({ error: 'Incorrect administrator passcode.' });
      return;
    }
  } else if (!status.isClaimed) {
    if (mode !== 'claim') {
      res.status(400).json({ error: 'No admin passcode has been set yet. Claim first-run admin access.' });
      return;
    }
    const claimed = claimFirstRunAdminPasscode(passcode);
    if (!claimed) {
      res.status(409).json({ error: 'Admin access was already claimed. Please verify with the passcode.' });
      return;
    }
  } else {
    if (!verifyClaimedAdminPasscode(passcode)) {
      res.status(403).json({ error: 'Incorrect administrator passcode.' });
      return;
    }
  }

  db.prepare("UPDATE users SET role = 'admin', updated_at = datetime('now') WHERE id = ?").run(
    req.user!.id
  );

  res.json({ ok: true, role: 'admin' });
});

// ============================================================
// PROFILE / CREATOR ROUTES
// ============================================================
app.patch('/api/users/me', requireAuth, (req, res) => {
  avatarUpload.single('avatar')(req, res, (err) => {
    if (err) {
      res.status(400).json({ error: err instanceof Error ? err.message : 'Avatar upload failed.' });
      return;
    }

    const parsed = profileUpdateSchema.safeParse({
      displayName: req.body.displayName,
      bio: req.body.bio,
    });
    if (!parsed.success) {
      if (req.file) deleteStoredFile('image', req.file.filename);
      res.status(400).json({ error: parsed.error.issues[0]?.message ?? 'Invalid profile update.' });
      return;
    }

    const displayName = parsed.data.displayName ?? req.user!.display_name;
    const bio = parsed.data.bio ?? req.user!.bio;
    let avatarUrl = req.user!.avatar_url;

    if (req.file) {
      if (avatarUrl && avatarUrl.startsWith('/api/media/images/')) {
        const oldKey = avatarUrl.slice('/api/media/images/'.length);
        deleteStoredFile('image', oldKey);
      }
      avatarUrl = `/api/media/images/${req.file.filename}`;
    }

    db.prepare(
      `UPDATE users SET display_name = ?, bio = ?, avatar_url = ?, updated_at = datetime('now') WHERE id = ?`
    ).run(displayName, bio, avatarUrl, req.user!.id);

    const updated = db
      .prepare(
        'SELECT id, username, email, display_name, avatar_url, bio, role, status, is_verified, created_at FROM users WHERE id = ?'
      )
      .get(req.user!.id) as Record<string, unknown>;

    res.json({
      user: {
        id: updated.id,
        username: updated.username,
        email: updated.email,
        displayName: updated.display_name,
        avatarUrl: updated.avatar_url,
        bio: updated.bio,
        role: updated.role,
        status: updated.status,
        isVerified: Boolean(updated.is_verified),
        createdAt: updated.created_at,
      },
    });
  });
});

app.get('/api/creators/:username', (req, res) => {
  const username = req.params.username.trim().toLowerCase();
  const creator = db
    .prepare(
      `SELECT id, username, display_name, avatar_url, bio, role, status, is_verified, created_at
       FROM users WHERE username = ?`
    )
    .get(username) as Record<string, unknown> | undefined;

  if (!creator || (creator.status === 'suspended' && req.user?.role !== 'admin')) {
    res.status(404).json({ error: 'Creator profile not found.' });
    return;
  }

  const stats = db
    .prepare(
      `SELECT COUNT(*) as video_count,
              COALESCE(SUM(views_count), 0) as total_views,
              COALESCE(SUM(likes_count), 0) as total_likes
       FROM videos WHERE user_id = ? AND status = 'published'`
    )
    .get(creator.id) as { video_count: number; total_views: number; total_likes: number };

  const isOwnerOrAdmin = req.user && (req.user.id === creator.id || req.user.role === 'admin');
  const statusClause = isOwnerOrAdmin ? '' : "AND v.status = 'published'";

  const rows = db
    .prepare(
      `SELECT v.*, u.id as creator_id, u.username as creator_username,
              u.display_name as creator_display_name, u.avatar_url as creator_avatar_url,
              u.is_verified as creator_is_verified
       FROM videos v
       JOIN users u ON u.id = v.user_id
       WHERE v.user_id = ? ${statusClause}
       ORDER BY v.created_at DESC
       LIMIT 60`
    )
    .all(creator.id) as Record<string, unknown>[];

  res.json({
    creator: {
      id: creator.id,
      username: creator.username,
      displayName: creator.display_name,
      avatarUrl: creator.avatar_url,
      bio: creator.bio,
      role: creator.role,
      status: creator.status,
      isVerified: Boolean(creator.is_verified),
      createdAt: creator.created_at,
      videoCount: stats.video_count,
      totalViews: stats.total_views,
      totalLikes: stats.total_likes,
    },
    videos: rows.map((r) => serializeVideoRow(r)),
  });
});

// ============================================================
// VIDEO ROUTES
// ============================================================
app.get('/api/videos', (req, res) => {
  const q = typeof req.query.q === 'string' ? req.query.q.trim() : '';
  const category = typeof req.query.category === 'string' ? req.query.category.trim() : '';
  const sort = typeof req.query.sort === 'string' ? req.query.sort.trim() : 'latest';

  const where: string[] = ["v.status = 'published'", "u.status = 'active'"];
  const params: unknown[] = [];

  if (q.length > 0) {
    where.push('(v.title LIKE ? OR v.description LIKE ? OR u.display_name LIKE ? OR u.username LIKE ?)');
    const pattern = `%${q}%`;
    params.push(pattern, pattern, pattern, pattern);
  }

  if (category.length > 0 && category !== 'All') {
    where.push('v.category = ?');
    params.push(category);
  }

  let orderBy = 'v.created_at DESC';
  if (sort === 'popular') orderBy = 'v.views_count DESC, v.created_at DESC';
  if (sort === 'liked') orderBy = 'v.likes_count DESC, v.created_at DESC';

  const rows = db
    .prepare(
      `SELECT v.*, u.id as creator_id, u.username as creator_username,
              u.display_name as creator_display_name, u.avatar_url as creator_avatar_url,
              u.is_verified as creator_is_verified
       FROM videos v
       JOIN users u ON u.id = v.user_id
       WHERE ${where.join(' AND ')}
       ORDER BY ${orderBy}
       LIMIT 60`
    )
    .all(...params) as Record<string, unknown>[];

  let likedIds: Set<string> | undefined;
  if (req.user && rows.length > 0) {
    const likedRows = db
      .prepare('SELECT video_id FROM likes WHERE user_id = ?')
      .all(req.user.id) as { video_id: string }[];
    likedIds = new Set(likedRows.map((l) => l.video_id));
  }

  res.json({
    categories: ['All', ...CATEGORIES],
    videos: rows.map((r) => serializeVideoRow(r, likedIds)),
  });
});

app.get('/api/videos/:idOrSlug', (req, res) => {
  const key = req.params.idOrSlug.trim();
  const row = db
    .prepare(
      `SELECT v.*, u.id as creator_id, u.username as creator_username,
              u.display_name as creator_display_name, u.avatar_url as creator_avatar_url,
              u.bio as creator_bio, u.is_verified as creator_is_verified
       FROM videos v
       JOIN users u ON u.id = v.user_id
       WHERE v.id = ? OR v.slug = ?`
    )
    .get(key, key) as Record<string, unknown> | undefined;

  if (!row) {
    res.status(404).json({ error: 'Video not found.' });
    return;
  }

  if (
    row.status !== 'published' &&
    (!req.user || (req.user.id !== row.creator_id && req.user.role !== 'admin'))
  ) {
    res.status(404).json({ error: 'This video is unavailable.' });
    return;
  }

  let likedByMe = false;
  if (req.user) {
    const liked = db
      .prepare('SELECT 1 FROM likes WHERE user_id = ? AND video_id = ?')
      .get(req.user.id, row.id);
    likedByMe = Boolean(liked);
  }

  const relatedRows = db
    .prepare(
      `SELECT v.*, u.id as creator_id, u.username as creator_username,
              u.display_name as creator_display_name, u.avatar_url as creator_avatar_url,
              u.is_verified as creator_is_verified
       FROM videos v
       JOIN users u ON u.id = v.user_id
       WHERE v.status = 'published' AND u.status = 'active' AND v.id != ?
       ORDER BY (v.category = ?) DESC, v.created_at DESC
       LIMIT 8`
    )
    .all(row.id, row.category) as Record<string, unknown>[];

  const creatorVideoCount = db
    .prepare("SELECT COUNT(*) as cnt FROM videos WHERE user_id = ? AND status = 'published'")
    .get(row.creator_id) as { cnt: number };

  const video = serializeVideoRow({ ...row, liked_by_me: likedByMe });

  res.json({
    video: {
      ...video,
      creator: {
        ...video.creator,
        bio: row.creator_bio,
        videoCount: creatorVideoCount.cnt,
      },
    },
    related: relatedRows.map((r) => serializeVideoRow(r)),
  });
});

app.post('/api/videos', requireAuth, (req, res) => {
  videoUpload.fields([
    { name: 'video', maxCount: 1 },
    { name: 'thumbnail', maxCount: 1 },
  ])(req, res, (err) => {
    if (err) {
      res.status(400).json({ error: err instanceof Error ? err.message : 'Upload failed.' });
      return;
    }

    const files = req.files as Record<string, Express.Multer.File[]> | undefined;
    const videoFile = files?.video?.[0];
    const thumbFile = files?.thumbnail?.[0];

    if (!videoFile) {
      if (thumbFile) deleteStoredFile('image', thumbFile.filename);
      res.status(400).json({ error: 'Please select a video file to upload.' });
      return;
    }

    const parsed = videoMetaSchema.safeParse({
      title: req.body.title,
      description: req.body.description ?? '',
      category: req.body.category ?? 'General',
      durationSeconds: req.body.durationSeconds ?? 0,
    });

    if (!parsed.success) {
      deleteStoredFile('video', videoFile.filename);
      if (thumbFile) deleteStoredFile('image', thumbFile.filename);
      res.status(400).json({ error: parsed.error.issues[0]?.message ?? 'Invalid video details.' });
      return;
    }

    const id = `vid_${crypto.randomUUID()}`;
    const slug = createUniqueSlug(parsed.data.title);
    const videoUrl = `/api/media/videos/${videoFile.filename}`;
    const thumbnailUrl = thumbFile
      ? `/api/media/images/${thumbFile.filename}`
      : '';

    db.prepare(
      `INSERT INTO videos (
        id, slug, user_id, title, description, category,
        video_url, video_storage_key, thumbnail_url, thumbnail_storage_key,
        duration_seconds, file_size_bytes, mime_type, status
      ) VALUES (?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, 'published')`
    ).run(
      id,
      slug,
      req.user!.id,
      parsed.data.title,
      parsed.data.description,
      parsed.data.category,
      videoUrl,
      videoFile.filename,
      thumbnailUrl,
      thumbFile?.filename ?? null,
      parsed.data.durationSeconds,
      videoFile.size,
      videoFile.mimetype
    );

    // Promote standard user to creator on first upload
    if (req.user!.role === 'user') {
      db.prepare("UPDATE users SET role = 'creator', updated_at = datetime('now') WHERE id = ?").run(
        req.user!.id
      );
    }

    const created = db
      .prepare(
        `SELECT v.*, u.id as creator_id, u.username as creator_username,
                u.display_name as creator_display_name, u.avatar_url as creator_avatar_url,
                u.is_verified as creator_is_verified
         FROM videos v JOIN users u ON u.id = v.user_id WHERE v.id = ?`
      )
      .get(id) as Record<string, unknown>;

    res.status(201).json({ video: serializeVideoRow(created) });
  });
});

app.patch('/api/videos/:id', requireAuth, (req, res) => {
  const video = db
    .prepare('SELECT id, user_id, title, description, category FROM videos WHERE id = ?')
    .get(req.params.id) as
    | { id: string; user_id: string; title: string; description: string; category: string }
    | undefined;

  if (!video) {
    res.status(404).json({ error: 'Video not found.' });
    return;
  }

  if (video.user_id !== req.user!.id && req.user!.role !== 'admin') {
    res.status(403).json({ error: 'You do not have permission to edit this video.' });
    return;
  }

  const parsed = videoEditSchema.safeParse(req.body);
  if (!parsed.success) {
    res.status(400).json({ error: parsed.error.issues[0]?.message ?? 'Invalid update payload.' });
    return;
  }

  db.prepare(
    `UPDATE videos SET title = ?, description = ?, category = ?, updated_at = datetime('now') WHERE id = ?`
  ).run(
    parsed.data.title ?? video.title,
    parsed.data.description ?? video.description,
    parsed.data.category ?? video.category,
    video.id
  );

  const updated = db
    .prepare(
      `SELECT v.*, u.id as creator_id, u.username as creator_username,
              u.display_name as creator_display_name, u.avatar_url as creator_avatar_url,
              u.is_verified as creator_is_verified
       FROM videos v JOIN users u ON u.id = v.user_id WHERE v.id = ?`
    )
    .get(video.id) as Record<string, unknown>;

  res.json({ video: serializeVideoRow(updated) });
});

app.delete('/api/videos/:id', requireAuth, (req, res) => {
  const video = db
    .prepare('SELECT id, user_id, video_storage_key, thumbnail_storage_key FROM videos WHERE id = ?')
    .get(req.params.id) as
    | {
        id: string;
        user_id: string;
        video_storage_key: string;
        thumbnail_storage_key: string | null;
      }
    | undefined;

  if (!video) {
    res.status(404).json({ error: 'Video not found.' });
    return;
  }

  if (video.user_id !== req.user!.id && req.user!.role !== 'admin') {
    res.status(403).json({ error: 'You do not have permission to delete this video.' });
    return;
  }

  db.prepare('DELETE FROM videos WHERE id = ?').run(video.id);
  deleteStoredFile('video', video.video_storage_key);
  deleteStoredFile('image', video.thumbnail_storage_key);

  res.json({ ok: true });
});

app.post('/api/videos/:id/view', (req, res) => {
  const result = db
    .prepare("UPDATE videos SET views_count = views_count + 1 WHERE id = ? AND status = 'published'")
    .run(req.params.id);
  if (result.changes === 0) {
    res.status(404).json({ error: 'Video not found.' });
    return;
  }
  const row = db.prepare('SELECT views_count FROM videos WHERE id = ?').get(req.params.id) as {
    views_count: number;
  };
  res.json({ viewsCount: row.views_count });
});

app.post('/api/videos/:id/like', requireAuth, (req, res) => {
  const video = db
    .prepare("SELECT id FROM videos WHERE id = ? AND status = 'published'")
    .get(req.params.id) as { id: string } | undefined;

  if (!video) {
    res.status(404).json({ error: 'Video not found.' });
    return;
  }

  const toggleTx = db.transaction((userId: string, videoId: string) => {
    const existing = db
      .prepare('SELECT 1 FROM likes WHERE user_id = ? AND video_id = ?')
      .get(userId, videoId);

    let liked = false;
    if (existing) {
      db.prepare('DELETE FROM likes WHERE user_id = ? AND video_id = ?').run(userId, videoId);
      db.prepare(
        'UPDATE videos SET likes_count = MAX(0, likes_count - 1) WHERE id = ?'
      ).run(videoId);
      liked = false;
    } else {
      db.prepare('INSERT INTO likes (user_id, video_id) VALUES (?, ?)').run(userId, videoId);
      db.prepare('UPDATE videos SET likes_count = likes_count + 1 WHERE id = ?').run(videoId);
      liked = true;
    }

    const updated = db.prepare('SELECT likes_count FROM videos WHERE id = ?').get(videoId) as {
      likes_count: number;
    };
    return { liked, likesCount: updated.likes_count };
  });

  const outcome = toggleTx(req.user!.id, video.id);
  res.json(outcome);
});

// ============================================================
// RESUMABLE CHUNKED UPLOAD ROUTES (1h, 2h, 3h, 24h+ Videos)
// ============================================================
const chunkInitSchema = z.object({
  filename: z.string().trim().min(1).max(255),
  mimeType: z.string().trim().min(1).max(120),
  fileSizeBytes: z.coerce.number().int().min(1).max(MAX_LONG_VIDEO_BYTES),
  chunkSizeBytes: z.coerce.number().int().min(256 * 1024).max(MAX_CHUNK_BYTES),
  totalChunks: z.coerce.number().int().min(1).max(10000),
  title: z.string().trim().min(3).max(120),
  description: z.string().trim().max(4000).default(''),
  category: z.enum(CATEGORIES).default('General'),
  durationSeconds: z.coerce.number().int().min(0).max(172800).default(0),
});

function resolveVideoMime(mimeType: string, filename: string): string | null {
  const cleanMime = mimeType.split(';')[0].trim().toLowerCase();
  if (ALLOWED_VIDEO_MIMES.has(cleanMime)) return cleanMime;
  const ext = path.extname(filename).toLowerCase();
  if (ext === '.mp4' || ext === '.m4v') return 'video/mp4';
  if (ext === '.webm') return 'video/webm';
  if (ext === '.mov') return 'video/quicktime';
  if (ext === '.ogg' || ext === '.ogv') return 'video/ogg';
  if (ext === '.mkv') return 'video/x-matroska';
  return null;
}

app.post('/api/uploads/init', requireAuth, (req, res) => {
  const parsed = chunkInitSchema.safeParse(req.body);
  if (!parsed.success) {
    res.status(400).json({ error: parsed.error.issues[0]?.message ?? 'Invalid upload metadata.' });
    return;
  }

  const validMime = resolveVideoMime(parsed.data.mimeType, parsed.data.filename);
  if (!validMime) {
    res.status(400).json({ error: 'Unsupported video format. Upload MP4, WebM, MOV, MKV, or OGG.' });
    return;
  }

  const ext = ALLOWED_VIDEO_MIMES.get(validMime) ?? '.mp4';
  const uploadId = `upl_${crypto.randomUUID()}`;
  const tempKey = `${uploadId}${ext}.part`;
  const tempPath = resolveConfinedPath(TMP_DIR, tempKey);
  if (!tempPath) {
    res.status(400).json({ error: 'Invalid upload destination.' });
    return;
  }

  // Create empty temp file
  fs.closeSync(fs.openSync(tempPath, 'w'));

  db.prepare(
    `INSERT INTO upload_sessions (
      id, user_id, filename, mime_type, file_size_bytes, chunk_size_bytes,
      total_chunks, received_chunks, title, description, category, duration_seconds, temp_key, status
    ) VALUES (?, ?, ?, ?, ?, ?, ?, 0, ?, ?, ?, ?, ?, 'uploading')`
  ).run(
    uploadId,
    req.user!.id,
    parsed.data.filename,
    validMime,
    parsed.data.fileSizeBytes,
    parsed.data.chunkSizeBytes,
    parsed.data.totalChunks,
    parsed.data.title,
    parsed.data.description,
    parsed.data.category,
    parsed.data.durationSeconds,
    tempKey
  );

  res.status(201).json({
    uploadId,
    chunkSizeBytes: parsed.data.chunkSizeBytes,
    totalChunks: parsed.data.totalChunks,
  });
});

app.put(
  '/api/uploads/:id/chunk/:index',
  requireAuth,
  express.raw({ type: 'application/octet-stream', limit: '12mb' }),
  (req, res) => {
    const chunkIndex = Number.parseInt(req.params.index, 10);
    if (!Number.isInteger(chunkIndex) || chunkIndex < 0) {
      res.status(400).json({ error: 'Invalid chunk index.' });
      return;
    }

    const session = db
      .prepare('SELECT * FROM upload_sessions WHERE id = ?')
      .get(req.params.id) as Record<string, unknown> | undefined;

    if (!session) {
      res.status(404).json({ error: 'Upload session not found.' });
      return;
    }
    if (session.user_id !== req.user!.id) {
      res.status(403).json({ error: 'Forbidden.' });
      return;
    }
    if (session.status !== 'uploading') {
      res.status(409).json({ error: 'Upload session is no longer active.' });
      return;
    }

    const totalChunks = Number(session.total_chunks);
    const chunkSizeBytes = Number(session.chunk_size_bytes);
    if (chunkIndex >= totalChunks) {
      res.status(400).json({ error: 'Chunk index out of bounds.' });
      return;
    }

    const buf = req.body;
    if (!Buffer.isBuffer(buf) || buf.length === 0 || buf.length > MAX_CHUNK_BYTES) {
      res.status(400).json({ error: 'Invalid chunk payload size.' });
      return;
    }

    const tempPath = resolveConfinedPath(TMP_DIR, String(session.temp_key));
    if (!tempPath) {
      res.status(500).json({ error: 'Invalid temporary file path.' });
      return;
    }

    const offset = chunkIndex * chunkSizeBytes;
    const fd = fs.openSync(tempPath, 'r+');
    try {
      fs.writeSync(fd, buf, 0, buf.length, offset);
    } finally {
      fs.closeSync(fd);
    }

    const nextReceived = Math.max(Number(session.received_chunks), chunkIndex + 1);
    db.prepare(
      "UPDATE upload_sessions SET received_chunks = ?, updated_at = datetime('now') WHERE id = ?"
    ).run(nextReceived, session.id);

    res.json({
      ok: true,
      chunkIndex,
      receivedChunks: nextReceived,
      totalChunks,
    });
  }
);

app.post('/api/uploads/:id/complete', requireAuth, (req, res) => {
  avatarUpload.single('thumbnail')(req, res, (err) => {
    if (err) {
      res.status(400).json({ error: err instanceof Error ? err.message : 'Thumbnail upload failed.' });
      return;
    }

    const session = db
      .prepare('SELECT * FROM upload_sessions WHERE id = ?')
      .get(req.params.id) as Record<string, unknown> | undefined;

    if (!session) {
      if (req.file) deleteStoredFile('image', req.file.filename);
      res.status(404).json({ error: 'Upload session not found.' });
      return;
    }
    if (session.user_id !== req.user!.id) {
      if (req.file) deleteStoredFile('image', req.file.filename);
      res.status(403).json({ error: 'Forbidden.' });
      return;
    }
    if (session.status !== 'uploading') {
      if (req.file) deleteStoredFile('image', req.file.filename);
      res.status(409).json({ error: 'Upload session already finalized.' });
      return;
    }

    const mime = String(session.mime_type);
    const ext = ALLOWED_VIDEO_MIMES.get(mime) ?? '.mp4';
    const finalKey = `${crypto.randomUUID()}${ext}`;
    const movedPath = moveTempToVideos(String(session.temp_key), finalKey);
    if (!movedPath) {
      if (req.file) deleteStoredFile('image', req.file.filename);
      res.status(400).json({ error: 'Uploaded video file is missing or incomplete.' });
      return;
    }

    const stat = fs.statSync(movedPath);
    const title =
      typeof req.body.title === 'string' && req.body.title.trim().length >= 3
        ? req.body.title.trim().slice(0, 120)
        : String(session.title);
    const description =
      typeof req.body.description === 'string'
        ? req.body.description.trim().slice(0, 4000)
        : String(session.description);
    const categoryRaw = typeof req.body.category === 'string' ? req.body.category : String(session.category);
    const category = (CATEGORIES as readonly string[]).includes(categoryRaw)
      ? categoryRaw
      : String(session.category);
    const durationRaw = Number.parseInt(String(req.body.durationSeconds ?? session.duration_seconds), 10);
    const durationSeconds =
      Number.isFinite(durationRaw) && durationRaw >= 0 && durationRaw <= 172800
        ? durationRaw
        : Number(session.duration_seconds);

    const id = `vid_${crypto.randomUUID()}`;
    const slug = createUniqueSlug(title);
    const videoUrl = `/api/media/videos/${finalKey}`;
    const thumbnailUrl = req.file ? `/api/media/images/${req.file.filename}` : '';

    const tx = db.transaction(() => {
      db.prepare(
        `INSERT INTO videos (
          id, slug, user_id, title, description, category,
          video_url, video_storage_key, thumbnail_url, thumbnail_storage_key,
          duration_seconds, file_size_bytes, mime_type, status
        ) VALUES (?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, 'published')`
      ).run(
        id,
        slug,
        req.user!.id,
        title,
        description,
        category,
        videoUrl,
        finalKey,
        thumbnailUrl,
        req.file?.filename ?? null,
        durationSeconds,
        stat.size,
        mime
      );

      db.prepare("UPDATE upload_sessions SET status = 'completed', updated_at = datetime('now') WHERE id = ?").run(
        session.id
      );

      if (req.user!.role === 'user') {
        db.prepare("UPDATE users SET role = 'creator', updated_at = datetime('now') WHERE id = ?").run(
          req.user!.id
        );
      }
    });
    tx();

    const created = db
      .prepare(
        `SELECT v.*, u.id as creator_id, u.username as creator_username,
                u.display_name as creator_display_name, u.avatar_url as creator_avatar_url,
                u.is_verified as creator_is_verified
         FROM videos v JOIN users u ON u.id = v.user_id WHERE v.id = ?`
      )
      .get(id) as Record<string, unknown>;

    res.status(201).json({ video: serializeVideoRow(created) });
  });
});

app.delete('/api/uploads/:id', requireAuth, (req, res) => {
  const session = db
    .prepare('SELECT id, user_id, temp_key, status FROM upload_sessions WHERE id = ?')
    .get(req.params.id) as
    | { id: string; user_id: string; temp_key: string; status: string }
    | undefined;

  if (!session) {
    res.status(404).json({ error: 'Upload session not found.' });
    return;
  }
  if (session.user_id !== req.user!.id) {
    res.status(403).json({ error: 'Forbidden.' });
    return;
  }

  if (session.status === 'uploading') {
    deleteStoredFile('tmp', session.temp_key);
    db.prepare("UPDATE upload_sessions SET status = 'aborted', updated_at = datetime('now') WHERE id = ?").run(
      session.id
    );
  }
  res.json({ ok: true });
});

// ============================================================
// LIVE STREAMING ROUTES
// ============================================================
function serializeStreamRow(row: Record<string, unknown>) {
  return {
    id: row.id,
    slug: row.slug,
    title: row.title,
    description: row.description,
    category: row.category,
    thumbnailUrl: row.thumbnail_url,
    mimeType: row.mime_type,
    status: row.status,
    viewerCount: row.viewer_count,
    peakViewers: row.peak_viewers,
    saveRecording: Boolean(row.save_recording),
    recordedVideoSlug: row.recorded_video_slug ?? null,
    startedAt: row.started_at,
    endedAt: row.ended_at ?? null,
    creator: {
      id: row.creator_id,
      username: row.creator_username,
      displayName: row.creator_display_name,
      avatarUrl: row.creator_avatar_url,
      isVerified: Boolean(row.creator_is_verified),
    },
  };
}

app.get('/api/streams', (req, res) => {
  const includeEnded = req.query.includeEnded === '1';
  const statusFilter = includeEnded ? "s.status IN ('live', 'ended')" : "s.status = 'live'";

  const rows = db
    .prepare(
      `SELECT s.*, u.id as creator_id, u.username as creator_username,
              u.display_name as creator_display_name, u.avatar_url as creator_avatar_url,
              u.is_verified as creator_is_verified,
              rv.slug as recorded_video_slug
       FROM live_streams s
       JOIN users u ON u.id = s.user_id
       LEFT JOIN videos rv ON rv.id = s.recorded_video_id
       WHERE ${statusFilter} AND u.status = 'active'
       ORDER BY (s.status = 'live') DESC, s.started_at DESC
       LIMIT 40`
    )
    .all() as Record<string, unknown>[];

  res.json({ streams: rows.map(serializeStreamRow) });
});

app.post('/api/streams', requireAuth, (req, res) => {
  avatarUpload.single('thumbnail')(req, res, (err) => {
    if (err) {
      res.status(400).json({ error: err instanceof Error ? err.message : 'Thumbnail upload failed.' });
      return;
    }

    const schema = z.object({
      title: z
        .string()
        .trim()
        .min(3, 'Stream title must be at least 3 characters.')
        .max(120, 'Stream title is too long.'),
      description: z.string().trim().max(2000).default(''),
      category: z.enum(CATEGORIES).default('General'),
      saveRecording: z.union([z.boolean(), z.string()]).optional(),
    });

    const parsed = schema.safeParse({
      title: req.body.title,
      description: req.body.description ?? '',
      category: req.body.category ?? 'General',
      saveRecording: req.body.saveRecording,
    });

    if (!parsed.success) {
      if (req.file) deleteStoredFile('image', req.file.filename);
      res.status(400).json({ error: parsed.error.issues[0]?.message ?? 'Invalid live stream details.' });
      return;
    }

    const saveRecording =
      parsed.data.saveRecording === false || parsed.data.saveRecording === 'false' || parsed.data.saveRecording === '0'
        ? 0
        : 1;

    // End any previous open live streams by this user cleanly
    const existingLive = db
      .prepare("SELECT id FROM live_streams WHERE user_id = ? AND status = 'live'")
      .all(req.user!.id) as { id: string }[];
    for (const old of existingLive) {
      endLiveStream(old.id, false);
    }

    const id = `str_${crypto.randomUUID()}`;
    const slug = createUniqueSlug(parsed.data.title);
    const thumbnailUrl = req.file ? `/api/media/images/${req.file.filename}` : '';

    db.prepare(
      `INSERT INTO live_streams (
        id, slug, user_id, title, description, category,
        thumbnail_url, thumbnail_storage_key, status, save_recording
      ) VALUES (?, ?, ?, ?, ?, ?, ?, ?, 'live', ?)`
    ).run(
      id,
      slug,
      req.user!.id,
      parsed.data.title,
      parsed.data.description,
      parsed.data.category,
      thumbnailUrl,
      req.file?.filename ?? null,
      saveRecording
    );

    if (req.user!.role === 'user') {
      db.prepare("UPDATE users SET role = 'creator', updated_at = datetime('now') WHERE id = ?").run(
        req.user!.id
      );
    }

    const row = db
      .prepare(
        `SELECT s.*, u.id as creator_id, u.username as creator_username,
                u.display_name as creator_display_name, u.avatar_url as creator_avatar_url,
                u.is_verified as creator_is_verified,
                NULL as recorded_video_slug
         FROM live_streams s JOIN users u ON u.id = s.user_id WHERE s.id = ?`
      )
      .get(id) as Record<string, unknown>;

    res.status(201).json({ stream: serializeStreamRow(row) });
  });
});

app.get('/api/streams/:idOrSlug', (req, res) => {
  const key = req.params.idOrSlug.trim();
  const row = db
    .prepare(
      `SELECT s.*, u.id as creator_id, u.username as creator_username,
              u.display_name as creator_display_name, u.avatar_url as creator_avatar_url,
              u.is_verified as creator_is_verified,
              rv.slug as recorded_video_slug
       FROM live_streams s
       JOIN users u ON u.id = s.user_id
       LEFT JOIN videos rv ON rv.id = s.recorded_video_id
       WHERE s.id = ? OR s.slug = ?`
    )
    .get(key, key) as Record<string, unknown> | undefined;

  if (!row || (row.status === 'removed' && req.user?.role !== 'admin')) {
    res.status(404).json({ error: 'Live stream not found.' });
    return;
  }

  res.json({ stream: serializeStreamRow(row) });
});

app.post('/api/streams/:id/end', requireAuth, (req, res) => {
  const stream = db
    .prepare('SELECT id, user_id FROM live_streams WHERE id = ?')
    .get(req.params.id) as { id: string; user_id: string } | undefined;

  if (!stream) {
    res.status(404).json({ error: 'Live stream not found.' });
    return;
  }

  if (stream.user_id !== req.user!.id && req.user!.role !== 'admin') {
    res.status(403).json({ error: 'You do not have permission to end this stream.' });
    return;
  }

  const outcome = endLiveStream(stream.id, false);
  res.json({ ok: true, recordedVideoSlug: outcome.recordedVideoSlug });
});

// ============================================================
// COMMENTS ROUTES
// ============================================================
app.get('/api/videos/:id/comments', (req, res) => {
  const rows = db
    .prepare(
      `SELECT c.id, c.video_id, c.body, c.created_at,
              u.id as user_id, u.username, u.display_name, u.avatar_url, u.is_verified
       FROM comments c
       JOIN users u ON u.id = c.user_id
       WHERE c.video_id = ? AND u.status = 'active'
       ORDER BY c.created_at DESC
       LIMIT 100`
    )
    .all(req.params.id) as Record<string, unknown>[];

  res.json({
    comments: rows.map((r) => ({
      id: r.id,
      videoId: r.video_id,
      body: r.body,
      createdAt: r.created_at,
      author: {
        id: r.user_id,
        username: r.username,
        displayName: r.display_name,
        avatarUrl: r.avatar_url,
        isVerified: Boolean(r.is_verified),
      },
    })),
  });
});

app.post('/api/videos/:id/comments', requireAuth, (req, res) => {
  const video = db
    .prepare("SELECT id FROM videos WHERE id = ? AND status = 'published'")
    .get(req.params.id) as { id: string } | undefined;

  if (!video) {
    res.status(404).json({ error: 'Video not found.' });
    return;
  }

  const parsed = commentSchema.safeParse(req.body);
  if (!parsed.success) {
    res.status(400).json({ error: parsed.error.issues[0]?.message ?? 'Invalid comment.' });
    return;
  }

  const id = `cmt_${crypto.randomUUID()}`;
  const tx = db.transaction(() => {
    db.prepare('INSERT INTO comments (id, video_id, user_id, body) VALUES (?, ?, ?, ?)').run(
      id,
      video.id,
      req.user!.id,
      parsed.data.body
    );
    db.prepare('UPDATE videos SET comments_count = comments_count + 1 WHERE id = ?').run(video.id);
  });
  tx();

  const row = db
    .prepare(
      `SELECT c.id, c.video_id, c.body, c.created_at,
              u.id as user_id, u.username, u.display_name, u.avatar_url, u.is_verified
       FROM comments c JOIN users u ON u.id = c.user_id WHERE c.id = ?`
    )
    .get(id) as Record<string, unknown>;

  res.status(201).json({
    comment: {
      id: row.id,
      videoId: row.video_id,
      body: row.body,
      createdAt: row.created_at,
      author: {
        id: row.user_id,
        username: row.username,
        displayName: row.display_name,
        avatarUrl: row.avatar_url,
        isVerified: Boolean(row.is_verified),
      },
    },
  });
});

app.delete('/api/comments/:id', requireAuth, (req, res) => {
  const comment = db
    .prepare('SELECT id, user_id, video_id FROM comments WHERE id = ?')
    .get(req.params.id) as { id: string; user_id: string; video_id: string } | undefined;

  if (!comment) {
    res.status(404).json({ error: 'Comment not found.' });
    return;
  }

  if (comment.user_id !== req.user!.id && req.user!.role !== 'admin') {
    res.status(403).json({ error: 'You cannot delete this comment.' });
    return;
  }

  const tx = db.transaction(() => {
    db.prepare('DELETE FROM comments WHERE id = ?').run(comment.id);
    db.prepare(
      'UPDATE videos SET comments_count = MAX(0, comments_count - 1) WHERE id = ?'
    ).run(comment.video_id);
  });
  tx();

  res.json({ ok: true });
});

// ============================================================
// ABUSE & SPAM REPORTING
// ============================================================
app.post('/api/reports', requireAuth, (req, res) => {
  const parsed = reportSchema.safeParse(req.body);
  if (!parsed.success) {
    res.status(400).json({ error: parsed.error.issues[0]?.message ?? 'Invalid report submission.' });
    return;
  }

  const video = db.prepare('SELECT id FROM videos WHERE id = ?').get(parsed.data.videoId);
  if (!video) {
    res.status(404).json({ error: 'Video not found.' });
    return;
  }

  const duplicate = db
    .prepare(
      "SELECT id FROM reports WHERE video_id = ? AND reporter_user_id = ? AND status = 'open'"
    )
    .get(parsed.data.videoId, req.user!.id);

  if (duplicate) {
    res.status(409).json({ error: 'You already have an open report for this video.' });
    return;
  }

  const id = `rep_${crypto.randomUUID()}`;
  db.prepare(
    `INSERT INTO reports (id, video_id, reporter_user_id, reason, details, status)
     VALUES (?, ?, ?, ?, ?, 'open')`
  ).run(id, parsed.data.videoId, req.user!.id, parsed.data.reason, parsed.data.details);

  res.status(201).json({ id, ok: true });
});

// ============================================================
// ADMIN PANEL ROUTES
// ============================================================
app.get('/api/admin/overview', requireAdmin, (_req, res) => {
  const userStats = db
    .prepare(
      `SELECT COUNT(*) as total,
              SUM(CASE WHEN status = 'suspended' THEN 1 ELSE 0 END) as suspended
       FROM users`
    )
    .get() as { total: number; suspended: number };

  const videoStats = db
    .prepare(
      `SELECT COUNT(*) as total,
              SUM(CASE WHEN status = 'published' THEN 1 ELSE 0 END) as published,
              SUM(CASE WHEN status = 'removed' THEN 1 ELSE 0 END) as removed,
              COALESCE(SUM(views_count), 0) as total_views
       FROM videos`
    )
    .get() as { total: number; published: number; removed: number; total_views: number };

  const reportStats = db
    .prepare(
      `SELECT COUNT(*) as total,
              SUM(CASE WHEN status = 'open' THEN 1 ELSE 0 END) as open_count
       FROM reports`
    )
    .get() as { total: number; open_count: number };

  const commentStats = db.prepare('SELECT COUNT(*) as total FROM comments').get() as {
    total: number;
  };

  res.json({
    users: { total: userStats.total, suspended: userStats.suspended || 0 },
    videos: {
      total: videoStats.total,
      published: videoStats.published || 0,
      removed: videoStats.removed || 0,
      totalViews: videoStats.total_views || 0,
    },
    reports: { total: reportStats.total, open: reportStats.open_count || 0 },
    comments: { total: commentStats.total },
  });
});

app.get('/api/admin/users', requireAdmin, (_req, res) => {
  const rows = db
    .prepare(
      `SELECT u.id, u.username, u.email, u.display_name, u.avatar_url, u.role, u.status, u.is_verified, u.created_at,
              (SELECT COUNT(*) FROM videos v WHERE v.user_id = u.id) as video_count
       FROM users u
       ORDER BY u.created_at DESC
       LIMIT 200`
    )
    .all() as Record<string, unknown>[];

  res.json({
    users: rows.map((u) => ({
      id: u.id,
      username: u.username,
      email: u.email,
      displayName: u.display_name,
      avatarUrl: u.avatar_url,
      role: u.role,
      status: u.status,
      isVerified: Boolean(u.is_verified),
      videoCount: u.video_count,
      createdAt: u.created_at,
    })),
  });
});

app.patch('/api/admin/users/:id', requireAdmin, (req, res) => {
  const schema = z.object({
    status: z.enum(['active', 'suspended']).optional(),
    role: z.enum(['user', 'creator', 'admin']).optional(),
  });
  const parsed = schema.safeParse(req.body);
  if (!parsed.success) {
    res.status(400).json({ error: 'Invalid user update.' });
    return;
  }

  if (req.params.id === req.user!.id && parsed.data.status === 'suspended') {
    res.status(400).json({ error: 'You cannot suspend your own admin account.' });
    return;
  }
  if (req.params.id === req.user!.id && parsed.data.role && parsed.data.role !== 'admin') {
    res.status(400).json({ error: 'You cannot remove your own admin role.' });
    return;
  }

  const target = db
    .prepare('SELECT id, role, status FROM users WHERE id = ?')
    .get(req.params.id) as { id: string; role: string; status: string } | undefined;

  if (!target) {
    res.status(404).json({ error: 'User not found.' });
    return;
  }

  const nextRole = parsed.data.role ?? target.role;
  const nextStatus = parsed.data.status ?? target.status;

  db.prepare(
    "UPDATE users SET role = ?, status = ?, updated_at = datetime('now') WHERE id = ?"
  ).run(nextRole, nextStatus, target.id);

  if (nextStatus === 'suspended') {
    revokeAllUserSessions(target.id);
  }

  res.json({ ok: true, id: target.id, role: nextRole, status: nextStatus });
});

app.get('/api/admin/videos', requireAdmin, (_req, res) => {
  const rows = db
    .prepare(
      `SELECT v.*, u.id as creator_id, u.username as creator_username,
              u.display_name as creator_display_name, u.avatar_url as creator_avatar_url,
              u.is_verified as creator_is_verified,
              (SELECT COUNT(*) FROM reports r WHERE r.video_id = v.id AND r.status = 'open') as open_reports
       FROM videos v
       JOIN users u ON u.id = v.user_id
       ORDER BY open_reports DESC, v.created_at DESC
       LIMIT 200`
    )
    .all() as Record<string, unknown>[];

  res.json({
    videos: rows.map((r) => ({
      ...serializeVideoRow(r),
      openReports: r.open_reports,
    })),
  });
});

app.patch('/api/admin/videos/:id', requireAdmin, (req, res) => {
  const schema = z.object({
    status: z.enum(['published', 'removed', 'under_review']),
  });
  const parsed = schema.safeParse(req.body);
  if (!parsed.success) {
    res.status(400).json({ error: 'Invalid video status.' });
    return;
  }

  const result = db
    .prepare("UPDATE videos SET status = ?, updated_at = datetime('now') WHERE id = ?")
    .run(parsed.data.status, req.params.id);

  if (result.changes === 0) {
    res.status(404).json({ error: 'Video not found.' });
    return;
  }

  res.json({ ok: true, id: req.params.id, status: parsed.data.status });
});

app.get('/api/admin/reports', requireAdmin, (_req, res) => {
  const rows = db
    .prepare(
      `SELECT r.*,
              v.title as video_title, v.slug as video_slug, v.status as video_status, v.thumbnail_url as video_thumbnail,
              ru.username as reporter_username, ru.display_name as reporter_display_name,
              cu.username as creator_username, cu.display_name as creator_display_name
       FROM reports r
       JOIN videos v ON v.id = r.video_id
       JOIN users cu ON cu.id = v.user_id
       LEFT JOIN users ru ON ru.id = r.reporter_user_id
       ORDER BY (r.status = 'open') DESC, r.created_at DESC
       LIMIT 200`
    )
    .all() as Record<string, unknown>[];

  res.json({
    reports: rows.map((r) => ({
      id: r.id,
      videoId: r.video_id,
      videoTitle: r.video_title,
      videoSlug: r.video_slug,
      videoStatus: r.video_status,
      videoThumbnail: r.video_thumbnail,
      creatorUsername: r.creator_username,
      creatorDisplayName: r.creator_display_name,
      reporterUsername: r.reporter_username,
      reporterDisplayName: r.reporter_display_name,
      reason: r.reason,
      details: r.details,
      status: r.status,
      resolutionNote: r.resolution_note,
      createdAt: r.created_at,
    })),
  });
});

app.patch('/api/admin/reports/:id', requireAdmin, (req, res) => {
  const schema = z.object({
    status: z.enum(['open', 'resolved', 'dismissed']),
    resolutionNote: z.string().trim().max(500).optional(),
    removeVideo: z.boolean().optional(),
  });
  const parsed = schema.safeParse(req.body);
  if (!parsed.success) {
    res.status(400).json({ error: 'Invalid report update.' });
    return;
  }

  const report = db
    .prepare('SELECT id, video_id FROM reports WHERE id = ?')
    .get(req.params.id) as { id: string; video_id: string } | undefined;

  if (!report) {
    res.status(404).json({ error: 'Report not found.' });
    return;
  }

  const tx = db.transaction(() => {
    db.prepare(
      `UPDATE reports
       SET status = ?, resolution_note = COALESCE(?, resolution_note), reviewed_by = ?, updated_at = datetime('now')
       WHERE id = ?`
    ).run(parsed.data.status, parsed.data.resolutionNote ?? null, req.user!.id, report.id);

    if (parsed.data.removeVideo) {
      db.prepare("UPDATE videos SET status = 'removed', updated_at = datetime('now') WHERE id = ?").run(
        report.video_id
      );
    }
  });
  tx();

  res.json({ ok: true });
});

app.get('/api/admin/streams', requireAdmin, (_req, res) => {
  const rows = db
    .prepare(
      `SELECT s.*, u.id as creator_id, u.username as creator_username,
              u.display_name as creator_display_name, u.avatar_url as creator_avatar_url,
              u.is_verified as creator_is_verified,
              rv.slug as recorded_video_slug
       FROM live_streams s
       JOIN users u ON u.id = s.user_id
       LEFT JOIN videos rv ON rv.id = s.recorded_video_id
       ORDER BY (s.status = 'live') DESC, s.started_at DESC
       LIMIT 100`
    )
    .all() as Record<string, unknown>[];

  res.json({ streams: rows.map(serializeStreamRow) });
});

app.patch('/api/admin/streams/:id', requireAdmin, (req, res) => {
  const schema = z.object({
    action: z.enum(['end', 'remove']),
  });
  const parsed = schema.safeParse(req.body);
  if (!parsed.success) {
    res.status(400).json({ error: 'Invalid stream moderation action.' });
    return;
  }

  const stream = db
    .prepare('SELECT id, status FROM live_streams WHERE id = ?')
    .get(req.params.id) as { id: string; status: string } | undefined;

  if (!stream) {
    res.status(404).json({ error: 'Live stream not found.' });
    return;
  }

  if (parsed.data.action === 'remove') {
    endLiveStream(stream.id, true);
    db.prepare("UPDATE live_streams SET status = 'removed' WHERE id = ?").run(stream.id);
    res.json({ ok: true, status: 'removed' });
    return;
  }

  const outcome = endLiveStream(stream.id, false);
  res.json({ ok: true, status: 'ended', recordedVideoSlug: outcome.recordedVideoSlug });
});

// Unknown API routes return clean JSON 404
app.use('/api', (_req, res) => {
  res.status(404).json({ error: 'API endpoint not found.' });
});

// Global error handler for unexpected JSON/multer errors
app.use(
  (
    err: unknown,
    _req: express.Request,
    res: express.Response,
    _next: express.NextFunction
  ) => {
    const message = err instanceof Error ? err.message : 'Internal server error.';
    res.status(500).json({ error: message });
  }
);

async function startServer(): Promise<void> {
  const server = http.createServer(app);
  setupLiveWebSocket(server);

  if (process.env.NODE_ENV !== 'production') {
    const vite = await createViteServer({
      server: { middlewareMode: true },
      appType: 'spa',
    });
    app.use(vite.middlewares);
  } else {
    const distDir = path.resolve(process.cwd(), 'dist');
    app.use(express.static(distDir));
    app.get('*', (_req, res) => {
      const indexFile = path.join(distDir, 'index.html');
      if (fs.existsSync(indexFile)) {
        res.sendFile(indexFile);
      } else {
        res.status(404).send('Build not found.');
      }
    });
  }

  server.listen(PORT, '0.0.0.0', () => {
    console.log(`DostBook running on http://0.0.0.0:${PORT}`);
  });
}

startServer();
