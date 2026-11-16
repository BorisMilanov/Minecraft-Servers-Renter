import { useLanguage } from '../language';
import { ServerAdmin } from './ServerAdmin';
import { useEffect, useState, type FormEvent } from 'react';

type Dashboard = {
  games: { id: string; slug: string }[];
  enabled: boolean;
  version: string;
  billingReady: boolean;
  plans: Record<string, { ram: number; players: number; cents: number }>;
  checkoutUrl?: string;
  game: { id: string; slug: string; address: string; state: 'provisioning' | 'started' | 'failed' | 'checkout' | 'suspended' | 'deleting'; canManageWhitelist: boolean; plan: string; hasSubscription: boolean; paymentProvider: string } | null;
};

export async function servers(path = '', body?: object, gameId = ''): Promise<Dashboard> {
  const response = await fetch(`/api/servers${path}?gameId=${encodeURIComponent(gameId)}`, body && {
    method: 'POST',
    headers: { 'Content-Type': 'application/json', 'X-FunMov-Request': '1' },
    body: JSON.stringify(body),
  });
  const data = await response.json().catch(() => null);
  if (response.status === 401) window.location.replace(`/login?next=${encodeURIComponent(window.location.pathname + window.location.search)}`);
  if (!response.ok || !data) throw new Error(data?.error || 'Minecraft хостингът е недостъпен.');
  return data;
}

