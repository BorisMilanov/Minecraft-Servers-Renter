import type { ReactNode } from 'react';
import { useSession } from './auth/useSession';
import { SiteLayout } from './components/SiteLayout';
import { AccountPage } from './pages/AccountPage';
import { HomePage } from './pages/HomePage';
import { LoginPage } from './pages/LoginPage';
import { NotFoundPage } from './pages/NotFoundPage';
import { RegisterPage } from './pages/RegisterPage';

export function App() {
  const route = window.location.pathname.replace(/\/+$/, '') || '/';
  const session = useSession(route === '/' || route === '/account');
  const signedIn = session.account !== null;

  const pages = new Map<string, ReactNode>([
    ['/', <HomePage signedIn={signedIn} />],
    ['/login', <LoginPage />],
    ['/register', <RegisterPage />],
    ['/account', <AccountPage {...session} />],
  ]);

  return <SiteLayout route={route} signedIn={signedIn}>
    {pages.get(route) ?? <NotFoundPage />}
  </SiteLayout>;
}
