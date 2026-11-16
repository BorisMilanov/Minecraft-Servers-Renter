import { useEffect, useState } from 'react';
import { servers } from '../servers/ServerPanel';
import { useLanguage } from '../language';

export function ServersPage() {
  const { t, language } = useLanguage();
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
  return <main className="dashboard worlds-page">
    <header className="worlds-heading">
      <div><p className="eyebrow">MINECRAFT JAVA · PAPER</p>
        <h1>{t('Моите сървъри')}</h1>
        <p>{language === 'bg' ? 'Твоите светове. Следващото приключение.' : 'Your worlds. Your next adventure.'}</p>
      </div>
      {games && <span className="worlds-count">{String(games.length).padStart(2, '0')} <span>{language === 'bg' ? 'сървъра' : 'servers'}</span></span>}
    </header>
    <section aria-label={t('Моите сървъри')}>
      {error && <p className="error" role="alert">{t(error)}</p>}
      {!games && !error && <p role="status">{t('Проверяваме дали хостингът е достъпен…')}</p>}
      {games?.length === 0 && <p>{t('Все още нямаш сървъри.')}</p>}
      <div className="worlds-grid">
      {games?.map((game, index) => <article className={`world-card world-theme-${index % 3}`} key={game.id}>
        <div className="world-banner" aria-hidden="true">
          <span className="world-edition">JAVA EDITION</span>
          <span className="world-number">WORLD / {String(index + 1).padStart(2, '0')}</span>
        </div>
        <div className="world-content">
          <div className="world-identity"><span className="world-block" aria-hidden="true" /><div>
            <p className="world-type">PAPER SERVER</p><h2>{game.slug}</h2>
          </div></div>
          <div className="world-features"><span>◆ PaperMC</span><span>▦ {language === 'bg' ? 'Плъгини' : 'Plugins'}</span></div>
          <a className="button world-manage" href={`/account?gameId=${encodeURIComponent(game.id)}`}>
            {language === 'bg' ? 'Управление на сървъра' : 'Manage server'}<span aria-hidden="true">→</span>
          </a>
        </div>
      </article>)}
      </div>
    </section>
  </main>;
}
