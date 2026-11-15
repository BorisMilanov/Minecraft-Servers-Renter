import { useLanguage } from '../language';
import type { ReactNode } from 'react';

export function SiteLayout({ children, signedIn, route }: {
  children: ReactNode;
  signedIn: boolean;
  route: string;
}) {
  const { t, language, setLanguage } = useLanguage();
  return <>
    <header className="top">
      <a className="brand" href="/"><span aria-hidden="true" />FunMov</a>
      <nav aria-label={t("Акаунт")}>
        {signedIn ? <a href="/account" aria-current={route === '/account' ? 'page' : undefined}>{t("Моят акаунт")}</a> : <>
          <a href="/login" aria-current={route === '/login' ? 'page' : undefined}>{t("Вход")}</a>
          <a className="nav-action" href="/register" aria-current={route === '/register' ? 'page' : undefined}>{t("Регистрация")}</a>
        </>}
        <button className="nav-action language-switch" type="button"
          lang={language === 'bg' ? 'en' : 'bg'}
          onClick={() => setLanguage(language === 'bg' ? 'en' : 'bg')}>
          {language === 'bg' ? 'English' : 'Български'}
        </button>
      </nav>
    </header>
    {children}
    <footer>{t("FunMov · Minecraft хостинг")}</footer>
  </>;
}
