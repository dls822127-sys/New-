import { Layout } from './components/Layout.tsx';
import { AuthProvider, useAuth } from './context/AuthContext.tsx';
import { LanguageProvider } from './context/LanguageContext.tsx';
import { RouterProvider, useRouter } from './context/RouterContext.tsx';
import { ThemeProvider } from './context/ThemeContext.tsx';
import { ToastProvider } from './context/ToastContext.tsx';
import { AdminPage } from './pages/AdminPage.tsx';
import { AuthPage } from './pages/AuthPage.tsx';
import { GoLivePage } from './pages/GoLivePage.tsx';
import { HomePage } from './pages/HomePage.tsx';
import { LiveDirectoryPage } from './pages/LiveDirectoryPage.tsx';
import { LiveWatchPage } from './pages/LiveWatchPage.tsx';
import { ProfilePage } from './pages/ProfilePage.tsx';
import { SearchPage } from './pages/SearchPage.tsx';
import { UploadPage } from './pages/UploadPage.tsx';
import { WatchPage } from './pages/WatchPage.tsx';

function safeDecode(segment: string): string {
  try {
    return decodeURIComponent(segment);
  } catch {
    return segment;
  }
}

function AppRoutes() {
  const { route } = useRouter();
  const { user } = useAuth();
  const path = route.pathname.replace(/\/+$/, '') || '/';

  if (path === '/') {
    return <HomePage />;
  }

  if (path.startsWith('/watch/')) {
    const idOrSlug = safeDecode(path.slice('/watch/'.length));
    return <WatchPage idOrSlug={idOrSlug} />;
  }

  if (path === '/upload') {
    return <UploadPage />;
  }

  if (path === '/live') {
    return <LiveDirectoryPage />;
  }

  if (path === '/go-live') {
    return <GoLivePage />;
  }

  if (path.startsWith('/live/')) {
    const idOrSlug = safeDecode(path.slice('/live/'.length));
    return <LiveWatchPage idOrSlug={idOrSlug} />;
  }

  if (path === '/search') {
    return <SearchPage />;
  }

  if (path === '/auth' || path === '/login' || path === '/signup') {
    return <AuthPage />;
  }

  if (path === '/profile') {
    return user ? <ProfilePage username={user.username} /> : <AuthPage />;
  }

  if (path.startsWith('/channel/')) {
    const username = safeDecode(path.slice('/channel/'.length));
    return <ProfilePage username={username} />;
  }

  if (path === '/admin') {
    return <AdminPage />;
  }

  return <HomePage />;
}

export default function App() {
  return (
    <ThemeProvider>
      <LanguageProvider>
        <AuthProvider>
          <RouterProvider>
            <ToastProvider>
              <Layout>
                <AppRoutes />
              </Layout>
            </ToastProvider>
          </RouterProvider>
        </AuthProvider>
      </LanguageProvider>
    </ThemeProvider>
  );
}
