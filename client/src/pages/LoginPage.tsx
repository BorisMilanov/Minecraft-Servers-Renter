import { useState, type FormEvent } from 'react';
import { useLanguage } from '../language';
import { BiomeBanner } from '../components/Art';

export function LoginPage({ register = false }: { register?: boolean }) {
  const { t } = useLanguage();
  const [error, setError] = useState('');
  const [pending, setPending] = useState(false);
  const query = window.location.search;
  async function submit(event: FormEvent<HTMLFormElement>) {
    event.preventDefault();
    const form = new FormData(event.currentTarget);
    if (register && form.get('password') !== form.get('confirm')) return setError('Паролите не съвпадат.');
    setPending(true); setError('');
    try {
      const response = await fetch(register ? '/api/register' : '/api/login', { method: 'POST', headers: { 'Content-Type': 'application/json', 'X-MinecraftRenter-Request': '1' }, body: JSON.stringify({ username: form.get('username'), password: form.get('password') }) });
      const result = await response.json().catch(() => null);
      if (!response.ok || !result) throw new Error(result?.error || 'Сървърът не отговаря. Опитай отново след малко.');
      const next = new URLSearchParams(query).get('next') || '/account';
      window.location.assign(/^\/(account|servers\/new)(\?|$)/.test(next) ? next : '/account');
    } catch (reason) { setError(reason instanceof Error && !(reason instanceof TypeError) ? reason.message : 'Сървърът не отговаря. Опитай отново след малко.'); }
    finally { setPending(false); }
  }
  return <main className="auth-shell"><section className="panel auth-card">
    <div className="auth-banner"><BiomeBanner biome="spruce" /></div>
    <h1>{t(register ? 'Създай акаунт' : 'Влез в акаунта си')}</h1>
    <form onSubmit={submit}>
      <label htmlFor="username">{t('Потребителско име')}</label>
      <input id="username" name="username" autoComplete="username" required minLength={3} maxLength={20} pattern="[A-Za-z0-9_]+" />
      <label htmlFor="password">{t('Парола')}</label>
      <input id="password" name="password" type="password" autoComplete={register ? 'new-password' : 'current-password'} required minLength={register ? 6 : undefined} maxLength={128} />
      {register && <>
        <label htmlFor="confirm">{t('Повтори паролата')}</label>
        <input id="confirm" name="confirm" type="password" autoComplete="new-password" required minLength={6} maxLength={128} />
      </>}
      <button className="button button-large" disabled={pending}>{pending ? t('Изчакване…') : t(register ? 'Регистрация' : 'Вход')}</button>
      {error && <p className="notice notice-error" role="alert">{t(error)}</p>}
    </form>
    <p>{register
      ? <>{t('Вече имаш акаунт?')} <a href={`/login${query}`}>{t('Вход')}</a></>
      : <>{t('Нямаш акаунт?')} <a href={`/register${query}`}>{t('Регистрация')}</a></>}</p>
  </section></main>;
}
