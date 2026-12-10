import crypto from 'node:crypto';
import fs from 'node:fs';
import type { Server as HttpServer } from 'node:http';
import { WebSocket, WebSocketServer } from 'ws';
import { verifySessionToken, type AuthUser } from './auth.ts';
import { db } from './db.ts';
import { resolveConfinedPath, VIDEOS_DIR } from './storage.ts';

interface LiveRoom {
  streamId: string;
  broadcaster: WebSocket | null;
  viewers: Set<WebSocket>;
  initSegment: Buffer | null;
  recentChunks: Buffer[];
  mimeType: string;
  recordStream: fs.WriteStream | null;
  recordFilename: string | null;
  recordedBytes: number;
  startedAtMs: number;
  disconnectTimer: NodeJS.Timeout | null;
}

interface ClientMeta {
  streamId: string | null;
  role: 'broadcaster' | 'viewer' | null;
  user: AuthUser | null;
}

const rooms = new Map<string, LiveRoom>();
const clientMeta = new WeakMap<WebSocket, ClientMeta>();

const MAX_RECENT_CHUNKS = 8;
const MAX_CHUNK_BYTES = 4 * 1024 * 1024;
const MAX_VIEWER_BUFFER = 6 * 1024 * 1024;

function getOrCreateRoom(streamId: string, mimeType = 'video/webm'): LiveRoom {
  let room = rooms.get(streamId);
  if (!room) {
    room = {
      streamId,
      broadcaster: null,
      viewers: new Set(),
      initSegment: null,
      recentChunks: [],
      mimeType,
      recordStream: null,
      recordFilename: null,
      recordedBytes: 0,
      startedAtMs: Date.now(),
      disconnectTimer: null,
    };
    rooms.set(streamId, room);
  }
  return room;
}

function sendJson(ws: WebSocket, payload: Record<string, unknown>): void {
  if (ws.readyState === WebSocket.OPEN) {
    ws.send(JSON.stringify(payload));
  }
}

function broadcastJson(room: LiveRoom, payload: Record<string, unknown>): void {
  const raw = JSON.stringify(payload);
  if (room.broadcaster && room.broadcaster.readyState === WebSocket.OPEN) {
    room.broadcaster.send(raw);
  }
  for (const viewer of room.viewers) {
    if (viewer.readyState === WebSocket.OPEN) {
      viewer.send(raw);
    }
  }
}

function syncViewerCount(room: LiveRoom): void {
  const count = room.viewers.size;
  db.prepare(
    `UPDATE live_streams
     SET viewer_count = ?, peak_viewers = MAX(peak_viewers, ?)
     WHERE id = ? AND status = 'live'`
  ).run(count, count, room.streamId);
  broadcastJson(room, { type: 'viewer_count', viewerCount: count });
}

function getChatHistory(streamId: string) {
  const rows = db
    .prepare(
      `SELECT m.id, m.stream_id, m.body, m.created_at,
              u.id as user_id, u.username, u.display_name, u.avatar_url, u.is_verified
       FROM live_chat_messages m
       JOIN users u ON u.id = m.user_id
       WHERE m.stream_id = ? AND u.status = 'active'
       ORDER BY m.created_at DESC
       LIMIT 60`
    )
    .all(streamId) as Record<string, unknown>[];

  return rows.reverse().map((r) => ({
    id: String(r.id),
    streamId: String(r.stream_id),
    body: String(r.body),
    createdAt: String(r.created_at),
    author: {
      id: String(r.user_id),
      username: String(r.username),
      displayName: String(r.display_name),
      avatarUrl: (r.avatar_url as string | null) ?? null,
      isVerified: Boolean(r.is_verified),
    },
  }));
}

