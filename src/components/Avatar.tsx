import { useState } from 'react';
import { getInitials, isSafeMediaUrl } from '../lib/format.ts';

interface AvatarProps {
  src?: string | null;
  name: string;
  size?: 'xs' | 'sm' | 'md' | 'lg' | 'xl';
  className?: string;
}

const SIZE_CLASSES: Record<NonNullable<AvatarProps['size']>, string> = {
  xs: 'h-6 w-6 text-[10px]',
  sm: 'h-8 w-8 text-xs',
  md: 'h-9 w-9 text-xs',
  lg: 'h-12 w-12 text-sm',
  xl: 'h-20 w-20 text-xl sm:h-24 sm:w-24 sm:text-2xl',
};

const TONE_CLASSES = [
  'bg-zinc-900 text-white dark:bg-zinc-200 dark:text-zinc-950',
  'bg-rose-700 text-white dark:bg-rose-600 dark:text-white',
  'bg-slate-700 text-white dark:bg-slate-600 dark:text-white',
  'bg-stone-700 text-white dark:bg-stone-600 dark:text-white',
  'bg-neutral-800 text-white dark:bg-neutral-300 dark:text-neutral-950',
];

function toneForName(name: string): string {
  let hash = 0;
  for (let i = 0; i < name.length; i += 1) {
    hash = (hash * 31 + name.charCodeAt(i)) >>> 0;
  }
  return TONE_CLASSES[hash % TONE_CLASSES.length];
}

export function Avatar({ src, name, size = 'md', className = '' }: AvatarProps) {
  const [failed, setFailed] = useState(false);
  const validSrc = !failed && isSafeMediaUrl(src) ? src! : null;

  if (validSrc) {
    return (
      <img
        src={validSrc}
        alt={name}
        referrerPolicy="no-referrer"
        onError={() => setFailed(true)}
        className={`${SIZE_CLASSES[size]} shrink-0 rounded-full object-cover bg-zinc-200 dark:bg-zinc-800 ${className}`}
      />
    );
  }

  return (
    <span
      aria-label={name}
      className={`${SIZE_CLASSES[size]} ${toneForName(name)} shrink-0 rounded-full inline-flex items-center justify-center font-display font-semibold select-none ${className}`}
    >
      {getInitials(name)}
    </span>
  );
}
