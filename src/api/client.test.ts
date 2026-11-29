import { session } from '@/auth/session';
import { ApiError, api, setClientHooks } from './client';

jest.mock('@/config', () => ({ API_BASE: 'https://portal.growtize.com/api/v2', DEMO: false }));
jest.mock('@/auth/session', () => {
  let token: string | null = null;
  return {
    session: {
      access: () => token,
      setAccess: (t: string | null) => {
        token = t;
      },
    },
  };
});

const json = (status: number, body: unknown) => ({
  ok: status >= 200 && status < 300,
  status,
  json: async () => body,
  clone() {
    return json(status, body);
  },
});

describe('the API client', () => {
  const fetchMock = jest.fn();
  const hooks = { refresh: jest.fn(), stepUp: jest.fn(), sessionEnded: jest.fn() };
  beforeEach(() => {
    fetchMock.mockReset();
    Object.values(hooks).forEach((h) => h.mockReset());
    globalThis.fetch = fetchMock as unknown as typeof fetch;
    setClientHooks(hooks);
    session.setAccess('access-1');
  });

  it('sends the bearer token and the query, and no cookie or CSRF header', async () => {
    fetchMock.mockResolvedValueOnce(json(200, { ok: 1 }));
    await expect(api.get('/owner/today', { query: { store: 2, empty: undefined } })).resolves.toEqual({ ok: 1 });
    const [url, init] = fetchMock.mock.calls[0];
    expect(url).toBe('https://portal.growtize.com/api/v2/owner/today?store=2');
    expect(init.headers.Authorization).toBe('Bearer access-1');
    expect(init.headers['x-csrf-token']).toBeUndefined();
    expect(init.credentials).toBeUndefined();
  });

  it('refreshes once on 401 TOKEN_EXPIRED and retries', async () => {
    fetchMock.mockResolvedValueOnce(json(401, { code: 'TOKEN_EXPIRED' })).mockResolvedValueOnce(json(200, { ok: 2 }));
    hooks.refresh.mockImplementation(async () => {
      session.setAccess('access-2');
      return true;
    });
    await expect(api.get('/approvals')).resolves.toEqual({ ok: 2 });
    expect(hooks.refresh).toHaveBeenCalledTimes(1);
    expect(fetchMock.mock.calls[1][1].headers.Authorization).toBe('Bearer access-2');
  });

  it('shares one refresh between parallel calls', async () => {
    session.setAccess(null);
    let release: (v: boolean) => void = () => undefined;
    hooks.refresh.mockImplementation(
      () =>
        new Promise<boolean>((r) => {
          release = (v) => {
            session.setAccess('access-3');
            r(v);
          };
        }),
    );
    fetchMock.mockResolvedValue(json(200, {}));
    const a = api.get('/a');
    const b = api.get('/b');
    release(true);
    await Promise.all([a, b]);
    expect(hooks.refresh).toHaveBeenCalledTimes(1);
  });

  it('ends the session when the refresh fails', async () => {
    fetchMock.mockResolvedValue(json(401, { code: 'TOKEN_EXPIRED', title: 'Sign in' }));
    hooks.refresh.mockResolvedValue(false);
    await expect(api.get('/approvals')).rejects.toBeInstanceOf(ApiError);
    expect(hooks.sessionEnded).toHaveBeenCalledWith('expired');
  });

  it.each(['SIGN_IN_REQUIRED', 'BEARER_NOT_ALLOWED'])('sends the person to sign-in on %s without refreshing', async (code) => {
    fetchMock.mockResolvedValue(json(401, { code, title: 'Sign in' }));
    await expect(api.get('/approvals')).rejects.toMatchObject({ code });
    expect(hooks.refresh).not.toHaveBeenCalled();
    expect(hooks.sessionEnded).toHaveBeenCalledWith('expired');
  });

  it('keeps the session when a 401 is an answer (wrong current password)', async () => {
    fetchMock.mockResolvedValueOnce(json(401, { code: 'INVALID_CREDENTIALS', title: 'Wrong password' }));
    await expect(api.post('/auth/change-password', { current: 'x', next: 'y' }, { unauthorizedIsAnswer: true })).rejects.toMatchObject({ code: 'INVALID_CREDENTIALS' });
    expect(hooks.sessionEnded).not.toHaveBeenCalled();
  });

  it('asks for the fingerprint on FINGERPRINT_NEEDED and retries once', async () => {
    fetchMock.mockResolvedValueOnce(json(403, { code: 'FINGERPRINT_NEEDED' })).mockResolvedValueOnce(json(200, { done: true }));
    hooks.stepUp.mockResolvedValue(undefined);
    await expect(api.post('/approvals/7/approve', { version: 3 })).resolves.toEqual({ done: true });
    expect(hooks.stepUp).toHaveBeenCalledTimes(1);
    expect(fetchMock).toHaveBeenCalledTimes(2);
    expect(JSON.parse(fetchMock.mock.calls[1][1].body)).toEqual({ version: 3 });
  });

  it('does not retry when the fingerprint is cancelled', async () => {
    fetchMock.mockResolvedValueOnce(json(403, { code: 'FINGERPRINT_NEEDED' }));
    hooks.stepUp.mockRejectedValue(new ApiError(403, 'FINGERPRINT_CANCELLED', 'Cancelled.'));
    await expect(api.post('/approvals/7/approve', { version: 3 })).rejects.toMatchObject({ code: 'FINGERPRINT_CANCELLED' });
    expect(fetchMock).toHaveBeenCalledTimes(1);
  });

  it('turns problem+json into an ApiError with code and detail', async () => {
    fetchMock.mockResolvedValueOnce(json(409, { code: 'VERSION_CONFLICT', title: 'Conflict', detail: 'It changed.' }));
    await expect(api.post('/approvals/7/approve', { version: 1 })).rejects.toMatchObject({ status: 409, code: 'VERSION_CONFLICT', message: 'It changed.' });
  });

  it('says NETWORK when there is no connection', async () => {
    fetchMock.mockRejectedValueOnce(new TypeError('Network request failed'));
    await expect(api.get('/owner/today')).rejects.toMatchObject({ code: 'NETWORK' });
  });

  it('does not send a token on sign-in', async () => {
    fetchMock.mockResolvedValueOnce(json(200, {}));
    await api.post('/auth/device/sign-in', { username: 'u', password: 'p' }, { auth: false });
    expect(fetchMock.mock.calls[0][1].headers.Authorization).toBeUndefined();
  });
});
