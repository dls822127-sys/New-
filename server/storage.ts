import fs from 'node:fs';
import path from 'node:path';
import type { Request, Response } from 'express';

/**
 * Storage abstraction designed to swap from local disk to cloud object storage
 * (GCS, S3, Cloudflare R2) in future scaling iterations without changing route logic.
 */
export const MEDIA_ROOT = path.resolve(process.cwd(), 'data', 'media');
export const VIDEOS_DIR = path.resolve(MEDIA_ROOT, 'videos');
export const IMAGES_DIR = path.resolve(MEDIA_ROOT, 'images');
export const TMP_DIR = path.resolve(MEDIA_ROOT, 'tmp');

fs.mkdirSync(VIDEOS_DIR, { recursive: true });
fs.mkdirSync(IMAGES_DIR, { recursive: true });
fs.mkdirSync(TMP_DIR, { recursive: true });

const SAFE_FILENAME_RE = /^[a-zA-Z0-9._-]+$/;

const VIDEO_MIME_BY_EXT: Record<string, string> = {
  '.mp4': 'video/mp4',
  '.webm': 'video/webm',
  '.mov': 'video/quicktime',
  '.ogg': 'video/ogg',
  '.ogv': 'video/ogg',
  '.mkv': 'video/x-matroska',
};

const IMAGE_MIME_BY_EXT: Record<string, string> = {
  '.jpg': 'image/jpeg',
  '.jpeg': 'image/jpeg',
  '.png': 'image/png',
  '.webp': 'image/webp',
};

export function resolveConfinedPath(baseDir: string, filename: string): string | null {
  if (!filename || !SAFE_FILENAME_RE.test(filename) || filename.includes('..')) {
    return null;
  }
  const resolved = path.resolve(baseDir, filename);
  if (!resolved.startsWith(baseDir + path.sep)) {
    return null;
  }
  return resolved;
}

export function deleteStoredFile(kind: 'video' | 'image' | 'tmp', storageKey: string | null | undefined): void {
  if (!storageKey || storageKey.startsWith('seed_')) return;
  const baseDir = kind === 'video' ? VIDEOS_DIR : kind === 'image' ? IMAGES_DIR : TMP_DIR;
  const filePath = resolveConfinedPath(baseDir, storageKey);
  if (!filePath) return;
  try {
    if (fs.existsSync(filePath)) {
      fs.unlinkSync(filePath);
    }
  } catch {
    // Non-fatal cleanup error
  }
}

export function moveTempToVideos(tempKey: string, finalKey: string): string | null {
  const src = resolveConfinedPath(TMP_DIR, tempKey);
  const dst = resolveConfinedPath(VIDEOS_DIR, finalKey);
  if (!src || !dst || !fs.existsSync(src)) return null;
  try {
    fs.renameSync(src, dst);
  } catch {
    fs.copyFileSync(src, dst);
    fs.unlinkSync(src);
  }
  return dst;
}

export function streamVideoWithRange(req: Request, res: Response, filename: string): void {
  const filePath = resolveConfinedPath(VIDEOS_DIR, filename);
  if (!filePath || !fs.existsSync(filePath)) {
    res.status(404).json({ error: 'Video file not found.' });
    return;
  }

  const ext = path.extname(filePath).toLowerCase();
  const contentType = VIDEO_MIME_BY_EXT[ext] ?? 'application/octet-stream';
  const stat = fs.statSync(filePath);
  const fileSize = stat.size;
  const range = req.headers.range;

  res.setHeader('X-Content-Type-Options', 'nosniff');
  res.setHeader('Accept-Ranges', 'bytes');
  res.setHeader('Cache-Control', 'public, max-age=86400');

  if (range) {
    const match = /^bytes=(\d*)-(\d*)$/.exec(range.trim());
    if (!match) {
      res.status(416).setHeader('Content-Range', `bytes */${fileSize}`).end();
      return;
    }

    const start = match[1] ? Number.parseInt(match[1], 10) : 0;
    const end = match[2] ? Math.min(Number.parseInt(match[2], 10), fileSize - 1) : fileSize - 1;

    if (Number.isNaN(start) || Number.isNaN(end) || start > end || start >= fileSize) {
      res.status(416).setHeader('Content-Range', `bytes */${fileSize}`).end();
      return;
    }

    const chunkSize = end - start + 1;
    res.writeHead(206, {
      'Content-Range': `bytes ${start}-${end}/${fileSize}`,
      'Content-Length': chunkSize,
      'Content-Type': contentType,
    });
    fs.createReadStream(filePath, { start, end }).pipe(res);
  } else {
    res.writeHead(200, {
      'Content-Length': fileSize,
      'Content-Type': contentType,
    });
    fs.createReadStream(filePath).pipe(res);
  }
}

export function serveStoredImage(res: Response, filename: string): void {
  const filePath = resolveConfinedPath(IMAGES_DIR, filename);
  if (!filePath || !fs.existsSync(filePath)) {
    res.status(404).json({ error: 'Image not found.' });
    return;
  }
  const ext = path.extname(filePath).toLowerCase();
  const contentType = IMAGE_MIME_BY_EXT[ext];
  if (!contentType) {
    res.status(415).json({ error: 'Unsupported image type.' });
    return;
  }
  res.setHeader('X-Content-Type-Options', 'nosniff');
  res.setHeader('Content-Type', contentType);
  res.setHeader('Cache-Control', 'public, max-age=86400');
  fs.createReadStream(filePath).pipe(res);
}
