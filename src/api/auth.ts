import { z } from 'zod';
import { APP_VERSION } from '@/config';
import { api } from './client';

/**
 * Sign-in and devices. Growtize side: docs/prompts/GROWTIZE-PULSE-APIS.md §1 (device sessions, step-up, devices).
 * Session answers are checked with zod: if Growtize changes them, the app refuses rather than guessing.
 */

export const MeSchema = z.object({
  userId: z.number(),
  username: z.string(),
  role: z.object({ id: z.number(), name: z.string(), isOwner: z.boolean() }),
  mustChangePassword: z.boolean(),
  stores: z.unknown().optional(),
});
export type Me = z.infer<typeof MeSchema>;

const TokensSchema = z.object({
  accessToken: z.string().min(20),
  accessExpiresAt: z.string(),
  refreshToken: z.string().min(20),
});
const SignInSchema = TokensSchema.extend({ sessionId: z.union([z.number(), z.string()]), mustChangePassword: z.boolean(), me: MeSchema });
export type SignInResult = z.infer<typeof SignInSchema>;
export type Tokens = z.infer<typeof TokensSchema>;

const demoMe: Me = { userId: 1, username: 'owner', role: { id: 1, name: 'Owner', isOwner: true }, mustChangePassword: false };
const demoTokens = (): Tokens => ({ accessToken: 'demo-access-token-000000', accessExpiresAt: new Date(Date.now() + 15 * 60_000).toISOString(), refreshToken: 'demo-refresh-token-000000' });

export async function signIn(username: string, password: string, device: { id: string; name: string; model: string }): Promise<SignInResult> {
  const r = await api.post<unknown>(
    '/auth/device/sign-in',
    { username, password, device: { ...device, platform: 'android', appVersion: APP_VERSION } },
    { auth: false, demo: () => ({ ...demoTokens(), sessionId: 1, mustChangePassword: username === 'new', me: { ...demoMe, mustChangePassword: username === 'new' } }) },
  );
  return SignInSchema.parse(r);
}

export async function refresh(refreshToken: string): Promise<Tokens> {
  const r = await api.post<unknown>('/auth/device/refresh', { refreshToken }, { auth: false, demo: demoTokens });
  return TokensSchema.parse(r);
}

export const signOut = () => api.post<void>('/auth/device/sign-out', undefined, { demo: () => undefined });

export async function me(): Promise<Me> {
  return MeSchema.parse(await api.get<unknown>('/auth/me', { demo: () => demoMe }));
}

/** With a bearer token Growtize ends every session and answers a new token pair for this phone (contract change 2). */
export async function changePassword(current: string, next: string): Promise<Tokens> {
  const r = await api.post<unknown>('/auth/change-password', { current, next }, { demo: demoTokens, unauthorizedIsAnswer: true });
  return TokensSchema.parse(r);
}

/* step-up: a Keystore key that only works after a fingerprint signs Growtize's challenge */
/** publicKey: X.509 SubjectPublicKeyInfo in base64 (Keystore getPublicKey().getEncoded()); once per session (409 KEY_ALREADY_SET). */
export const registerKey = (publicKey: string, algorithm: 'ES256' | 'RS256') =>
  api.post<{ algorithm: string; keySetAt: string }>('/auth/device/key', { publicKey, algorithm }, { demo: () => ({ algorithm, keySetAt: new Date().toISOString() }) });
export const challenge = () =>
  api.post<{ challenge: string; expiresAt: string }>('/auth/device/challenge', undefined, { demo: () => ({ challenge: 'demo-challenge', expiresAt: new Date(Date.now() + 60_000).toISOString() }) });
export const confirm = (c: string, signature: string) =>
  api.post<{ confirmedUntil: string }>('/auth/device/confirm', { challenge: c, signature }, { demo: () => ({ confirmedUntil: new Date(Date.now() + 15 * 60_000).toISOString() }) });

/* devices */
/** Contract §1 Devices: no city (no addresses); browser rows have null model, platform and appVersion. */
export type Device = { id: string | number; kind: 'device' | 'browser'; name: string; model: string | null; platform: string | null; appVersion: string | null; createdAt: string; lastUsedAt: string; current: boolean };
const demoDevices: Device[] = [
  { id: 'd1', kind: 'device', name: 'Pixel 8 · Growtize Pulse', model: 'android 35', platform: 'android', appVersion: '1.0.0', createdAt: '2026-11-28T04:20:00Z', lastUsedAt: new Date().toISOString(), current: true },
  { id: 'd2', kind: 'browser', name: 'Chrome on Mac', model: null, platform: null, appVersion: null, createdAt: '2026-11-20T06:00:00Z', lastUsedAt: new Date(Date.now() - 2 * 3600_000).toISOString(), current: false },
  { id: 'd3', kind: 'device', name: 'Galaxy Tab S9 · Growtize Pulse', model: 'android 34', platform: 'android', appVersion: '1.0.0', createdAt: '2026-11-10T06:00:00Z', lastUsedAt: new Date(Date.now() - 6 * 86400_000).toISOString(), current: false },
];
export async function devices(): Promise<Device[]> {
  const r = await api.get<{ rows: Device[] }>('/auth/devices', { demo: () => ({ rows: demoDevices }) });
  return r.rows;
}
export const endDevice = (id: string | number) => api.del<void>(`/auth/devices/${encodeURIComponent(String(id))}`, { demo: () => undefined });
export const signOutOthers = () => api.post<{ ended: number }>('/auth/devices/sign-out-others', undefined, { demo: () => ({ ended: 2 }) });
