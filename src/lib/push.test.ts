import * as Notifications from 'expo-notifications';
import { AndroidImportance } from 'expo-notifications';
import { postPushToken, markAlertsRead } from '@/api/settings';
import { CHANNELS, alertHref, ensurePushRegistered, forgetPushToken, phonePushState, pushLink, registerForPush, registerPushForNewSession, watchPushToken } from './push';

jest.mock('@/config', () => ({ DEMO: false }));
jest.mock('expo-router', () => ({ router: { push: jest.fn() } }));
jest.mock('@/api/settings', () => ({ postPushToken: jest.fn(async () => ({ id: 1, provider: 'fcm', createdAt: '' })), markAlertsRead: jest.fn(async () => ({ read: 1, unread: 0 })) }));
jest.mock('expo-secure-store', () => {
  const store = new Map<string, string>();
  return {
    getItemAsync: jest.fn(async (k: string) => store.get(k) ?? null),
    setItemAsync: jest.fn(async (k: string, v: string) => void store.set(k, v)),
    deleteItemAsync: jest.fn(async (k: string) => void store.delete(k)),
  };
});
jest.mock('expo-notifications', () => ({
  AndroidImportance: { DEFAULT: 3, HIGH: 4 },
  setNotificationChannelAsync: jest.fn(async () => null),
  getPermissionsAsync: jest.fn(async () => ({ granted: true, canAskAgain: true })),
  requestPermissionsAsync: jest.fn(async () => ({ granted: true, canAskAgain: true })),
  getDevicePushTokenAsync: jest.fn(async () => ({ type: 'android', data: 'fcm-device-token-0123456789' })),
  addPushTokenListener: jest.fn(() => ({ remove: jest.fn() })),
  useLastNotificationResponse: jest.fn(() => null),
}));

const post = postPushToken as jest.Mock;
const N = Notifications as jest.Mocked<typeof Notifications>;

