import { useLanguage } from '../language';
export function NotFoundPage() {
  const { t } = useLanguage();
  return <main className="auth-shell">
    <section className="card auth-card">
      <h1>{t("Страницата липсва")}</h1>
      <a href="/">{t("Към началото")}</a>
    </section>
  </main>;
}