export function endLiveStream(streamId: string, forceRemove = false): {
  recordedVideoSlug: string | null;
} {
  const stream = db
    .prepare(
      `SELECT id, slug, user_id, title, description, category, thumbnail_url, thumbnail_storage_key,
              mime_type, status, save_recording, recorded_video_id, started_at
       FROM live_streams WHERE id = ?`
    )
    .get(streamId) as Record<string, unknown> | undefined;

  const room = rooms.get(streamId);
  if (room?.disconnectTimer) {
    clearTimeout(room.disconnectTimer);
    room.disconnectTimer = null;
  }

  let recordedVideoId: string | null = (stream?.recorded_video_id as string | null) ?? null;
  let recordedVideoSlug: string | null = null;

  if (room?.recordStream) {
    try {
      room.recordStream.end();
    } catch {
      // ignore close error
    }
    room.recordStream = null;
  }

  if (
    stream &&
    !forceRemove &&
    !recordedVideoId &&
    Number(stream.save_recording) === 1 &&
    room?.recordFilename &&
    room.recordedBytes > 2048
  ) {
    const filePath = resolveConfinedPath(VIDEOS_DIR, room.recordFilename);
    if (filePath && fs.existsSync(filePath)) {
      const stat = fs.statSync(filePath);
      const vidId = `vid_${crypto.randomUUID()}`;
      const slugBase = String(stream.title || 'live-replay')
        .toLowerCase()
        .replace(/[^a-z0-9]+/g, '-')
        .replace(/^-+|-+$/g, '')
        .slice(0, 44);
      const vidSlug = `${slugBase || 'live'}-replay-${crypto.randomBytes(3).toString('hex')}`;
      const durationSec = Math.max(1, Math.round((Date.now() - room.startedAtMs) / 1000));

      db.prepare(
        `INSERT INTO videos (
          id, slug, user_id, title, description, category,
          video_url, video_storage_key, thumbnail_url, thumbnail_storage_key,
          duration_seconds, file_size_bytes, mime_type, status
        ) VALUES (?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, 'published')`
      ).run(
        vidId,
        vidSlug,
        stream.user_id,
        `${String(stream.title)} (Live Replay)`,
        String(stream.description || ''),
        String(stream.category || 'General'),
        `/api/media/videos/${room.recordFilename}`,
        room.recordFilename,
        String(stream.thumbnail_url || ''),
        (stream.thumbnail_storage_key as string | null) ?? null,
        durationSec,
        stat.size,
        String(stream.mime_type || 'video/webm')
      );

      recordedVideoId = vidId;
      recordedVideoSlug = vidSlug;
    }
  } else if (forceRemove && room?.recordFilename) {
    const filePath = resolveConfinedPath(VIDEOS_DIR, room.recordFilename);
    if (filePath && fs.existsSync(filePath)) {
      try {
        fs.unlinkSync(filePath);
      } catch {
        // ignore cleanup error
      }
    }
  }

  const nextStatus = forceRemove ? 'removed' : 'ended';
  if (stream) {
    db.prepare(
      `UPDATE live_streams
       SET status = ?, viewer_count = 0, ended_at = COALESCE(ended_at, datetime('now')),
           recorded_video_id = COALESCE(?, recorded_video_id)
       WHERE id = ?`
    ).run(nextStatus, recordedVideoId, streamId);
  }

  if (room) {
    broadcastJson(room, {
      type: 'stream:ended',
      status: nextStatus,
      recordedVideoSlug,
    });
    if (room.broadcaster && room.broadcaster.readyState === WebSocket.OPEN) {
      room.broadcaster.close(1000, 'Stream ended');
    }
    for (const v of room.viewers) {
      if (v.readyState === WebSocket.OPEN) {
        v.close(1000, 'Stream ended');
      }
    }
    rooms.delete(streamId);
  }

  return { recordedVideoSlug };
}

function sanitizeLiveMime(raw: unknown): string {
  if (typeof raw !== 'string') return 'video/webm';
  const trimmed = raw.trim().slice(0, 80);
  if (trimmed.startsWith('video/webm') || trimmed.startsWith('video/mp4')) {
    return trimmed;
  }
  return 'video/webm';
}

