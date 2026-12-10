import {
  useEffect,
  useRef,
  useState,
  type ChangeEvent,
  type DragEvent,
  type FormEvent,
} from 'react';
import { Camera, Film, ImagePlus, Pause, Play, Radio, Upload, X } from 'lucide-react';
import { useAuth } from '../context/AuthContext.tsx';
import { useLanguage } from '../context/LanguageContext.tsx';
import { useRouter } from '../context/RouterContext.tsx';
import { useToast } from '../context/ToastContext.tsx';
import {
  ApiError,
  uploadLargeVideoInChunks,
  type ChunkedUploadProgress,
} from '../lib/api.ts';
import { formatDuration, formatFileSize } from '../lib/format.ts';
import { VIDEO_CATEGORIES, type VideoItem } from '../types.ts';

const MAX_VIDEO_BYTES = 20 * 1024 * 1024 * 1024; // 20 GB (supports 1h–24h+ videos)
const MAX_THUMB_BYTES = 5 * 1024 * 1024;
const ALLOWED_EXTS = ['.mp4', '.m4v', '.webm', '.mov', '.ogg', '.ogv', '.mkv'];

function isAcceptedVideoFile(file: File): boolean {
  if (file.type.startsWith('video/')) return true;
  const lower = file.name.toLowerCase();
  return ALLOWED_EXTS.some((ext) => lower.endsWith(ext));
}

