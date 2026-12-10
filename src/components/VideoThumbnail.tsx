import { useState } from 'react';
import { Film, Play } from 'lucide-react';
import { formatDuration, isSafeMediaUrl } from '../lib/format.ts';

interface VideoThumbnailProps {
  src?: string | null;
  alt: string;
  durationSeconds?: number;
  className?: string;
  showHoverPlay?: boolean;
  priority?: boolean;
}

export function VideoThumbnail({
  src,
  alt,
  durationSeconds = 0,
  className = '',
  showHoverPlay = true,
  priority = false,
}: VideoThumbnailProps) {
  const [failed, setFailed] = useState(false);
  const validSrc = !failed && isSafeMediaUrl(src) ? src! : null;

  return (
    <div
      className={`relative aspect-video w-full overflow-hidden rounded-xl bg-zinc-200 dark:bg-[#171B24] ${className}`}
    >
      {validSrc ? (
        <img
          src={validSrc}
          alt={alt}
          loading={priority ? 'eager' : 'lazy'}
          referrerPolicy="no-referrer"
          onError={() => setFailed(true)}
          className="h-full w-full object-cover transition-transform duration-300 ease-out group-hover:scale-[1.03]"
        />
      ) : (
        <div className="flex h-full w-full flex-col items-center justify-center gap-2 bg-gradient-to-br from-zinc-200 via-zinc-100 to-zinc-300 dark:from-[#181C26] dark:via-[#12151D] dark:to-[#1F2430] p-4 text-center">
          <Film className="h-7 w-7 text-zinc-500 dark:text-zinc-400" />
          <span className="line-clamp-2 max-w-[16rem] text-xs font-medium text-zinc-600 dark:text-zinc-300">
            {alt}
          </span>
        </div>
      )}

      {showHoverPlay && (
        <div className="pointer-events-none absolute inset-0 flex items-center justify-center bg-black/0 transition-colors duration-200 group-hover:bg-black/20">
          <span className="flex h-11 w-11 scale-90 items-center justify-center rounded-full bg-black/75 text-white opacity-0 transition-all duration-200 group-hover:scale-100 group-hover:opacity-100">
            <Play className="h-4 w-4 fill-current translate-x-[1px]" />
          </span>
        </div>
      )}

      {durationSeconds > 0 && (
        <span className="pointer-events-none absolute bottom-2 right-2 rounded bg-black/80 px-1.5 py-0.5 font-mono text-[11px] font-medium tabular-nums text-white">
          {formatDuration(durationSeconds)}
        </span>
      )}
    </div>
  );
}
