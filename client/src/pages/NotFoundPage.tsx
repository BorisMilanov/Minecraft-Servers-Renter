import { useLanguage } from '../language';
import { BiomeBanner } from '../components/Art';
export function NotFoundPage() {
  const { t } = useLanguage();
  return <main className="auth-shell">
    <section className="panel auth-card">
      <div className="auth-banner"><BiomeBanner biome="cave" /></div>
      <p className="eyebrow">404</p>
      <h1>{t("Страницата липсва")}</h1>
      <a className="button" href="/">{t("Към началото")}</a>
    </section>
  </main>;
}
