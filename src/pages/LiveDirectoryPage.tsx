import { useCallback, useEffect, useState } from 'react';
import { Eye, Play, Radio, Tv } from 'lucide-react';
import { Avatar } from '../components/Avatar.tsx';
import { useLanguage } from '../context/LanguageContext.tsx';
import { useRouter } from '../context/RouterContext.tsx';
import { apiRequest } from '../lib/api.ts';
import { formatRelativeDate, isSafeMediaUrl } from '../lib/format.ts';
import type { LiveStreamItem } from '../types.ts';

export function LiveDirectoryPage() {
  const { lang, t } = useLanguage();
  const { navigate } = useRouter();

  const [streams, setStreams] = useState<LiveStreamItem[]>([]);
  const [loading, setLoading] = useState(true);
  const [error, setError] = useState<string | null>(null);

  const loadStreams = useCallback(async () => {
    setError(null);
    try {
      const data = await apiRequest<{ streams: LiveStreamItem[] }>(
        '/api/streams?includeEnded=1'
      );
      setStreams(data.streams);
    } catch (err) {
      setError(err instanceof Error ? err.message : 'Unable to load live streams.');
    } finally {
      setLoading(false);
    }
  }, []);

  useEffect(() => {
    void loadStreams();
    const timer = window.setInterval(() => {
      void loadStreams();
    }, 15000);
    return () => window.clearInterval(timer);
  }, [loadStreams]);

  const activeStreams = streams.filter((s) => s.status === 'live');
  const endedStreams = streams.filter((s) => s.status === 'ended');

  return (
    <div className="mx-auto max-w-7xl px-4 sm:px-6 pt-6 md:pt-10">
      <div className="flex flex-col sm:flex-row sm:items-end justify-between gap-4 pb-6 border-b border-zinc-200 dark:border-zinc-800">
        <div>
          <h1 className="font-display text-2xl font-bold tracking-tight text-zinc-950 dark:text-white">
            {t.live.directoryTitle}
          </h1>
          <p className="mt-1 text-sm text-zinc-600 dark:text-zinc-400">
            {t.live.directorySubtitle}
          </p>
        </div>

        <button
          type="button"
          onClick={() => navigate('/go-live')}
          className="inline-flex min-h-[42px] shrink-0 items-center gap-2 self-start sm:self-auto rounded-xl bg-rose-600 px-5 py-2.5 text-sm font-semibold text-white hover:bg-rose-700 active:scale-[0.98] transition-all"
        >
          <Radio className="h-4 w-4" />
          <span>{t.live.goLiveButton}</span>
        </button>
      </div>

      {loading && (
        <div className="mt-8 grid grid-cols-1 sm:grid-cols-2 lg:grid-cols-3 gap-6">
          {Array.from({ length: 3 }).map((_, i) => (
            <div key={i} className="animate-pulse">
              <div className="aspect-video w-full rounded-xl bg-zinc-200 dark:bg-zinc-800" />
              <div className="mt-3 flex gap-3">
                <div className="h-9 w-9 rounded-full bg-zinc-200 dark:bg-zinc-800" />
                <div className="flex-1 space-y-2">
                  <div className="h-4 w-4/5 rounded bg-zinc-200 dark:bg-zinc-800" />
                  <div className="h-3 w-1/2 rounded bg-zinc-200 dark:bg-zinc-800" />
                </div>
              </div>
            </div>
          ))}
        </div>
      )}

      {!loading && error && (
        <div className="mt-8 rounded-2xl border border-zinc-200 dark:border-zinc-800 p-8 text-center">
          <p className="text-sm text-zinc-700 dark:text-zinc-300">{error}</p>
          <button
            type="button"
            onClick={() => void loadStreams()}
            className="mt-4 rounded-lg bg-zinc-950 dark:bg-zinc-100 px-4 py-2 text-xs font-medium text-white dark:text-zinc-950"
          >
            {t.home.tryAgain}
          </button>
        </div>
      )}

      {!loading && !error && (
        <>
          <section className="mt-8" aria-label={t.live.activeStreamsHeading}>
            <div className="mb-4 flex items-center gap-2">
              <span className="h-2.5 w-2.5 rounded-full bg-rose-600 animate-pulse" />
              <h2 className="font-display text-lg font-bold text-zinc-950 dark:text-white">
                {t.live.activeStreamsHeading}
              </h2>
            </div>

            {activeStreams.length === 0 ? (
              <div className="rounded-2xl border border-dashed border-zinc-300 dark:border-zinc-800 px-6 py-12 text-center">
                <Tv className="mx-auto h-7 w-7 text-zinc-400" />
                <p className="mt-3 font-display text-base font-semibold text-zinc-950 dark:text-white">
                  {t.live.noActiveTitle}
                </p>
                <p className="mt-1 text-sm text-zinc-500 dark:text-zinc-400">
                  {t.live.noActiveDesc}
                </p>
                <button
                  type="button"
                  onClick={() => navigate('/go-live')}
                  className="mt-5 inline-flex items-center gap-2 rounded-xl bg-rose-600 px-5 py-2.5 text-sm font-semibold text-white hover:bg-rose-700 transition-colors"
                >
                  <Radio className="h-4 w-4" />
                  <span>{t.live.goLiveButton}</span>
                </button>
              </div>
            ) : (
              <div className="grid grid-cols-1 sm:grid-cols-2 lg:grid-cols-3 gap-x-6 gap-y-8">
                {activeStreams.map((stream) => (
                  <article key={stream.id} className="group">
                    <a
                      href={`/live/${encodeURIComponent(stream.slug)}`}
                      onClick={(e) => {
                        e.preventDefault();
                        navigate(`/live/${encodeURIComponent(stream.slug)}`);
                      }}
                      className="relative block aspect-video overflow-hidden rounded-xl bg-zinc-900"
                    >
                      {isSafeMediaUrl(stream.thumbnailUrl) ? (
                        <img
                          src={stream.thumbnailUrl}
                          alt={stream.title}
                          className="h-full w-full object-cover transition-transform duration-300 group-hover:scale-[1.03]"
                        />
                      ) : (
                        <div className="flex h-full w-full items-center justify-center bg-gradient-to-br from-rose-950 via-zinc-900 to-zinc-950 text-white/80">
                          <Radio className="h-9 w-9 text-rose-500" />
                        </div>
                      )}
                      <div className="absolute top-2.5 left-2.5 inline-flex items-center gap-1.5 rounded-md bg-rose-600 px-2 py-0.5 text-[11px] font-bold tracking-wide text-white shadow-sm">
                        <span className="h-1.5 w-1.5 rounded-full bg-white animate-pulse" />
                        {t.live.liveNowBadge}
                      </div>
                      <div className="absolute bottom-2.5 right-2.5 inline-flex items-center gap-1 rounded-md bg-black/75 px-2 py-0.5 text-xs font-medium text-white tabular-nums">
                        <Eye className="h-3 w-3" />
                        {stream.viewerCount}
                      </div>
                    </a>

                    <div className="mt-3 flex gap-3">
                      <a
                        href={`/channel/${encodeURIComponent(stream.creator.username)}`}
                        onClick={(e) => {
                          e.preventDefault();
                          navigate(`/channel/${encodeURIComponent(stream.creator.username)}`);
                        }}
                        className="shrink-0"
                      >
                        <Avatar
                          src={stream.creator.avatarUrl}
                          name={stream.creator.displayName}
                          size="sm"
                        />
                      </a>
                      <div className="min-w-0">
                        <a
                          href={`/live/${encodeURIComponent(stream.slug)}`}
                          onClick={(e) => {
                            e.preventDefault();
                            navigate(`/live/${encodeURIComponent(stream.slug)}`);
                          }}
                          className="block truncate font-display text-sm font-semibold text-zinc-950 dark:text-zinc-100 group-hover:text-rose-600 dark:group-hover:text-rose-400"
                        >
                          {stream.title}
                        </a>
                        <p className="mt-0.5 text-xs text-zinc-500 dark:text-zinc-400 truncate">
                          {stream.creator.displayName} · {t.categories[stream.category] ?? stream.category}
                        </p>
                        <p className="text-xs text-zinc-500 dark:text-zinc-400 tabular-nums">
                          {t.live.viewersCount(stream.viewerCount)} · {formatRelativeDate(stream.startedAt, lang)}
                        </p>
                      </div>
                    </div>
                  </article>
                ))}
              </div>
            )}
          </section>

          {endedStreams.length > 0 && (
            <section className="mt-12" aria-label={t.live.recentReplaysHeading}>
              <h2 className="mb-4 font-display text-lg font-bold text-zinc-950 dark:text-white">
                {t.live.recentReplaysHeading}
              </h2>
              <div className="grid grid-cols-1 sm:grid-cols-2 lg:grid-cols-3 gap-x-6 gap-y-8">
                {endedStreams.map((stream) => {
                  const targetHref = stream.recordedVideoSlug
                    ? `/watch/${encodeURIComponent(stream.recordedVideoSlug)}`
                    : `/live/${encodeURIComponent(stream.slug)}`;
                  return (
                    <article key={stream.id} className="group">
                      <a
                        href={targetHref}
                        onClick={(e) => {
                          e.preventDefault();
                          navigate(targetHref);
                        }}
                        className="relative block aspect-video overflow-hidden rounded-xl bg-zinc-200 dark:bg-zinc-900"
                      >
                        {isSafeMediaUrl(stream.thumbnailUrl) ? (
                          <img
                            src={stream.thumbnailUrl}
                            alt={stream.title}
                            className="h-full w-full object-cover transition-transform duration-300 group-hover:scale-[1.02]"
                          />
                        ) : (
                          <div className="flex h-full w-full items-center justify-center bg-zinc-100 dark:bg-[#151922] text-zinc-500">
                            <Play className="h-8 w-8" />
                          </div>
                        )}
                        <span className="absolute top-2.5 left-2.5 rounded-md bg-black/75 px-2 py-0.5 text-[11px] font-medium text-white">
                          {t.live.endedBadge}
                        </span>
                      </a>

                      <div className="mt-3 flex gap-3">
                        <Avatar
                          src={stream.creator.avatarUrl}
                          name={stream.creator.displayName}
                          size="sm"
                        />
                        <div className="min-w-0 flex-1">
                          <a
                            href={targetHref}
                            onClick={(e) => {
                              e.preventDefault();
                              navigate(targetHref);
                            }}
                            className="block truncate font-display text-sm font-semibold text-zinc-950 dark:text-zinc-100 group-hover:text-rose-600 dark:group-hover:text-rose-400"
                          >
                            {stream.title}
                          </a>
                          <p className="mt-0.5 text-xs text-zinc-500 dark:text-zinc-400 truncate">
                            {stream.creator.displayName} · {t.live.peakViewersCount(stream.peakViewers)}
                          </p>
                          <p className="text-xs text-zinc-500 dark:text-zinc-400">
                            {formatRelativeDate(stream.endedAt ?? stream.startedAt, lang)}
                            {stream.recordedVideoSlug && ` · ${t.live.watchReplay}`}
                          </p>
                        </div>
                      </div>
                    </article>
                  );
                })}
              </div>
            </section>
          )}
        </>
      )}
    </div>
  );
}
