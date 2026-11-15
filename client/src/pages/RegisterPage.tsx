import { useLanguage } from '../language';
import { authApi } from '../auth/authApi';
import { AuthForm } from '../auth/AuthForm';

export function RegisterPage() {
  const { t } = useLanguage();
  return <main className="auth-shell">
    <section className="card auth-card">
      <a className="back" href="/">{t("← Начало")}</a>
      <h1>{t("Създай акаунт")}</h1>
      <AuthForm submitLabel={t("Регистрирай се")} newPassword authenticate={authApi.register} />
      <p>{t("Вече имаш акаунт?")}{' '}<a href="/login">{t("Вход")}</a></p>
    </section>
  </main>;
}
