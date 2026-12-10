import { useEffect, useState, type FormEvent } from 'react';
import { servers, stateLabels } from '../servers/ServerPanel';
import { useLanguage } from '../language';
import { kindFor } from '../serverKinds';
import { BiomeBanner, BlockArt, PixelIcon, biomes } from '../components/Art';

type Game = { id: string; slug: string; state?: string; kind?: string };

export function ServersPage() {
  const { t } = useLanguage();
  const [games, setGames] = useState<Game[]>();
  const [error, setError] = useState('');
  const [deleting, setDeleting] = useState('');
  const [confirmName, setConfirmName] = useState('');
  const [pending, setPending] = useState(false);
  const [deleteError, setDeleteError] = useState('');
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

  function startDelete(id: string) {
    setDeleting(id); setConfirmName(''); setDeleteError('');
  }

  async function remove(event: FormEvent<HTMLFormElement>, game: Game) {
    event.preventDefault();
    if (confirmName !== game.slug) return;
    setPending(true); setDeleteError('');
    try {
      // Stops the server first, so this can take up to about a minute.
      const result = await servers('/delete', { confirm: confirmName }, game.id);
      setGames(result.games);
      setDeleting('');
    } catch (reason) {
      setDeleteError(reason instanceof Error ? reason.message : 'Връзката прекъсна.');
    } finally { setPending(false); }
  }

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
          {games.map((game, index) => {
            const kind = kindFor(game.kind);
            // Pending checkouts are cancelled, and start-ups finish, on the server's own page.
            const busy = game.state === 'checkout' || game.state === 'provisioning';
            return <article className="world-card" key={game.id}>
              <div className="world-banner">
                <BiomeBanner biome={biomes[index % biomes.length]} />
                <span className="world-number" aria-hidden="true">#{String(index + 1).padStart(2, '0')}</span>
              </div>
              <div className="world-content">
                <div className="world-identity">
                  {game.kind === 'lifesteal' ? <PixelIcon name="heart" className="world-block" />
                    : <BlockArt kind="grass" className="world-block" />}
                  <div>
                    <p className="world-type">{t(kind.name)} · PaperMC</p>
                    <h2>{game.slug}</h2>
                    {game.state && stateLabels[game.state] && <span className={`status status-${game.state}`}>{t(stateLabels[game.state])}</span>}
                  </div>
                </div>
                <a className="button world-manage" href={`/account?gameId=${encodeURIComponent(game.id)}`}
                  aria-label={`${t('Управлявай сървъра')}: ${game.slug}`}>
                  {t('Управлявай сървъра')}<span aria-hidden="true">→</span>
                </a>
                {deleting === game.id ? <form className="delete-confirm world-delete" onSubmit={(event) => void remove(event, game)}>
                  <label htmlFor={`delete-${game.id}`}>{t('Напиши името на сървъра за потвърждение')}: <code>{game.slug}</code></label>
                  <input id={`delete-${game.id}`} value={confirmName} onChange={(event) => setConfirmName(event.target.value)}
                    autoComplete="off" spellCheck={false} autoFocus disabled={pending} />
                  <p className="hint">{t('Изтриването е необратимо. Светът се изтрива, а абонаментът се прекратява.')}</p>
                  {deleteError && <p className="notice notice-error" role="alert">{t(deleteError)}</p>}
                  <div className="button-row">
                    <button className="button button-danger button-small" disabled={pending || confirmName !== game.slug}>
                      {pending ? t('Изтриване…') : t('Изтрий завинаги')}
                    </button>
                    <button className="button button-secondary button-small" type="button" disabled={pending}
                      onClick={() => setDeleting('')}>{t('Отказ')}</button>
                  </div>
                </form> : <button className="button button-danger-quiet button-small world-delete-button" type="button"
                  disabled={busy || (pending && deleting !== '')} title={busy ? t('Завърши или откажи поръчката от страницата на сървъра.') : undefined}
                  onClick={() => startDelete(game.id)}>{t('Изтрий сървъра')}</button>}
              </div>
            </article>;
          })}
          <a className="world-card world-add" href="/servers/new">
            <span className="world-add-plus" aria-hidden="true">+</span>
            <span>{t('Добави сървър')}</span>
          </a>
        </div>
      </>}
    </section>
  </main>;
}
