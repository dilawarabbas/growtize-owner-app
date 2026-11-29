import * as authApi from '@/api/auth';
import { ApiError } from '@/api/client';
import { forgetPushToken, registerPushForNewSession } from '@/lib/push';
import { changePasswordHere, refreshTokens, signInHere } from './AuthProvider';
import { session } from './session';

jest.mock('@/config', () => ({ API_BASE: 'https://portal.growtize.com/api/v2', DEMO: false, LOCK_AFTER_MS: 300_000, APP_VERSION: '1.0.0' }));
jest.mock('expo-constants', () => ({ deviceName: 'Test phone' }));
jest.mock('./biometrics', () => ({ stepUp: jest.fn(), enrol: jest.fn(), unlock: jest.fn() }));
jest.mock('@/lib/push', () => ({ forgetPushToken: jest.fn(async () => undefined), registerPushForNewSession: jest.fn(async () => undefined) }));
jest.mock('@/api/auth', () => ({ refresh: jest.fn(), changePassword: jest.fn(), signIn: jest.fn(), me: jest.fn(), signOut: jest.fn() }));
jest.mock('./session', () => {
  let access: string | null = null;
  let refresh: string | null = null;
  return {
    session: {
      access: () => access,
      setAccess: jest.fn((t: string | null) => {
        access = t;
      }),
      refreshToken: jest.fn(async () => refresh),
      setRefreshToken: jest.fn(async (t: string | null) => {
        refresh = t;
      }),
    },
  };
});

const api = authApi as jest.Mocked<typeof authApi>;
const tokens = (n: number) => ({ accessToken: `access-token-${n}-000000000000`, accessExpiresAt: new Date(Date.now() + 900_000).toISOString(), refreshToken: `refresh-token-${n}-000000000000` });

describe('the auth layer’s tokens', () => {
  beforeEach(async () => {
    session.setAccess(null);
    await session.setRefreshToken('refresh-token-0-000000000000');
    jest.clearAllMocks();
  });

  it('a refresh stores the rotated pair', async () => {
    api.refresh.mockResolvedValueOnce(tokens(1));
    await expect(refreshTokens()).resolves.toBe(true);
    expect(api.refresh).toHaveBeenCalledWith('refresh-token-0-000000000000');
    expect(session.access()).toBe('access-token-1-000000000000');
    await expect(session.refreshToken()).resolves.toBe('refresh-token-1-000000000000');
  });

  it('a refused refresh says sign in again', async () => {
    api.refresh.mockRejectedValueOnce(new ApiError(401, 'SIGN_IN_REQUIRED', 'Sign in again.'));
    await expect(refreshTokens()).resolves.toBe(false);
  });

  it('no connection during a refresh fails the call as offline instead of ending the session', async () => {
    api.refresh.mockRejectedValueOnce(new ApiError(0, 'NETWORK', 'No connection.'));
    await expect(refreshTokens()).rejects.toMatchObject({ code: 'NETWORK' });
    await expect(session.refreshToken()).resolves.toBe('refresh-token-0-000000000000');
  });

  it('a password change stores the new session’s tokens, then registers the push token again', async () => {
    const order: string[] = [];
    api.changePassword.mockResolvedValueOnce(tokens(2) as never);
    (session.setRefreshToken as jest.Mock).mockImplementationOnce(async () => void order.push('tokens stored'));
    (registerPushForNewSession as jest.Mock).mockImplementationOnce(async () => {
      order.push(`push sent with ${session.access()}`);
    });
    await changePasswordHere('old-password', 'new-password-1');
    expect(api.changePassword).toHaveBeenCalledWith('old-password', 'new-password-1');
    expect(registerPushForNewSession).toHaveBeenCalledTimes(1);
    expect(order).toEqual(['tokens stored', 'push sent with access-token-2-000000000000']);
  });

  it('a wrong current password changes nothing and registers nothing', async () => {
    api.changePassword.mockRejectedValueOnce(new ApiError(401, 'INVALID_CREDENTIALS', 'Wrong password.'));
    await expect(changePasswordHere('wrong', 'new-password-1')).rejects.toMatchObject({ code: 'INVALID_CREDENTIALS' });
    expect(registerPushForNewSession).not.toHaveBeenCalled();
    expect(session.setRefreshToken).not.toHaveBeenCalled();
  });

  it('a refresh still on its way with the old session’s token does not overwrite the tokens a password change gave', async () => {
    let answer: (t: ReturnType<typeof tokens>) => void = () => undefined;
    api.refresh.mockImplementationOnce(() => new Promise((r) => (answer = r)));
    const refreshing = refreshTokens();
    await Promise.resolve();
    api.changePassword.mockResolvedValueOnce(tokens(3) as never);
    await changePasswordHere('old-password', 'new-password-1');
    answer(tokens(9));
    await expect(refreshing).resolves.toBe(true);
    expect(session.access()).toBe('access-token-3-000000000000');
    await expect(session.refreshToken()).resolves.toBe('refresh-token-3-000000000000');
  });

  it('a new sign-in forgets the push token sent for an earlier session', async () => {
    api.signIn.mockResolvedValueOnce({ ...tokens(4), sessionId: 4, mustChangePassword: false, me: { userId: 1, username: 'owner', role: { id: 1, name: 'Owner', isOwner: true }, mustChangePassword: false } });
    await signInHere('owner', 'pw', { id: 'device-id-0000000000', name: 'Test phone', model: 'android 35' });
    expect(session.access()).toBe('access-token-4-000000000000');
    expect(forgetPushToken).toHaveBeenCalled();
  });
});
