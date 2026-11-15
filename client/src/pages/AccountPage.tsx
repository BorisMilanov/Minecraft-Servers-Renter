import { useLanguage } from '../language';
import { useState } from 'react';
import { authApi } from '../auth/authApi';
import type { useSession } from '../auth/useSession';
import { ServerPanel } from '../servers/ServerPanel';

export function AccountPage({ account, loading, error }: ReturnType<typeof useSession>) {
  const { t } = useLanguage();
  const [logoutError, setLogoutError] = useState('');
  const [pending, setPending] = useState(false);

  async function logout() {
    setLogoutError('');
    setPending(true);
    try {
      await authApi.logout();
      window.location.assign('/');
    } catch (reason) {
      setLogoutError(reason instanceof Error ? reason.message : 'Опитай отново.');
      setPending(false);
    }
  }

  if (account) return <main className="dashboard">
    <header className="dashboard-header">
      <div>
        <h1>{t("Моят акаунт")}</h1>
        <p>{account.email}</p>
      </div>
      <button className="button" disabled={pending} onClick={() => void logout()}>{t("Изход")}</button>
    </header>
    {logoutError && <p className="error" role="alert">{t(logoutError)}</p>}
    <ServerPanel />
  </main>;

  return <main className="auth-shell">
    <section className="card auth-card">
      <h1>{t("Моят акаунт")}</h1>
      {loading && <p role="status">{t("Зареждане…")}</p>}
      {!loading && !error && <a className="button" href="/login">{t("Вход")}</a>}
      {error && <p className="error" role="alert">{t(error)}</p>}
    </section>
  </main>;
}
