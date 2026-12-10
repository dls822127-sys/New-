import { useState } from 'react';
import {
  Download,
  Laptop,
  Share,
  Smartphone,
  WifiOff,
  X,
} from 'lucide-react';
import { useLanguage } from '../context/LanguageContext.tsx';
import { useOnlineStatus, usePWAInstall } from '../hooks/usePWAInstall.ts';

export function PWAInstallButton() {
  const { isInstallable, isInstalled, platform, install } = usePWAInstall();
  const { t } = useLanguage();
  const [showGuide, setShowGuide] = useState(false);

  // Already running in standalone installed app mode
  if (isInstalled) {
    return null;
  }

  const handleClick = async () => {
    if (isInstallable) {
      const accepted = await install();
      if (!accepted) return;
      return;
    }
    setShowGuide(true);
  };

  return (
    <>
      <button
        type="button"
        onClick={() => void handleClick()}
        aria-label={t.pwa.installButton}
        title={t.pwa.installButton}
        className="inline-flex h-9 items-center gap-1.5 rounded-lg border border-zinc-200 dark:border-zinc-800 bg-zinc-50 dark:bg-[#151922] px-2.5 text-xs font-semibold text-zinc-800 dark:text-zinc-200 hover:bg-zinc-100 dark:hover:bg-[#1E2431] transition-colors whitespace-nowrap shrink-0"
      >
        <Download className="h-3.5 w-3.5 text-rose-600 dark:text-rose-400 shrink-0" />
        <span className="hidden sm:inline">{t.pwa.installButton}</span>
      </button>

      {showGuide && (
        <div
          role="dialog"
          aria-modal="true"
          aria-label={t.pwa.guideTitle}
          className="fixed inset-0 z-50 flex items-center justify-center bg-black/60 p-4 backdrop-blur-xs"
          onClick={() => setShowGuide(false)}
        >
          <div
            onClick={(e) => e.stopPropagation()}
            className="w-full max-w-md rounded-2xl border border-zinc-200 dark:border-zinc-800 bg-white dark:bg-[#141821] p-6 shadow-xl"
          >
            <div className="flex items-start justify-between gap-3">
              <div>
                <h2 className="font-display text-lg font-bold text-zinc-950 dark:text-white">
                  {t.pwa.guideTitle}
                </h2>
                <p className="mt-1 text-xs text-zinc-500 dark:text-zinc-400">
                  {t.pwa.guideSubtitle}
                </p>
              </div>
              <button
                type="button"
                onClick={() => setShowGuide(false)}
                aria-label={t.pwa.close}
                className="rounded-lg p-1.5 text-zinc-500 hover:bg-zinc-100 dark:hover:bg-zinc-800"
              >
                <X className="h-4 w-4" />
              </button>
            </div>

            <div className="mt-5 space-y-3 text-xs">
              <div
                className={`rounded-xl border p-3.5 ${
                  platform === 'android'
                    ? 'border-rose-300 dark:border-rose-800 bg-rose-50/60 dark:bg-rose-950/20'
                    : 'border-zinc-200 dark:border-zinc-800 bg-zinc-50 dark:bg-[#0E1117]'
                }`}
              >
                <p className="flex items-center gap-2 font-display text-sm font-semibold text-zinc-950 dark:text-white">
                  <Smartphone className="h-4 w-4 text-rose-600 dark:text-rose-400" />
                  <span>{t.pwa.androidTitle}</span>
                </p>
                <p className="mt-1.5 leading-relaxed text-zinc-600 dark:text-zinc-300">
                  {t.pwa.androidSteps}
                </p>
              </div>

              <div
                className={`rounded-xl border p-3.5 ${
                  platform === 'ios'
                    ? 'border-rose-300 dark:border-rose-800 bg-rose-50/60 dark:bg-rose-950/20'
                    : 'border-zinc-200 dark:border-zinc-800 bg-zinc-50 dark:bg-[#0E1117]'
                }`}
              >
                <p className="flex items-center gap-2 font-display text-sm font-semibold text-zinc-950 dark:text-white">
                  <Share className="h-4 w-4 text-rose-600 dark:text-rose-400" />
                  <span>{t.pwa.iosTitle}</span>
                </p>
                <p className="mt-1.5 leading-relaxed text-zinc-600 dark:text-zinc-300">
                  {t.pwa.iosSteps}
                </p>
              </div>

              <div
                className={`rounded-xl border p-3.5 ${
                  platform === 'desktop'
                    ? 'border-rose-300 dark:border-rose-800 bg-rose-50/60 dark:bg-rose-950/20'
                    : 'border-zinc-200 dark:border-zinc-800 bg-zinc-50 dark:bg-[#0E1117]'
                }`}
              >
                <p className="flex items-center gap-2 font-display text-sm font-semibold text-zinc-950 dark:text-white">
                  <Laptop className="h-4 w-4 text-rose-600 dark:text-rose-400" />
                  <span>{t.pwa.desktopTitle}</span>
                </p>
                <p className="mt-1.5 leading-relaxed text-zinc-600 dark:text-zinc-300">
                  {t.pwa.desktopSteps}
                </p>
              </div>
            </div>

            <button
              type="button"
              onClick={() => setShowGuide(false)}
              className="mt-5 h-10 w-full rounded-xl bg-zinc-950 dark:bg-zinc-100 text-xs font-semibold text-white dark:text-zinc-950 hover:opacity-90 transition-opacity"
            >
              {t.pwa.close}
            </button>
          </div>
        </div>
      )}
    </>
  );
}

export function OfflineIndicator() {
  const isOnline = useOnlineStatus();
  const { t } = useLanguage();

  if (isOnline) return null;

  return (
    <div
      role="status"
      className="fixed bottom-16 md:bottom-4 left-4 z-50 inline-flex items-center gap-2 rounded-xl bg-amber-600 px-3.5 py-2 text-xs font-medium text-white shadow-lg"
    >
      <WifiOff className="h-3.5 w-3.5 shrink-0" />
      <span>{t.pwa.offlineBanner}</span>
    </div>
  );
}
