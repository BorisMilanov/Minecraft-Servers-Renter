import { useEffect, useState } from 'react';
import { servers } from '../servers/ServerPanel';
import { useLanguage } from '../language';
import { BiomeBanner, BlockArt, biomes } from '../components/Art';

export function ServersPage() {
  const { t } = useLanguage();
  const [games, setGames] = useState<{ id: string; slug: string }[]>();
  const [error, setError] = useState('');
  useEffect(() => {
    let active = true;
    let timer: number;
    async function refresh() {
      try {
        const result = await servers();
        if (active) { setGames(result.games); setError(''); }
      } catch (reason) {
        if (active) setError(reason instanceof Error ? reason.message : 'Connection failed.');
      } finally { if (active) timer = window.setTimeout(refresh, 5000); }
    }
    void refresh();
    return () => { active = false; window.clearTimeout(timer); };
  }, []);
  return <main className="page">
    <header className="page-heading">
      <div>
        <p className="eyebrow">Minecraft Java · PaperMC</p>
        <h1>{t('Моите сървъри')}</h1>
        <p>{t('Твоите светове. Следващото приключение.')}</p>
      </div>
      {games && games.length > 0 && <p className="worlds-count">
        <strong>{String(games.length).padStart(2, '0')}</strong> <span>{t('сървъра')}</span>
      </p>}
    </header>
    <section aria-label={t('Моите сървъри')}>
      {error && !games ? <div className="state-card state-error" role="alert">
        <BiomeBanner biome="cave" />
        <div><h2>{t(error)}</h2><p>{t('Опитваме отново автоматично.')}</p></div>
      </div> : !games ? <div className="state-card" role="status">
        <BiomeBanner biome="spruce" />
        <div><h2>{t('Зареждаме световете…')}</h2><p><span className="loading-blocks" aria-hidden="true"><i /><i /><i /></span></p></div>
      </div> : games.length === 0 ? <div className="state-card">
        <BiomeBanner biome="snowy" />
        <div>
          <h2>{t('Все още нямаш сървъри.')}</h2>
          <p>{t('Избери план и създай първия си свят.')}</p>
          <a className="button" href="/servers/new">{t('Създай първия си сървър')}</a>
        </div>
      </div> : <>
        {error && <p className="notice notice-error" role="alert">{t(error)} {t('Опитваме отново автоматично.')}</p>}
        <div className="worlds-grid">
          {games.map((game, index) => <article className="world-card" key={game.id}>
            <div className="world-banner">
              <BiomeBanner biome={biomes[index % biomes.length]} />
              <span className="world-number" aria-hidden="true">#{String(index + 1).padStart(2, '0')}</span>
            </div>
            <div className="world-content">
              <div className="world-identity">
                <BlockArt kind="grass" className="world-block" />
                <div><p className="world-type">PaperMC · Java Edition</p><h2>{game.slug}</h2></div>
              </div>
              <a className="button world-manage" href={`/account?gameId=${encodeURIComponent(game.id)}`}
                aria-label={`${t('Управлявай сървъра')}: ${game.slug}`}>
                {t('Управлявай сървъра')}<span aria-hidden="true">→</span>
              </a>
            </div>
          </article>)}
          <a className="world-card world-add" href="/servers/new">
            <span className="world-add-plus" aria-hidden="true">+</span>
            <span>{t('Добави сървър')}</span>
          </a>
        </div>
      </>}
    </section>
  </main>;
}
