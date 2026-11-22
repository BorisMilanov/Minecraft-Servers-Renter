import { useEffect, useState, type FormEvent } from 'react';
import { useLanguage } from '../language';
import { PlayerHead } from '../components/Art';

async function loadPlayers(gameId: string, signal?: AbortSignal): Promise<string[]> {
  const response = await fetch(`/api/servers/whitelist?gameId=${encodeURIComponent(gameId)}`, { signal });
  if (!response.ok) throw new Error('Whitelist не можа да се зареди.');
  return (await response.json()).players;
}

export function ServerAdmin({ gameId }: { gameId: string }) {
  const { t } = useLanguage();
  const [pending, setPending] = useState(false);
  const [message, setMessage] = useState('');
  const [players, setPlayers] = useState<string[]>();
  const [listError, setListError] = useState(false);

  useEffect(() => {
    const controller = new AbortController();
    void loadPlayers(gameId, controller.signal).then(setPlayers).catch(() => {
      if (!controller.signal.aborted) setListError(true);
    });
    return () => controller.abort();
  }, [gameId]);

  async function send(action: string, player?: FormDataEntryValue | null) {
    setPending(true);
    setMessage('');
    try {
      const response = await fetch(`/api/servers/whitelist?gameId=${encodeURIComponent(gameId)}`, {
        method: 'POST',
        headers: { 'Content-Type': 'application/json', 'X-MinecraftRenter-Request': '1' },
        body: JSON.stringify({ action, player }),
      });
      if (!response.ok) {
        const data = await response.json().catch(() => null);
        setMessage(data?.error ?? 'Командата за whitelist не можа да се изпрати.');
      } else {
        setMessage(action === 'add' ? 'Добавен в whitelist.' : 'Командата е изпратена до сървъра.');
        if (action === 'add' || action === 'remove') {
          try {
            setPlayers(await loadPlayers(gameId));
            setListError(false);
          } catch {
            setListError(true);
          }
        }
      }
    } catch {
      setMessage('Командата за whitelist не можа да се изпрати.');
    } finally {
      setPending(false);
    }
  }

  function edit(event: FormEvent<HTMLFormElement>) {
    event.preventDefault();
    const button = (event.nativeEvent as SubmitEvent).submitter as HTMLButtonElement | null;
    if (button) void send(button.value, new FormData(event.currentTarget).get('player'));
  }

  return <div className="whitelist">
    <form onSubmit={edit} className="whitelist-form">
      <label htmlFor="whitelist-player">{t('Minecraft име на играча')}</label>
      <div className="input-row">
        <input id="whitelist-player" name="player" required pattern="[A-Za-z0-9_]{3,16}" maxLength={16}
          autoComplete="off" spellCheck={false} aria-describedby="whitelist-hint" />
        <button className="button" value="add" disabled={pending}>{t('Добави в whitelist')}</button>
      </div>
      <p id="whitelist-hint" className="hint">{t('Само Java имена: 3–16 латински букви, цифри или _.')}</p>
    </form>
    <div className="button-row" role="group" aria-label="Whitelist">
      <button className="button button-secondary" type="button" disabled={pending} onClick={() => void send('on')}>{t('Включи whitelist')}</button>
      <button className="button button-secondary" type="button" disabled={pending} onClick={() => void send('off')}>{t('Изключи whitelist')}</button>
    </div>
    <p className="hint whitelist-message" role="status">{t(message)}</p>
    <h3 className="subheading">{t('Играчи в whitelist')}{players && players.length > 0 && <span className="count">{players.length}</span>}</h3>
    {listError ? <p className="notice notice-error" role="alert">{t('Whitelist не можа да се зареди.')}</p> :
      players === undefined ? <p className="hint">{t('Зареждане…')}</p> :
      players.length === 0 ? <p className="hint">{t('Няма играчи в whitelist.')}</p> :
      <ul className="whitelist-players">
        {players.map((player) => <li key={player}>
          <PlayerHead name={player} />
          <span className="player-name">{player}</span>
          <button type="button" className="button button-small button-danger-quiet" disabled={pending}
            aria-label={`${t('Премахни от whitelist')} ${player}`}
            onClick={() => void send('remove', player)}><span aria-hidden="true">×</span></button>
        </li>)}
      </ul>}
  </div>;
}
