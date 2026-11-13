import { useEffect, useState } from 'react';
import { authApi, type Account } from './authApi';

export function useSession(enabled: boolean) {
  const [account, setAccount] = useState<Account | null>(null);
  const [loading, setLoading] = useState(enabled);
  const [error, setError] = useState('');

  useEffect(() => {
    if (!enabled) return;
    let active = true;
    authApi.session()
      .then((user) => { if (active) setAccount(user); })
      .catch((reason: unknown) => {
        if (active) setError(reason instanceof Error ? reason.message : 'Сесията не можа да се зареди.');
      })
      .finally(() => { if (active) setLoading(false); });
    return () => { active = false; };
  }, [enabled]);

  return { account, loading, error };
}
