import Database from 'better-sqlite3';
import fs from 'node:fs';
import path from 'node:path';

const DATA_DIR = path.resolve(process.cwd(), 'data');
const DB_PATH = path.join(DATA_DIR, 'platform.db');

fs.mkdirSync(DATA_DIR, { recursive: true });
fs.mkdirSync(path.join(DATA_DIR, 'media', 'videos'), { recursive: true });
fs.mkdirSync(path.join(DATA_DIR, 'media', 'images'), { recursive: true });
fs.mkdirSync(path.join(DATA_DIR, 'media', 'tmp'), { recursive: true });

export const db = new Database(DB_PATH);
db.pragma('journal_mode = WAL');
db.pragma('foreign_keys = ON');

export function initDatabase(): void {
  db.exec(`
    -- Platform-level key/value settings (e.g., first-run claimed admin hash)
    CREATE TABLE IF NOT EXISTS platform_settings (
      key TEXT PRIMARY KEY,
      value TEXT NOT NULL,
      updated_at TEXT NOT NULL DEFAULT (datetime('now'))
    );

    -- Users & Creators
    -- Includes future-ready nullable/default columns for v2+ verification & monetization
    CREATE TABLE IF NOT EXISTS users (
      id TEXT PRIMARY KEY,
      username TEXT NOT NULL UNIQUE COLLATE NOCASE,
      email TEXT NOT NULL UNIQUE COLLATE NOCASE,
      display_name TEXT NOT NULL,
      password_hash TEXT NOT NULL,
      avatar_url TEXT,
      bio TEXT NOT NULL DEFAULT '',
      role TEXT NOT NULL DEFAULT 'user' CHECK (role IN ('user', 'creator', 'admin')),
      status TEXT NOT NULL DEFAULT 'active' CHECK (status IN ('active', 'suspended')),
      -- Reserved for future updates (unused in Version 1 UI)
      is_verified INTEGER NOT NULL DEFAULT 0,
      monetization_enabled INTEGER NOT NULL DEFAULT 0,
      creator_tier TEXT NOT NULL DEFAULT 'standard',
      wallet_balance_cents INTEGER NOT NULL DEFAULT 0,
      created_at TEXT NOT NULL DEFAULT (datetime('now')),
      updated_at TEXT NOT NULL DEFAULT (datetime('now'))
    );

    -- Server-side revocable auth sessions
    CREATE TABLE IF NOT EXISTS sessions (
      id TEXT PRIMARY KEY,
      user_id TEXT NOT NULL REFERENCES users(id) ON DELETE CASCADE,
      token_hash TEXT NOT NULL UNIQUE,
      expires_at TEXT NOT NULL,
      created_at TEXT NOT NULL DEFAULT (datetime('now'))
    );

    -- Videos
    CREATE TABLE IF NOT EXISTS videos (
      id TEXT PRIMARY KEY,
      slug TEXT NOT NULL UNIQUE,
      user_id TEXT NOT NULL REFERENCES users(id) ON DELETE CASCADE,
      title TEXT NOT NULL,
      description TEXT NOT NULL DEFAULT '',
      category TEXT NOT NULL DEFAULT 'General',
      video_url TEXT NOT NULL,
      video_storage_key TEXT NOT NULL,
      thumbnail_url TEXT NOT NULL,
      thumbnail_storage_key TEXT,
      duration_seconds INTEGER NOT NULL DEFAULT 0,
      file_size_bytes INTEGER NOT NULL DEFAULT 0,
      mime_type TEXT NOT NULL DEFAULT 'video/mp4',
      views_count INTEGER NOT NULL DEFAULT 0,
      likes_count INTEGER NOT NULL DEFAULT 0,
      comments_count INTEGER NOT NULL DEFAULT 0,
      status TEXT NOT NULL DEFAULT 'published' CHECK (status IN ('published', 'removed', 'under_review')),
      -- Reserved for future ad & monetization controls (unused in Version 1)
      ad_policy TEXT NOT NULL DEFAULT 'none',
      created_at TEXT NOT NULL DEFAULT (datetime('now')),
      updated_at TEXT NOT NULL DEFAULT (datetime('now'))
    );

    CREATE INDEX IF NOT EXISTS idx_videos_user_id ON videos(user_id);
    CREATE INDEX IF NOT EXISTS idx_videos_status_created ON videos(status, created_at DESC);
    CREATE INDEX IF NOT EXISTS idx_videos_category ON videos(category);
    CREATE INDEX IF NOT EXISTS idx_videos_title ON videos(title COLLATE NOCASE);

    -- Resumable chunked upload sessions for long-form videos (up to 24h+)
    CREATE TABLE IF NOT EXISTS upload_sessions (
      id TEXT PRIMARY KEY,
      user_id TEXT NOT NULL REFERENCES users(id) ON DELETE CASCADE,
      filename TEXT NOT NULL,
      mime_type TEXT NOT NULL,
      file_size_bytes INTEGER NOT NULL,
      chunk_size_bytes INTEGER NOT NULL,
      total_chunks INTEGER NOT NULL,
      received_chunks INTEGER NOT NULL DEFAULT 0,
      title TEXT NOT NULL,
      description TEXT NOT NULL DEFAULT '',
      category TEXT NOT NULL DEFAULT 'General',
      duration_seconds INTEGER NOT NULL DEFAULT 0,
      temp_key TEXT NOT NULL,
      status TEXT NOT NULL DEFAULT 'uploading' CHECK (status IN ('uploading', 'completed', 'aborted')),
      created_at TEXT NOT NULL DEFAULT (datetime('now')),
      updated_at TEXT NOT NULL DEFAULT (datetime('now'))
    );

    CREATE INDEX IF NOT EXISTS idx_upload_sessions_user ON upload_sessions(user_id, status);

    -- Live streams
    CREATE TABLE IF NOT EXISTS live_streams (
      id TEXT PRIMARY KEY,
      slug TEXT NOT NULL UNIQUE,
      user_id TEXT NOT NULL REFERENCES users(id) ON DELETE CASCADE,
      title TEXT NOT NULL,
      description TEXT NOT NULL DEFAULT '',
      category TEXT NOT NULL DEFAULT 'General',
      thumbnail_url TEXT NOT NULL DEFAULT '',
      thumbnail_storage_key TEXT,
      mime_type TEXT NOT NULL DEFAULT 'video/webm',
      status TEXT NOT NULL DEFAULT 'live' CHECK (status IN ('live', 'ended', 'removed')),
      viewer_count INTEGER NOT NULL DEFAULT 0,
      peak_viewers INTEGER NOT NULL DEFAULT 0,
      save_recording INTEGER NOT NULL DEFAULT 1,
      recorded_video_id TEXT REFERENCES videos(id) ON DELETE SET NULL,
      started_at TEXT NOT NULL DEFAULT (datetime('now')),
      ended_at TEXT
    );

    CREATE INDEX IF NOT EXISTS idx_live_streams_status ON live_streams(status, started_at DESC);
    CREATE INDEX IF NOT EXISTS idx_live_streams_user ON live_streams(user_id);

    -- Live stream real-time chat messages
    CREATE TABLE IF NOT EXISTS live_chat_messages (
      id TEXT PRIMARY KEY,
      stream_id TEXT NOT NULL REFERENCES live_streams(id) ON DELETE CASCADE,
      user_id TEXT NOT NULL REFERENCES users(id) ON DELETE CASCADE,
      body TEXT NOT NULL,
      created_at TEXT NOT NULL DEFAULT (datetime('now'))
    );

    CREATE INDEX IF NOT EXISTS idx_live_chat_stream ON live_chat_messages(stream_id, created_at ASC);

    -- Likes (one per user per video)
    CREATE TABLE IF NOT EXISTS likes (
      user_id TEXT NOT NULL REFERENCES users(id) ON DELETE CASCADE,
      video_id TEXT NOT NULL REFERENCES videos(id) ON DELETE CASCADE,
      created_at TEXT NOT NULL DEFAULT (datetime('now')),
      PRIMARY KEY (user_id, video_id)
    );

    CREATE INDEX IF NOT EXISTS idx_likes_video_id ON likes(video_id);

    -- Comments
    CREATE TABLE IF NOT EXISTS comments (
      id TEXT PRIMARY KEY,
      video_id TEXT NOT NULL REFERENCES videos(id) ON DELETE CASCADE,
      user_id TEXT NOT NULL REFERENCES users(id) ON DELETE CASCADE,
      body TEXT NOT NULL,
      created_at TEXT NOT NULL DEFAULT (datetime('now'))
    );

    CREATE INDEX IF NOT EXISTS idx_comments_video_created ON comments(video_id, created_at DESC);

    -- Abuse & spam reports for Admin moderation
    CREATE TABLE IF NOT EXISTS reports (
      id TEXT PRIMARY KEY,
      video_id TEXT NOT NULL REFERENCES videos(id) ON DELETE CASCADE,
      reporter_user_id TEXT REFERENCES users(id) ON DELETE SET NULL,
      reason TEXT NOT NULL,
      details TEXT NOT NULL DEFAULT '',
      status TEXT NOT NULL DEFAULT 'open' CHECK (status IN ('open', 'resolved', 'dismissed')),
      reviewed_by TEXT REFERENCES users(id) ON DELETE SET NULL,
      resolution_note TEXT NOT NULL DEFAULT '',
      created_at TEXT NOT NULL DEFAULT (datetime('now')),
      updated_at TEXT NOT NULL DEFAULT (datetime('now'))
    );

    CREATE INDEX IF NOT EXISTS idx_reports_status_created ON reports(status, created_at DESC);
  `);

  // Clean up any stale live streams from a prior server process
  db.prepare(
    "UPDATE live_streams SET status = 'ended', viewer_count = 0, ended_at = COALESCE(ended_at, datetime('now')) WHERE status = 'live'"
  ).run();

  seedStarterCatalog();
}

