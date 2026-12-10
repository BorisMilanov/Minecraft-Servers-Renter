import { SiteLayout } from './components/SiteLayout';
import { HomePage } from './pages/HomePage';
import { NotFoundPage } from './pages/NotFoundPage';
import { ServerPanel } from './servers/ServerPanel';
import { LoginPage } from './pages/LoginPage';
import { ServersPage } from './pages/ServersPage';
import { PublicServersPage } from './pages/PublicServersPage';
export function App() {
  const route = window.location.pathname.replace(/\/+$/, '') || '/';
  return <SiteLayout route={route}>
    {route === '/' ? <HomePage /> : route === '/servers' ? <PublicServersPage /> : route === '/login' ? <LoginPage /> : route === '/register' ? <LoginPage register /> : route === '/account' && !new URLSearchParams(window.location.search).has('gameId') ? <ServersPage /> : ['/account', '/servers/new'].includes(route) ?
      <main className="page-shell"><ServerPanel creating={route === '/servers/new'} /></main> : <NotFoundPage />}
  </SiteLayout>;
}
