import { useEffect, useState, type FormEvent } from 'react';
import { useLanguage } from '../language';
import { kindFor, kindIds, serverKinds, type ServerKind } from '../serverKinds';
import { lookFor } from '../plans';
import { stateLabels } from '../servers/ServerPanel';
import { BlockArt, PixelIcon } from '../components/Art';

type AdminServer = {
  id: string; slug: string; owner: string; mine: boolean; state: string; kind: string;
  plan: string; ram: number; players: number; cents: number; address: string;
};
type Overview = { enabled: boolean; version: string; ramUsed: number; ports: { first: number; last: number }; servers: AdminServer[] };

const HOST_RAM_GB = 29;

async function adminApi(body?: object): Promise<Overview & { created?: string }> {
  const response = await fetch('/api/admin/servers', body && {
    method: 'POST',
    headers: { 'Content-Type': 'application/json', 'X-FunMov-Request': '1' },
    body: JSON.stringify(body),
  });
  if (response.status === 401) window.location.replace('/login?next=/admin');
  const data = await response.json().catch(() => null);
  if (!response.ok || !data) throw new Error(data?.error || 'Minecraft хостингът е недостъпен.');
  return data;
}

/** Admin only (ADMIN_USERNAME): servers with any RAM, free and outside the plan places. */
export function AdminPage() {
  const { t } = useLanguage();
  const [overview, setOverview] = useState<Overview>();
  const [error, setError] = useState('');
  const [slug, setSlug] = useState('');
  const [ram, setRam] = useState('4');
  const [players, setPlayers] = useState('20');
  const [kind, setKind] = useState<ServerKind>('survival');
  const [eula, setEula] = useState(false);
  const [pending, setPending] = useState(false);
  const [formError, setFormError] = useState('');
  const [created, setCreated] = useState<{ id: string; slug: string }>();

  useEffect(() => {
    let active = true;
    let timer: number;
    async function refresh() {
      try {
        const data = await adminApi();
        if (active) { setOverview(data); setError(''); }
      } catch (reason) {
        if (active) setError(reason instanceof Error ? reason.message : 'Връзката прекъсна.');
      } finally { if (active) timer = window.setTimeout(refresh, 10000); }
    }
    void refresh();
    return () => { active = false; window.clearTimeout(timer); };
  }, []);

  async function create(event: FormEvent<HTMLFormElement>) {
    event.preventDefault();
    setPending(true); setFormError(''); setCreated(undefined);
    try {
      const data = await adminApi({ slug, ram: Number(ram), players: Number(players), kind, acceptEula: eula });
      setOverview(data);
      if (data.created) setCreated({ id: data.created, slug: slug.trim().toLowerCase() });
      setSlug(''); setEula(false);
    } catch (reason) {
      setFormError(reason instanceof Error ? reason.message : 'Връзката прекъсна.');
    } finally { setPending(false); }
  }

  if (error && !overview) return <main className="page">
    <div className="state-card"><div>
      <h2 role="alert">{t(error)}</h2>
      {error === 'Нямаш достъп.' && <p>{t('Тази страница е само за администратора.')}</p>}
    </div></div>
  </main>;

  const ramNumber = Number(ram);
  const after = (overview?.ramUsed ?? 0) + (Number.isFinite(ramNumber) ? ramNumber : 0);
  return <main className="page admin-page">
    <header className="page-heading">
      <div>
        <p className="eyebrow">{t('Админ панел')}</p>
        <h1>{t('Сървъри')}</h1>
        <p>{t('Създавай сървъри с колкото RAM искаш, без плащане и извън местата на плановете.')}</p>
      </div>
      {overview && <dl className="admin-stats">
        <div><dt>{t('Сървъри')}</dt><dd>{overview.servers.length}</dd></div>
        <div><dt>{t('Заета RAM')}</dt><dd>{overview.ramUsed} / {HOST_RAM_GB} GB</dd></div>
      </dl>}
    </header>

    <div className="admin-layout">
      <form className="panel admin-form" onSubmit={(event) => void create(event)}>
        <h2 className="panel-title">{t('Нов сървър')}</h2>
        <label htmlFor="admin-slug">{t('Име на сървъра')}</label>
        <input id="admin-slug" value={slug} onChange={(event) => setSlug(event.target.value)} placeholder="game"
          required minLength={3} maxLength={24} autoComplete="off" spellCheck={false} disabled={pending} />
        <div className="admin-numbers">
          <div>
            <label htmlFor="admin-ram">RAM (GB)</label>
            <input id="admin-ram" type="number" min={1} max={28} step={0.5} value={ram}
              onChange={(event) => setRam(event.target.value)} required disabled={pending} />
          </div>
          <div>
            <label htmlFor="admin-players">{t('Играчи')}</label>
            <input id="admin-players" type="number" min={1} max={200} step={1} value={players}
              onChange={(event) => setPlayers(event.target.value)} required disabled={pending} />
          </div>
        </div>
        <p className="hint">
          {t('Java получава RAM − 0.5 GB.')}{' '}
          {overview && <span className={after > HOST_RAM_GB - 4 ? 'admin-warn' : undefined}>
            {t('След създаване')}: {after} / {HOST_RAM_GB} GB{after > HOST_RAM_GB - 4 ? ` — ${t('остави ~4 GB за системата.')}` : ''}
          </span>}
        </p>
        <fieldset className="admin-kinds" disabled={pending}>
          <legend>{t('Тип сървър')}</legend>
          <div className="plan-options">
            {kindIds.map((id) => <label className="plan-option" key={id}>
              <input type="radio" name="admin-kind" value={id} checked={kind === id} onChange={() => setKind(id)} />
              {id === 'lifesteal' ? <PixelIcon name="heart" className="plan-option-block kind-icon" />
                : <BlockArt kind="grass" className="plan-option-block" />}
              <span className="plan-option-text">
                <strong>{t(serverKinds[id].name)}</strong>
                {serverKinds[id].plugins.length > 0
                  ? <span className="kind-plugins">{serverKinds[id].plugins.join(', ')}</span>
                  : <span>{t('Без плъгини')}</span>}
              </span>
              <span className="plan-option-check" aria-hidden="true"><PixelIcon name="check" /></span>
            </label>)}
          </div>
        </fieldset>
        <label className="eula">
          <input type="checkbox" checked={eula} onChange={(event) => setEula(event.target.checked)} required disabled={pending} />
          <span>{t('Приемам')}{' '}<a href="https://www.minecraft.net/eula" target="_blank" rel="noreferrer">Minecraft EULA</a>.</span>
        </label>
        <button className="button" disabled={pending || !overview?.enabled}>{pending ? t('Изпращане…') : t('Създай сървър')}</button>
        {overview && !overview.enabled && <p className="notice" role="status">{t('Създаването ще е достъпно, когато администраторът активира хостинга на Debian.')}</p>}
        {formError && <p className="notice notice-error" role="alert">{t(formError)}</p>}
        {created && <p className="notice" role="status">
          {t('Сървърът се създава.')}{' '}
          <a href={`/account?gameId=${encodeURIComponent(created.id)}`}>{t('Управлявай сървъра')}: {created.slug}</a>
        </p>}
      </form>

      <section className="panel admin-list" aria-labelledby="admin-list-title">
        <h2 id="admin-list-title" className="panel-title">{t('Всички сървъри')}</h2>
        {!overview ? <p className="hint" role="status">{t('Зареждаме световете…')}</p>
          : overview.servers.length === 0 ? <p className="hint">{t('Все още няма сървъри.')}</p>
          : <div className="admin-table-wrap">
            <table className="admin-table">
              <thead><tr>
                <th>{t('Име на сървъра')}</th><th>{t('Собственик')}</th><th>{t('Тип')}</th><th>{t('План')}</th>
                <th>RAM</th><th>{t('Играчи')}</th><th>{t('Състояние')}</th><th>{t('Адрес за игра')}</th>
              </tr></thead>
              <tbody>
                {overview.servers.map((server) => <tr key={server.id}>
                  <td>{server.mine
                    ? <a href={`/account?gameId=${encodeURIComponent(server.id)}`}>{server.slug}</a>
                    : server.slug}</td>
                  <td>{server.owner}</td>
                  <td>{t(kindFor(server.kind).name)}</td>
                  <td>{server.plan === 'custom' ? t('Админ') : t(lookFor(server.plan).name)}</td>
                  <td>{server.ram} GB</td>
                  <td>{server.players}</td>
                  <td><span className={`status status-${server.state}`}>{t(stateLabels[server.state] ?? server.state)}</span></td>
                  <td><code>{server.address}</code></td>
                </tr>)}
              </tbody>
            </table>
          </div>}
        {error && overview && <p className="notice notice-error" role="alert">{t(error)} {t('Опитваме отново автоматично.')}</p>}
      </section>
    </div>
  </main>;
}