export function UploadPage() {
  const { user, refreshUser } = useAuth();
  const { t } = useLanguage();
  const { navigate } = useRouter();
  const { showToast } = useToast();

  const videoInputRef = useRef<HTMLInputElement | null>(null);
  const thumbInputRef = useRef<HTMLInputElement | null>(null);
  const previewVideoRef = useRef<HTMLVideoElement | null>(null);

  const abortControllerRef = useRef<AbortController | null>(null);
  const pausedRef = useRef(false);
  const resumeResolversRef = useRef<Array<() => void>>([]);

  const [videoFile, setVideoFile] = useState<File | null>(null);
  const [videoPreviewUrl, setVideoPreviewUrl] = useState<string | null>(null);
  const [durationSeconds, setDurationSeconds] = useState(0);

  const [thumbFile, setThumbFile] = useState<File | null>(null);
  const [thumbPreviewUrl, setThumbPreviewUrl] = useState<string | null>(null);

  const [title, setTitle] = useState('');
  const [description, setDescription] = useState('');
  const [category, setCategory] = useState('General');
  const [dragging, setDragging] = useState(false);

  const [uploading, setUploading] = useState(false);
  const [paused, setPaused] = useState(false);
  const [progressInfo, setProgressInfo] = useState<ChunkedUploadProgress | null>(null);
  const [error, setError] = useState<string | null>(null);

  useEffect(() => {
    return () => {
      if (videoPreviewUrl) URL.revokeObjectURL(videoPreviewUrl);
      if (thumbPreviewUrl) URL.revokeObjectURL(thumbPreviewUrl);
    };
  }, [videoPreviewUrl, thumbPreviewUrl]);

  useEffect(() => {
    return () => {
      abortControllerRef.current?.abort();
      pausedRef.current = false;
      const resolvers = resumeResolversRef.current.splice(0);
      resolvers.forEach((r) => r());
    };
  }, []);

  const waitIfPaused = async () => {
    while (pausedRef.current && !abortControllerRef.current?.signal.aborted) {
      await new Promise<void>((resolve) => {
        resumeResolversRef.current.push(resolve);
      });
    }
  };

  const togglePause = () => {
    if (!uploading) return;
    if (pausedRef.current) {
      pausedRef.current = false;
      setPaused(false);
      const resolvers = resumeResolversRef.current.splice(0);
      resolvers.forEach((r) => r());
    } else {
      pausedRef.current = true;
      setPaused(true);
    }
  };

  const cancelActiveUpload = () => {
    pausedRef.current = false;
    setPaused(false);
    const resolvers = resumeResolversRef.current.splice(0);
    resolvers.forEach((r) => r());
    abortControllerRef.current?.abort();
  };

  const captureCurrentFrame = () => {
    const vid = previewVideoRef.current;
    if (!vid || vid.videoWidth === 0 || vid.videoHeight === 0) return;

    const canvas = document.createElement('canvas');
    const targetW = Math.min(1280, vid.videoWidth);
    const targetH = Math.round((targetW / vid.videoWidth) * vid.videoHeight);
    canvas.width = targetW;
    canvas.height = targetH;
    const ctx = canvas.getContext('2d');
    if (!ctx) return;
    ctx.drawImage(vid, 0, 0, targetW, targetH);

    canvas.toBlob(
      (blob) => {
        if (!blob) return;
        const captured = new File([blob], 'thumbnail.jpg', { type: 'image/jpeg' });
        setThumbFile(captured);
        setThumbPreviewUrl((prev) => {
          if (prev) URL.revokeObjectURL(prev);
          return URL.createObjectURL(blob);
        });
      },
      'image/jpeg',
      0.86
    );
  };

  const selectVideoFile = (file: File) => {
    setError(null);
    if (!isAcceptedVideoFile(file)) {
      setError(t.upload.errInvalidVideo);
      return;
    }
    if (file.size > MAX_VIDEO_BYTES) {
      setError(t.upload.errVideoSize);
      return;
    }

    setVideoFile(file);
    setDurationSeconds(0);
    setVideoPreviewUrl((prev) => {
      if (prev) URL.revokeObjectURL(prev);
      return URL.createObjectURL(file);
    });

    if (!title.trim()) {
      const cleaned = file.name
        .replace(/\.[^.]+$/, '')
        .replace(/[_-]+/g, ' ')
        .trim();
      setTitle(cleaned.slice(0, 120));
    }
  };

  const handleVideoInput = (e: ChangeEvent<HTMLInputElement>) => {
    const file = e.target.files?.[0];
    if (file) selectVideoFile(file);
  };

  const handleDrop = (e: DragEvent) => {
    e.preventDefault();
    setDragging(false);
    const file = e.dataTransfer.files?.[0];
    if (file) selectVideoFile(file);
  };

  const handleThumbInput = (e: ChangeEvent<HTMLInputElement>) => {
    const file = e.target.files?.[0];
    if (!file) return;
    if (!['image/jpeg', 'image/png', 'image/webp'].includes(file.type)) {
      setError(t.upload.errThumbType);
      return;
    }
    if (file.size > MAX_THUMB_BYTES) {
      setError(t.upload.errThumbSize);
      return;
    }
    setError(null);
    setThumbFile(file);
    setThumbPreviewUrl((prev) => {
      if (prev) URL.revokeObjectURL(prev);
      return URL.createObjectURL(file);
    });
  };

  const clearVideo = () => {
    setVideoFile(null);
    setDurationSeconds(0);
    if (videoPreviewUrl) URL.revokeObjectURL(videoPreviewUrl);
    setVideoPreviewUrl(null);
    if (videoInputRef.current) videoInputRef.current.value = '';
  };

  const handleSubmit = async (e: FormEvent) => {
    e.preventDefault();
    if (!videoFile || uploading) return;
    setError(null);

    if (title.trim().length < 3) {
      setError(t.upload.errTitleShort);
      return;
    }

    const controller = new AbortController();
    abortControllerRef.current = controller;
    pausedRef.current = false;
    setPaused(false);
    setUploading(true);
    setProgressInfo({
      percent: 0,
      uploadedBytes: 0,
      totalBytes: videoFile.size,
      bytesPerSecond: 0,
      currentChunk: 0,
      totalChunks: Math.max(1, Math.ceil(videoFile.size / (4 * 1024 * 1024))),
      phase: 'uploading',
    });

    try {
      const res = await uploadLargeVideoInChunks<{ video: VideoItem }>({
        file: videoFile,
        thumbnail: thumbFile,
        title: title.trim(),
        description: description.trim(),
        category,
        durationSeconds: Math.round(durationSeconds),
        signal: controller.signal,
        waitIfPaused,
        onProgress: setProgressInfo,
      });
      await refreshUser();
      showToast(t.upload.toastPublished, 'success');
      navigate(`/watch/${encodeURIComponent(res.video.slug)}`);
    } catch (err) {
      if (err instanceof ApiError && err.status === 499) {
        showToast(t.upload.toastCancelled, 'info');
      } else {
        setError(err instanceof Error ? err.message : 'Upload failed.');
      }
      setUploading(false);
      setPaused(false);
      setProgressInfo(null);
    } finally {
      abortControllerRef.current = null;
    }
  };

  if (!user) {
    return (
      <div className="mx-auto max-w-lg px-4 py-20 text-center">
        <div className="mx-auto flex h-12 w-12 items-center justify-center rounded-2xl bg-zinc-100 dark:bg-[#171B24] text-zinc-700 dark:text-zinc-200">
          <Upload className="h-5 w-5" />
        </div>
        <h1 className="mt-4 font-display text-2xl font-bold text-zinc-950 dark:text-white">
          {t.upload.authTitle}
        </h1>
        <p className="mt-2 text-sm text-zinc-600 dark:text-zinc-400">
          {t.upload.authDesc}
        </p>
        <button
          type="button"
          onClick={() => navigate('/auth?next=/upload')}
          className="mt-6 rounded-xl bg-rose-600 px-6 py-2.5 text-sm font-semibold text-white hover:bg-rose-700 transition-colors"
        >
          {t.upload.authButton}
        </button>
      </div>
    );
  }

  const progress = progressInfo?.percent ?? 0;

  return (
    <div className="mx-auto max-w-5xl px-4 sm:px-6 pt-6 md:pt-10">
      <div className="mb-6 flex flex-col sm:flex-row sm:items-center justify-between gap-4">
        <div>
          <h1 className="font-display text-2xl font-bold tracking-tight text-zinc-950 dark:text-white">
            {t.upload.pageTitle}
          </h1>
          <p className="mt-1 text-sm text-zinc-600 dark:text-zinc-400">
            {t.upload.pageSubtitle}
          </p>
        </div>

        <button
          type="button"
          onClick={() => navigate('/go-live')}
          className="inline-flex shrink-0 items-center gap-2 self-start sm:self-auto rounded-xl border border-rose-200 dark:border-rose-900/60 bg-rose-50 dark:bg-rose-950/30 px-4 py-2.5 text-xs font-semibold text-rose-700 dark:text-rose-300 hover:bg-rose-100 dark:hover:bg-rose-950/50 transition-colors"
        >
          <Radio className="h-4 w-4 text-rose-600 dark:text-rose-400" />
          <span>{t.upload.goLiveLink}</span>
        </button>
      </div>

      {error && (
        <div
          role="alert"
          className="mb-6 rounded-xl border border-rose-300 dark:border-rose-800 bg-rose-50 dark:bg-rose-950/30 px-4 py-3 text-sm text-rose-700 dark:text-rose-300"
        >
          {error}
        </div>
      )}

      <form onSubmit={handleSubmit} className="grid grid-cols-1 lg:grid-cols-12 gap-8">
        {/* Left: Video picker & preview */}
        <div className="lg:col-span-6 space-y-5">
          {!videoFile ? (
            <div
              onDragOver={(e) => {
                e.preventDefault();
                setDragging(true);
              }}
              onDragLeave={() => setDragging(false)}
              onDrop={handleDrop}
              onClick={() => videoInputRef.current?.click()}
              className={`flex cursor-pointer flex-col items-center justify-center rounded-2xl border-2 border-dashed px-6 py-16 text-center transition-colors ${
                dragging
                  ? 'border-rose-500 bg-rose-50/60 dark:bg-rose-950/20'
                  : 'border-zinc-300 dark:border-zinc-700 bg-zinc-50 dark:bg-[#12151C] hover:border-zinc-400 dark:hover:border-zinc-600'
              }`}
            >
              <div className="flex h-12 w-12 items-center justify-center rounded-xl bg-white dark:bg-[#1A1F2B] text-zinc-700 dark:text-zinc-200 shadow-sm">
                <Film className="h-5 w-5" />
              </div>
              <p className="mt-4 font-display text-base font-semibold text-zinc-950 dark:text-white">
                {t.upload.dropTitle}
              </p>
              <p className="mt-1 text-xs text-zinc-500 dark:text-zinc-400">
                {t.upload.dropSubtitle}
              </p>
              <span className="mt-5 inline-flex items-center gap-2 rounded-lg bg-zinc-950 dark:bg-zinc-100 px-4 py-2 text-xs font-semibold text-white dark:text-zinc-950">
                <Upload className="h-3.5 w-3.5" />
                {t.upload.chooseVideo}
              </span>
            </div>
          ) : (
            <div className="space-y-3">
              <div className="overflow-hidden rounded-2xl bg-black aspect-video">
                {videoPreviewUrl && (
                  <video
                    ref={previewVideoRef}
                    src={videoPreviewUrl}
                    controls
                    playsInline
                    muted
                    onLoadedMetadata={(e) => {
                      const d = e.currentTarget.duration;
                      if (Number.isFinite(d) && d > 0) {
                        setDurationSeconds(Math.round(d));
                        if (!thumbFile) {
                          e.currentTarget.currentTime = Math.min(1, d * 0.15);
                        }
                      }
                    }}
                    onSeeked={() => {
                      if (!thumbFile) {
                        captureCurrentFrame();
                      }
                    }}
                    className="h-full w-full object-contain"
                  />
                )}
              </div>

              <div className="flex items-center justify-between gap-3 rounded-xl border border-zinc-200 dark:border-zinc-800 px-3.5 py-2.5 text-xs">
                <div className="min-w-0">
                  <p className="truncate font-medium text-zinc-900 dark:text-zinc-100">
                    {videoFile.name}
                  </p>
                  <p className="text-zinc-500 dark:text-zinc-400 tabular-nums">
                    {formatFileSize(videoFile.size)}
                    {durationSeconds > 0 && ` · ${formatDuration(durationSeconds)}`}
                  </p>
                </div>
                <div className="flex items-center gap-2 shrink-0">
                  <button
                    type="button"
                    onClick={captureCurrentFrame}
                    className="inline-flex items-center gap-1 rounded-lg bg-zinc-100 dark:bg-zinc-800 px-2.5 py-1.5 font-medium text-zinc-800 dark:text-zinc-200 hover:bg-zinc-200 dark:hover:bg-zinc-700"
                  >
                    <Camera className="h-3.5 w-3.5" />
                    {t.upload.useFrame}
                  </button>
                  <button
                    type="button"
                    onClick={clearVideo}
                    disabled={uploading}
                    aria-label="Remove selected video"
                    className="rounded-lg p-1.5 text-zinc-500 hover:text-rose-600 disabled:opacity-40"
                  >
                    <X className="h-4 w-4" />
                  </button>
                </div>
              </div>
            </div>
          )}

          <input
            ref={videoInputRef}
            type="file"
            accept="video/mp4,video/webm,video/quicktime,video/ogg,video/x-matroska,.mkv"
            onChange={handleVideoInput}
            className="hidden"
          />

          {/* Thumbnail picker */}
          <div>
            <div className="flex items-center justify-between mb-2">
              <label className="text-xs font-semibold text-zinc-700 dark:text-zinc-300">
                {t.upload.thumbnailLabel}
              </label>
              <button
                type="button"
                onClick={() => thumbInputRef.current?.click()}
                className="text-xs font-medium text-rose-600 dark:text-rose-400 hover:underline"
              >
                {thumbPreviewUrl ? t.upload.replaceImage : t.upload.uploadCustomImage}
              </button>
            </div>
            <div
              onClick={() => thumbInputRef.current?.click()}
              className="group relative flex aspect-video w-full max-w-xs cursor-pointer items-center justify-center overflow-hidden rounded-xl border border-zinc-200 dark:border-zinc-800 bg-zinc-50 dark:bg-[#12151C]"
            >
              {thumbPreviewUrl ? (
                <img
                  src={thumbPreviewUrl}
                  alt="Thumbnail preview"
                  className="h-full w-full object-cover"
                />
              ) : (
                <div className="flex flex-col items-center gap-1.5 text-zinc-500 dark:text-zinc-400 px-3 text-center">
                  <ImagePlus className="h-5 w-5" />
                  <span className="text-xs">{t.upload.thumbPlaceholder}</span>
                </div>
              )}
            </div>
            <input
              ref={thumbInputRef}
              type="file"
              accept="image/jpeg,image/png,image/webp"
              onChange={handleThumbInput}
              className="hidden"
            />
          </div>
        </div>

        {/* Right: Video metadata form */}
        <div className="lg:col-span-6 space-y-5">
          <div>
            <label
              htmlFor="video-title"
              className="block text-xs font-semibold text-zinc-700 dark:text-zinc-300"
            >
              {t.upload.titleLabel}
            </label>
            <input
              id="video-title"
              type="text"
              required
              minLength={3}
              maxLength={120}
              value={title}
              onChange={(e) => setTitle(e.target.value)}
              placeholder={t.upload.titlePlaceholder}
              className="mt-1.5 h-11 w-full rounded-xl border border-zinc-200 dark:border-zinc-800 bg-white dark:bg-[#12151C] px-3.5 text-sm text-zinc-950 dark:text-zinc-100 placeholder:text-zinc-500"
            />
            <p className="mt-1 text-right text-[11px] text-zinc-400 tabular-nums">
              {title.length}/120
            </p>
          </div>

          <div>
            <label
              htmlFor="video-category"
              className="block text-xs font-semibold text-zinc-700 dark:text-zinc-300"
            >
              {t.upload.categoryLabel}
            </label>
            <select
              id="video-category"
              value={category}
              onChange={(e) => setCategory(e.target.value)}
              className="mt-1.5 h-11 w-full rounded-xl border border-zinc-200 dark:border-zinc-800 bg-white dark:bg-[#12151C] px-3.5 text-sm text-zinc-950 dark:text-zinc-100"
            >
              {VIDEO_CATEGORIES.filter((c) => c !== 'All').map((c) => (
                <option key={c} value={c}>
                  {t.categories[c] ?? c}
                </option>
              ))}
            </select>
          </div>

          <div>
            <label
              htmlFor="video-description"
              className="block text-xs font-semibold text-zinc-700 dark:text-zinc-300"
            >
              {t.upload.descriptionLabel}
            </label>
            <textarea
              id="video-description"
              rows={6}
              maxLength={4000}
              value={description}
              onChange={(e) => setDescription(e.target.value)}
              placeholder={t.upload.descriptionPlaceholder}
              className="mt-1.5 w-full rounded-xl border border-zinc-200 dark:border-zinc-800 bg-white dark:bg-[#12151C] px-3.5 py-2.5 text-sm text-zinc-950 dark:text-zinc-100 placeholder:text-zinc-500"
            />
            <p className="mt-1 text-right text-[11px] text-zinc-400 tabular-nums">
              {description.length}/4000
            </p>
          </div>

          {uploading && progressInfo && (
            <div className="space-y-3 rounded-xl border border-zinc-200 dark:border-zinc-800 bg-zinc-50 dark:bg-[#12151C] p-4">
              <div className="flex items-center justify-between text-xs font-medium">
                <span className="text-zinc-700 dark:text-zinc-300">
                  {paused
                    ? t.upload.pausedProgress
                    : progressInfo.phase === 'finalizing'
                      ? t.upload.finalizing
                      : t.upload.uploadingProgress}
                </span>
                <span className="font-mono tabular-nums text-zinc-950 dark:text-white">
                  {progress}%
                </span>
              </div>

              <div className="h-2 w-full overflow-hidden rounded-full bg-zinc-200 dark:bg-zinc-800">
                <div
                  className="h-full bg-rose-600 transition-transform duration-150 origin-left"
                  style={{ transform: `scaleX(${progress / 100})` }}
                />
              </div>

              <div className="flex flex-wrap items-center justify-between gap-2 text-[11px] text-zinc-500 dark:text-zinc-400 tabular-nums">
                <span>
                  {formatFileSize(progressInfo.uploadedBytes)} / {formatFileSize(progressInfo.totalBytes)}
                  {' · '}
                  {t.upload.chunkStatus(progressInfo.currentChunk, progressInfo.totalChunks)}
                  {progressInfo.bytesPerSecond > 0 && !paused
                    ? ` · ${formatFileSize(progressInfo.bytesPerSecond)}/s`
                    : ''}
                </span>

                {progressInfo.phase === 'uploading' && (
                  <div className="flex items-center gap-2">
                    <button
                      type="button"
                      onClick={togglePause}
                      className="inline-flex items-center gap-1 rounded-lg border border-zinc-200 dark:border-zinc-700 bg-white dark:bg-[#191E28] px-2.5 py-1 text-xs font-medium text-zinc-800 dark:text-zinc-200 hover:bg-zinc-100 dark:hover:bg-zinc-800"
                    >
                      {paused ? (
                        <>
                          <Play className="h-3 w-3" />
                          <span>{t.upload.resumeUpload}</span>
                        </>
                      ) : (
                        <>
                          <Pause className="h-3 w-3" />
                          <span>{t.upload.pauseUpload}</span>
                        </>
                      )}
                    </button>
                    <button
                      type="button"
                      onClick={cancelActiveUpload}
                      className="rounded-lg px-2 py-1 text-xs font-medium text-rose-600 dark:text-rose-400 hover:bg-rose-50 dark:hover:bg-rose-950/30"
                    >
                      {t.upload.cancelUpload}
                    </button>
                  </div>
                )}
              </div>
            </div>
          )}

          <div className="flex items-center justify-end gap-3 pt-2">
            <button
              type="button"
              disabled={uploading}
              onClick={() => navigate('/')}
              className="rounded-xl px-4 py-2.5 text-sm font-medium text-zinc-600 dark:text-zinc-300 hover:bg-zinc-100 dark:hover:bg-zinc-800 transition-colors disabled:opacity-40"
            >
              {t.upload.cancel}
            </button>
            <button
              type="submit"
              disabled={uploading || !videoFile || title.trim().length < 3}
              className="inline-flex min-h-[44px] items-center gap-2 rounded-xl bg-rose-600 px-6 py-2.5 text-sm font-semibold text-white hover:bg-rose-700 disabled:opacity-40 disabled:cursor-not-allowed transition-colors"
            >
              <Upload className="h-4 w-4" />
              <span>{uploading ? t.upload.publishing : t.upload.publish}</span>
            </button>
          </div>
        </div>
      </form>
    </div>
  );
}
