import { useCallback, useEffect, useState, type FormEvent } from 'react';
import { Search, X } from 'lucide-react';
import { VideoCard } from '../components/VideoCard.tsx';
import { useLanguage } from '../context/LanguageContext.tsx';
import { useRouter } from '../context/RouterContext.tsx';
import { apiRequest } from '../lib/api.ts';
import { VIDEO_CATEGORIES, type VideoItem } from '../types.ts';

type SortMode = 'latest' | 'popular' | 'liked';

export function SearchPage() {
  const { route, navigate } = useRouter();
  const { t } = useLanguage();
  const initialQuery = route.params.get('q') ?? '';

  const [input, setInput] = useState(initialQuery);
  const [query, setQuery] = useState(initialQuery);
  const [category, setCategory] = useState('All');
  const [sort, setSort] = useState<SortMode>('latest');
  const [videos, setVideos] = useState<VideoItem[]>([]);
  const [loading, setLoading] = useState(true);
  const [error, setError] = useState<string | null>(null);

  useEffect(() => {
    const urlQ = route.params.get('q') ?? '';
    setInput(urlQ);
    setQuery(urlQ);
  }, [route.search, route.params]);

  const runSearch = useCallback(async () => {
    setLoading(true);
    setError(null);
    try {
      const params = new URLSearchParams();
      if (query.trim()) params.set('q', query.trim());
      if (category !== 'All') params.set('category', category);
      if (sort !== 'latest') params.set('sort', sort);
      const data = await apiRequest<{ videos: VideoItem[] }>(
        `/api/videos${params.toString() ? `?${params.toString()}` : ''}`
      );
      setVideos(data.videos);
    } catch (err) {
      setError(err instanceof Error ? err.message : 'Search failed.');
    } finally {
      setLoading(false);
    }
  }, [query, category, sort]);

  useEffect(() => {
    void runSearch();
  }, [runSearch]);

  const handleSubmit = (e: FormEvent) => {
    e.preventDefault();
    const trimmed = input.trim();
    setQuery(trimmed);
    navigate(trimmed ? `/search?q=${encodeURIComponent(trimmed)}` : '/search', {
      replace: true,
    });
  };

  const handleClear = () => {
    setInput('');
    setQuery('');
    setCategory('All');
    navigate('/search', { replace: true });
  };

  return (
    <div className="mx-auto max-w-7xl px-4 sm:px-6 pt-6 md:pt-10">
      <h1 className="font-display text-2xl font-bold tracking-tight text-zinc-950 dark:text-white">
        {t.search.heading}
      </h1>

      <form onSubmit={handleSubmit} className="mt-4 flex gap-2 max-w-2xl">
        <div className="relative flex-1">
          <Search className="pointer-events-none absolute left-3.5 top-1/2 -translate-y-1/2 h-4 w-4 text-zinc-400" />
          <input
            type="search"
            autoFocus
            value={input}
            onChange={(e) => setInput(e.target.value)}
            placeholder={t.search.placeholder}
            aria-label={t.search.heading}
            className="h-11 w-full rounded-xl border border-zinc-200 dark:border-zinc-800 bg-zinc-50 dark:bg-[#13161D] pl-10 pr-9 text-sm text-zinc-950 dark:text-zinc-100 placeholder:text-zinc-500 focus:bg-white dark:focus:bg-[#171B24] transition-colors"
          />
          {input && (
            <button
              type="button"
              onClick={handleClear}
              aria-label="Clear search"
              className="absolute right-2.5 top-1/2 -translate-y-1/2 rounded p-1 text-zinc-400 hover:text-zinc-700 dark:hover:text-zinc-200"
            >
              <X className="h-4 w-4" />
            </button>
          )}
        </div>
        <button
          type="submit"
          className="h-11 rounded-xl bg-rose-600 px-5 text-sm font-semibold text-white hover:bg-rose-700 transition-colors whitespace-nowrap shrink-0"
        >
          {t.search.button}
        </button>
      </form>

      {/* Filters */}
      <div className="mt-5 flex flex-col sm:flex-row sm:items-center justify-between gap-3 pb-4 border-b border-zinc-200 dark:border-zinc-800">
        <div className="no-scrollbar flex items-center gap-2 overflow-x-auto">
          {VIDEO_CATEGORIES.map((cat) => (
            <button
              key={cat}
              type="button"
              onClick={() => setCategory(cat)}
              className={`min-h-[34px] rounded-lg px-3 py-1 text-xs font-medium whitespace-nowrap shrink-0 transition-colors ${
                category === cat
                  ? 'bg-zinc-950 text-white dark:bg-zinc-100 dark:text-zinc-950'
                  : 'bg-zinc-100 text-zinc-700 hover:bg-zinc-200 dark:bg-[#151922] dark:text-zinc-300 dark:hover:bg-[#1E2430]'
              }`}
            >
              {t.categories[cat] ?? cat}
            </button>
          ))}
        </div>

        <select
          aria-label="Sort search results"
          value={sort}
          onChange={(e) => setSort(e.target.value as SortMode)}
          className="h-9 self-start sm:self-auto rounded-lg border border-zinc-200 dark:border-zinc-800 bg-white dark:bg-[#13161D] px-3 text-xs font-medium text-zinc-800 dark:text-zinc-200"
        >
          <option value="latest">{t.search.sortLabelLatest}</option>
          <option value="popular">{t.search.sortLabelPopular}</option>
          <option value="liked">{t.search.sortLabelLiked}</option>
        </select>
      </div>

      {/* Results summary */}
      {!loading && !error && (
        <p className="mt-5 text-xs text-zinc-500 dark:text-zinc-400 tabular-nums">
          {query
            ? t.search.resultsFor(videos.length, query)
            : t.search.showingCount(videos.length)}
        </p>
      )}

      {/* Results Grid */}
      <div className="mt-4">
        {loading && (
          <div className="grid grid-cols-1 sm:grid-cols-2 lg:grid-cols-3 gap-6 animate-pulse">
            {Array.from({ length: 3 }).map((_, i) => (
              <div key={i}>
                <div className="aspect-video w-full rounded-xl bg-zinc-200 dark:bg-zinc-800" />
                <div className="mt-3 h-4 w-3/4 rounded bg-zinc-200 dark:bg-zinc-800" />
              </div>
            ))}
          </div>
        )}

        {!loading && error && (
          <p className="py-12 text-center text-sm text-rose-600 dark:text-rose-400">
            {error}
          </p>
        )}

        {!loading && !error && videos.length === 0 && (
          <div className="rounded-2xl border border-dashed border-zinc-300 dark:border-zinc-800 px-6 py-16 text-center">
            <p className="font-display text-base font-semibold text-zinc-950 dark:text-white">
              {t.search.emptyTitle}
            </p>
            <p className="mt-1 text-sm text-zinc-500 dark:text-zinc-400">
              {t.search.emptySubtitle}
            </p>
            <button
              type="button"
              onClick={handleClear}
              className="mt-5 rounded-lg border border-zinc-300 dark:border-zinc-700 px-4 py-2 text-xs font-medium text-zinc-800 dark:text-zinc-200 hover:bg-zinc-100 dark:hover:bg-zinc-800"
            >
              {t.search.reset}
            </button>
          </div>
        )}

        {!loading && !error && videos.length > 0 && (
          <div className="grid grid-cols-1 sm:grid-cols-2 lg:grid-cols-3 gap-x-6 gap-y-9">
            {videos.map((v) => (
              <VideoCard key={v.id} video={v} showCategory />
            ))}
          </div>
        )}
      </div>
    </div>
  );
}
