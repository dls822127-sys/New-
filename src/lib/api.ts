// In-memory session token store (never persisted to localStorage or sessionStorage)
let authToken: string | null = null;

export function setAuthToken(token: string | null): void {
  authToken = token;
}

export function getAuthToken(): string | null {
  return authToken;
}

export class ApiError extends Error {
  status: number;
  constructor(message: string, status: number) {
    super(message);
    this.name = 'ApiError';
    this.status = status;
  }
}

export async function apiRequest<T>(
  path: string,
  options: RequestInit = {}
): Promise<T> {
  const headers = new Headers(options.headers);
  if (authToken) {
    headers.set('Authorization', `Bearer ${authToken}`);
  }
  if (options.body && !(options.body instanceof FormData) && !headers.has('Content-Type')) {
    headers.set('Content-Type', 'application/json');
  }

  const res = await fetch(path, {
    ...options,
    headers,
  });

  const isJson = res.headers.get('content-type')?.includes('application/json');
  const data = isJson ? await res.json() : null;

  if (!res.ok) {
    const message =
      (data && typeof data.error === 'string' && data.error) ||
      `Request failed (${res.status})`;
    throw new ApiError(message, res.status);
  }

  return data as T;
}

export function uploadWithProgress<T>(
  path: string,
  formData: FormData,
  onProgress: (percent: number) => void
): Promise<T> {
  return new Promise((resolve, reject) => {
    const xhr = new XMLHttpRequest();
    xhr.open('POST', path, true);
    if (authToken) {
      xhr.setRequestHeader('Authorization', `Bearer ${authToken}`);
    }

    xhr.upload.addEventListener('progress', (event) => {
      if (event.lengthComputable && event.total > 0) {
        onProgress(Math.min(99, Math.round((event.loaded / event.total) * 100)));
      }
    });

    xhr.addEventListener('load', () => {
      let parsed: Record<string, unknown> | null = null;
      try {
        parsed = JSON.parse(xhr.responseText);
      } catch {
        parsed = null;
      }

      if (xhr.status >= 200 && xhr.status < 300) {
        onProgress(100);
        resolve(parsed as T);
      } else {
        const message =
          (parsed && typeof parsed.error === 'string' && parsed.error) ||
          `Upload failed (${xhr.status})`;
        reject(new ApiError(message, xhr.status));
      }
    });

    xhr.addEventListener('error', () => {
      reject(new ApiError('Network error during upload.', 0));
    });

    xhr.send(formData);
  });
}

export interface ChunkedUploadProgress {
  percent: number;
  uploadedBytes: number;
  totalBytes: number;
  bytesPerSecond: number;
  currentChunk: number;
  totalChunks: number;
  phase: 'uploading' | 'finalizing';
}

export interface ChunkedUploadOptions {
  file: File;
  thumbnail: File | null;
  title: string;
  description: string;
  category: string;
  durationSeconds: number;
  chunkSizeBytes?: number;
  signal?: AbortSignal;
  waitIfPaused?: () => Promise<void>;
  onProgress: (info: ChunkedUploadProgress) => void;
}

export async function uploadLargeVideoInChunks<T>(
  opts: ChunkedUploadOptions
): Promise<T> {
  const chunkSizeBytes = opts.chunkSizeBytes ?? 4 * 1024 * 1024; // 4 MB slices
  const totalBytes = opts.file.size;
  const totalChunks = Math.max(1, Math.ceil(totalBytes / chunkSizeBytes));

  const init = await apiRequest<{
    uploadId: string;
    chunkSizeBytes: number;
    totalChunks: number;
  }>('/api/uploads/init', {
    method: 'POST',
    signal: opts.signal,
    body: JSON.stringify({
      filename: opts.file.name,
      mimeType: opts.file.type || 'video/mp4',
      fileSizeBytes: totalBytes,
      chunkSizeBytes,
      totalChunks,
      title: opts.title,
      description: opts.description,
      category: opts.category,
      durationSeconds: Math.max(0, Math.round(opts.durationSeconds)),
    }),
  });

  const startedAt = Date.now();
  let uploadedBytes = 0;

  const abortCleanup = () => {
    void apiRequest(`/api/uploads/${encodeURIComponent(init.uploadId)}`, {
      method: 'DELETE',
    }).catch(() => {});
  };

  try {
    for (let index = 0; index < totalChunks; index += 1) {
      if (opts.signal?.aborted) {
        throw new ApiError('Upload cancelled.', 499);
      }
      if (opts.waitIfPaused) {
        await opts.waitIfPaused();
        if (opts.signal?.aborted) {
          throw new ApiError('Upload cancelled.', 499);
        }
      }

      const start = index * chunkSizeBytes;
      const end = Math.min(totalBytes, start + chunkSizeBytes);
      const slice = opts.file.slice(start, end);

      let attempt = 0;
      while (true) {
        try {
          const headers = new Headers({
            'Content-Type': 'application/octet-stream',
          });
          if (authToken) {
            headers.set('Authorization', `Bearer ${authToken}`);
          }

          const res = await fetch(
            `/api/uploads/${encodeURIComponent(init.uploadId)}/chunk/${index}`,
            {
              method: 'PUT',
              headers,
              body: slice,
              signal: opts.signal,
            }
          );

          if (!res.ok) {
            const data = await res.json().catch(() => null);
            const msg =
              (data && typeof data.error === 'string' && data.error) ||
              `Chunk ${index + 1} failed (${res.status})`;
            if (res.status >= 500 && attempt < 2) {
              attempt += 1;
              await new Promise((r) => setTimeout(r, 700 * attempt));
              continue;
            }
            throw new ApiError(msg, res.status);
          }
          break;
        } catch (err) {
          if (opts.signal?.aborted) {
            throw new ApiError('Upload cancelled.', 499);
          }
          if (err instanceof ApiError && err.status >= 400 && err.status < 500) {
            throw err;
          }
          if (attempt < 3) {
            attempt += 1;
            await new Promise((r) => setTimeout(r, 800 * attempt));
            continue;
          }
          throw err;
        }
      }

      uploadedBytes = end;
      const elapsedSec = Math.max(0.25, (Date.now() - startedAt) / 1000);
      opts.onProgress({
        percent: Math.min(98, Math.round((uploadedBytes / totalBytes) * 98)),
        uploadedBytes,
        totalBytes,
        bytesPerSecond: Math.round(uploadedBytes / elapsedSec),
        currentChunk: index + 1,
        totalChunks,
        phase: 'uploading',
      });
    }

    opts.onProgress({
      percent: 99,
      uploadedBytes: totalBytes,
      totalBytes,
      bytesPerSecond: 0,
      currentChunk: totalChunks,
      totalChunks,
      phase: 'finalizing',
    });

    const meta = new FormData();
    if (opts.thumbnail) {
      meta.append('thumbnail', opts.thumbnail);
    }
    meta.append('title', opts.title);
    meta.append('description', opts.description);
    meta.append('category', opts.category);
    meta.append('durationSeconds', String(Math.max(0, Math.round(opts.durationSeconds))));

    const result = await apiRequest<T>(
      `/api/uploads/${encodeURIComponent(init.uploadId)}/complete`,
      {
        method: 'POST',
        body: meta,
        signal: opts.signal,
      }
    );

    opts.onProgress({
      percent: 100,
      uploadedBytes: totalBytes,
      totalBytes,
      bytesPerSecond: 0,
      currentChunk: totalChunks,
      totalChunks,
      phase: 'finalizing',
    });

    return result;
  } catch (err) {
    abortCleanup();
    throw err;
  }
}
