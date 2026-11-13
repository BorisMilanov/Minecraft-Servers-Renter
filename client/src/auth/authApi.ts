export type Account = { email: string };
export type Credentials = { email: string; password: string };

async function request(path: string, body?: object) {
  let response: Response;
  try {
    response = await fetch(`/api${path}`, body === undefined ? undefined : {
      method: 'POST',
      headers: { 'Content-Type': 'application/json', 'X-FunMov-Request': '1' },
      body: JSON.stringify(body),
    });
  } catch {
    throw new Error('Няма връзка със сървъра за акаунти.');
  }
  return response;
}

async function readAccount(response: Response): Promise<Account> {
  const data = await response.json().catch(() => null);
  if (!response.ok || typeof data?.email !== 'string') {
    throw new Error(typeof data?.error === 'string' ? data.error : 'Сървърът за акаунти в момента е недостъпен.');
  }
  return { email: data.email };
}

export const authApi = {
  login: async (credentials: Credentials) => readAccount(await request('/auth/login', credentials)),
  register: async (credentials: Credentials) => readAccount(await request('/auth/register', credentials)),
  async session(): Promise<Account | null> {
    const response = await request('/me');
    return response.status === 401 ? null : readAccount(response);
  },
  async logout() {
    const response = await request('/auth/logout', {});
    if (!response.ok) throw new Error('Изходът не беше успешен. Опитай отново.');
  },
};
