import { SiteLayout } from './components/SiteLayout';
import { HomePage } from './pages/HomePage';
import { NotFoundPage } from './pages/NotFoundPage';
import { ServerPanel } from './servers/ServerPanel';
export function App() {
  const route = window.location.pathname.replace(/\/+$/, '') || '/';
  return <SiteLayout route={route}>
    {route === '/' ? <HomePage /> : route === '/account' ?
      <main className="dashboard"><ServerPanel /></main> : <NotFoundPage />}
  </SiteLayout>;
}
