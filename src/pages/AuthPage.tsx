import { useState, type FormEvent } from 'react';
import { Eye, EyeOff, Play } from 'lucide-react';
import { useAuth } from '../context/AuthContext.tsx';
import { useLanguage } from '../context/LanguageContext.tsx';
import { useRouter } from '../context/RouterContext.tsx';
import { useToast } from '../context/ToastContext.tsx';

type AuthMode = 'login' | 'register';

export function AuthPage() {
  const { user, login, register } = useAuth();
  const { t } = useLanguage();
  const { route, navigate } = useRouter();
  const { showToast } = useToast();

  const nextUrl = route.params.get('next');
  const safeNext =
    nextUrl && nextUrl.startsWith('/') && !nextUrl.startsWith('//') ? nextUrl : '/';

  const [mode, setMode] = useState<AuthMode>(
    route.params.get('mode') === 'signup' ? 'register' : 'login'
  );
  const [identifier, setIdentifier] = useState('');
  const [username, setUsername] = useState('');
  const [displayName, setDisplayName] = useState('');
  const [email, setEmail] = useState('');
  const [password, setPassword] = useState('');
  const [showPassword, setShowPassword] = useState(false);

  const [busy, setBusy] = useState(false);
  const [error, setError] = useState<string | null>(null);

  if (user) {
    return (
      <div className="mx-auto max-w-md px-4 py-20 text-center">
        <h1 className="font-display text-2xl font-bold text-zinc-950 dark:text-white">
          {t.auth.alreadySignedIn}
        </h1>
        <p className="mt-2 text-sm text-zinc-600 dark:text-zinc-400">
          {t.auth.signedInAs(user.displayName, user.username)}
        </p>
        <div className="mt-6 flex items-center justify-center gap-3">
          <button
            type="button"
            onClick={() => navigate(`/channel/${encodeURIComponent(user.username)}`)}
            className="rounded-xl bg-rose-600 px-5 py-2.5 text-sm font-semibold text-white hover:bg-rose-700"
          >
            {t.auth.goToProfile}
          </button>
          <button
            type="button"
            onClick={() => navigate('/')}
            className="rounded-xl border border-zinc-200 dark:border-zinc-800 px-5 py-2.5 text-sm font-medium text-zinc-800 dark:text-zinc-200"
          >
            {t.auth.exploreVideos}
          </button>
        </div>
      </div>
    );
  }

  const handleSubmit = async (e: FormEvent) => {
    e.preventDefault();
    if (busy) return;
    setError(null);
    setBusy(true);

    try {
      if (mode === 'login') {
        const loggedIn = await login(identifier.trim(), password);
        showToast(t.auth.toastWelcomeBack(loggedIn.displayName), 'success');
      } else {
        const created = await register({
          username: username.trim().toLowerCase(),
          email: email.trim().toLowerCase(),
          displayName: displayName.trim(),
          password,
        });
        showToast(t.auth.toastAccountCreated(created.displayName), 'success');
      }
      navigate(safeNext, { replace: true });
    } catch (err) {
      setError(err instanceof Error ? err.message : 'Authentication failed.');
    } finally {
      setBusy(false);
    }
  };

  return (
    <div className="mx-auto max-w-5xl px-4 sm:px-6 py-8 md:py-16">
      <div className="grid grid-cols-1 lg:grid-cols-12 gap-8 lg:gap-12 items-stretch">
        {/* Left editorial showcase */}
        <div className="hidden lg:flex lg:col-span-6 relative overflow-hidden rounded-2xl bg-zinc-900">
          <img
            src="/src/assets/images/thumb_alpine_ridge_1796618388938.jpg"
            alt="Alpine ridge at sunrise"
            referrerPolicy="no-referrer"
            className="h-full w-full object-cover opacity-80"
          />
          <div className="absolute inset-0 bg-gradient-to-t from-black/85 via-black/35 to-black/15" />
          <div className="relative mt-auto p-8 text-white">
            <div className="inline-flex h-10 w-10 items-center justify-center rounded-xl bg-rose-600">
              <Play className="h-4 w-4 fill-current translate-x-[1px]" />
            </div>
            <h2 className="mt-4 font-display text-3xl font-bold leading-tight tracking-tight">
              {t.auth.heroTitle}
            </h2>
            <p className="mt-3 max-w-sm text-sm leading-relaxed text-zinc-200">
              {t.auth.heroDesc}
            </p>
          </div>
        </div>

        {/* Right form */}
        <div className="lg:col-span-6 flex flex-col justify-center">
          <div className="mx-auto w-full max-w-md rounded-2xl border border-zinc-200 dark:border-zinc-800 bg-white dark:bg-[#12151C] p-6 sm:p-8">
            <div className="grid grid-cols-2 gap-1 rounded-xl bg-zinc-100 dark:bg-[#0B0D11] p-1">
              <button
                type="button"
                onClick={() => {
                  setMode('login');
                  setError(null);
                }}
                className={`rounded-lg py-2 text-sm font-semibold transition-colors ${
                  mode === 'login'
                    ? 'bg-white dark:bg-[#1C212E] text-zinc-950 dark:text-white shadow-sm'
                    : 'text-zinc-600 dark:text-zinc-400 hover:text-zinc-950 dark:hover:text-zinc-200'
                }`}
              >
                {t.auth.tabSignIn}
              </button>
              <button
                type="button"
                onClick={() => {
                  setMode('register');
                  setError(null);
                }}
                className={`rounded-lg py-2 text-sm font-semibold transition-colors ${
                  mode === 'register'
                    ? 'bg-white dark:bg-[#1C212E] text-zinc-950 dark:text-white shadow-sm'
                    : 'text-zinc-600 dark:text-zinc-400 hover:text-zinc-950 dark:hover:text-zinc-200'
                }`}
              >
                {t.auth.tabCreateAccount}
              </button>
            </div>

            <h1 className="mt-6 font-display text-2xl font-bold tracking-tight text-zinc-950 dark:text-white">
              {mode === 'login' ? t.auth.welcomeBack : t.auth.createTitle}
            </h1>
            <p className="mt-1 text-sm text-zinc-500 dark:text-zinc-400">
              {mode === 'login' ? t.auth.signInSub : t.auth.createSub}
            </p>

            {error && (
              <div
                role="alert"
                className="mt-4 rounded-xl border border-rose-300 dark:border-rose-800 bg-rose-50 dark:bg-rose-950/30 px-3.5 py-2.5 text-sm text-rose-700 dark:text-rose-300"
              >
                {error}
              </div>
            )}

            <form onSubmit={handleSubmit} className="mt-5 space-y-4">
              {mode === 'login' ? (
                <div>
                  <label
                    htmlFor="auth-identifier"
                    className="block text-xs font-semibold text-zinc-700 dark:text-zinc-300"
                  >
                    {t.auth.identifierLabel}
                  </label>
                  <input
                    id="auth-identifier"
                    type="text"
                    required
                    autoComplete="username"
                    value={identifier}
                    onChange={(e) => setIdentifier(e.target.value)}
                    placeholder={t.auth.identifierPlaceholder}
                    className="mt-1.5 h-11 w-full rounded-xl border border-zinc-200 dark:border-zinc-800 bg-zinc-50 dark:bg-[#0B0D11] px-3.5 text-sm text-zinc-950 dark:text-zinc-100"
                  />
                </div>
              ) : (
                <>
                  <div>
                    <label
                      htmlFor="auth-display-name"
                      className="block text-xs font-semibold text-zinc-700 dark:text-zinc-300"
                    >
                      {t.auth.displayNameLabel}
                    </label>
                    <input
                      id="auth-display-name"
                      type="text"
                      required
                      minLength={2}
                      maxLength={50}
                      autoComplete="name"
                      value={displayName}
                      onChange={(e) => setDisplayName(e.target.value)}
                      placeholder="Alex Rivera"
                      className="mt-1.5 h-11 w-full rounded-xl border border-zinc-200 dark:border-zinc-800 bg-zinc-50 dark:bg-[#0B0D11] px-3.5 text-sm text-zinc-950 dark:text-zinc-100"
                    />
                  </div>

                  <div>
                    <label
                      htmlFor="auth-username"
                      className="block text-xs font-semibold text-zinc-700 dark:text-zinc-300"
                    >
                      {t.auth.usernameLabel}
                    </label>
                    <input
                      id="auth-username"
                      type="text"
                      required
                      minLength={3}
                      maxLength={24}
                      pattern="^[a-zA-Z0-9_]+$"
                      autoComplete="username"
                      value={username}
                      onChange={(e) => setUsername(e.target.value.replace(/\s+/g, ''))}
                      placeholder="alexrivera"
                      className="mt-1.5 h-11 w-full rounded-xl border border-zinc-200 dark:border-zinc-800 bg-zinc-50 dark:bg-[#0B0D11] px-3.5 text-sm text-zinc-950 dark:text-zinc-100"
                    />
                    <p className="mt-1 text-[11px] text-zinc-500">
                      {t.auth.usernameHint}
                    </p>
                  </div>

                  <div>
                    <label
                      htmlFor="auth-email"
                      className="block text-xs font-semibold text-zinc-700 dark:text-zinc-300"
                    >
                      {t.auth.emailLabel}
                    </label>
                    <input
                      id="auth-email"
                      type="email"
                      required
                      autoComplete="email"
                      value={email}
                      onChange={(e) => setEmail(e.target.value)}
                      placeholder="alex@example.com"
                      className="mt-1.5 h-11 w-full rounded-xl border border-zinc-200 dark:border-zinc-800 bg-zinc-50 dark:bg-[#0B0D11] px-3.5 text-sm text-zinc-950 dark:text-zinc-100"
                    />
                  </div>
                </>
              )}

              <div>
                <label
                  htmlFor="auth-password"
                  className="block text-xs font-semibold text-zinc-700 dark:text-zinc-300"
                >
                  {t.auth.passwordLabel}
                </label>
                <div className="relative mt-1.5">
                  <input
                    id="auth-password"
                    type={showPassword ? 'text' : 'password'}
                    required
                    minLength={mode === 'register' ? 8 : 1}
                    maxLength={128}
                    autoComplete={mode === 'login' ? 'current-password' : 'new-password'}
                    value={password}
                    onChange={(e) => setPassword(e.target.value)}
                    placeholder={
                      mode === 'register'
                        ? t.auth.passwordPlaceholderRegister
                        : t.auth.passwordPlaceholderLogin
                    }
                    className="h-11 w-full rounded-xl border border-zinc-200 dark:border-zinc-800 bg-zinc-50 dark:bg-[#0B0D11] pl-3.5 pr-10 text-sm text-zinc-950 dark:text-zinc-100"
                  />
                  <button
                    type="button"
                    onClick={() => setShowPassword((prev) => !prev)}
                    aria-label={showPassword ? 'Hide password' : 'Show password'}
                    className="absolute right-2.5 top-1/2 -translate-y-1/2 p-1 text-zinc-400 hover:text-zinc-700 dark:hover:text-zinc-200"
                  >
                    {showPassword ? (
                      <EyeOff className="h-4 w-4" />
                    ) : (
                      <Eye className="h-4 w-4" />
                    )}
                  </button>
                </div>
              </div>

              <button
                type="submit"
                disabled={busy}
                className="mt-2 h-11 w-full rounded-xl bg-rose-600 text-sm font-semibold text-white hover:bg-rose-700 disabled:opacity-50 transition-colors"
              >
                {busy
                  ? mode === 'login'
                    ? t.auth.signingIn
                    : t.auth.creatingAccount
                  : mode === 'login'
                    ? t.auth.tabSignIn
                    : t.auth.tabCreateAccount}
              </button>
            </form>
          </div>
        </div>
      </div>
    </div>
  );
}