function seedStarterCatalog(): void {
  const alreadySeeded = db
    .prepare("SELECT value FROM platform_settings WHERE key = 'starter_seeded_v1'")
    .get() as { value: string } | undefined;

  if (alreadySeeded) return;

  const insertUser = db.prepare(`
    INSERT OR IGNORE INTO users (id, username, email, display_name, password_hash, avatar_url, bio, role, status, created_at)
    VALUES (@id, @username, @email, @display_name, '!showcase', NULL, @bio, 'creator', 'active', @created_at)
  `);

  const insertVideo = db.prepare(`
    INSERT OR IGNORE INTO videos (
      id, slug, user_id, title, description, category,
      video_url, video_storage_key, thumbnail_url, thumbnail_storage_key,
      duration_seconds, file_size_bytes, mime_type,
      views_count, likes_count, comments_count, status, created_at
    ) VALUES (
      @id, @slug, @user_id, @title, @description, @category,
      @video_url, @video_storage_key, @thumbnail_url, NULL,
      @duration_seconds, @file_size_bytes, 'video/mp4',
      @views_count, @likes_count, @comments_count, 'published', @created_at
    )
  `);

  const insertComment = db.prepare(`
    INSERT OR IGNORE INTO comments (id, video_id, user_id, body, created_at)
    VALUES (@id, @video_id, @user_id, @body, @created_at)
  `);

  const creators = [
    {
      id: 'usr_kenji',
      username: 'kenjifilms',
      email: 'showcase-kenji@example.invalid',
      display_name: 'Kenji Sato',
      bio: 'Street cinematography, late-night walks, and handheld 35mm visual essays filmed across Japan.',
      created_at: '2026-10-12 09:00:00',
    },
    {
      id: 'usr_clara',
      username: 'clarabrews',
      email: 'showcase-clara@example.invalid',
      display_name: 'Clara Lindqvist',
      bio: 'Specialty coffee roaster sharing slow-morning extraction guides, grind dial-ins, and cafe gear reviews.',
      created_at: '2026-10-18 11:30:00',
    },
    {
      id: 'usr_mateo',
      username: 'mateooutdoors',
      email: 'showcase-mateo@example.invalid',
      display_name: 'Mateo Alvarez',
      bio: 'Alpine ridgelines, ultralight backpacking gear lists, and sunrise field notes from the Dolomites and Andes.',
      created_at: '2026-10-25 14:15:00',
    },
    {
      id: 'usr_nina',
      username: 'ninamodular',
      email: 'showcase-nina@example.invalid',
      display_name: 'Nina Okafor',
      bio: 'Sound designer & analog synthesizer builder recording live studio sessions without quantizers.',
      created_at: '2026-11-02 16:40:00',
    },
    {
      id: 'usr_tomas',
      username: 'tomasclay',
      email: 'showcase-tomas@example.invalid',
      display_name: 'Tomas Novak',
      bio: 'Wheel-thrown stoneware and wood-fired ceramics from a small daylight workshop in Prague.',
      created_at: '2026-11-09 08:20:00',
    },
    {
      id: 'usr_elena',
      username: 'elenaroads',
      email: 'showcase-elena@example.invalid',
      display_name: 'Elena Morales',
      bio: 'Coastal road trips, slow travel documentaries, and golden-hour aerial sequences.',
      created_at: '2026-11-15 17:05:00',
    },
  ];

  const videos = [
    {
      id: 'vid_tokyo_rain',
      slug: 'rain-in-yanaka-tokyo-blue-hour',
      user_id: 'usr_kenji',
      title: 'Rain in Yanaka: Tokyo Side Streets at Blue Hour',
      description:
        'A quiet handheld study filmed just after an evening downpour in Yanaka, Tokyo. Shot on a 35mm prime lens with natural lantern light reflecting off the wet asphalt.\n\nNo voiceover, just street atmosphere and evening rhythm.',
      category: 'Film & Travel',
      video_url: '/api/media/videos/seed_tokyo_night.mp4',
      video_storage_key: 'seed_tokyo_night.mp4',
      thumbnail_url: '/src/assets/images/thumb_tokyo_night_1796618386616.jpg',
      duration_seconds: 12,
      file_size_bytes: 0,
      views_count: 14820,
      likes_count: 1240,
      comments_count: 2,
      created_at: '2026-12-06 18:10:00',
    },
    {
      id: 'vid_alpine_dawn',
      slug: 'dolomites-ridge-above-the-clouds',
      user_id: 'usr_mateo',
      title: 'Walking the Dolomites Ridge Above the Cloud Line',
      description:
        'Started from the trailhead at 4:15 AM to catch the temperature inversion settling into the valley below. At 2,650 meters the ridge opens up into a sea of gold.',
      category: 'Outdoors',
      video_url: '/api/media/videos/seed_alpine_ridge.mp4',
      video_storage_key: 'seed_alpine_ridge.mp4',
      thumbnail_url: '/src/assets/images/thumb_alpine_ridge_1796618388938.jpg',
      duration_seconds: 12,
      file_size_bytes: 0,
      views_count: 28410,
      likes_count: 2690,
      comments_count: 2,
      created_at: '2026-12-05 14:40:00',
    },
    {
      id: 'vid_espresso_dial',
      slug: 'dialing-in-washed-ethiopian-espresso',
      user_id: 'usr_clara',
      title: 'Dialing In a Washed Ethiopian Espresso at 9 Bars',
      description:
        'Breaking down dose, distribution, and extraction timing for a bright light-roast espresso. 18.5g in, 42g out in 29 seconds with silky tiger-stripe crema.',
      category: 'Food & Craft',
      video_url: '/api/media/videos/seed_espresso_craft.mp4',
      video_storage_key: 'seed_espresso_craft.mp4',
      thumbnail_url: '/src/assets/images/thumb_espresso_craft_1796618387917.jpg',
      duration_seconds: 12,
      file_size_bytes: 0,
      views_count: 9340,
      likes_count: 812,
      comments_count: 1,
      created_at: '2026-12-04 09:25:00',
    },
    {
      id: 'vid_synth_patch',
      slug: 'afternoon-patch-semi-modular-synth-session',
      user_id: 'usr_nina',
      title: 'Afternoon Patch: Warm Analog Chords & Tape Drift',
      description:
        'Building a three-voice harmonic sequence from scratch on a semi-modular analog synth using slow LFO modulation on the filter cutoff and subtle pitch drift.',
      category: 'Music',
      video_url: '/api/media/videos/seed_synth_studio.mp4',
      video_storage_key: 'seed_synth_studio.mp4',
      thumbnail_url: '/src/assets/images/thumb_synth_studio_1796618390996.jpg',
      duration_seconds: 12,
      file_size_bytes: 0,
      views_count: 11250,
      likes_count: 980,
      comments_count: 1,
      created_at: '2026-12-03 16:50:00',
    },
    {
      id: 'vid_ceramic_vessel',
      slug: 'throwing-a-tall-terracotta-vase-on-the-wheel',
      user_id: 'usr_tomas',
      title: 'Throwing a Tall Terracotta Vessel in One Pull',
      description:
        'Two kilograms of speckled stoneware clay centered and raised under north-facing window light. Focused on even wall thickness and keeping the collar narrow.',
      category: 'Food & Craft',
      video_url: '/api/media/videos/seed_ceramic_wheel.mp4',
      video_storage_key: 'seed_ceramic_wheel.mp4',
      thumbnail_url: '/src/assets/images/thumb_ceramic_wheel_1796618390505.jpg',
      duration_seconds: 12,
      file_size_bytes: 0,
      views_count: 7890,
      likes_count: 645,
      comments_count: 1,
      created_at: '2026-12-02 12:15:00',
    },
    {
      id: 'vid_pacific_coast',
      slug: 'golden-hour-drive-pacific-coast-cliffs',
      user_id: 'usr_elena',
      title: 'Golden Hour Along the Pacific Coast Cliffs',
      description:
        'Three hundred kilometers of winding highway, salt mist, and low autumn sun sweeping across the ocean bluffs. Captured over a single quiet Sunday drive.',
      category: 'Film & Travel',
      video_url: '/api/media/videos/seed_coastal_drive.mp4',
      video_storage_key: 'seed_coastal_drive.mp4',
      thumbnail_url: '/src/assets/images/thumb_coastal_drive_1796618391284.jpg',
      duration_seconds: 12,
      file_size_bytes: 0,
      views_count: 19670,
      likes_count: 1580,
      comments_count: 1,
      created_at: '2026-12-01 19:00:00',
    },
  ];

  const comments = [
    {
      id: 'cmt_1',
      video_id: 'vid_tokyo_rain',
      user_id: 'usr_elena',
      body: 'The reflections of the warm lanterns against the cool blue sky are balanced so naturally.',
      created_at: '2026-12-06 18:45:00',
    },
    {
      id: 'cmt_2',
      video_id: 'vid_tokyo_rain',
      user_id: 'usr_nina',
      body: 'Makes me want to pack a single 35mm lens and walk around after the next rainstorm.',
      created_at: '2026-12-06 19:12:00',
    },
    {
      id: 'cmt_3',
      video_id: 'vid_alpine_dawn',
      user_id: 'usr_kenji',
      body: 'That 4 AM alarm definitely paid off. Unreal cloud inversion.',
      created_at: '2026-12-05 16:00:00',
    },
    {
      id: 'cmt_4',
      video_id: 'vid_alpine_dawn',
      user_id: 'usr_clara',
      body: 'How cold was it on the ridge before the sun cleared the peaks?',
      created_at: '2026-12-05 17:20:00',
    },
    {
      id: 'cmt_5',
      video_id: 'vid_espresso_dial',
      user_id: 'usr_tomas',
      body: 'Love that speckled stoneware cup too — pairs beautifully with the golden crema.',
      created_at: '2026-12-04 11:05:00',
    },
    {
      id: 'cmt_6',
      video_id: 'vid_synth_patch',
      user_id: 'usr_mateo',
      body: 'The afternoon light coming through the wooden blinds matches the warmth of this patch.',
      created_at: '2026-12-03 18:10:00',
    },
    {
      id: 'cmt_7',
      video_id: 'vid_ceramic_vessel',
      user_id: 'usr_clara',
      body: 'So calming to watch someone with steady hands raise a cylinder that cleanly.',
      created_at: '2026-12-02 15:30:00',
    },
    {
      id: 'cmt_8',
      video_id: 'vid_pacific_coast',
      user_id: 'usr_kenji',
      body: 'Best coastal drive in the world when the fog lifts right before sunset.',
      created_at: '2026-12-01 20:15:00',
    },
  ];

  const tx = db.transaction(() => {
    for (const c of creators) insertUser.run(c);
    for (const v of videos) insertVideo.run(v);
    for (const m of comments) insertComment.run(m);
    db.prepare(
      "INSERT OR REPLACE INTO platform_settings (key, value) VALUES ('starter_seeded_v1', '1')"
    ).run();
  });

  tx();
}