describe('push', () => {
  beforeEach(async () => {
    await forgetPushToken();
    jest.clearAllMocks();
    N.addPushTokenListener.mockImplementation((() => ({ remove: jest.fn() })) as never);
    N.getDevicePushTokenAsync.mockImplementation((async () => ({ type: 'android', data: 'fcm-device-token-0123456789' })) as never);
  });

  it('creates exactly the two channels Growtize sends to: alerts_red (high) and alerts (default)', async () => {
    await registerForPush();
    const made = N.setNotificationChannelAsync.mock.calls.map(([id, c]) => [id, c.importance]);
    expect(made).toEqual([
      ['alerts_red', AndroidImportance.HIGH],
      ['alerts', AndroidImportance.DEFAULT],
    ]);
    expect(CHANNELS.map((c) => c.id)).toEqual(['alerts_red', 'alerts']);
  });

  it('sends the FCM device token with provider "fcm", once per session', async () => {
    await registerForPush();
    await ensurePushRegistered();
    expect(post).toHaveBeenCalledTimes(1);
    expect(post).toHaveBeenCalledWith('fcm-device-token-0123456789', 'fcm');
  });

  it('does not loop: getting the token fires the token listener (as expo-notifications does), and the token is sent once', async () => {
    // expo-notifications emits a push-token event on every getDevicePushTokenAsync() call (2 Dec 2026: 1,684 posts a
    // minute from the Pixel when the listener fetched the token again)
    const listeners: ((t: { type: string; data: string }) => void)[] = [];
    N.addPushTokenListener.mockImplementation(((l: (t: { type: string; data: string }) => void) => {
      listeners.push(l);
      return { remove: jest.fn() };
    }) as never);
    N.getDevicePushTokenAsync.mockImplementation((async () => {
      const t = { type: 'android', data: 'fcm-device-token-0123456789' };
      listeners.forEach((l) => l(t));
      return t;
    }) as never);
    const stop = watchPushToken();
    await ensurePushRegistered();
    await new Promise((r) => setTimeout(r, 50));
    expect(post).toHaveBeenCalledTimes(1);
    expect(N.getDevicePushTokenAsync.mock.calls.length).toBeLessThanOrEqual(1);
    stop();
  });

  it('sends a rotated token from the listener once, without fetching it again', async () => {
    const listeners: ((t: { type: string; data: string }) => void)[] = [];
    N.addPushTokenListener.mockImplementation(((l: (t: { type: string; data: string }) => void) => {
      listeners.push(l);
      return { remove: jest.fn() };
    }) as never);
    const stop = watchPushToken();
    await ensurePushRegistered();
    post.mockClear();
    N.getDevicePushTokenAsync.mockClear();
    listeners.forEach((l) => l({ type: 'android', data: 'fcm-rotated-token-9876543210' }));
    listeners.forEach((l) => l({ type: 'android', data: 'fcm-rotated-token-9876543210' }));
    await new Promise((r) => setTimeout(r, 50));
    expect(post).toHaveBeenCalledTimes(1);
    expect(post).toHaveBeenCalledWith('fcm-rotated-token-9876543210', 'fcm');
    expect(N.getDevicePushTokenAsync).not.toHaveBeenCalled();
    stop();
  });

  it('says whether this phone gets push: on, can ask (after "Not now"), or blocked in Android settings', async () => {
    await expect(phonePushState()).resolves.toBe('on');
    N.getPermissionsAsync.mockResolvedValueOnce({ granted: false, canAskAgain: true } as never);
    await expect(phonePushState()).resolves.toBe('ask');
    N.getPermissionsAsync.mockResolvedValueOnce({ granted: false, canAskAgain: false } as never);
    await expect(phonePushState()).resolves.toBe('blocked');
  });

  it('never asks for permission at start, and sends nothing when notifications are not allowed', async () => {
    N.getPermissionsAsync.mockResolvedValueOnce({ granted: false, canAskAgain: true } as never);
    await ensurePushRegistered();
    expect(N.requestPermissionsAsync).not.toHaveBeenCalled();
    expect(post).not.toHaveBeenCalled();
  });

  it('registers the same token again for a new device session (a password change), though the token did not change', async () => {
    await registerForPush();
    expect(post).toHaveBeenCalledTimes(1);
    await registerPushForNewSession();
    expect(post).toHaveBeenCalledTimes(2);
    expect(post).toHaveBeenLastCalledWith('fcm-device-token-0123456789', 'fcm');
  });

  it('does not throw when the new session cannot be told (offline); the next start tries again', async () => {
    post.mockRejectedValueOnce(Object.assign(new Error('No connection.'), { code: 'NETWORK' }));
    await expect(registerPushForNewSession()).resolves.toBeUndefined();
    await ensurePushRegistered();
    expect(post).toHaveBeenCalledTimes(2);
  });

  it('reads the alert link from the push data keys screen and id (id empty: none)', () => {
    expect(pushLink({ alertId: '7', key: 'approval_waiting', kind: 'money', severity: 'amber', screen: 'approval', id: '101' })).toEqual({ screen: 'approval', id: '101' });
    expect(pushLink({ alertId: '8', screen: 'devices', id: '' })).toEqual({ screen: 'devices', id: null });
    expect(pushLink({ alertId: '9', screen: '', id: '' })).toBeNull();
    expect(pushLink(undefined)).toBeNull();
  });

  it('opens Growtize’s link screens in the app', () => {
    expect(alertHref({ screen: 'approval', id: '101' })).toEqual({ pathname: '/approval/[id]', params: { id: '101' } });
    expect(alertHref({ screen: 'market_size', id: 412 })).toEqual({ pathname: '/market/[id]', params: { id: '412' } });
    expect(alertHref({ screen: 'cash', id: null })).toEqual({ pathname: '/(tabs)/numbers', params: { tab: 'cash' } });
    expect(alertHref({ screen: 'competitor_sites', id: 3 })).toBe('/competitors');
    expect(alertHref({ screen: 'brief', id: null })).toBe('/brief');
    expect(alertHref({ screen: 'approval', id: null })).toBeNull();
    expect(alertHref({ screen: 'people', id: null })).toBeNull();
    expect(markAlertsRead).not.toHaveBeenCalled();
  });
});
