import { useCallback, useEffect, useState, type FormEvent } from 'react';
import { Eye, Play, Radio, Search, Upload } from 'lucide-react';
import { Avatar } from '../components/Avatar.tsx';
import { VideoCard } from '../components/VideoCard.tsx';
import { useLanguage } from '../context/LanguageContext.tsx';
import { useRouter } from '../context/RouterContext.tsx';
import { apiRequest } from '../lib/api.ts';
import {
  formatCompactNumber,
  formatDuration,
  formatRelativeDate,
  isSafeMediaUrl,
} from '../lib/format.ts';
import { VIDEO_CATEGORIES, type LiveStreamItem, type VideoItem } from '../types.ts';

type SortMode = 'latest' | 'popular' | 'liked';

export function HomePage() {
  const { navigate } = useRouter();
  const { lang, t } = useLanguage();
  const [videos, setVideos] = useState<VideoItem[]>([]);
  const [liveStreams, setLiveStreams] = useState<LiveStreamItem[]>([]);
  const [category, setCategory] = useState<string>('All');
  const [sort, setSort] = useState<SortMode>('latest');
  const [quickQuery, setQuickQuery] = useState('');
  const [loading, setLoading] = useState(true);
  const [error, setError] = useState<string | null>(null);

  const loadVideos = useCallback(async () => {
    setLoading(true);
    setError(null);
    try {
      const params = new URLSearchParams();
      if (category !== 'All') params.set('category', category);
      if (sort !== 'latest') params.set('sort', sort);
      const [videoData, streamData] = await Promise.all([
        apiRequest<{ videos: VideoItem[] }>(
          `/api/videos${params.toString() ? `?${params.toString()}` : ''}`
        ),
        apiRequest<{ streams: LiveStreamItem[] }>('/api/streams').catch(() => ({
          streams: [] as LiveStreamItem[],
        })),
      ]);
      setVideos(videoData.videos);
      setLiveStreams(streamData.streams);
    } catch (err) {
      setError(err instanceof Error ? err.message : 'Unable to load videos.');
    } finally {
      setLoading(false);
    }
  }, [category, sort]);

  useEffect(() => {
    void loadVideos();
  }, [loadVideos]);

  const handleQuickSearch = (e: FormEvent) => {
    e.preventDefault();
    const trimmed = quickQuery.trim();
    navigate(trimmed ? `/search?q=${encodeURIComponent(trimmed)}` : '/search');
  };

  const showSpotlight = !loading && !error && category === 'All' && sort === 'latest' && videos.length > 0;
  const featured = showSpotlight ? videos[0] : null;
  const feedVideos = showSpotlight ? videos.slice(1) : videos;

  return (
    <div className="mx-auto max-w-7xl px-4 sm:px-6 pt-5 md:pt-8">
      {/* Toolbar: Search + Sort */}
      <div className="flex flex-col sm:flex-row sm:items-center justify-between gap-3 pb-4">
        <form onSubmit={handleQuickSearch} className="relative flex-1 max-w-md">
          <Search className="pointer-events-none absolute left-3.5 top-1/2 -translate-y-1/2 h-4 w-4 text-zinc-400" />
          <input
            type="search"
            value={quickQuery}
            onChange={(e) => setQuickQuery(e.target.value)}
            placeholder={t.home.searchPlaceholder}
            aria-label={t.home.searchPlaceholder}
            className="h-10 w-full rounded-xl border border-zinc-200 dark:border-zinc-800 bg-zinc-50 dark:bg-[#13161D] pl-10 pr-4 text-sm text-zinc-950 dark:text-zinc-100 placeholder:text-zinc-500 dark:placeholder:text-zinc-400 focus:border-zinc-400 dark:focus:border-zinc-600 focus:bg-white dark:focus:bg-[#161A23] transition-colors"
          />
        </form>

        <div className="flex flex-wrap items-center gap-2 self-start sm:self-auto">
          <div className="flex items-center gap-1 rounded-xl bg-zinc-100 dark:bg-[#13161D] p-1">
            {(
              [
                { id: 'latest', label: t.home.sortLatest },
                { id: 'popular', label: t.home.sortPopular },
                { id: 'liked', label: t.home.sortLiked },
              ] as const
            ).map((item) => (
              <button
                key={item.id}
                type="button"
                onClick={() => setSort(item.id)}
                className={`rounded-lg px-3 py-1.5 text-xs font-medium whitespace-nowrap shrink-0 transition-colors ${
                  sort === item.id
                    ? 'bg-white dark:bg-[#202531] text-zinc-950 dark:text-white shadow-sm'
                    : 'text-zinc-600 dark:text-zinc-400 hover:text-zinc-950 dark:hover:text-zinc-200'
                }`}
              >
                {item.label}
              </button>
            ))}
          </div>

          <button
            type="button"
            onClick={() => navigate('/go-live')}
            className="inline-flex h-9 items-center gap-1.5 rounded-xl bg-rose-600 px-3.5 text-xs font-semibold text-white hover:bg-rose-700 transition-colors whitespace-nowrap shrink-0"
          >
            <Radio className="h-3.5 w-3.5" />
            <span>{t.home.goLiveCta}</span>
          </button>
        </div>
      </div>

      {/* Category Filter Row (interactive button tabs) */}
      <div
        role="tablist"
        aria-label="Filter videos by category"
        className="no-scrollbar flex items-center gap-2 overflow-x-auto pb-5 border-b border-zinc-200 dark:border-zinc-800/90"
      >
        {VIDEO_CATEGORIES.map((cat) => {
          const active = category === cat;
          return (
            <button
              key={cat}
              role="tab"
              aria-selected={active}
              type="button"
              onClick={() => setCategory(cat)}
              className={`min-h-[36px] rounded-lg px-3.5 py-1.5 text-xs font-medium whitespace-nowrap shrink-0 transition-colors ${
                active
                  ? 'bg-zinc-950 text-white dark:bg-zinc-100 dark:text-zinc-950'
                  : 'bg-zinc-100 text-zinc-700 hover:bg-zinc-200 dark:bg-[#151922] dark:text-zinc-300 dark:hover:bg-[#1E2430]'
              }`}
            >
              {t.categories[cat] ?? cat}
            </button>
          );
        })}
      </div>

      {/* Active Live Streams Banner */}
      {!loading && liveStreams.length > 0 && (
        <section aria-label={t.home.liveNowHeading} className="mt-6">
          <div className="mb-3 flex items-center justify-between gap-4">
            <div className="flex items-center gap-2">
              <span className="h-2.5 w-2.5 rounded-full bg-rose-600 animate-pulse" />
              <h2 className="font-display text-base font-bold text-zinc-950 dark:text-white">
                {t.home.liveNowHeading}
              </h2>
            </div>
            <button
              type="button"
              onClick={() => navigate('/live')}
              className="text-xs font-medium text-rose-600 dark:text-rose-400 hover:underline"
            >
              {t.home.viewAllLive}
            </button>
          </div>
          <div className="grid grid-cols-1 sm:grid-cols-2 lg:grid-cols-3 gap-5">
            {liveStreams.slice(0, 3).map((stream) => (
              <a
                key={stream.id}
                href={`/live/${encodeURIComponent(stream.slug)}`}
                onClick={(e) => {
                  e.preventDefault();
                  navigate(`/live/${encodeURIComponent(stream.slug)}`);
                }}
                className="group flex items-center gap-3.5 rounded-xl border border-zinc-200 dark:border-zinc-800 bg-zinc-50/70 dark:bg-[#12151C] p-3 hover:border-rose-300 dark:hover:border-rose-800/70 transition-colors"
              >
                <div className="relative h-16 w-28 shrink-0 overflow-hidden rounded-lg bg-zinc-900">
                  {isSafeMediaUrl(stream.thumbnailUrl) ? (
                    <img
                      src={stream.thumbnailUrl}
                      alt={stream.title}
                      className="h-full w-full object-cover"
                    />
                  ) : (
                    <div className="flex h-full w-full items-center justify-center bg-gradient-to-br from-rose-950 to-zinc-900">
                      <Radio className="h-5 w-5 text-rose-500" />
                    </div>
                  )}
                  <span className="absolute top-1 left-1 rounded bg-rose-600 px-1.5 py-0.5 text-[10px] font-bold text-white">
                    {t.live.liveNowBadge}
                  </span>
                </div>
                <div className="min-w-0 flex-1">
                  <p className="truncate font-display text-sm font-semibold text-zinc-950 dark:text-white group-hover:text-rose-600 dark:group-hover:text-rose-400">
                    {stream.title}
                  </p>
                  <p className="truncate text-xs text-zinc-500 dark:text-zinc-400">
                    {stream.creator.displayName}
                  </p>
                  <p className="mt-0.5 inline-flex items-center gap-1 text-[11px] text-zinc-500 dark:text-zinc-400 tabular-nums">
                    <Eye className="h-3 w-3" />
                    {t.home.watchingNow(stream.viewerCount)}
                  </p>
                </div>
              </a>
            ))}
          </div>
        </section>
      )}

      {/* Featured Latest Spotlight */}
      {featured && (
        <section aria-label="Featured video" className="mt-6 md:mt-8">
          <div className="grid grid-cols-1 lg:grid-cols-12 gap-6 items-stretch">
            <a
              href={`/watch/${encodeURIComponent(featured.slug)}`}
              onClick={(e) => {
                e.preventDefault();
                navigate(`/watch/${encodeURIComponent(featured.slug)}`);
              }}
              className="group relative lg:col-span-8 overflow-hidden rounded-2xl bg-zinc-200 dark:bg-[#151922] aspect-video lg:aspect-auto lg:min-h-[380px]"
            >
              {isSafeMediaUrl(featured.thumbnailUrl) && (
                <img
                  src={featured.thumbnailUrl}
                  alt={featured.title}
                  referrerPolicy="no-referrer"
                  className="h-full w-full object-cover transition-transform duration-500 ease-out group-hover:scale-[1.02]"
                />
              )}
              <div className="absolute inset-0 bg-gradient-to-t from-black/70 via-black/15 to-transparent" />
              <div className="absolute bottom-4 left-4 right-4 flex items-center justify-between gap-4">
                <span className="inline-flex items-center gap-2 rounded-lg bg-rose-600 px-3.5 py-2 text-xs font-semibold text-white shadow-sm group-hover:bg-rose-700 transition-colors">
                  <Play className="h-3.5 w-3.5 fill-current" />
                  {t.home.watchNow}
                </span>
                {featured.durationSeconds > 0 && (
                  <span className="rounded bg-black/75 px-2 py-1 font-mono text-xs tabular-nums text-white">
                    {formatDuration(featured.durationSeconds)}
                  </span>
                )}
              </div>
            </a>

            <div className="lg:col-span-4 flex flex-col justify-between rounded-2xl border border-zinc-200 dark:border-zinc-800/90 bg-zinc-50/70 dark:bg-[#12151C] p-6">
              <div>
                <p className="text-xs font-medium text-rose-600 dark:text-rose-400">
                  {t.home.latestUpload} · {t.categories[featured.category] ?? featured.category}
                </p>
                <a
                  href={`/watch/${encodeURIComponent(featured.slug)}`}
                  onClick={(e) => {
                    e.preventDefault();
                    navigate(`/watch/${encodeURIComponent(featured.slug)}`);
                  }}
                  className="mt-2 block font-display text-2xl font-bold leading-tight tracking-tight text-zinc-950 dark:text-white hover:text-rose-600 dark:hover:text-rose-400 transition-colors"
                >
                  {featured.title}
                </a>
                <p className="mt-3 text-sm leading-relaxed text-zinc-600 dark:text-zinc-400 line-clamp-4">
                  {featured.description || t.home.watchFallbackDesc}
                </p>
              </div>

              <div className="mt-6 pt-5 border-t border-zinc-200 dark:border-zinc-800 flex items-center justify-between gap-3">
                <a
                  href={`/channel/${encodeURIComponent(featured.creator.username)}`}
                  onClick={(e) => {
                    e.preventDefault();
                    navigate(`/channel/${encodeURIComponent(featured.creator.username)}`);
                  }}
                  className="flex items-center gap-3 min-w-0 group"
                >
                  <Avatar
                    src={featured.creator.avatarUrl}
                    name={featured.creator.displayName}
                    size="md"
                  />
                  <div className="min-w-0">
                    <p className="truncate text-sm font-semibold text-zinc-950 dark:text-zinc-100 group-hover:text-rose-600 dark:group-hover:text-rose-400 transition-colors">
                      {featured.creator.displayName}
                    </p>
                    <p className="text-xs text-zinc-500 dark:text-zinc-400 tabular-nums">
                      {formatCompactNumber(featured.viewsCount)} {t.home.views} · {formatRelativeDate(featured.createdAt, lang)}
                    </p>
                  </div>
                </a>
              </div>
            </div>
          </div>
        </section>
      )}

      {/* Video Grid Section */}
      <section aria-label="Video feed" className="mt-8 md:mt-10">
        <div className="mb-5 flex items-baseline justify-between gap-4">
          <h1 className="font-display text-xl font-bold tracking-tight text-zinc-950 dark:text-white">
            {category === 'All' ? t.home.recentVideos : (t.categories[category] ?? category)}
          </h1>
          {!loading && !error && (
            <span className="text-xs text-zinc-500 dark:text-zinc-400 tabular-nums">
              {videos.length} {videos.length === 1 ? t.home.videoSingular : t.home.videoPlural}
            </span>
          )}
        </div>

        {loading && (
          <div className="grid grid-cols-1 sm:grid-cols-2 lg:grid-cols-3 gap-x-6 gap-y-8">
            {Array.from({ length: 6 }).map((_, idx) => (
              <div key={idx} className="animate-pulse">
                <div className="aspect-video w-full rounded-xl bg-zinc-200 dark:bg-zinc-800" />
                <div className="mt-3 flex gap-3">
                  <div className="h-9 w-9 shrink-0 rounded-full bg-zinc-200 dark:bg-zinc-800" />
                  <div className="flex-1 space-y-2">
                    <div className="h-4 w-5/6 rounded bg-zinc-200 dark:bg-zinc-800" />
                    <div className="h-3 w-1/2 rounded bg-zinc-200 dark:bg-zinc-800" />
                  </div>
                </div>
              </div>
            ))}
          </div>
        )}

        {!loading && error && (
          <div className="rounded-2xl border border-zinc-200 dark:border-zinc-800 p-8 text-center">
            <p className="text-sm text-zinc-700 dark:text-zinc-300">{error}</p>
            <button
              type="button"
              onClick={() => void loadVideos()}
              className="mt-4 rounded-lg bg-zinc-950 dark:bg-zinc-100 px-4 py-2 text-xs font-medium text-white dark:text-zinc-950"
            >
              {t.home.tryAgain}
            </button>
          </div>
        )}

        {!loading && !error && videos.length === 0 && (
          <div className="rounded-2xl border border-dashed border-zinc-300 dark:border-zinc-800 px-6 py-14 text-center">
            <p className="font-display text-base font-semibold text-zinc-950 dark:text-white">
              {t.home.emptyTitle(t.categories[category] ?? category)}
            </p>
            <p className="mt-1 text-sm text-zinc-500 dark:text-zinc-400">
              {t.home.emptySubtitle}
            </p>
            <div className="mt-5 flex items-center justify-center gap-3">
              {category !== 'All' && (
                <button
                  type="button"
                  onClick={() => setCategory('All')}
                  className="rounded-lg border border-zinc-300 dark:border-zinc-700 px-4 py-2 text-sm font-medium text-zinc-700 dark:text-zinc-200 hover:bg-zinc-100 dark:hover:bg-zinc-800 transition-colors"
                >
                  {t.home.viewAll}
                </button>
              )}
              <button
                type="button"
                onClick={() => navigate('/upload')}
                className="inline-flex items-center gap-2 rounded-lg bg-rose-600 px-4 py-2 text-sm font-medium text-white hover:bg-rose-700 transition-colors"
              >
                <Upload className="h-4 w-4" />
                {t.home.uploadVideo}
              </button>
            </div>
          </div>
        )}

        {!loading && !error && feedVideos.length > 0 && (
          <div className="grid grid-cols-1 sm:grid-cols-2 lg:grid-cols-3 gap-x-6 gap-y-9">
            {feedVideos.map((video) => (
              <VideoCard key={video.id} video={video} showCategory={category === 'All'} />
            ))}
          </div>
        )}
      </section>
    </div>
  );
}
