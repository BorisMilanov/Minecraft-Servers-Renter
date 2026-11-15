import { useLanguage } from '../language';
import { useEffect, useState, type FormEvent } from 'react';

type Dashboard = {
  enabled: boolean;
  version: string;
  game: { slug: string; address: string; state: 'provisioning' | 'started' | 'failed' } | null;
};

async function servers(path = '', body?: object): Promise<Dashboard> {
  const response = await fetch(`/api/servers${path}`, body && {
    method: 'POST',
    headers: { 'Content-Type': 'application/json', 'X-FunMov-Request': '1' },
    body: JSON.stringify(body),
  });
  const data = await response.json().catch(() => null);
  if (!response.ok || !data) throw new Error(data?.error || 'Minecraft хостингът е недостъпен.');
  return data;
}

export function ServerPanel() {
  const { t } = useLanguage();
  const [data, setData] = useState<Dashboard>();
  const [pending, setPending] = useState(false);
  const [error, setError] = useState('');
  const [refresh, setRefresh] = useState(0);
  const state = data?.game?.state;

  useEffect(() => {
    if (state && state !== 'provisioning') return;
    let active = true;
    let timer: number | undefined;
    async function poll() {
      try {
        const result = await servers();
        if (!active) return;
        setData(result);
        if (result.game?.state === 'provisioning') timer = window.setTimeout(poll, 2500);
      } catch (reason) {
        if (active) setError(reason instanceof Error ? reason.message : 'Връзката прекъсна.');
      }
    }
    void poll();
    return () => { active = false; window.clearTimeout(timer); };
  }, [state, refresh]);

  async function submit(path: string, body: object) {
    setPending(true);
    setError('');
    try { setData(await servers(path, body)); }
    catch (reason) { setError(reason instanceof Error ? reason.message : 'Връзката прекъсна.'); }
    finally { setPending(false); }
  }

  function create(event: FormEvent<HTMLFormElement>) {
    event.preventDefault();
    const form = new FormData(event.currentTarget);
    void submit('', { slug: form.get('slug'), acceptEula: form.get('eula') === 'on' });
  }

  return <section className="card server-panel" aria-labelledby="server-title">
    <h2 id="server-title">{data?.game ? t("Моят Minecraft сървър") : t("Създай Paper сървър")}</h2>
    {data && !data.game && <p>PaperMC {data.version} · Java 25 · 4 GB RAM · {t("Безплатно")}</p>}
    {state === 'started' && <p>{t("Добавянето на плъгини става през файловия панел на хостинга.")}{' '}
      <a href="https://docs.papermc.io/paper/adding-plugins/" target="_blank" rel="noreferrer">{t("Как се добавят плъгини")}</a>
    </p>}
    {data?.game ? <>
      {state === 'started' && <>
        <p>{t("Адрес за игра")}{' '}<strong>{data.game.address}</strong></p>
        <p>{t("Въведи адреса в Minecraft Java → Multiplayer → Direct Connection.")}</p>
      </>}
      <p role="status">{{
        provisioning: t("Сървърът се настройва…"),
        started: t("Контейнерът е стартиран. Първото зареждане на света може да отнеме няколко минути."),
        failed: t("Настройката прекъсна."),
      }[data.game.state]}</p>
      {state === 'failed' && <button className="button" disabled={pending || !data.enabled}
        onClick={() => void submit('/retry', {})}>{t("Опитай отново")}</button>}
    </> : <form onSubmit={create}>
      <label htmlFor="game-slug">{t("Име на сървъра")}</label>
      <input id="game-slug" name="slug" placeholder="game" required minLength={3} maxLength={24} />
      <label className="eula"><input type="checkbox" name="eula" required />
        <span>{t("Приемам")}{' '}<a href="https://www.minecraft.net/eula" target="_blank" rel="noreferrer">Minecraft EULA</a>.</span>
      </label>
      <button className="button" disabled={pending || !data?.enabled}>{pending ? t("Изпращане…") : t("Създай сървър")}</button>
      {data && !data.enabled && <p role="status">{t("Създаването ще е достъпно, когато администраторът активира хостинга на Debian.")}</p>}
      {!data && !error && <p role="status">{t("Проверяваме дали хостингът е достъпен…")}</p>}
    </form>}
    {error && <p className="error" role="alert">{t(error)}{(!data || state === 'provisioning') && <> <button
      className="button" onClick={() => { setError(''); setRefresh((value) => value + 1); }}>{t("Обнови")}</button></>}</p>}
  </section>;
}
