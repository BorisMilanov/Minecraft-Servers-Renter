import { useLanguage } from '../language';
import { authApi } from '../auth/authApi';
import { AuthForm } from '../auth/AuthForm';

export function LoginPage() {
  const { t } = useLanguage();
  return <main className="auth-shell">
    <section className="card auth-card">
      <a className="back" href="/">{t("← Начало")}</a>
      <h1>{t("Влез в акаунта си")}</h1>
      <AuthForm submitLabel={t("Вход")} authenticate={authApi.login} />
      <p>{t("Нямаш акаунт?")}{' '}<a href="/register">{t("Регистрация")}</a></p>
    </section>
  </main>;
}
