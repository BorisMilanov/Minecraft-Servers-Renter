import { authApi } from '../auth/authApi';
import { AuthForm } from '../auth/AuthForm';

export function RegisterPage() {
  return <main className="auth-shell">
    <section className="card auth-card">
      <a className="back" href="/">← Начало</a>
      <h1>Създай акаунт</h1>
      <AuthForm submitLabel="Регистрирай се" newPassword authenticate={authApi.register} />
      <p>Вече имаш акаунт? <a href="/login">Вход</a></p>
    </section>
  </main>;
}
