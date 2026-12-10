import { useLanguage } from '../language';
import { HeroScene, PixelIcon, BlockArt } from '../components/Art';
import { euros, lookFor, planCatalog, planIds } from '../plans';

export function HomePage() {
  const { t } = useLanguage();
  const features = [
    { icon: 'paper', title: 'PaperMC', text: t('Бърз Paper сървър, съвместим с Vanilla светове.') },
    { icon: 'plugin', title: t('Плъгини'), text: t('Добавяй Paper и Bukkit плъгини през файловия панел.') },
    { icon: 'java', title: 'Java Edition', text: t('Свързване по IP и порт директно от Minecraft Java.') },
  ] as const;
  return <main className="home">
    <section className="hero" aria-labelledby="hero-title">
      <HeroScene />
      <div className="hero-copy">
        <p className="eyebrow">Minecraft Java Edition · PaperMC</p>
        <h1 id="hero-title">{t('Наеми Minecraft сървър')}</h1>
        <p className="intro">{t('Създай Paper сървър за Minecraft Java Edition, добави плъгини и играй с приятели.')}</p>
        <div className="hero-actions">
          <a className="button button-large" href="#plans">{t('Избери план')}</a>
          <a className="button button-secondary button-large" href="/account">{t('Моите сървъри')}</a>
        </div>
      </div>
    </section>
    <ul className="features" aria-label="PaperMC · Java Edition">
      {features.map(feature => <li className="feature" key={feature.icon}>
        <span className="slot"><PixelIcon name={feature.icon} className="feature-icon" /></span>
        <div><h2>{feature.title}</h2><p>{feature.text}</p></div>
      </li>)}
    </ul>
    <div className="grass-divider" aria-hidden="true" />
    <section id="plans" className="pricing" aria-labelledby="plans-title">
      <header className="section-heading">
        <p className="eyebrow">{t('Хостинг план')}</p>
        <h2 id="plans-title">{t('Планове')}</h2>
        <p>{t('Тухла е безплатна и без карта. Платените планове се подновяват месечно през Stripe.')}</p>
      </header>
      <div className="plan-grid">
        {planIds.map(id => {
          const plan = planCatalog[id];
          const look = lookFor(id);
          return <article className={`plan-card plan-${look.block}`} key={id}>
            {plan.cents === 0 && <span className="plan-badge">{t('Без карта')}</span>}
            <BlockArt kind={look.block} className="plan-block" />
            <h3>{t(look.name)}</h3>
            <p className="plan-price">
              {plan.cents === 0 ? t('Безплатно') : <>{euros(plan.cents)} <span>/ {t('месец')}</span></>}
            </p>
            <dl className="plan-specs">
              <div><dt>{t('Памет')}</dt><dd>{plan.ram} GB RAM</dd></div>
              <div><dt>{t('Играчи')}</dt><dd>{plan.players}</dd></div>
            </dl>
            <a className="button plan-cta" href={`/servers/new?plan=${id}`}
              aria-label={`${t('Започни с този план')}: ${t(look.name)}`}>{t('Започни с този план')}</a>
          </article>;
        })}
      </div>
    </section>
  </main>;
}
