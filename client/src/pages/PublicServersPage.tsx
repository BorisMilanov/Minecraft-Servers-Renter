import { useEffect, useState } from 'react';
import { useLanguage } from '../language';
import { kindFor } from '../serverKinds';
import { BiomeBanner, BlockArt, PixelIcon, biomes } from '../components/Art';

type PublicServer = {
  slug: string; kind: string; plan: string; address: string; ram: number;
  online: boolean | null; players: number | null; maxPlayers: number;
};

/** Running servers anyone can join. Needs no login (GET /api/public/servers). */
export function PublicServersPage() {
  const { t } = useLanguage();
  const [list, setList] = useState<PublicServer[]>();
  const [error, setError] = useState('');
  const [copied, setCopied] = useState('');

  useEffect(() => {
    let active = true;
    let timer: number;
    async function refresh() {
      try {
        const response = await fetch('/api/public/servers');
        const data = await response.json().catch(() => null);
        if (!response.ok || !Array.isArray(data?.servers)) throw new Error(data?.error || 'Minecraft хостингът е недостъпен.');
        if (active) { setList(data.servers); setError(''); }
      } catch (reason) {
        if (active) setError(reason instanceof Error ? reason.message : 'Връзката прекъсна.');
      } finally { if (active) timer = window.setTimeout(refresh, 15000); }
    }
    void refresh();
    return () => { active = false; window.clearTimeout(timer); };
  }, []);

  async function copy(address: string) {
    try {
      await navigator.clipboard.writeText(address);
      setCopied(address);
      window.setTimeout(() => setCopied(''), 2000);
    } catch { /* The address stays selectable when the clipboard is blocked. */ }
  }

  return <main className="page">
    <header className="page-heading">
      <div>
        <p className="eyebrow">Minecraft Java · PaperMC</p>
        <h1>{t('Публични сървъри')}</h1>
        <p>{t('Влез в сървър на друг играч: копирай адреса и го въведи в Minecraft Java → Multiplayer → Direct Connection.')}</p>
      </div>
      {list && list.length > 0 && <p className="worlds-count">
        <strong>{String(list.length).padStart(2, '0')}</strong> <span>{t('сървъра')}</span>
      </p>}
    </header>
    <section aria-label={t('Публични сървъри')}>
      {error && !list ? <div className="state-card state-error" role="alert">
        <BiomeBanner biome="cave" />
        <div><h2>{t(error)}</h2><p>{t('Опитваме отново автоматично.')}</p></div>
      </div> : !list ? <div className="state-card" role="status">
        <BiomeBanner biome="spruce" />
        <div><h2>{t('Зареждаме световете…')}</h2><p><span className="loading-blocks" aria-hidden="true"><i /><i /><i /></span></p></div>
      </div> : list.length === 0 ? <div className="state-card">
        <BiomeBanner biome="snowy" />
        <div>
          <h2>{t('В момента няма работещи сървъри.')}</h2>
          <p>{t('Създай свой и той ще се появи тук.')}</p>
          <a className="button" href="/servers/new">{t('Създай сървър')}</a>
        </div>
      </div> : <>
        {error && <p className="notice notice-error" role="alert">{t(error)} {t('Опитваме отново автоматично.')}</p>}
        <div className="worlds-grid">
          {list.map((server, index) => <article className="world-card" key={server.slug}>
            <div className="world-banner">
              <BiomeBanner biome={biomes[index % biomes.length]} />
              {server.online !== null && <span className={`status world-online status-${server.online ? 'started' : 'failed'}`}>
                {t(server.online ? 'Онлайн' : 'Офлайн')}
              </span>}
            </div>
            <div className="world-content">
              <div className="world-identity">
                {server.kind === 'lifesteal' ? <PixelIcon name="heart" className="world-block" />
                  : <BlockArt kind="grass" className="world-block" />}
                <div>
                  <p className="world-type">{t(kindFor(server.kind).name)} · {server.ram} GB RAM</p>
                  <h2>{server.slug}</h2>
                  <p className="world-players">
                    {t('Играчи')}: <strong>{server.players ?? '–'}</strong> / {server.maxPlayers}
                  </p>
                </div>
              </div>
              <div className="connection">
                <span className="connection-label">{t('Адрес за игра')}</span>
                <div className="connection-row">
                  <code className="address">{server.address}</code>
                  <button className="button button-small" type="button" onClick={() => void copy(server.address)}>
                    {copied === server.address ? t('Копирано') : t('Копирай')}
                  </button>
                </div>
              </div>
            </div>
          </article>)}
        </div>
      </>}
    </section>
  </main>;
}
