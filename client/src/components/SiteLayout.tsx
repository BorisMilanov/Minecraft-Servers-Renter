import { useLanguage } from '../language';
import { useEffect, useState, type ReactNode } from 'react';

export function SiteLayout({ children, route }: {
  children: ReactNode;

  route: string;
}) {
  const { t, language, setLanguage } = useLanguage();
  const [signedIn, setSignedIn] = useState(false);
  const [pending, setPending] = useState(false);
  const [error, setError] = useState('');
  useEffect(() => {
    let active = true;
    fetch('/api/me').then(response => { if (active) setSignedIn(response.ok); }).catch(() => {});
    return () => { active = false; };
  }, []);
  async function logout() {
    setPending(true); setError('');
    try {
      const response = await fetch('/api/logout', { method: 'POST', headers: { 'X-FunMov-Request': '1' } });
      if (!response.ok) throw new Error();
      window.location.assign('/login');
    } catch { setError(t('Изходът не беше успешен. Опитай отново.')); }
    finally { setPending(false); }
  }
  return <>
    <header className="top">
      <a className="brand" href="/"><span aria-hidden="true" />FunMov</a>
      <nav aria-label={t("Акаунт")}>
        <a href="/account" aria-current={route === '/account' ? 'page' : undefined}>{t("Моите сървъри")}</a>
        <a href="/servers/new" aria-current={route === '/servers/new' ? 'page' : undefined}>{t("Добави сървър")}</a>
        {signedIn && <button className="nav-action" type="button" disabled={pending} onClick={logout}>{t('Изход')}</button>}
        <button className="nav-action language-switch" type="button"
          lang={language === 'bg' ? 'en' : 'bg'}
          onClick={() => setLanguage(language === 'bg' ? 'en' : 'bg')}>
          {language === 'bg' ? 'English' : 'Български'}
        </button>
      </nav>
    </header>
    {error && <p className="error" role="alert">{error}</p>}
    {children}
    <footer>{t("FunMov · Minecraft хостинг")}</footer>
  </>;
}
