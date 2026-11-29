import * as SecureStore from 'expo-secure-store';
import * as Crypto from 'expo-crypto';

/**
 * What the phone keeps between launches, all in the Android Keystore-backed SecureStore:
 * the refresh token, the device id and two set-up flags. The access token lives in memory only.
 */
const K = {
  refresh: 'gz.refresh',
  device: 'gz.device',
  fingerprint: 'gz.fingerprint-enrolled',
  notifications: 'gz.notifications-asked',
} as const;

let accessToken: string | null = null;
let accessExpiresAt = 0;

export const session = {
  access(): string | null {
    return accessToken && Date.now() < accessExpiresAt - 15_000 ? accessToken : null;
  },
  setAccess(token: string | null, expiresAt?: string) {
    accessToken = token;
    accessExpiresAt = expiresAt ? new Date(expiresAt).getTime() : 0;
  },
  refreshToken: () => SecureStore.getItemAsync(K.refresh),
  setRefreshToken: (t: string | null) => (t ? SecureStore.setItemAsync(K.refresh, t) : SecureStore.deleteItemAsync(K.refresh)),

  /** A random id made once per install; Growtize uses it to name and end this phone's session. */
  async deviceId(): Promise<string> {
    const have = await SecureStore.getItemAsync(K.device);
    if (have) return have;
    const id = Crypto.randomUUID();
    await SecureStore.setItemAsync(K.device, id);
    return id;
  },

  fingerprintEnrolled: async () => (await SecureStore.getItemAsync(K.fingerprint)) === '1',
  setFingerprintEnrolled: (v: boolean) => (v ? SecureStore.setItemAsync(K.fingerprint, '1') : SecureStore.deleteItemAsync(K.fingerprint)),
  notificationsAsked: async () => (await SecureStore.getItemAsync(K.notifications)) === '1',
  setNotificationsAsked: () => SecureStore.setItemAsync(K.notifications, '1'),

  /** Forget everything but the device id (sign-out, or the session ended). */
  async clear() {
    accessToken = null;
    accessExpiresAt = 0;
    await Promise.all([SecureStore.deleteItemAsync(K.refresh), SecureStore.deleteItemAsync(K.fingerprint)]);
  },
};
