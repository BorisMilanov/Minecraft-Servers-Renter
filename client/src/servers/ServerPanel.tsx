import { useLanguage } from '../language';
import { ServerAdmin } from './ServerAdmin';
import { useEffect, useState, type FormEvent } from 'react';
import { BlockArt, PixelIcon } from '../components/Art';
import { euros, lookFor, planCatalog, type Plan } from '../plans';
import { kindFor, kindIds, serverKinds, type ServerKind } from '../serverKinds';

type Dashboard = {
  games: { id: string; slug: string; state?: string; kind?: string }[];
  enabled: boolean;
  version: string;
  billingReady: boolean;
  plans: Record<string, Plan>;
  /** Free places left per plan. */
  available?: Record<string, number>;
  checkoutUrl?: string;
  game: { id: string; slug: string; address: string; state: 'provisioning' | 'started' | 'failed' | 'checkout' | 'suspended' | 'deleting'; canManageWhitelist: boolean; plan: string; planInfo?: Plan; kind?: string; hasSubscription: boolean; paymentProvider: string } | null;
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

/** "LATEST" means servers follow the newest Minecraft release (server/src/paper.js). */
export function versionLabel(version: string, t: (text: string) => string) {
  return version === 'LATEST' ? t('най-нова версия') : version;
}

export const stateLabels: Record<string, string> = {
  provisioning: 'Настройва се', started: 'Работи', failed: 'Грешка',
  checkout: 'Чака плащане', suspended: 'Спрян', deleting: 'Изтрива се',
};

export function ServerPanel({ creating = false }: { creating?: boolean }) {
  const { t } = useLanguage();
  const [data, setData] = useState<Dashboard>();
  const [pending, setPending] = useState(false);
  const [error, setError] = useState('');
  const [connectionError, setConnectionError] = useState('');
  const [refresh, setRefresh] = useState(0);
  const [gameId] = useState(() => creating ? 'new' : new URLSearchParams(window.location.search).get('gameId') || '');
  const [plan, setPlan] = useState(() => {
    const requested = new URLSearchParams(window.location.search).get('plan') || '';
    return ['free', 'paper3', 'paper6'].includes(requested) ? requested : 'paper3';
  });
  const [kind, setKind] = useState<ServerKind>(() => {
    const requested = new URLSearchParams(window.location.search).get('kind');
    return kindIds.includes(requested as ServerKind) ? requested as ServerKind : 'survival';
  });
  const [deleting, setDeleting] = useState(false);
  const [confirmName, setConfirmName] = useState('');
  const [copied, setCopied] = useState(false);
  const state = data?.game?.state;
  const plans: Record<string, Plan> = data?.plans ?? planCatalog;
  const selectedPlan = plans[plan];
  const monthlyPrice = selectedPlan?.cents ? `${euros(selectedPlan.cents)} / ${t("месец")}` : '';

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
    void submit('', { slug: form.get('slug'), acceptEula: form.get('eula') === 'on', plan, kind });
  }

  async function copyAddress(address: string) {
    try {
      await navigator.clipboard.writeText(address);
      setCopied(true);
      window.setTimeout(() => setCopied(false), 2000);
    } catch { /* The address stays selectable when the clipboard is blocked. */ }
  }

  const problem = (error || connectionError) && <div className="notice notice-error" role="alert">
    <span>{t(error || connectionError)}</span>
    {(!data || state === 'provisioning') && <button className="button button-small button-secondary" type="button"
      onClick={() => { setError(''); setRefresh((value) => value + 1); }}>{t("Обнови")}</button>}
  </div>;

  if (creating) {
    const look = lookFor(plan);
    const left = (id: string) => data?.available?.[id];
    const soldOut = left(plan) === 0;
    const paid = (selectedPlan?.cents ?? 0) > 0;
    const blocked = pending || !!connectionError || !data?.enabled || soldOut || (paid && !data.billingReady);
    return <div className="page create-page">
      <header className="page-heading">
        <div>
          <p className="eyebrow">{t("Нов сървър")}</p>
          <h1>{t("Създай Paper сървър")}</h1>
          <p>{t("Избери план, дай име на света и приеми EULA.")}</p>
        </div>
      </header>
      <div className="create-layout">
        <form id="create-server" className="create-form" onSubmit={create}>
          <fieldset className="panel" disabled={!data || pending}>
            <legend className="panel-title">{t("Хостинг план")}</legend>
            <div className="plan-options">
              {Object.entries(plans).map(([id, item]) => {
                const option = lookFor(id);
                const places = left(id);
                const full = places === 0;
                return <label className={`plan-option plan-${option.block}${full ? ' plan-option-full' : ''}`} key={id}>
                  <input type="radio" name="plan" value={id} checked={plan === id} disabled={full && plan !== id} onChange={() => setPlan(id)} />
                  <BlockArt kind={option.block} className="plan-option-block" />
                  <span className="plan-option-text">
                    <strong>{t(option.name)}</strong>
                    <span>{item.ram} GB RAM · {item.players} {t("играчи")}</span>
                    <span className="plan-option-price">{item.cents === 0 ? t("Безплатно") : `${euros(item.cents)} / ${t("месец")}`}</span>
                    {places !== undefined && <span className="plan-option-places">
                      {full ? t("Няма свободни места") : `${t("Свободни места")}: ${places} / ${item.slots}`}
                    </span>}
                  </span>
                  <span className="plan-option-check" aria-hidden="true"><PixelIcon name="check" /></span>
                  {plan === id && <span className="visually-hidden">{t("Избран")}</span>}
                </label>;
              })}
            </div>
          </fieldset>
          <fieldset className="panel" disabled={!data || pending}>
            <legend className="panel-title">{t("Тип сървър")}</legend>
            <div className="plan-options">
              {kindIds.map((id) => {
                const item = serverKinds[id];
                return <label className="plan-option" key={id}>
                  <input type="radio" name="kind" value={id} checked={kind === id} onChange={() => setKind(id)} />
                  {id === 'lifesteal' ? <PixelIcon name="heart" className="plan-option-block kind-icon" />
                    : <BlockArt kind="grass" className="plan-option-block" />}
                  <span className="plan-option-text">
                    <strong>{t(item.name)}</strong>
                    <span>{t(item.description)}</span>
                    {item.plugins.length > 0 && <span className="kind-plugins">{t("Плъгини")}: {item.plugins.join(', ')}</span>}
                  </span>
                  <span className="plan-option-check" aria-hidden="true"><PixelIcon name="check" /></span>
                  {kind === id && <span className="visually-hidden">{t("Избран")}</span>}
                </label>;
              })}
            </div>
          </fieldset>
          <div className="panel">
            <label className="panel-title" htmlFor="game-slug">{t("Име на сървъра")}</label>
            <input id="game-slug" name="slug" placeholder="game" required minLength={3} maxLength={24}
              autoComplete="off" spellCheck={false} aria-describedby="slug-hint" disabled={pending} />
            <p id="slug-hint" className="hint">{t("Въведи име от 3 до 24 латински букви, цифри или тирета. Започни и завърши с буква или цифра.")}</p>
            <label className="eula">
              <input type="checkbox" name="eula" required disabled={pending} />
              <span>{t("Приемам")}{' '}<a href="https://www.minecraft.net/eula" target="_blank" rel="noreferrer">Minecraft EULA</a>.</span>
            </label>
          </div>
        </form>
        <aside className="panel summary" aria-labelledby="summary-title">
          <h2 id="summary-title" className="panel-title">{t("Избран план")}</h2>
          <div className="summary-plan">
            <BlockArt kind={look.block} className="summary-block" />
            <div>
              <strong>{t(look.name)}</strong>
              <span>PaperMC{data ? ` ${versionLabel(data.version, t)}` : ''} · Java 25</span>
            </div>
          </div>
          <dl className="summary-specs">
            <div><dt>{t("Тип")}</dt><dd>{t(kindFor(kind).name)}</dd></div>
            <div><dt>{t("Памет")}</dt><dd>{selectedPlan?.ram} GB RAM</dd></div>
            <div><dt>{t("Играчи")}</dt><dd>{selectedPlan?.players}</dd></div>
          </dl>
          <div className="summary-total">
            <span>{t("Общо на месец")}</span>
            <strong>{selectedPlan?.cents ? euros(selectedPlan.cents) : t("Безплатно")}</strong>
          </div>
          <p className="hint">{paid ? t("Ще бъдеш пренасочен към Stripe за плащане.") : t("Не е нужно плащане.")}</p>
          <button className="button button-large summary-submit" form="create-server" disabled={blocked}>
            {pending ? t("Изпращане…") : !data ? t("Проверяваме дали хостингът е достъпен…") : paid ? `${t("Продължи към Stripe")} · ${monthlyPrice}` : t("Създай сървър")}
          </button>
          {soldOut && <p className="notice" role="status">{t("Няма свободни места за този план. Избери друг план.")}</p>}
          {data && paid && !data.billingReady && <p className="notice" role="status">{t("Stripe плащанията още не са конфигурирани от администратора.")}</p>}
          {data && !data.enabled && <p className="notice" role="status">{t("Създаването ще е достъпно, когато администраторът активира хостинга на Debian.")}</p>}
          {!data && !error && <p className="hint" role="status">{t("Проверяваме дали хостингът е достъпен…")}</p>}
          {problem}
        </aside>
      </div>
    </div>;
  }

  const game = data?.game;
  if (!game) return <div className="page">
    <a className="back-link" href="/account">{t("← Моите сървъри")}</a>
    <div className="state-card">
      <div><h2 role="status">{t(data ? "Все още нямаш сървъри." : "Проверяваме дали хостингът е достъпен…")}</h2>
        {data && <a className="button" href="/servers/new">{t("Създай първия си сървър")}</a>}</div>
    </div>
    {problem}
  </div>;

  // planInfo also covers the retired free plan, which is no longer in data.plans.
  const gamePlan = data.plans[game.plan] ?? game.planInfo;
  const look = lookFor(game.plan);
  const canDelete = !['checkout', 'provisioning'].includes(game.state);
  const isStripeCheckout = state === 'checkout' && game.paymentProvider === 'stripe';
  return <div className="page manage-page">
    <a className="back-link" href="/account">{t("← Моите сървъри")}</a>
    <header className="panel manage-header" aria-labelledby="server-title">
      <BlockArt kind={look.block} className="manage-block" />
      <div className="manage-identity">
        <span className={`status status-${game.state}`}>{t(stateLabels[game.state])}</span>
        <h1 id="server-title">{game.slug}</h1>
        <p>{t(kindFor(game.kind).name)} · PaperMC {versionLabel(data.version, t)} · Java 25{gamePlan && ` · ${gamePlan.ram} GB RAM · ${gamePlan.players} ${t("играчи")}`}</p>
      </div>
      <div className="connection">
        <span className="connection-label">{t("Адрес за игра")}</span>
        {state === 'started' ? <>
          <div className="connection-row">
            <code className="address">{game.address}</code>
            <button className="button button-small" type="button" onClick={() => void copyAddress(game.address)}>
              {copied ? t("Копирано") : t("Копирай")}
            </button>
          </div>
          <p className="hint">{t("Въведи адреса в Minecraft Java → Multiplayer → Direct Connection.")}</p>
        </> : <p className="hint">{t("Адресът ще се появи, когато сървърът работи.")}</p>}
      </div>
    </header>
    <p className="notice" role="status">{{
      provisioning: t("Сървърът се настройва…"),
      started: t("Контейнерът е стартиран. Първото зареждане на света може да отнеме няколко минути."),
      failed: t("Настройката прекъсна."),
      checkout: t("Завърши плащането със Stripe. Потвърждението може да отнеме до минута."),
      suspended: t("Сървърът е спрян. Провери абонамента си."),
      deleting: t("Изтриването е започнало. Опитай отново, за да завърши."),
    }[game.state]}</p>
    {problem}
    <div className="manage-grid">
      <section className="panel manage-whitelist" aria-labelledby="whitelist-title">
        <h2 id="whitelist-title" className="panel-title">Whitelist</h2>
        {state !== 'started' ? <p className="hint">{t("Whitelist е достъпен, когато сървърът работи.")}</p>
          : game.canManageWhitelist ? <ServerAdmin key={game.id} gameId={game.id} />
          : <p className="hint">{t("Управлението на whitelist е недостъпно.")}</p>}
      </section>
      <div className="manage-side">
        <section className="panel" aria-labelledby="billing-title">
          <h2 id="billing-title" className="panel-title">{t("Плащане")}</h2>
          <dl className="summary-specs">
            <div><dt>{t("План")}</dt><dd>{t(look.name)}</dd></div>
            <div><dt>{t("Общо на месец")}</dt><dd>{gamePlan?.cents ? euros(gamePlan.cents) : t("Безплатно")}</dd></div>
          </dl>
          {!gamePlan?.cents && !game.hasSubscription && <p className="hint">{t("Безплатен план, без плащане.")}</p>}
          {game.hasSubscription && <p className="hint">{t("Абонаментът се управлява в Stripe.")}</p>}
          <div className="button-row">
            {isStripeCheckout && <button className="button" type="button" disabled={pending}
              onClick={() => void submit('/checkout', {})}>{t("Плати със Stripe")}</button>}
            {game.hasSubscription && <button className="button button-secondary" type="button" disabled={pending}
              onClick={() => void submit('/billing', {})}>{t("Управление на абонамента")}</button>}
            {isStripeCheckout && <button className="button button-danger-quiet" type="button" disabled={pending}
              onClick={() => void submit('/cancel-checkout', {})}>{t("Откажи поръчката")}</button>}
          </div>
        </section>
        <section className="panel" aria-labelledby="actions-title">
          <h2 id="actions-title" className="panel-title">{t("Действия")}</h2>
          <div className="button-row">
            {state === 'failed' && <button className="button" type="button" disabled={pending || !data.enabled}
              onClick={() => void submit('/retry', {})}>{t("Опитай отново")}</button>}
            <button className="button button-secondary" type="button" onClick={() => setRefresh((value) => value + 1)}>{t("Обнови")}</button>
          </div>
          {kindFor(game.kind).plugins.length > 0 && <p className="hint">
            {t("Плъгини")}: {kindFor(game.kind).plugins.join(', ')}. {t("Инсталират се автоматично при всяко стартиране, когато има версия за този Minecraft.")}
          </p>}
          {state === 'started' && <p className="hint">{t("Добавянето на плъгини става през файловия панел на хостинга.")}{' '}
            <a href="https://docs.papermc.io/paper/adding-plugins/" target="_blank" rel="noreferrer">{t("Как се добавят плъгини")}</a>
          </p>}
        </section>
        {canDelete && <section className="panel danger-zone" aria-labelledby="danger-title">
          <h2 id="danger-title" className="panel-title">{t("Опасна зона")}</h2>
          <p className="hint">{t("Изтриването е необратимо. Светът се изтрива, а абонаментът се прекратява.")}</p>
          {!deleting ? <button className="button button-danger" type="button" disabled={pending}
            onClick={() => setDeleting(true)}>{t("Изтрий сървъра")}</button>
            : <form className="delete-confirm" onSubmit={(event) => {
              event.preventDefault();
              if (confirmName === game.slug) void submit('/delete', { confirm: confirmName });
            }}>
              <label htmlFor="delete-confirm">{t("Напиши името на сървъра за потвърждение")}: <code>{game.slug}</code></label>
              <input id="delete-confirm" value={confirmName} onChange={(event) => setConfirmName(event.target.value)}
                autoComplete="off" spellCheck={false} autoFocus />
              <div className="button-row">
                <button className="button button-danger" disabled={pending || confirmName !== game.slug}>{t("Изтрий завинаги")}</button>
                <button className="button button-secondary" type="button" onClick={() => { setDeleting(false); setConfirmName(''); }}>{t("Отказ")}</button>
              </div>
            </form>}
        </section>}
      </div>
    </div>
  </div>;
}