export function setupLiveWebSocket(server: HttpServer): void {
  const wss = new WebSocketServer({ noServer: true, maxPayload: MAX_CHUNK_BYTES + 4096 });

  server.on('upgrade', (request, socket, head) => {
    const url = new URL(request.url ?? '/', 'http://127.0.0.1');
    if (url.pathname !== '/ws/live') {
      return;
    }
    wss.handleUpgrade(request, socket, head, (ws) => {
      wss.emit('connection', ws);
    });
  });

  wss.on('connection', (ws) => {
    clientMeta.set(ws, { streamId: null, role: null, user: null });

    ws.on('message', (data, isBinary) => {
      const meta = clientMeta.get(ws);
      if (!meta) return;

      if (isBinary) {
        if (meta.role !== 'broadcaster' || !meta.streamId) return;
        const buf = Buffer.isBuffer(data) ? data : Buffer.from(data as ArrayBuffer);
        if (buf.length === 0 || buf.length > MAX_CHUNK_BYTES) return;

        const room = rooms.get(meta.streamId);
        if (!room || room.broadcaster !== ws) return;

        if (!room.initSegment) {
          room.initSegment = Buffer.from(buf);
        } else {
          room.recentChunks.push(Buffer.from(buf));
          if (room.recentChunks.length > MAX_RECENT_CHUNKS) {
            room.recentChunks.shift();
          }
        }

        if (room.recordStream) {
          room.recordStream.write(buf);
          room.recordedBytes += buf.length;
        }

        for (const viewer of room.viewers) {
          if (viewer.readyState === WebSocket.OPEN && viewer.bufferedAmount < MAX_VIEWER_BUFFER) {
            viewer.send(buf, { binary: true });
          }
        }
        return;
      }

      let msg: Record<string, unknown>;
      try {
        msg = JSON.parse(data.toString('utf8')) as Record<string, unknown>;
      } catch {
        return;
      }

      if (msg.type === 'join') {
        const streamKey = typeof msg.streamId === 'string' ? msg.streamId.trim() : '';
        const role = msg.role === 'broadcaster' ? 'broadcaster' : 'viewer';
        const token = typeof msg.token === 'string' ? msg.token : null;

        if (!streamKey) {
          sendJson(ws, { type: 'error', error: 'Missing stream identifier.' });
          return;
        }

        const stream = db
          .prepare('SELECT id, user_id, status, mime_type, save_recording FROM live_streams WHERE id = ? OR slug = ?')
          .get(streamKey, streamKey) as
          | {
              id: string;
              user_id: string;
              status: string;
              mime_type: string;
              save_recording: number;
            }
          | undefined;

        if (!stream || stream.status === 'removed') {
          sendJson(ws, { type: 'error', error: 'Live stream not found.' });
          ws.close(1008, 'Not found');
          return;
        }

        const verified = verifySessionToken(token);
        meta.user = verified?.user ?? null;
        meta.streamId = stream.id;
        meta.role = role;

        if (role === 'broadcaster') {
          if (!meta.user || meta.user.id !== stream.user_id) {
            sendJson(ws, { type: 'error', error: 'Unauthorized broadcaster.' });
            ws.close(1008, 'Unauthorized');
            return;
          }
          if (stream.status !== 'live') {
            sendJson(ws, { type: 'error', error: 'This live stream has already ended.' });
            ws.close(1008, 'Ended');
            return;
          }

          const mimeType = sanitizeLiveMime(msg.mimeType ?? stream.mime_type);
          const room = getOrCreateRoom(stream.id, mimeType);
          if (room.disconnectTimer) {
            clearTimeout(room.disconnectTimer);
            room.disconnectTimer = null;
          }
          if (room.broadcaster && room.broadcaster !== ws) {
            room.broadcaster.close(1000, 'Replaced by new broadcast connection');
          }
          room.broadcaster = ws;
          room.mimeType = mimeType;
          db.prepare('UPDATE live_streams SET mime_type = ? WHERE id = ?').run(mimeType, stream.id);

          if (stream.save_recording === 1 && !room.recordStream) {
            const ext = mimeType.includes('mp4') ? '.mp4' : '.webm';
            const recName = `live_${stream.id}_${crypto.randomBytes(3).toString('hex')}${ext}`;
            const recPath = resolveConfinedPath(VIDEOS_DIR, recName);
            if (recPath) {
              room.recordFilename = recName;
              room.recordStream = fs.createWriteStream(recPath);
            }
          }

          sendJson(ws, {
            type: 'joined',
            role: 'broadcaster',
            streamId: stream.id,
            viewerCount: room.viewers.size,
            chatHistory: getChatHistory(stream.id),
          });
          return;
        }

        // Viewer join
        if (stream.status !== 'live') {
          sendJson(ws, {
            type: 'joined',
            role: 'viewer',
            streamId: stream.id,
            status: stream.status,
            mimeType: stream.mime_type,
            viewerCount: 0,
            chatHistory: getChatHistory(stream.id),
          });
          return;
        }

        const room = getOrCreateRoom(stream.id, stream.mime_type);
        room.viewers.add(ws);
        sendJson(ws, {
          type: 'joined',
          role: 'viewer',
          streamId: stream.id,
          status: 'live',
          mimeType: room.mimeType,
          viewerCount: room.viewers.size,
          chatHistory: getChatHistory(stream.id),
        });
        syncViewerCount(room);

        if (room.initSegment) {
          ws.send(room.initSegment, { binary: true });
          for (const chunk of room.recentChunks) {
            if (ws.readyState === WebSocket.OPEN) {
              ws.send(chunk, { binary: true });
            }
          }
        }
        return;
      }

      if (msg.type === 'auth') {
        const verified = verifySessionToken(typeof msg.token === 'string' ? msg.token : null);
        meta.user = verified?.user ?? null;
        return;
      }

      if (msg.type === 'chat') {
        if (!meta.streamId) return;
        if (!meta.user) {
          sendJson(ws, { type: 'error', error: 'Sign in to send live chat messages.' });
          return;
        }
        const body = typeof msg.body === 'string' ? msg.body.trim() : '';
        if (!body || body.length > 400) return;

        const room = rooms.get(meta.streamId);
        if (!room) return;

        const id = `lchat_${crypto.randomUUID()}`;
        db.prepare(
          'INSERT INTO live_chat_messages (id, stream_id, user_id, body) VALUES (?, ?, ?, ?)'
        ).run(id, meta.streamId, meta.user.id, body);

        const created = db
          .prepare('SELECT created_at FROM live_chat_messages WHERE id = ?')
          .get(id) as { created_at: string };

        broadcastJson(room, {
          type: 'chat:message',
          message: {
            id,
            streamId: meta.streamId,
            body,
            createdAt: created.created_at,
            author: {
              id: meta.user.id,
              username: meta.user.username,
              displayName: meta.user.display_name,
              avatarUrl: meta.user.avatar_url,
              isVerified: Boolean(meta.user.is_verified),
            },
          },
        });
        return;
      }

      if (msg.type === 'end_stream') {
        if (meta.role === 'broadcaster' && meta.streamId) {
          endLiveStream(meta.streamId, false);
        }
      }
    });

    ws.on('close', () => {
      const meta = clientMeta.get(ws);
      if (!meta || !meta.streamId) return;
      const room = rooms.get(meta.streamId);
      if (!room) return;

      if (meta.role === 'viewer') {
        room.viewers.delete(ws);
        syncViewerCount(room);
      } else if (meta.role === 'broadcaster' && room.broadcaster === ws) {
        room.broadcaster = null;
        // Give broadcaster 15s grace period to reconnect before auto-ending
        room.disconnectTimer = setTimeout(() => {
          const currentRoom = rooms.get(meta.streamId!);
          if (currentRoom && !currentRoom.broadcaster) {
            endLiveStream(meta.streamId!, false);
          }
        }, 15_000);
      }
    });
  });
}
