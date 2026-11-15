import { useLanguage } from '../language';
export function HomePage({ signedIn }: { signedIn: boolean }) {
  const { t } = useLanguage();
  return <main className="home">
    <section className="hero">
      <p className="eyebrow">Minecraft Java Edition</p>
      <h1>Paper <em>{t("сървър")}</em></h1>
      <p className="intro">{t("Създай безплатен Minecraft сървър с Paper и играй с приятели в локалната мрежа.")}</p>
      <a className="button" href="#plan">{t("Виж безплатния план ↓")}</a>
    </section>
    <div className="hero-art" aria-hidden="true" />
    <section id="plan" className="card plan" aria-labelledby="plan-title">
      <p className="eyebrow">{t("Хостинг план")}</p>
      <h2 id="plan-title">PaperMC · 4 GB</h2>
      <p className="price">{t("Безплатно")}</p>
      <ul>
        <li>4 GB RAM</li>
        <li>Minecraft 26.3 · Java 25</li>
        <li>{t("Поддръжка на Paper плъгини")}</li>
        <li>{t("Директна връзка по IP и порт")}</li>
      </ul>
      <a className="button" href={signedIn ? '/account' : '/register'}>{signedIn ? t("Моят акаунт") : t("Създай акаунт")}</a>
    </section>
  </main>;
}
