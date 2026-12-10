import type { ReactNode } from 'react';
import {
  Home,
  Search,
  PlusSquare,
  User as UserIcon,
  Sun,
  Moon,
  Play,
  Languages,
  Radio,
} from 'lucide-react';
import { useAuth } from '../context/AuthContext.tsx';
import { useLanguage } from '../context/LanguageContext.tsx';
import { useRouter } from '../context/RouterContext.tsx';
import { useTheme } from '../context/ThemeContext.tsx';
import { Avatar } from './Avatar.tsx';
import { OfflineIndicator, PWAInstallButton } from './PWAInstallButton.tsx';

interface LayoutProps {
  children: ReactNode;
}

export function Layout({ children }: LayoutProps) {
  const { user } = useAuth();
  const { lang, setLang, t } = useLanguage();
  const { route, navigate } = useRouter();
  const { theme, toggleTheme } = useTheme();

  const path = route.pathname;
  const isHome = path === '/';
  const isLive = path === '/live' || path.startsWith('/live/') || path === '/go-live';
  const isSearch = path === '/search';
  const isUpload = path === '/upload';
  const isProfile =
    path === '/profile' ||
    (user ? path === `/channel/${user.username}` : false);
  const isAdmin = path === '/admin';

  const profileHref = user ? `/channel/${encodeURIComponent(user.username)}` : '/auth';

  const navLinkClass = (active: boolean) =>
    `relative py-1 text-sm font-medium whitespace-nowrap shrink-0 transition-colors ${
      active
        ? 'text-zinc-950 dark:text-white after:absolute after:inset-x-0 after:-bottom-[17px] after:h-[2px] after:bg-rose-600'
        : 'text-zinc-600 dark:text-zinc-400 hover:text-zinc-950 dark:hover:text-zinc-100'
    }`;

  return (
    <div className="min-h-screen flex flex-col bg-white dark:bg-[#0B0D11] text-zinc-950 dark:text-zinc-100">
      {/* Top Bar: strict single-row 3-zone header (52px mobile, 60px desktop) */}
      <header className="sticky top-0 z-30 h-[52px] md:h-[60px] border-b border-zinc-200 dark:border-zinc-800/90 bg-white/95 dark:bg-[#0B0D11]/95 backdrop-blur-md">
        <div className="mx-auto flex h-full max-w-7xl items-center justify-between gap-3 md:gap-8 px-3 sm:px-6">
          {/* Zone 1: Brand Wordmark */}
          <a
            href="/"
            onClick={(e) => {
              e.preventDefault();
              navigate('/');
            }}
            className="inline-flex items-center gap-2 font-display text-[15px] sm:text-[17px] font-bold tracking-tight text-zinc-950 dark:text-white whitespace-nowrap shrink-0"
          >
            <span className="flex h-7 w-7 items-center justify-center rounded-lg bg-rose-600 text-white shrink-0">
              <Play className="h-3.5 w-3.5 fill-current translate-x-[1px]" />
            </span>
            <span className="truncate max-w-[140px] sm:max-w-none">{t.brandName}</span>
          </a>

          {/* Zone 2: Clean single-line text nav links (Desktop) */}
          <nav
            aria-label="Primary navigation"
            className="hidden md:flex items-center gap-7"
          >
            <a
              href="/"
              onClick={(e) => {
                e.preventDefault();
                navigate('/');
              }}
              className={navLinkClass(isHome)}
            >
              {t.nav.home}
            </a>
            <a
              href="/live"
              onClick={(e) => {
                e.preventDefault();
                navigate('/live');
              }}
              className={navLinkClass(isLive)}
            >
              {t.nav.live}
            </a>
            <a
              href="/search"
              onClick={(e) => {
                e.preventDefault();
                navigate('/search');
              }}
              className={navLinkClass(isSearch)}
            >
              {t.nav.search}
            </a>
            <a
              href="/upload"
              onClick={(e) => {
                e.preventDefault();
                navigate('/upload');
              }}
              className={navLinkClass(isUpload)}
            >
              {t.nav.upload}
            </a>
            <a
              href={profileHref}
              onClick={(e) => {
                e.preventDefault();
                navigate(profileHref);
              }}
              className={navLinkClass(isProfile)}
            >
              {t.nav.profile}
            </a>
            <a
              href="/admin"
              onClick={(e) => {
                e.preventDefault();
                navigate('/admin');
              }}
              className={navLinkClass(isAdmin)}
            >
              {t.nav.admin}
            </a>
          </nav>

          {/* Zone 3: Language Switcher + Theme Toggle + Primary Action */}
          <div className="flex items-center gap-1.5 sm:gap-2 shrink-0">
            <div
              role="group"
              aria-label={t.nav.switchLanguage}
              className="inline-flex items-center rounded-lg border border-zinc-200 dark:border-zinc-800 bg-zinc-100/80 dark:bg-[#151922] p-0.5 shrink-0"
            >
              <span className="hidden lg:inline-flex items-center pl-1.5 pr-1 text-zinc-400">
                <Languages className="h-3.5 w-3.5" />
              </span>
              <button
                type="button"
                onClick={() => setLang('en')}
                aria-pressed={lang === 'en'}
                className={`rounded-md px-2 py-1 text-[11px] font-semibold whitespace-nowrap shrink-0 transition-colors ${
                  lang === 'en'
                    ? 'bg-white dark:bg-[#242A38] text-zinc-950 dark:text-white shadow-xs'
                    : 'text-zinc-500 dark:text-zinc-400 hover:text-zinc-900 dark:hover:text-zinc-200'
                }`}
              >
                EN
              </button>
              <button
                type="button"
                onClick={() => setLang('hi')}
                aria-pressed={lang === 'hi'}
                className={`rounded-md px-2 py-1 text-[11px] font-semibold whitespace-nowrap shrink-0 transition-colors ${
                  lang === 'hi'
                    ? 'bg-white dark:bg-[#242A38] text-zinc-950 dark:text-white shadow-xs'
                    : 'text-zinc-500 dark:text-zinc-400 hover:text-zinc-900 dark:hover:text-zinc-200'
                }`}
              >
                हिंदी
              </button>
            </div>

            <PWAInstallButton />

            <button
              type="button"
              onClick={toggleTheme}
              aria-label={theme === 'dark' ? t.nav.switchToLight : t.nav.switchToDark}
              className="inline-flex h-9 w-9 items-center justify-center rounded-lg text-zinc-600 dark:text-zinc-300 hover:bg-zinc-100 dark:hover:bg-zinc-800/80 transition-colors shrink-0"
            >
              {theme === 'dark' ? (
                <Sun className="h-[18px] w-[18px]" />
              ) : (
                <Moon className="h-[18px] w-[18px]" />
              )}
            </button>

            {user ? (
              <button
                type="button"
                onClick={() => navigate(`/channel/${encodeURIComponent(user.username)}`)}
                className="inline-flex items-center gap-2 rounded-lg py-1 pl-1 pr-2 text-sm font-medium text-zinc-900 dark:text-zinc-100 hover:bg-zinc-100 dark:hover:bg-zinc-800/80 transition-colors whitespace-nowrap shrink-0"
              >
                <Avatar src={user.avatarUrl} name={user.displayName} size="xs" />
                <span className="hidden sm:inline max-w-[110px] truncate">
                  {user.displayName}
                </span>
              </button>
            ) : (
              <button
                type="button"
                onClick={() => navigate('/auth')}
                className="inline-flex h-9 items-center justify-center rounded-lg bg-rose-600 px-3 sm:px-4 text-xs sm:text-sm font-medium text-white hover:bg-rose-700 active:scale-[0.98] transition-all whitespace-nowrap shrink-0"
              >
                {t.nav.signIn}
              </button>
            )}
          </div>
        </div>
      </header>

      {/* Main Content */}
      <main className="flex-1 pb-20 md:pb-12">{children}</main>

      {/* Quiet Editorial Footer (Desktop & Scrollable bottom) */}
      <footer className="hidden md:block border-t border-zinc-200 dark:border-zinc-800/90 py-6">
        <div className="mx-auto flex max-w-7xl items-center justify-between gap-4 px-6 text-xs text-zinc-500 dark:text-zinc-400">
          <span>© {new Date().getFullYear()} {t.brandName}</span>
          <div className="flex items-center gap-5">
            <a
              href="/"
              onClick={(e) => {
                e.preventDefault();
                navigate('/');
              }}
              className="hover:text-zinc-900 dark:hover:text-zinc-200 transition-colors"
            >
              {t.nav.explore}
            </a>
            <a
              href="/live"
              onClick={(e) => {
                e.preventDefault();
                navigate('/live');
              }}
              className="hover:text-zinc-900 dark:hover:text-zinc-200 transition-colors"
            >
              {t.nav.live}
            </a>
            <a
              href="/upload"
              onClick={(e) => {
                e.preventDefault();
                navigate('/upload');
              }}
              className="hover:text-zinc-900 dark:hover:text-zinc-200 transition-colors"
            >
              {t.nav.upload}
            </a>
            <a
              href="/admin"
              onClick={(e) => {
                e.preventDefault();
                navigate('/admin');
              }}
              className="hover:text-zinc-900 dark:hover:text-zinc-200 transition-colors"
            >
              {t.nav.moderation}
            </a>
          </div>
        </div>
      </footer>

      {/* Mobile Fixed Bottom Tab Bar (56px height, thumb-zone ergonomics) */}
      <nav
        aria-label="Mobile navigation"
        className="md:hidden fixed bottom-0 left-0 right-0 z-40 border-t border-zinc-200 dark:border-zinc-800 bg-white/95 dark:bg-[#0B0D11]/95 backdrop-blur-md pb-safe"
      >
        <div className="grid h-14 grid-cols-5 items-center">
          <button
            type="button"
            onClick={() => navigate('/')}
            className={`flex min-h-[44px] flex-col items-center justify-center gap-0.5 text-[11px] font-medium whitespace-nowrap transition-colors ${
              isHome
                ? 'text-rose-600 dark:text-rose-400'
                : 'text-zinc-500 dark:text-zinc-400'
            }`}
          >
            <Home className="h-5 w-5" strokeWidth={isHome ? 2.4 : 1.9} />
            <span>{t.nav.home}</span>
          </button>

          <button
            type="button"
            onClick={() => navigate('/live')}
            className={`flex min-h-[44px] flex-col items-center justify-center gap-0.5 text-[11px] font-medium whitespace-nowrap transition-colors ${
              isLive
                ? 'text-rose-600 dark:text-rose-400'
                : 'text-zinc-500 dark:text-zinc-400'
            }`}
          >
            <Radio className="h-5 w-5" strokeWidth={isLive ? 2.4 : 1.9} />
            <span>{t.nav.live}</span>
          </button>

          <button
            type="button"
            onClick={() => navigate('/search')}
            className={`flex min-h-[44px] flex-col items-center justify-center gap-0.5 text-[11px] font-medium whitespace-nowrap transition-colors ${
              isSearch
                ? 'text-rose-600 dark:text-rose-400'
                : 'text-zinc-500 dark:text-zinc-400'
            }`}
          >
            <Search className="h-5 w-5" strokeWidth={isSearch ? 2.4 : 1.9} />
            <span>{t.nav.search}</span>
          </button>

          <button
            type="button"
            onClick={() => navigate('/upload')}
            className={`flex min-h-[44px] flex-col items-center justify-center gap-0.5 text-[11px] font-medium whitespace-nowrap transition-colors ${
              isUpload
                ? 'text-rose-600 dark:text-rose-400'
                : 'text-zinc-500 dark:text-zinc-400'
            }`}
          >
            <PlusSquare className="h-5 w-5" strokeWidth={isUpload ? 2.4 : 1.9} />
            <span>{t.nav.upload}</span>
          </button>

          <button
            type="button"
            onClick={() => navigate(profileHref)}
            className={`flex min-h-[44px] flex-col items-center justify-center gap-0.5 text-[11px] font-medium whitespace-nowrap transition-colors ${
              isProfile || path === '/auth'
                ? 'text-rose-600 dark:text-rose-400'
                : 'text-zinc-500 dark:text-zinc-400'
            }`}
          >
            <UserIcon className="h-5 w-5" strokeWidth={isProfile ? 2.4 : 1.9} />
            <span className="truncate max-w-[64px]">{user ? t.nav.profile : t.nav.signIn}</span>
          </button>
        </div>
      </nav>
      <OfflineIndicator />
    </div>
  );
}
