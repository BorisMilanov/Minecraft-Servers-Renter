import type { ReactNode } from 'react';

export function SiteLayout({ children, signedIn, route }: {
  children: ReactNode;
  signedIn: boolean;
  route: string;
}) {
  return <>
    <header className="top">
      <a className="brand" href="/"><span aria-hidden="true" />FunMov</a>
      <nav aria-label="Акаунт">
        {signedIn ? <a href="/account" aria-current={route === '/account' ? 'page' : undefined}>Моят акаунт</a> : <>
          <a href="/login" aria-current={route === '/login' ? 'page' : undefined}>Вход</a>
          <a className="nav-action" href="/register" aria-current={route === '/register' ? 'page' : undefined}>Регистрация</a>
        </>}
      </nav>
    </header>
    {children}
    <footer>FunMov · Minecraft хостинг</footer>
  </>;
}
