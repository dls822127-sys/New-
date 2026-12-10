import { useEffect, useRef, useState, type FormEvent } from 'react';
import {
  Check,
  Copy,
  Eye,
  Play,
  Radio,
  Send,
  Share2,
  Volume2,
  X,
} from 'lucide-react';
import { Avatar } from '../components/Avatar.tsx';
import { useAuth } from '../context/AuthContext.tsx';
import { useLanguage } from '../context/LanguageContext.tsx';
import { useRouter } from '../context/RouterContext.tsx';
import { useToast } from '../context/ToastContext.tsx';
import { apiRequest, getAuthToken } from '../lib/api.ts';
import { formatRelativeDate } from '../lib/format.ts';
import type { LiveChatMessage, LiveStreamItem } from '../types.ts';

interface LiveWatchPageProps {
  idOrSlug: string;
}

export function LiveWatchPage({ idOrSlug }: LiveWatchPageProps) {
  const { user } = useAuth();
  const { lang, t } = useLanguage();
  const { navigate } = useRouter();
  const { showToast } = useToast();

  const videoRef = useRef<HTMLVideoElement | null>(null);
  const wsRef = useRef<WebSocket | null>(null);
  const chatEndRef = useRef<HTMLDivElement | null>(null);

  const [stream, setStream] = useState<LiveStreamItem | null>(null);
  const [loading, setLoading] = useState(true);
  const [error, setError] = useState<string | null>(null);

  const [viewerCount, setViewerCount] = useState(0);
  const [streamStatus, setStreamStatus] = useState<'live' | 'ended' | 'removed'>('live');
  const [recordedSlug, setRecordedSlug] = useState<string | null>(null);
  const [hasFrames, setHasFrames] = useState(false);
  const [mutedPrompt, setMutedPrompt] = useState(false);

  const [messages, setMessages] = useState<LiveChatMessage[]>([]);
  const [chatText, setChatText] = useState('');
  const [shareOpen, setShareOpen] = useState(false);
  const [copied, setCopied] = useState(false);

  useEffect(() => {
    let cancelled = false;
    setLoading(true);
    setError(null);
    setHasFrames(false);

    apiRequest<{ stream: LiveStreamItem }>(`/api/streams/${encodeURIComponent(idOrSlug)}`)
      .then((res) => {
        if (cancelled) return;
        setStream(res.stream);
        setViewerCount(res.stream.viewerCount);
        setStreamStatus(res.stream.status);
        setRecordedSlug(res.stream.recordedVideoSlug);
      })
      .catch((err) => {
        if (!cancelled) {
          setError(err instanceof Error ? err.message : 'Unable to load stream.');
        }
      })
      .finally(() => {
        if (!cancelled) setLoading(false);
      });

    return () => {
      cancelled = true;
    };
  }, [idOrSlug]);

  useEffect(() => {
    if (!stream) return;

    let closed = false;
    let mediaSource: MediaSource | null = null;
    let sourceBuffer: SourceBuffer | null = null;
    let objectUrl: string | null = null;
    const queue: ArrayBuffer[] = [];
    let isAppending = false;

    const flushQueue = () => {
      if (closed || !sourceBuffer || sourceBuffer.updating || queue.length === 0) return;
      if (mediaSource?.readyState !== 'open') return;
      const next = queue.shift();
      if (!next) return;
      isAppending = true;
      try {
        sourceBuffer.appendBuffer(next);
      } catch {
        isAppending = false;
      }
    };

    const initMediaSource = (mimeType: string) => {
      if (mediaSource || typeof MediaSource === 'undefined') return;
      const candidates = [
        mimeType,
        'video/webm;codecs=vp8,opus',
        'video/webm;codecs=vp9,opus',
        'video/webm',
      ].filter(Boolean);
      const chosen = candidates.find((c) => MediaSource.isTypeSupported(c)) ?? 'video/webm';

      mediaSource = new MediaSource();
      objectUrl = URL.createObjectURL(mediaSource);
      const vid = videoRef.current;
      if (vid) {
        vid.src = objectUrl;
      }

      mediaSource.addEventListener('sourceopen', () => {
        if (closed || !mediaSource || mediaSource.readyState !== 'open') return;
        try {
          sourceBuffer = mediaSource.addSourceBuffer(chosen);
          sourceBuffer.mode = 'sequence';
          sourceBuffer.addEventListener('updateend', () => {
            isAppending = false;
            // Keep rolling 60s window in MSE buffer for long-running live streams
            if (sourceBuffer && !sourceBuffer.updating && sourceBuffer.buffered.length > 0) {
              const start = sourceBuffer.buffered.start(0);
              const end = sourceBuffer.buffered.end(sourceBuffer.buffered.length - 1);
              if (end - start > 90) {
                try {
                  sourceBuffer.remove(start, end - 45);
                  return;
                } catch {
                  // ignore eviction error
                }
              }
            }
            flushQueue();
          });
          flushQueue();
        } catch {
          // ignore unsupported codec fallback
        }
      });
    };

    const wsProto = window.location.protocol === 'https:' ? 'wss:' : 'ws:';
    const ws = new WebSocket(`${wsProto}//${window.location.host}/ws/live`);
    ws.binaryType = 'arraybuffer';
    wsRef.current = ws;

    ws.onopen = () => {
      ws.send(
        JSON.stringify({
          type: 'join',
          role: 'viewer',
          streamId: stream.id,
          token: getAuthToken(),
        })
      );
    };

    ws.onmessage = (event) => {
      if (event.data instanceof ArrayBuffer) {
        if (!mediaSource) {
          initMediaSource(stream.mimeType || 'video/webm;codecs=vp8,opus');
        }
        queue.push(event.data);
        if (!hasFrames) {
          setHasFrames(true);
          const vid = videoRef.current;
          if (vid && vid.paused) {
            void vid.play().catch(() => {
              vid.muted = true;
              setMutedPrompt(true);
              void vid.play().catch(() => {});
            });
          }
        }
        if (!isAppending) {
          flushQueue();
        }
        return;
      }

      if (typeof event.data !== 'string') return;
      try {
        const msg = JSON.parse(event.data) as Record<string, unknown>;
        if (msg.type === 'joined') {
          setViewerCount(Number(msg.viewerCount) || 0);
          if (msg.status === 'ended' || msg.status === 'removed') {
            setStreamStatus(msg.status);
          } else if (typeof msg.mimeType === 'string') {
            initMediaSource(msg.mimeType);
          }
          if (Array.isArray(msg.chatHistory)) {
            setMessages(msg.chatHistory as LiveChatMessage[]);
          }
        } else if (msg.type === 'viewer_count') {
          setViewerCount(Number(msg.viewerCount) || 0);
        } else if (msg.type === 'chat:message' && msg.message) {
          const incoming = msg.message as LiveChatMessage;
          setMessages((prev) =>
            prev.some((m) => m.id === incoming.id) ? prev : [...prev.slice(-120), incoming]
          );
        } else if (msg.type === 'stream:ended') {
          setStreamStatus(msg.status === 'removed' ? 'removed' : 'ended');
          if (typeof msg.recordedVideoSlug === 'string' && msg.recordedVideoSlug) {
            setRecordedSlug(msg.recordedVideoSlug);
          }
        }
      } catch {
        // ignore JSON parse error
      }
    };

    return () => {
      closed = true;
      ws.close();
      wsRef.current = null;
      if (objectUrl) {
        URL.revokeObjectURL(objectUrl);
      }
    };
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [stream?.id]);

  // Keep socket user auth synced if viewer logs in or out on another tab/state
  useEffect(() => {
    if (wsRef.current && wsRef.current.readyState === WebSocket.OPEN) {
      wsRef.current.send(JSON.stringify({ type: 'auth', token: getAuthToken() }));
    }
  }, [user?.id]);

  useEffect(() => {
    chatEndRef.current?.scrollIntoView({ behavior: 'smooth' });
  }, [messages.length]);

  const handleUnmute = () => {
    const vid = videoRef.current;
    if (!vid) return;
    vid.muted = false;
    setMutedPrompt(false);
    void vid.play().catch(() => {});
  };

  const handleSendChat = (e: FormEvent) => {
    e.preventDefault();
    if (!user) {
      navigate(`/auth?next=${encodeURIComponent(`/live/${idOrSlug}`)}`);
      return;
    }
    const trimmed = chatText.trim();
    if (!trimmed || !wsRef.current || wsRef.current.readyState !== WebSocket.OPEN) return;
    wsRef.current.send(JSON.stringify({ type: 'chat', body: trimmed }));
    setChatText('');
  };

  const shareUrl = stream
    ? `${window.location.origin}/live/${encodeURIComponent(stream.slug)}`
    : window.location.href;

  const handleCopyShare = async () => {
    try {
      await navigator.clipboard.writeText(shareUrl);
      setCopied(true);
      showToast(t.watch.toastCopied, 'success');
      window.setTimeout(() => setCopied(false), 2000);
    } catch {
      showToast(t.watch.toastCopyFallback, 'info');
    }
  };

  if (loading) {
    return (
      <div className="mx-auto max-w-7xl px-4 sm:px-6 pt-6 animate-pulse">
        <div className="grid grid-cols-1 lg:grid-cols-12 gap-6">
          <div className="lg:col-span-8 aspect-video rounded-2xl bg-zinc-200 dark:bg-zinc-800" />
          <div className="lg:col-span-4 h-[460px] rounded-2xl bg-zinc-200 dark:bg-zinc-800" />
        </div>
      </div>
    );
  }

  if (error || !stream) {
    return (
      <div className="mx-auto max-w-lg px-4 py-20 text-center">
        <h1 className="font-display text-2xl font-bold text-zinc-950 dark:text-white">
          {t.live.streamUnavailableTitle}
        </h1>
        <p className="mt-2 text-sm text-zinc-600 dark:text-zinc-400">
          {error ?? t.live.streamUnavailableDesc}
        </p>
        <button
          type="button"
          onClick={() => navigate('/live')}
          className="mt-6 rounded-xl bg-zinc-950 dark:bg-zinc-100 px-5 py-2.5 text-sm font-medium text-white dark:text-zinc-950"
        >
          {t.watch.backToHome}
        </button>
      </div>
    );
  }

  return (
    <div className="mx-auto max-w-7xl px-4 sm:px-6 pt-4 md:pt-7">
      <div className="grid grid-cols-1 lg:grid-cols-12 gap-7">
        {/* Left: Live video player + stream metadata */}
        <div className="lg:col-span-8 min-w-0">
          <div className="relative overflow-hidden rounded-2xl bg-black aspect-video border border-zinc-200 dark:border-zinc-800">
            <video
              ref={videoRef}
              controls
              autoPlay
              playsInline
              className="h-full w-full object-contain"
            />

            {streamStatus === 'live' && !hasFrames && (
              <div className="pointer-events-none absolute inset-0 flex flex-col items-center justify-center bg-black/70 p-6 text-center text-white">
                <Radio className="h-8 w-8 text-rose-500 animate-pulse mb-2" />
                <p className="text-sm font-medium">{t.live.bufferingStream}</p>
              </div>
            )}

            {streamStatus !== 'live' && (
              <div className="absolute inset-0 flex flex-col items-center justify-center bg-black/85 p-6 text-center text-white">
                <p className="font-display text-lg font-bold">{t.live.streamEndedTitle}</p>
                <p className="mt-1 text-sm text-zinc-300">{t.live.streamEndedDesc}</p>
                {recordedSlug && (
                  <button
                    type="button"
                    onClick={() => navigate(`/watch/${encodeURIComponent(recordedSlug)}`)}
                    className="mt-5 inline-flex items-center gap-2 rounded-xl bg-rose-600 px-5 py-2.5 text-sm font-semibold text-white hover:bg-rose-700"
                  >
                    <Play className="h-4 w-4 fill-current" />
                    <span>{t.live.watchReplay}</span>
                  </button>
                )}
              </div>
            )}

            {mutedPrompt && streamStatus === 'live' && (
              <button
                type="button"
                onClick={handleUnmute}
                className="absolute top-3 right-3 inline-flex items-center gap-1.5 rounded-lg bg-black/80 px-3 py-1.5 text-xs font-semibold text-white hover:bg-black"
              >
                <Volume2 className="h-3.5 w-3.5" />
                <span>{t.live.tapToUnmute}</span>
              </button>
            )}
          </div>

          <div className="mt-4 flex flex-wrap items-center gap-2.5">
            {streamStatus === 'live' ? (
              <span className="inline-flex items-center gap-1.5 rounded-md bg-rose-600 px-2.5 py-1 text-xs font-bold text-white">
                <span className="h-1.5 w-1.5 rounded-full bg-white animate-pulse" />
                {t.live.liveNowBadge}
              </span>
            ) : (
              <span className="rounded-md bg-zinc-200 dark:bg-zinc-800 px-2.5 py-1 text-xs font-semibold text-zinc-700 dark:text-zinc-300">
                {t.live.endedBadge}
              </span>
            )}
            <span className="text-xs font-medium text-zinc-600 dark:text-zinc-400">
              {t.categories[stream.category] ?? stream.category}
            </span>
          </div>

          <h1 className="mt-2 font-display text-xl sm:text-2xl font-bold tracking-tight text-zinc-950 dark:text-white">
            {stream.title}
          </h1>

          <div className="mt-4 flex flex-col sm:flex-row sm:items-center justify-between gap-4 pb-5 border-b border-zinc-200 dark:border-zinc-800">
            <a
              href={`/channel/${encodeURIComponent(stream.creator.username)}`}
              onClick={(e) => {
                e.preventDefault();
                navigate(`/channel/${encodeURIComponent(stream.creator.username)}`);
              }}
              className="flex items-center gap-3 min-w-0 group"
            >
              <Avatar
                src={stream.creator.avatarUrl}
                name={stream.creator.displayName}
                size="md"
              />
              <div className="min-w-0">
                <p className="truncate font-display text-sm font-bold text-zinc-950 dark:text-white group-hover:text-rose-600 dark:group-hover:text-rose-400">
                  {stream.creator.displayName}
                </p>
                <p className="text-xs text-zinc-500 dark:text-zinc-400">
                  @{stream.creator.username} · {formatRelativeDate(stream.startedAt, lang)}
                </p>
              </div>
            </a>

            <div className="flex flex-wrap items-center gap-2">
              <span className="inline-flex h-10 items-center gap-1.5 rounded-xl bg-zinc-100 dark:bg-[#171B24] px-3.5 text-sm font-medium text-zinc-800 dark:text-zinc-200 tabular-nums">
                <Eye className="h-4 w-4 text-zinc-500" />
                {t.live.viewersCount(viewerCount)}
              </span>

              <button
                type="button"
                onClick={() => setShareOpen(true)}
                className="inline-flex h-10 items-center gap-2 rounded-xl bg-zinc-100 dark:bg-[#171B24] px-4 text-sm font-medium text-zinc-800 dark:text-zinc-200 hover:bg-zinc-200 dark:hover:bg-[#1F2430]"
              >
                <Share2 className="h-4 w-4" />
                <span>{t.watch.share}</span>
              </button>
            </div>
          </div>

          {stream.description && (
            <div className="mt-4 rounded-2xl bg-zinc-100/80 dark:bg-[#12151C] p-4 text-sm text-zinc-700 dark:text-zinc-300 whitespace-pre-wrap">
              {stream.description}
            </div>
          )}
        </div>

        {/* Right: Live Chat Panel */}
        <aside className="lg:col-span-4">
          <div className="flex h-[520px] flex-col rounded-2xl border border-zinc-200 dark:border-zinc-800 bg-white dark:bg-[#12151C] overflow-hidden">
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
                disabled={streamStatus !== 'live'}
                value={chatText}
                onChange={(e) => setChatText(e.target.value)}
                onFocus={() => {
                  if (!user) navigate(`/auth?next=${encodeURIComponent(`/live/${idOrSlug}`)}`);
                }}
                placeholder={user ? t.live.chatPlaceholder : t.live.signInChatPlaceholder}
                className="h-10 flex-1 rounded-xl border border-zinc-200 dark:border-zinc-800 bg-zinc-50 dark:bg-[#0B0D11] px-3 text-sm text-zinc-950 dark:text-zinc-100 disabled:opacity-50"
              />
              <button
                type="submit"
                disabled={streamStatus !== 'live' || (!chatText.trim() && Boolean(user))}
                className="inline-flex h-10 items-center gap-1.5 rounded-xl bg-rose-600 px-3.5 text-xs font-semibold text-white hover:bg-rose-700 disabled:opacity-40"
              >
                <Send className="h-3.5 w-3.5" />
                <span>{t.live.sendChat}</span>
              </button>
            </form>
          </div>
        </aside>
      </div>

      {/* Share Modal */}
      {shareOpen && (
        <div
          role="dialog"
          aria-modal="true"
          className="fixed inset-0 z-50 flex items-center justify-center bg-black/60 p-4 backdrop-blur-xs"
          onClick={() => setShareOpen(false)}
        >
          <div
            onClick={(e) => e.stopPropagation()}
            className="w-full max-w-md rounded-2xl border border-zinc-200 dark:border-zinc-800 bg-white dark:bg-[#141821] p-6 shadow-xl"
          >
            <div className="flex items-center justify-between">
              <h2 className="font-display text-lg font-bold text-zinc-950 dark:text-white">
                {t.live.shareStreamTitle}
              </h2>
              <button
                type="button"
                onClick={() => setShareOpen(false)}
                className="rounded-lg p-1 text-zinc-500 hover:bg-zinc-100 dark:hover:bg-zinc-800"
              >
                <X className="h-4 w-4" />
              </button>
            </div>
            <p className="mt-1 text-xs text-zinc-500 dark:text-zinc-400">
              {t.live.shareStreamSubtitle}
            </p>
            <div className="mt-4 flex items-center gap-2">
              <input
                type="text"
                readOnly
                value={shareUrl}
                onFocus={(e) => e.currentTarget.select()}
                className="h-10 flex-1 rounded-xl border border-zinc-200 dark:border-zinc-700 bg-zinc-50 dark:bg-[#0B0D11] px-3 font-mono text-xs text-zinc-900 dark:text-zinc-100"
              />
              <button
                type="button"
                onClick={() => void handleCopyShare()}
                className="inline-flex h-10 items-center gap-1.5 rounded-xl bg-rose-600 px-4 text-xs font-semibold text-white hover:bg-rose-700"
              >
                {copied ? <Check className="h-3.5 w-3.5" /> : <Copy className="h-3.5 w-3.5" />}
                {copied ? t.watch.copied : t.watch.copy}
              </button>
            </div>
          </div>
        </div>
      )}
    </div>
  );
}
