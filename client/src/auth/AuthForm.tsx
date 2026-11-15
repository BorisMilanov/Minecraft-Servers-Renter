import { useLanguage } from '../language';
import { useState, type FormEvent } from 'react';
import type { Credentials } from './authApi';

export function AuthForm({ submitLabel, newPassword = false, authenticate }: {
  submitLabel: string;
  newPassword?: boolean;
  authenticate: (credentials: Credentials) => Promise<unknown>;
}) {
  const { t } = useLanguage();
  const [pending, setPending] = useState(false);
  const [error, setError] = useState('');

  async function submit(event: FormEvent<HTMLFormElement>) {
    event.preventDefault();
    const fields = new FormData(event.currentTarget);
    setPending(true);
    setError('');
    try {
      await authenticate({
        email: String(fields.get('email') ?? ''),
        password: String(fields.get('password') ?? ''),
      });
      window.location.assign('/account');
    } catch (reason) {
      setError(reason instanceof Error ? reason.message : 'Опитай отново.');
      setPending(false);
    }
  }

  return <form onSubmit={submit}>
    <label htmlFor="email">{t("Имейл")}</label>
    <input id="email" name="email" type="email" autoComplete="email" required maxLength={254} />
    <label htmlFor="password">{t("Парола")}</label>
    <input id="password" name="password" type="password" required
      maxLength={128} autoComplete={newPassword ? 'new-password' : 'current-password'} />
    <button className="button" disabled={pending}>{pending ? t("Изчакване…") : submitLabel}</button>
    {error && <p className="error" role="alert">{t(error)}</p>}
  </form>;
}
