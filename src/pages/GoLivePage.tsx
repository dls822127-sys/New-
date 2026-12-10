import {
  useEffect,
  useRef,
  useState,
  type ChangeEvent,
  type FormEvent,
} from 'react';
import {
  Camera,
  Eye,
  Film,
  ImagePlus,
  Mic,
  MicOff,
  MonitorUp,
  Radio,
  Send,
  Share2,
  Square,
  Video,
  VideoOff,
} from 'lucide-react';
import { Avatar } from '../components/Avatar.tsx';
import { useAuth } from '../context/AuthContext.tsx';
import { useLanguage } from '../context/LanguageContext.tsx';
import { useRouter } from '../context/RouterContext.tsx';
import { useToast } from '../context/ToastContext.tsx';
import { apiRequest, getAuthToken } from '../lib/api.ts';
import { formatDuration } from '../lib/format.ts';
import {
  VIDEO_CATEGORIES,
  type LiveChatMessage,
  type LiveStreamItem,
} from '../types.ts';

type SourceKind = 'camera' | 'screen' | 'file';

function pickSupportedRecorderMime(): string {
  if (typeof MediaRecorder === 'undefined') return 'video/webm';
  const candidates = [
    'video/webm;codecs=vp8,opus',
    'video/webm;codecs=vp9,opus',
    'video/webm',
    'video/mp4',
  ];
  for (const mime of candidates) {
    if (MediaRecorder.isTypeSupported(mime)) return mime;
  }
  return '';
}

