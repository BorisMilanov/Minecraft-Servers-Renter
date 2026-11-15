import { useLanguage } from '../language';
import type { ReactNode } from 'react';

export function SiteLayout({ children, route }: {
  children: ReactNode;

  route: string;
}) {
  const { t, language, setLanguage } = useLanguage();
  return <>
    <header className="top">
      <a className="brand" href="/"><span aria-hidden="true" />FunMov</a>
      <nav aria-label={t("Акаунт")}>
<a href="/account" aria-current={route === '/account' ? 'page' : undefined}>{t("Моите сървъри")}</a>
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
