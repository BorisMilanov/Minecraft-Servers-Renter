import { useState, type FormEvent } from 'react';
import { useLanguage } from '../language';
import { BiomeBanner } from '../components/Art';

export function LoginPage() {
  const { language, t } = useLanguage();
  const [error, setError] = useState('');
  const [pending, setPending] = useState(false);
  async function login(event: FormEvent<HTMLFormElement>) {
    event.preventDefault();
    const form = new FormData(event.currentTarget);
    setPending(true); setError('');
    try {
      const response = await fetch('/api/login', { method: 'POST', headers: { 'Content-Type': 'application/json', 'X-FunMov-Request': '1' }, body: JSON.stringify({ username: form.get('username'), password: form.get('password') }) });
      const result = await response.json();
      if (!response.ok) throw new Error(result.error);
      const next = new URLSearchParams(window.location.search).get('next') || '/account';
      window.location.assign(/^\/(account|servers\/new)(\?|$)/.test(next) ? next : '/account');
    } catch (reason) { setError(reason instanceof Error ? reason.message : 'Login unavailable.'); }
    finally { setPending(false); }
  }
  return <main className="auth-shell"><section className="panel auth-card">
    <div className="auth-banner"><BiomeBanner biome="spruce" /></div>
    <h1>{t('Влез в акаунта си')}</h1>
    <form onSubmit={login}>
      <label htmlFor="username">{language === 'bg' ? 'Потребителско име' : 'Username'}</label>
      <input id="username" name="username" autoComplete="username" required />
      <label htmlFor="password">{language === 'bg' ? 'Парола' : 'Password'}</label>
      <input id="password" name="password" type="password" autoComplete="current-password" required />
      <button className="button button-large" disabled={pending}>{pending ? t('Изчакване…') : t('Вход')}</button>
      {error && <p className="notice notice-error" role="alert">{t(error)}</p>}
    </form>
  </section></main>;
}
