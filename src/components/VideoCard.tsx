import type { MouseEvent } from 'react';
import { useLanguage } from '../context/LanguageContext.tsx';
import { useRouter } from '../context/RouterContext.tsx';
import { formatCompactNumber, formatRelativeDate } from '../lib/format.ts';
import type { VideoItem } from '../types.ts';
import { Avatar } from './Avatar.tsx';
import { VideoThumbnail } from './VideoThumbnail.tsx';

interface VideoCardProps {
  video: VideoItem;
  layout?: 'grid' | 'compact';
  showCategory?: boolean;
}

export function VideoCard({
  video,
  layout = 'grid',
  showCategory = false,
}: VideoCardProps) {
  const { navigate } = useRouter();
  const { lang, t } = useLanguage();

  const openVideo = (e: MouseEvent) => {
    e.preventDefault();
    navigate(`/watch/${encodeURIComponent(video.slug)}`);
  };

  const openCreator = (e: MouseEvent) => {
    e.preventDefault();
    e.stopPropagation();
    navigate(`/channel/${encodeURIComponent(video.creator.username)}`);
  };

  if (layout === 'compact') {
    return (
      <article className="group flex gap-3">
        <a
          href={`/watch/${encodeURIComponent(video.slug)}`}
          onClick={openVideo}
          className="w-40 sm:w-44 shrink-0"
        >
          <VideoThumbnail
            src={video.thumbnailUrl}
            alt={video.title}
            durationSeconds={video.durationSeconds}
            className="rounded-lg"
          />
        </a>
        <div className="min-w-0 flex-1 py-0.5">
          <a
            href={`/watch/${encodeURIComponent(video.slug)}`}
            onClick={openVideo}
            className="block font-display text-sm font-semibold leading-snug text-zinc-950 dark:text-zinc-100 line-clamp-2 group-hover:text-rose-600 dark:group-hover:text-rose-400 transition-colors"
          >
            {video.title}
          </a>
          <a
            href={`/channel/${encodeURIComponent(video.creator.username)}`}
            onClick={openCreator}
            className="mt-1 block truncate text-xs text-zinc-600 dark:text-zinc-400 hover:text-zinc-950 dark:hover:text-zinc-200 transition-colors"
          >
            {video.creator.displayName}
          </a>
          <p className="mt-0.5 flex items-center gap-1.5 text-xs text-zinc-500 dark:text-zinc-400 tabular-nums">
            <span>{formatCompactNumber(video.viewsCount)} {t.home.views}</span>
            <span aria-hidden="true">·</span>
            <span>{formatRelativeDate(video.createdAt, lang)}</span>
          </p>
        </div>
      </article>
    );
  }

  return (
    <article className="group flex flex-col">
      <a
        href={`/watch/${encodeURIComponent(video.slug)}`}
        onClick={openVideo}
        className="block"
      >
        <VideoThumbnail
          src={video.thumbnailUrl}
          alt={video.title}
          durationSeconds={video.durationSeconds}
        />
      </a>
      <div className="mt-3 flex gap-3">
        <a
          href={`/channel/${encodeURIComponent(video.creator.username)}`}
          onClick={openCreator}
          aria-label={video.creator.displayName}
          className="mt-0.5 shrink-0"
        >
          <Avatar
            src={video.creator.avatarUrl}
            name={video.creator.displayName}
            size="md"
          />
        </a>
        <div className="min-w-0 flex-1">
          <a
            href={`/watch/${encodeURIComponent(video.slug)}`}
            onClick={openVideo}
            className="block font-display text-[15px] font-semibold leading-snug text-zinc-950 dark:text-zinc-100 line-clamp-2 group-hover:text-rose-600 dark:group-hover:text-rose-400 transition-colors"
          >
            {video.title}
          </a>
          <div className="mt-1 flex flex-wrap items-center gap-x-1.5 gap-y-0.5 text-[13px] text-zinc-600 dark:text-zinc-400">
            <a
              href={`/channel/${encodeURIComponent(video.creator.username)}`}
              onClick={openCreator}
              className="truncate hover:text-zinc-950 dark:hover:text-zinc-200 transition-colors"
            >
              {video.creator.displayName}
            </a>
            {showCategory && (
              <>
                <span aria-hidden="true">·</span>
                <span>{t.categories[video.category] ?? video.category}</span>
              </>
            )}
          </div>
          <p className="mt-0.5 flex items-center gap-1.5 text-xs text-zinc-500 dark:text-zinc-400 tabular-nums">
            <span>{formatCompactNumber(video.viewsCount)} {t.home.views}</span>
            <span aria-hidden="true">·</span>
            <span>{formatCompactNumber(video.likesCount)} {t.home.likes}</span>
            <span aria-hidden="true">·</span>
            <span>{formatRelativeDate(video.createdAt, lang)}</span>
          </p>
        </div>
      </div>
    </article>
  );
}
