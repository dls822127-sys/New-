import { createContext, useCallback, useContext, useEffect, useState, type ReactNode } from 'react';

export interface RouteState {
  pathname: string;
  search: string;
  params: URLSearchParams;
}

interface RouterContextValue {
  route: RouteState;
  navigate: (to: string, options?: { replace?: boolean }) => void;
}

const RouterContext = createContext<RouterContextValue | null>(null);

function readRoute(): RouteState {
  const pathname = window.location.pathname || '/';
  const search = window.location.search || '';
  return {
    pathname,
    search,
    params: new URLSearchParams(search),
  };
}

export function RouterProvider({ children }: { children: ReactNode }) {
  const [route, setRoute] = useState<RouteState>(() => readRoute());

  useEffect(() => {
    const onPop = () => {
      setRoute(readRoute());
    };
    window.addEventListener('popstate', onPop);
    return () => window.removeEventListener('popstate', onPop);
  }, []);

  const navigate = useCallback((to: string, options?: { replace?: boolean }) => {
    const url = new URL(to, window.location.origin);
    const nextPath = `${url.pathname}${url.search}`;
    if (options?.replace) {
      window.history.replaceState({}, '', nextPath);
    } else {
      window.history.pushState({}, '', nextPath);
    }
    setRoute({
      pathname: url.pathname || '/',
      search: url.search || '',
      params: new URLSearchParams(url.search),
    });
    window.scrollTo({ top: 0, behavior: 'auto' });
  }, []);

  return (
    <RouterContext.Provider value={{ route, navigate }}>
      {children}
    </RouterContext.Provider>
  );
}

export function useRouter(): RouterContextValue {
  const ctx = useContext(RouterContext);
  if (!ctx) throw new Error('useRouter must be used inside RouterProvider');
  return ctx;
}
