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
  return <main className="dashboard">
    <section className="card">

      {error && <p className="error" role="alert">{t(error)}</p>}
      {!games && !error && <p role="status">{t('Проверяваме дали хостингът е достъпен…')}</p>}
      {games?.length === 0 && <p>{t('Все още нямаш сървъри.')}</p>}
      {games?.map(game => <article className="card" key={game.id} style={{ marginTop: 20 }}>
        <h2>{game.slug}</h2>
        <a className="button" href={`/account?gameId=${encodeURIComponent(game.id)}`}>
          {language === 'bg' ? 'Управление на сървъра' : 'Manage server'}
        </a>
      </article>)}
    </section>
  </main>;
}