export function GoLivePage() {
  const { user, refreshUser } = useAuth();
  const { t } = useLanguage();
  const { navigate } = useRouter();
  const { showToast } = useToast();

  const previewVideoRef = useRef<HTMLVideoElement | null>(null);
  const sourceFileVideoRef = useRef<HTMLVideoElement | null>(null);
  const fileInputRef = useRef<HTMLInputElement | null>(null);
  const thumbInputRef = useRef<HTMLInputElement | null>(null);

  const mediaStreamRef = useRef<MediaStream | null>(null);
  const recorderRef = useRef<MediaRecorder | null>(null);
  const wsRef = useRef<WebSocket | null>(null);
  const chatEndRef = useRef<HTMLDivElement | null>(null);
  const sourceFileObjectUrlRef = useRef<string | null>(null);

  const [sourceKind, setSourceKind] = useState<SourceKind>('camera');
  const [hasStreamPreview, setHasStreamPreview] = useState(false);
  const [micMuted, setMicMuted] = useState(false);
  const [videoPaused, setVideoPaused] = useState(false);
  const [mediaError, setMediaError] = useState<string | null>(null);

  const [title, setTitle] = useState('');
  const [category, setCategory] = useState('General');
  const [description, setDescription] = useState('');
  const [saveRecording, setSaveRecording] = useState(true);
  const [thumbFile, setThumbFile] = useState<File | null>(null);
  const [thumbPreviewUrl, setThumbPreviewUrl] = useState<string | null>(null);

  const [activeStream, setActiveStream] = useState<LiveStreamItem | null>(null);
  const [starting, setStarting] = useState(false);
  const [ending, setEnding] = useState(false);
  const [viewerCount, setViewerCount] = useState(0);
  const [elapsedSec, setElapsedSec] = useState(0);

  const [messages, setMessages] = useState<LiveChatMessage[]>([]);
  const [chatText, setChatText] = useState('');

  const stopMediaTracks = () => {
    if (recorderRef.current && recorderRef.current.state !== 'inactive') {
      try {
        recorderRef.current.stop();
      } catch {
        // ignore stop error
      }
    }
    recorderRef.current = null;

    if (mediaStreamRef.current) {
      for (const track of mediaStreamRef.current.getTracks()) {
        track.stop();
      }
      mediaStreamRef.current = null;
    }

    if (previewVideoRef.current) {
      previewVideoRef.current.srcObject = null;
    }
    if (sourceFileVideoRef.current) {
      sourceFileVideoRef.current.pause();
      sourceFileVideoRef.current.src = '';
    }
    if (sourceFileObjectUrlRef.current) {
      URL.revokeObjectURL(sourceFileObjectUrlRef.current);
      sourceFileObjectUrlRef.current = null;
    }
    setHasStreamPreview(false);
  };

  useEffect(() => {
    return () => {
      stopMediaTracks();
      if (wsRef.current) {
        wsRef.current.close();
        wsRef.current = null;
      }
      if (thumbPreviewUrl) {
        URL.revokeObjectURL(thumbPreviewUrl);
      }
    };
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, []);

  useEffect(() => {
    if (!activeStream) return;
    const interval = window.setInterval(() => {
      setElapsedSec((prev) => prev + 1);
    }, 1000);
    return () => window.clearInterval(interval);
  }, [activeStream]);

  useEffect(() => {
    chatEndRef.current?.scrollIntoView({ behavior: 'smooth' });
  }, [messages.length]);

  const attachPreviewStream = (stream: MediaStream) => {
    mediaStreamRef.current = stream;
    setHasStreamPreview(true);
    setMicMuted(false);
    setVideoPaused(false);
    setMediaError(null);

    if (previewVideoRef.current) {
      previewVideoRef.current.srcObject = stream;
      void previewVideoRef.current.play().catch(() => {});
    }
  };

  const handleSelectCamera = async () => {
    if (activeStream) return;
    setSourceKind('camera');
    setMediaError(null);
    stopMediaTracks();
    try {
      const stream = await navigator.mediaDevices.getUserMedia({
        video: { width: { ideal: 1280 }, height: { ideal: 720 } },
        audio: true,
      });
      attachPreviewStream(stream);
    } catch {
      setMediaError(t.live.toastMediaError);
    }
  };

  const handleSelectScreen = async () => {
    if (activeStream) return;
    setSourceKind('screen');
    setMediaError(null);
    stopMediaTracks();
    try {
      const stream = await navigator.mediaDevices.getDisplayMedia({
        video: { frameRate: 30 },
        audio: true,
      });
      attachPreviewStream(stream);
    } catch {
      setMediaError(t.live.toastMediaError);
    }
  };

  const handleSelectVideoFile = (e: ChangeEvent<HTMLInputElement>) => {
    const file = e.target.files?.[0];
    if (!file || activeStream) return;
    setSourceKind('file');
    setMediaError(null);
    stopMediaTracks();

    const url = URL.createObjectURL(file);
    sourceFileObjectUrlRef.current = url;

    const sourceVid = sourceFileVideoRef.current;
    if (!sourceVid) return;
    sourceVid.src = url;
    sourceVid.loop = true;
    sourceVid.muted = false;

    sourceVid.oncanplay = () => {
      const capVid = sourceVid as HTMLVideoElement & {
        captureStream?: (fps?: number) => MediaStream;
        mozCaptureStream?: () => MediaStream;
      };
      const captured = capVid.captureStream
        ? capVid.captureStream(30)
        : capVid.mozCaptureStream
          ? capVid.mozCaptureStream()
          : null;

      if (!captured) {
        setMediaError(t.live.toastMediaError);
        return;
      }
      attachPreviewStream(captured);
    };

    void sourceVid.play().catch(() => {
      sourceVid.muted = true;
      void sourceVid.play().catch(() => setMediaError(t.live.toastMediaError));
    });

    if (!title.trim()) {
      const base = file.name.replace(/\.[^.]+$/, '').replace(/[_-]+/g, ' ').trim();
      setTitle(base.slice(0, 120));
    }
  };

  const handleThumbChange = (e: ChangeEvent<HTMLInputElement>) => {
    const file = e.target.files?.[0];
    if (!file) return;
    if (!['image/jpeg', 'image/png', 'image/webp'].includes(file.type)) {
      showToast(t.upload.errThumbType, 'error');
      return;
    }
    if (file.size > 5 * 1024 * 1024) {
      showToast(t.upload.errThumbSize, 'error');
      return;
    }
    setThumbFile(file);
    setThumbPreviewUrl((prev) => {
      if (prev) URL.revokeObjectURL(prev);
      return URL.createObjectURL(file);
    });
  };

  const toggleMic = () => {
    if (!mediaStreamRef.current) return;
    const nextMuted = !micMuted;
    for (const track of mediaStreamRef.current.getAudioTracks()) {
      track.enabled = !nextMuted;
    }
    setMicMuted(nextMuted);
  };

  const toggleVideoTrack = () => {
    if (!mediaStreamRef.current) return;
    const nextPaused = !videoPaused;
    for (const track of mediaStreamRef.current.getVideoTracks()) {
      track.enabled = !nextPaused;
    }
    setVideoPaused(nextPaused);
  };

  const startLiveStream = async (e: FormEvent) => {
    e.preventDefault();
    if (!user || starting || activeStream) return;
    if (!mediaStreamRef.current) {
      setMediaError(t.live.toastMediaError);
      return;
    }
    if (title.trim().length < 3) {
      showToast(t.upload.errTitleShort, 'error');
      return;
    }

    setStarting(true);
    setMediaError(null);

    try {
      const formData = new FormData();
      formData.append('title', title.trim());
      formData.append('description', description.trim());
      formData.append('category', category);
      formData.append('saveRecording', saveRecording ? 'true' : 'false');
      if (thumbFile) {
        formData.append('thumbnail', thumbFile);
      }

      const { stream } = await apiRequest<{ stream: LiveStreamItem }>('/api/streams', {
        method: 'POST',
        body: formData,
      });

      const mimeType = pickSupportedRecorderMime();
      const wsProto = window.location.protocol === 'https:' ? 'wss:' : 'ws:';
      const ws = new WebSocket(`${wsProto}//${window.location.host}/ws/live`);
      wsRef.current = ws;

      await new Promise<void>((resolve, reject) => {
        ws.onopen = () => {
          ws.send(
            JSON.stringify({
              type: 'join',
              role: 'broadcaster',
              streamId: stream.id,
              token: getAuthToken(),
              mimeType: mimeType || 'video/webm',
            })
          );
        };

        ws.onmessage = (event) => {
          if (typeof event.data !== 'string') return;
          try {
            const payload = JSON.parse(event.data) as Record<string, unknown>;
            if (payload.type === 'joined') {
              setViewerCount(Number(payload.viewerCount) || 0);
              if (Array.isArray(payload.chatHistory)) {
                setMessages(payload.chatHistory as LiveChatMessage[]);
              }
              resolve();
            } else if (payload.type === 'viewer_count') {
              setViewerCount(Number(payload.viewerCount) || 0);
            } else if (payload.type === 'chat:message' && payload.message) {
              const incoming = payload.message as LiveChatMessage;
              setMessages((prev) =>
                prev.some((m) => m.id === incoming.id) ? prev : [...prev.slice(-120), incoming]
              );
            } else if (payload.type === 'error') {
              reject(new Error(String(payload.error || 'Live stream socket error.')));
            }
          } catch {
            // ignore malformed socket JSON
          }
        };

        ws.onerror = () => reject(new Error('Failed to open live WebSocket connection.'));
      });

      const recorder = mimeType
        ? new MediaRecorder(mediaStreamRef.current, { mimeType, videoBitsPerSecond: 1_400_000 })
        : new MediaRecorder(mediaStreamRef.current);

      recorder.ondataavailable = (ev) => {
        if (ev.data.size > 0 && ws.readyState === WebSocket.OPEN) {
          void ev.data.arrayBuffer().then((buf) => {
            if (ws.readyState === WebSocket.OPEN) {
              ws.send(buf);
            }
          });
        }
      };

      recorder.start(1000);
      recorderRef.current = recorder;

      setElapsedSec(0);
      setActiveStream(stream);
      await refreshUser();
      showToast(t.live.toastLiveStarted, 'success');
    } catch (err) {
      if (wsRef.current) {
        wsRef.current.close();
        wsRef.current = null;
      }
      setMediaError(err instanceof Error ? err.message : 'Unable to start live stream.');
    } finally {
      setStarting(false);
    }
  };

  const handleEndLiveStream = async () => {
    if (!activeStream || ending) return;
    setEnding(true);
    try {
      if (recorderRef.current && recorderRef.current.state !== 'inactive') {
        recorderRef.current.stop();
      }
      await new Promise((r) => setTimeout(r, 350));

      const res = await apiRequest<{ ok: boolean; recordedVideoSlug: string | null }>(
        `/api/streams/${encodeURIComponent(activeStream.id)}/end`,
        { method: 'POST' }
      );

      if (wsRef.current) {
        wsRef.current.close();
        wsRef.current = null;
      }
      stopMediaTracks();
      setActiveStream(null);

      if (res.recordedVideoSlug) {
        showToast(t.live.toastReplaySaved, 'success');
        navigate(`/watch/${encodeURIComponent(res.recordedVideoSlug)}`);
      } else {
        showToast(t.live.toastLiveEnded, 'info');
        navigate('/live');
      }
    } catch (err) {
      showToast(err instanceof Error ? err.message : 'Could not end live stream.', 'error');
      setEnding(false);
    }
  };

  const handleSendChat = (e: FormEvent) => {
    e.preventDefault();
    const trimmed = chatText.trim();
    if (!trimmed || !wsRef.current || wsRef.current.readyState !== WebSocket.OPEN) return;
    wsRef.current.send(JSON.stringify({ type: 'chat', body: trimmed }));
    setChatText('');
  };

  const handleCopyShareLink = async () => {
    if (!activeStream) return;
    const shareUrl = `${window.location.origin}/live/${encodeURIComponent(activeStream.slug)}`;
    try {
      await navigator.clipboard.writeText(shareUrl);
      showToast(t.watch.toastCopied, 'success');
    } catch {
      showToast(shareUrl, 'info');
    }
  };

  if (!user) {
    return (
      <div className="mx-auto max-w-lg px-4 py-20 text-center">
        <div className="mx-auto flex h-12 w-12 items-center justify-center rounded-2xl bg-rose-100 dark:bg-rose-950/50 text-rose-600 dark:text-rose-400">
          <Radio className="h-5 w-5" />
        </div>
        <h1 className="mt-4 font-display text-2xl font-bold text-zinc-950 dark:text-white">
          {t.live.signInToStreamTitle}
        </h1>
        <p className="mt-2 text-sm text-zinc-600 dark:text-zinc-400">
          {t.live.signInToStreamDesc}
        </p>
        <button
          type="button"
          onClick={() => navigate('/auth?next=/go-live')}
          className="mt-6 rounded-xl bg-rose-600 px-6 py-2.5 text-sm font-semibold text-white hover:bg-rose-700 transition-colors"
        >
          {t.upload.authButton}
        </button>
      </div>
    );
  }

  return (
    <div className="mx-auto max-w-7xl px-4 sm:px-6 pt-6 md:pt-10">
      <div className="mb-6 flex flex-col sm:flex-row sm:items-center justify-between gap-4">
        <div>
          <h1 className="font-display text-2xl font-bold tracking-tight text-zinc-950 dark:text-white">
            {t.live.studioTitle}
          </h1>
          <p className="mt-1 text-sm text-zinc-600 dark:text-zinc-400">
            {t.live.studioSubtitle}
          </p>
        </div>

        {activeStream && (
          <div className="flex flex-wrap items-center gap-3">
            <span className="inline-flex items-center gap-2 rounded-lg bg-rose-600 px-3 py-1.5 text-xs font-bold text-white">
              <span className="h-2 w-2 rounded-full bg-white animate-pulse" />
              {t.live.liveNowBadge} · {formatDuration(elapsedSec)}
            </span>
            <span className="inline-flex items-center gap-1.5 rounded-lg border border-zinc-200 dark:border-zinc-800 px-3 py-1.5 text-xs font-medium tabular-nums">
              <Eye className="h-3.5 w-3.5 text-zinc-500" />
              {t.live.viewersCount(viewerCount)}
            </span>
            <button
              type="button"
              onClick={() => void handleCopyShareLink()}
              className="inline-flex items-center gap-1.5 rounded-lg border border-zinc-200 dark:border-zinc-800 px-3 py-1.5 text-xs font-medium hover:bg-zinc-100 dark:hover:bg-zinc-800"
            >
              <Share2 className="h-3.5 w-3.5" />
              {t.watch.share}
            </button>
          </div>
        )}
      </div>

      {mediaError && (
        <div
          role="alert"
          className="mb-6 rounded-xl border border-rose-300 dark:border-rose-800 bg-rose-50 dark:bg-rose-950/30 px-4 py-3 text-sm text-rose-700 dark:text-rose-300"
        >
          {mediaError}
        </div>
      )}

      <div className="grid grid-cols-1 lg:grid-cols-12 gap-8">
        {/* Left: Live video preview + controls */}
        <div className="lg:col-span-7 space-y-4">
          {!activeStream && (
            <div>
              <p className="mb-2 text-xs font-semibold text-zinc-700 dark:text-zinc-300">
                {t.live.sourceLabel}
              </p>
              <div className="grid grid-cols-3 gap-2">
                <button
                  type="button"
                  onClick={() => void handleSelectCamera()}
                  className={`flex min-h-[44px] items-center justify-center gap-2 rounded-xl border px-3 py-2 text-xs font-semibold transition-colors ${
                    sourceKind === 'camera' && hasStreamPreview
                      ? 'border-rose-600 bg-rose-50 dark:bg-rose-950/30 text-rose-700 dark:text-rose-300'
                      : 'border-zinc-200 dark:border-zinc-800 bg-white dark:bg-[#12151C] text-zinc-800 dark:text-zinc-200 hover:bg-zinc-50 dark:hover:bg-zinc-800/70'
                  }`}
                >
                  <Camera className="h-4 w-4 shrink-0" />
                  <span className="truncate">{t.live.sourceCamera}</span>
                </button>

                <button
                  type="button"
                  onClick={() => void handleSelectScreen()}
                  className={`flex min-h-[44px] items-center justify-center gap-2 rounded-xl border px-3 py-2 text-xs font-semibold transition-colors ${
                    sourceKind === 'screen' && hasStreamPreview
                      ? 'border-rose-600 bg-rose-50 dark:bg-rose-950/30 text-rose-700 dark:text-rose-300'
                      : 'border-zinc-200 dark:border-zinc-800 bg-white dark:bg-[#12151C] text-zinc-800 dark:text-zinc-200 hover:bg-zinc-50 dark:hover:bg-zinc-800/70'
                  }`}
                >
                  <MonitorUp className="h-4 w-4 shrink-0" />
                  <span className="truncate">{t.live.sourceScreen}</span>
                </button>

                <button
                  type="button"
                  onClick={() => fileInputRef.current?.click()}
                  className={`flex min-h-[44px] items-center justify-center gap-2 rounded-xl border px-3 py-2 text-xs font-semibold transition-colors ${
                    sourceKind === 'file' && hasStreamPreview
                      ? 'border-rose-600 bg-rose-50 dark:bg-rose-950/30 text-rose-700 dark:text-rose-300'
                      : 'border-zinc-200 dark:border-zinc-800 bg-white dark:bg-[#12151C] text-zinc-800 dark:text-zinc-200 hover:bg-zinc-50 dark:hover:bg-zinc-800/70'
                  }`}
                >
                  <Film className="h-4 w-4 shrink-0" />
                  <span className="truncate">{t.live.sourceVideoFile}</span>
                </button>
              </div>
              <input
                ref={fileInputRef}
                type="file"
                accept="video/mp4,video/webm,video/quicktime,video/ogg"
                onChange={handleSelectVideoFile}
                className="hidden"
              />
            </div>
          )}

          {/* Hidden video element used when broadcasting a local video file */}
          <video ref={sourceFileVideoRef} playsInline className="hidden" />

          <div className="relative overflow-hidden rounded-2xl bg-black aspect-video border border-zinc-200 dark:border-zinc-800">
            <video
              ref={previewVideoRef}
              muted
              autoPlay
              playsInline
              className="h-full w-full object-contain"
            />

            {!hasStreamPreview && (
              <div className="absolute inset-0 flex flex-col items-center justify-center p-6 text-center text-zinc-300">
                <Radio className="h-10 w-10 text-rose-500 mb-3" />
                <p className="max-w-sm text-sm font-medium">
                  {sourceKind === 'camera'
                    ? t.live.cameraPrompt
                    : sourceKind === 'screen'
                      ? t.live.screenPrompt
                      : t.live.filePrompt}
                </p>
              </div>
            )}

            {hasStreamPreview && (
              <div className="absolute bottom-3 left-3 right-3 flex items-center justify-between gap-2">
                <div className="flex items-center gap-2">
                  <button
                    type="button"
                    onClick={toggleMic}
                    className={`inline-flex items-center gap-1.5 rounded-lg px-3 py-1.5 text-xs font-medium backdrop-blur-md ${
                      micMuted
                        ? 'bg-rose-600 text-white'
                        : 'bg-black/70 text-white hover:bg-black/85'
                    }`}
                  >
                    {micMuted ? <MicOff className="h-3.5 w-3.5" /> : <Mic className="h-3.5 w-3.5" />}
                    <span>{micMuted ? t.live.unmuteMic : t.live.muteMic}</span>
                  </button>

                  <button
                    type="button"
                    onClick={toggleVideoTrack}
                    className={`inline-flex items-center gap-1.5 rounded-lg px-3 py-1.5 text-xs font-medium backdrop-blur-md ${
                      videoPaused
                        ? 'bg-amber-600 text-white'
                        : 'bg-black/70 text-white hover:bg-black/85'
                    }`}
                  >
                    {videoPaused ? (
                      <VideoOff className="h-3.5 w-3.5" />
                    ) : (
                      <Video className="h-3.5 w-3.5" />
                    )}
                    <span>{videoPaused ? t.live.resumeCam : t.live.pauseCam}</span>
                  </button>
                </div>

                {activeStream && (
                  <button
                    type="button"
                    onClick={() => void handleEndLiveStream()}
                    disabled={ending}
                    className="inline-flex items-center gap-1.5 rounded-lg bg-rose-600 px-3.5 py-1.5 text-xs font-semibold text-white hover:bg-rose-700 disabled:opacity-50"
                  >
                    <Square className="h-3 w-3 fill-current" />
                    <span>{ending ? t.live.endingLive : t.live.endLiveBtn}</span>
                  </button>
                )}
              </div>
            )}
          </div>
        </div>

        {/* Right: Setup Form OR Live Chat */}
        <div className="lg:col-span-5">
          {!activeStream ? (
            <form
              onSubmit={startLiveStream}
              className="space-y-4 rounded-2xl border border-zinc-200 dark:border-zinc-800 bg-white dark:bg-[#12151C] p-5"
            >
              <div>
                <label
                  htmlFor="live-title"
                  className="block text-xs font-semibold text-zinc-700 dark:text-zinc-300"
                >
                  {t.live.titleLabel}
                </label>
                <input
                  id="live-title"
                  type="text"
                  required
                  minLength={3}
                  maxLength={120}
                  value={title}
                  onChange={(e) => setTitle(e.target.value)}
                  placeholder={t.live.titlePlaceholder}
                  className="mt-1.5 h-11 w-full rounded-xl border border-zinc-200 dark:border-zinc-800 bg-zinc-50 dark:bg-[#0B0D11] px-3.5 text-sm text-zinc-950 dark:text-zinc-100"
                />
              </div>

              <div>
                <label
                  htmlFor="live-category"
                  className="block text-xs font-semibold text-zinc-700 dark:text-zinc-300"
                >
                  {t.live.categoryLabel}
                </label>
                <select
                  id="live-category"
                  value={category}
                  onChange={(e) => setCategory(e.target.value)}
                  className="mt-1.5 h-11 w-full rounded-xl border border-zinc-200 dark:border-zinc-800 bg-zinc-50 dark:bg-[#0B0D11] px-3.5 text-sm text-zinc-950 dark:text-zinc-100"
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
                  htmlFor="live-desc"
                  className="block text-xs font-semibold text-zinc-700 dark:text-zinc-300"
                >
                  {t.live.descriptionLabel}
                </label>
                <textarea
                  id="live-desc"
                  rows={3}
                  maxLength={2000}
                  value={description}
                  onChange={(e) => setDescription(e.target.value)}
                  placeholder={t.live.descriptionPlaceholder}
                  className="mt-1.5 w-full rounded-xl border border-zinc-200 dark:border-zinc-800 bg-zinc-50 dark:bg-[#0B0D11] px-3.5 py-2.5 text-sm text-zinc-950 dark:text-zinc-100"
                />
              </div>

              <div>
                <div className="flex items-center justify-between mb-1.5">
                  <span className="text-xs font-semibold text-zinc-700 dark:text-zinc-300">
                    {t.live.thumbnailLabel}
                  </span>
                  <button
                    type="button"
                    onClick={() => thumbInputRef.current?.click()}
                    className="text-xs font-medium text-rose-600 dark:text-rose-400 hover:underline"
                  >
                    {thumbPreviewUrl ? t.upload.replaceImage : t.upload.uploadCustomImage}
                  </button>
                </div>
                {thumbPreviewUrl ? (
                  <img
                    src={thumbPreviewUrl}
                    alt="Stream cover"
                    onClick={() => thumbInputRef.current?.click()}
                    className="h-24 w-44 cursor-pointer rounded-lg object-cover border border-zinc-200 dark:border-zinc-800"
                  />
                ) : (
                  <button
                    type="button"
                    onClick={() => thumbInputRef.current?.click()}
                    className="inline-flex items-center gap-2 rounded-lg border border-dashed border-zinc-300 dark:border-zinc-700 px-3 py-2 text-xs text-zinc-600 dark:text-zinc-400 hover:bg-zinc-50 dark:hover:bg-zinc-800/50"
                  >
                    <ImagePlus className="h-4 w-4" />
                    <span>{t.upload.uploadCustomImage}</span>
                  </button>
                )}
                <input
                  ref={thumbInputRef}
                  type="file"
                  accept="image/jpeg,image/png,image/webp"
                  onChange={handleThumbChange}
                  className="hidden"
                />
              </div>

              <label className="flex items-start gap-2.5 rounded-xl border border-zinc-200 dark:border-zinc-800 p-3 cursor-pointer">
                <input
                  type="checkbox"
                  checked={saveRecording}
                  onChange={(e) => setSaveRecording(e.target.checked)}
                  className="mt-0.5 h-4 w-4 accent-rose-600"
                />
                <span className="text-xs">
                  <span className="block font-semibold text-zinc-900 dark:text-zinc-100">
                    {t.live.saveRecordingLabel}
                  </span>
                  <span className="mt-0.5 block text-zinc-500 dark:text-zinc-400">
                    {t.live.saveRecordingHint}
                  </span>
                </span>
              </label>

              <button
                type="submit"
                disabled={starting || !hasStreamPreview || title.trim().length < 3}
                className="flex min-h-[46px] w-full items-center justify-center gap-2 rounded-xl bg-rose-600 px-5 py-3 text-sm font-semibold text-white hover:bg-rose-700 disabled:opacity-40 disabled:cursor-not-allowed transition-colors"
              >
                <Radio className="h-4 w-4" />
                <span>{starting ? t.live.startingLive : t.live.startLiveBtn}</span>
              </button>
            </form>
          ) : (
            <div className="flex h-[480px] flex-col rounded-2xl border border-zinc-200 dark:border-zinc-800 bg-white dark:bg-[#12151C] overflow-hidden">
              <div className="flex items-center justify-between border-b border-zinc-200 dark:border-zinc-800 px-4 py-3">
                <h2 className="font-display text-sm font-bold text-zinc-950 dark:text-white">
                  {t.live.liveChatHeading}
                </h2>
                <span className="text-xs text-zinc-500 tabular-nums">
                  {t.live.viewersCount(viewerCount)}
                </span>
              </div>

              <div className="flex-1 overflow-y-auto p-4 space-y-3">
                {messages.length === 0 ? (
                  <p className="text-xs text-zinc-500 dark:text-zinc-400 text-center py-8">
                    {t.live.noChatYet}
                  </p>
                ) : (
                  messages.map((m) => (
                    <div key={m.id} className="flex items-start gap-2.5 text-xs">
                      <Avatar src={m.author.avatarUrl} name={m.author.displayName} size="xs" />
                      <div className="min-w-0">
                        <span className="font-semibold text-zinc-900 dark:text-zinc-100 mr-1.5">
                          {m.author.displayName}
                        </span>
                        <span className="text-zinc-700 dark:text-zinc-300 break-words">
                          {m.body}
                        </span>
                      </div>
                    </div>
                  ))
                )}
                <div ref={chatEndRef} />
              </div>

              <form
                onSubmit={handleSendChat}
                className="flex items-center gap-2 border-t border-zinc-200 dark:border-zinc-800 p-3"
              >
                <input
                  type="text"
                  maxLength={400}
                  value={chatText}
                  onChange={(e) => setChatText(e.target.value)}
                  placeholder={t.live.chatPlaceholder}
                  className="h-10 flex-1 rounded-xl border border-zinc-200 dark:border-zinc-800 bg-zinc-50 dark:bg-[#0B0D11] px-3 text-sm text-zinc-950 dark:text-zinc-100"
                />
                <button
                  type="submit"
                  disabled={!chatText.trim()}
                  className="inline-flex h-10 items-center gap-1.5 rounded-xl bg-rose-600 px-3.5 text-xs font-semibold text-white hover:bg-rose-700 disabled:opacity-40"
                >
                  <Send className="h-3.5 w-3.5" />
                  <span>{t.live.sendChat}</span>
                </button>
              </form>
            </div>
          )}
        </div>
      </div>
    </div>
  );
}
