import { authApi } from '../auth/authApi';
import { AuthForm } from '../auth/AuthForm';

export function LoginPage() {
  return <main className="auth-shell">
    <section className="card auth-card">
      <a className="back" href="/">← Начало</a>
      <h1>Влез в акаунта си</h1>
      <AuthForm submitLabel="Вход" authenticate={authApi.login} />
      <p>Нямаш акаунт? <a href="/register">Регистрация</a></p>
    </section>
  </main>;
}
