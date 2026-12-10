import { useLanguage } from '../language';
import { useEffect, useState, type ReactNode } from 'react';
import { BlockArt } from './Art';

export function SiteLayout({ children, route }: {
  children: ReactNode;

  route: string;
}) {
  const { t, language, setLanguage } = useLanguage();
  const [username, setUsername] = useState('');
  const [admin, setAdmin] = useState(false);
  const signedIn = Boolean(username);
  const [pending, setPending] = useState(false);
  const [error, setError] = useState('');
  useEffect(() => {
    let active = true;
    fetch('/api/me').then(response => response.ok ? response.json() : null)
      .then(me => { if (active && me?.username) { setUsername(me.username); setAdmin(me.admin === true); } }).catch(() => {});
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
      <div className="top-inner">
        <a className="brand" href="/"><BlockArt kind="grass" className="brand-block" />MinecraftRenterBid</a>
        <nav aria-label={t("Основно меню")}>
          <a href="/servers" aria-current={route === '/servers' ? 'page' : undefined}>{t("Публични сървъри")}</a>
          <a href="/account" aria-current={route === '/account' ? 'page' : undefined}>{t("Моите сървъри")}</a>
          <a href="/servers/new" aria-current={route === '/servers/new' ? 'page' : undefined}>{t("Добави сървър")}</a>
          {admin && <a href="/admin" aria-current={route === '/admin' ? 'page' : undefined}>{t("Админ")}</a>}
          <button className="nav-action language-switch" type="button"
            aria-label={`${t('Език')}: ${language === 'bg' ? 'English' : 'Български'}`}
            lang={language === 'bg' ? 'en' : 'bg'}
            onClick={() => setLanguage(language === 'bg' ? 'en' : 'bg')}>
            <span aria-hidden="true">{language === 'bg' ? 'EN' : 'BG'}</span>
            <span className="language-name">{language === 'bg' ? 'English' : 'Български'}</span>
          </button>
          {signedIn ? <button className="nav-action" type="button" disabled={pending} onClick={logout} title={username}>{t('Изход')} ({username})</button>
            : <>
              {route !== '/login' && <a className="nav-action" href="/login">{t('Вход')}</a>}
              {route !== '/register' && <a className="nav-action" href="/register">{t('Регистрация')}</a>}
            </>}
        </nav>
      </div>
    </header>
    <p className="dev-notice" role="note">
      <strong>{t('В разработка.')}</strong>{' '}
      {t('Сайтът все още не е завършен. Някои функции може да не работят или да се променят.')}
    </p>
    {error && <p className="error banner-error" role="alert">{error}</p>}
    {children}
    <footer>
      <div className="footer-inner">
        <span className="brand footer-brand"><BlockArt kind="grass" className="brand-block" />MinecraftRenterBid</span>
        <p>{t("MinecraftRenterBid · Minecraft хостинг")}</p>
        <p className="footer-legal">{t("Не е официален продукт на Minecraft. Не е одобрен от и не е свързан с Mojang или Microsoft.")}</p>
      </div>
    </footer>
  </>;
}