export function ServerPanel({ creating = false }: { creating?: boolean }) {
  const { t } = useLanguage();
  const [data, setData] = useState<Dashboard>();
  const [pending, setPending] = useState(false);
  const [error, setError] = useState('');
  const [connectionError, setConnectionError] = useState('');
  const [refresh, setRefresh] = useState(0);
  const [gameId, setGameId] = useState(() => creating ? 'new' : new URLSearchParams(window.location.search).get('gameId') || '');
  const [plan, setPlan] = useState(() => {
    const requested = new URLSearchParams(window.location.search).get('plan') || 'free';
    return ['free', 'paper2', 'paper4', 'paper8'].includes(requested) ? requested : 'free';
  });
  const state = data?.game?.state;
  const selectedPlan = data?.plans[plan];
  const monthlyPrice = selectedPlan?.cents ? `€${(selectedPlan.cents / 100).toFixed(2)} / ${t("месец")}` : '';

  useEffect(() => {
    let active = true;
    let timer: number | undefined;
    async function poll() {
      try {
        const result = await servers('', undefined, gameId);
        if (!active) return;
        setData(result);
        setConnectionError('');
        timer = window.setTimeout(poll, 5000);
      } catch (reason) {
        if (active) {
          setConnectionError(reason instanceof Error ? reason.message : 'Връзката прекъсна.');
          timer = window.setTimeout(poll, 5000);
        }
      }
    }
    void poll();
    return () => { active = false; window.clearTimeout(timer); };
  }, [state, refresh, gameId]);

  async function submit(path: string, body: object) {
    setPending(true);
    setError('');
    try {
      const result = await servers(path, body, gameId);
      if (result.checkoutUrl) window.location.assign(result.checkoutUrl);
      else {
        setData(result);
        if (path === '' && result.game) window.location.assign(`/account?gameId=${encodeURIComponent(result.game.id)}`);
        else if (path === '/delete' || path === '/cancel-checkout') window.location.assign('/account');
      }
    }
    catch (reason) { setError(reason instanceof Error ? reason.message : 'Връзката прекъсна.'); }
    finally { setPending(false); }
  }

  function create(event: FormEvent<HTMLFormElement>) {
    event.preventDefault();
    const form = new FormData(event.currentTarget);
    void submit('', { slug: form.get('slug'), acceptEula: form.get('eula') === 'on', plan });
  }

  return <section className="card server-panel" aria-labelledby="server-title">
    {creating ? <a href="/account">← {t("Моите сървъри")}</a> : <>
    <a href="/account">← {t("Моите сървъри")}</a>
    <a className="button" href="/servers/new">{t("Добави сървър")}</a>
    {!!data?.games.length && <><label htmlFor="server-selection">{t("Моите сървъри")}</label>
    <select id="server-selection" disabled={pending} value={gameId || data?.game?.id || 'new'}
      onChange={(event) => { setGameId(event.target.value); setData(undefined); setError(''); }}>
      {data?.games.map((game) => <option key={game.id} value={game.id}>{game.slug}</option>)}
    </select></>}
    </>}
    <h2 id="server-title">{creating ? t("Създай Paper сървър") : t("Моите сървъри")}</h2>
    {data && (creating || data.game) && <p>PaperMC {data.version} · Java 25 · {data.plans[data.game?.plan || plan]?.ram} GB RAM · {data.plans[data.game?.plan || plan]?.players} {t("играчи")}</p>}
    {state === 'started' && <p>{t("Добавянето на плъгини става през файловия панел на хостинга.")}{' '}
      <a href="https://docs.papermc.io/paper/adding-plugins/" target="_blank" rel="noreferrer">{t("Как се добавят плъгини")}</a>
    </p>}
    {data?.game ? <>
      {state === 'started' && <>
        <p>{t("Адрес за игра")}{' '}<strong>{data.game.address}</strong></p>
        <p>{t("Въведи адреса в Minecraft Java → Multiplayer → Direct Connection.")}</p>
        {data.game.canManageWhitelist && <ServerAdmin key={data.game.id} gameId={data.game.id} />}
      </>}
      <p role="status">{{
        provisioning: t("Сървърът се настройва…"),
        started: t("Контейнерът е стартиран. Първото зареждане на света може да отнеме няколко минути."),
        failed: t("Настройката прекъсна."),
        checkout: t("Завърши плащането със Stripe. Потвърждението може да отнеме до минута."),
        suspended: t("Сървърът е спрян. Провери абонамента си."),
        deleting: t("Изтриването е започнало. Опитай отново, за да завърши."),
      }[data.game.state]}</p>
      {!['checkout', 'provisioning'].includes(data.game.state) && <button className="button" disabled={pending}
        onClick={() => {
          const confirm = window.prompt(t("Въведи името на сървъра. Светът ще бъде изтрит, а абонаментът прекратен."));
          if (confirm === data.game?.slug) void submit('/delete', { confirm });
        }}>{t("Изтрий сървъра")}</button>}
      {state === 'checkout' && data.game.paymentProvider === 'stripe' && <button className="button" disabled={pending}
        onClick={() => void submit('/checkout', {})}>{t("Плати със Stripe")}</button>}
      {state === 'checkout' && data.game.paymentProvider === 'stripe' && <button className="button" disabled={pending}
        onClick={() => void submit('/cancel-checkout', {})}>{t("Откажи поръчката")}</button>}
      {data.game.hasSubscription && <button className="button" disabled={pending}
        onClick={() => void submit('/billing', {})}>{t("Управление на абонамента")}</button>}
      {state === 'failed' && <button className="button" disabled={pending || !data.enabled}
        onClick={() => void submit('/retry', {})}>{t("Опитай отново")}</button>}
    </> : creating ? <form onSubmit={create}>
      <label htmlFor="hosting-plan">{t("Хостинг план")}</label>
      <select id="hosting-plan" disabled={!data || pending} value={data ? plan : ''} onChange={(event) => setPlan(event.target.value)}>
        {!data && <option value="">{t("Проверяваме дали хостингът е достъпен…")}</option>}
        {Object.entries(data?.plans || {}).map(([id, item]) => <option key={id} value={id}>
          {item.ram} GB · {item.players} {t("играчи")} · {item.cents === 0 ? t("Безплатно") : `€${(item.cents / 100).toFixed(2)} / ${t("месец")}`}
        </option>)}
      </select>
      <label htmlFor="game-slug">{t("Име на сървъра")}</label>
      <input id="game-slug" name="slug" placeholder="game" required minLength={3} maxLength={24} />
      <label className="eula"><input type="checkbox" name="eula" required />
        <span>{t("Приемам")}{' '}<a href="https://www.minecraft.net/eula" target="_blank" rel="noreferrer">Minecraft EULA</a>.</span>
      </label>
      <button className="button" disabled={pending || !!connectionError || !data?.enabled || (plan !== 'free' && !data.billingReady)}>{pending ? t("Изпращане…") : !data ? t("Проверяваме дали хостингът е достъпен…") : plan === 'free' ? t("Създай сървър") : `${t("Продължи към Stripe")} · ${monthlyPrice}`}</button>
      {data && plan !== 'free' && !data.billingReady && <p role="status">{t("Stripe плащанията още не са конфигурирани от администратора.")}</p>}
      {data && !data.enabled && <p role="status">{t("Създаването ще е достъпно, когато администраторът активира хостинга на Debian.")}</p>}
      {!data && !error && <p role="status">{t("Проверяваме дали хостингът е достъпен…")}</p>}
    </form> : <p role="status">{t(data ? "Все още нямаш сървъри." : "Проверяваме дали хостингът е достъпен…")}</p>}
    {(error || connectionError) && <p className="error" role="alert">{t(error || connectionError)}{(!data || state === 'provisioning') && <> <button
      className="button" onClick={() => { setError(''); setRefresh((value) => value + 1); }}>{t("Обнови")}</button></>}</p>}
  </section>;
}

