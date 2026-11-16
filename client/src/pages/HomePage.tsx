import { useLanguage } from '../language';
export function HomePage() {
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
      <a className="button" href="/servers/new?plan=free">{t("Добави безплатен сървър")}</a>
    </section>
    {[{ ram: 2, players: 8, price: '2.00' }, { ram: 4, players: 16, price: '4.20' }, { ram: 8, players: 32, price: '10.00' }].map(plan => <section className="card plan" key={plan.ram}>
      <h2>PaperMC · {plan.ram} GB</h2>
      <p className="price">€{plan.price} / {t("месец")}</p>
      <ul><li>{plan.ram} GB RAM</li><li>{plan.players} {t("играчи")}</li><li>Minecraft 26.3 · Java 25</li><li>{t("Поддръжка на Paper плъгини")}</li></ul>
      <a className="button" href={`/servers/new?plan=paper${plan.ram}`}>{t("Избери план")}</a>
    </section>)}
  </main>;
}


