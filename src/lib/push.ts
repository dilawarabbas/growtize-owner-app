import { useEffect, useRef } from 'react';
import * as Notifications from 'expo-notifications';
import { AndroidImportance } from 'expo-notifications';
import * as SecureStore from 'expo-secure-store';
import { router, type Href } from 'expo-router';
import { DEMO } from '@/config';
import { markAlertsRead, postPushToken, type AlertLink } from '@/api/settings';

/**
 * Push notifications for Growtize Pulse (Android, Firebase Cloud Messaging; contract §5, change 25).
 * - Growtize pushes only to FCM tokens, so the app sends its FCM device token (POST /owner/push-tokens, provider "fcm").
 * - The token belongs to one device session on Growtize's side and goes when that session ends: sign-out, a password
 *   change from the phone (which gives a new session), a new sign-in. The app sends it again for each new session.
 * - Growtize picks the Android channel itself, in the FCM message (android.notification.channel_id: "alerts_red" for
 *   red alerts, "alerts" for the rest; no data key picks it), so the app creates exactly those two channels.
 * - The message's data: { alertId, key, kind, severity, screen, id } (strings; id empty when none).
 */

/** The two channels Growtize sends to (Android 13+ also shows the permission prompt only once a channel exists). */
export const CHANNELS = [
  { id: 'alerts_red', name: 'Red alerts', description: 'Urgent: website down, cash short, security', importance: AndroidImportance.HIGH },
  { id: 'alerts', name: 'Alerts', description: 'Approvals waiting, money coming in, and other things to look at', importance: AndroidImportance.DEFAULT },
] as const;
const K_TOKEN = 'gz.push-token';

export async function ensureChannels(): Promise<void> {
  for (const c of CHANNELS) {
    await Notifications.setNotificationChannelAsync(c.id, { name: c.name, description: c.description, importance: c.importance, lightColor: '#1D6A50' });
  }
}

export type PushResult = 'registered' | 'denied';

/**
 * Whether this phone lets the app show notifications: 'on'; 'ask' (not allowed yet, the app may ask: "Not now" at
 * set-up); 'blocked' (refused, only Android settings can turn it on).
 */
export async function phonePushState(): Promise<'on' | 'ask' | 'blocked'> {
  if (DEMO) return 'on';
  const perm = await Notifications.getPermissionsAsync();
  if (perm.granted) return 'on';
  return perm.canAskAgain ? 'ask' : 'blocked';
}

/**
 * Asks for permission (once), gets this phone's push token and gives it to Growtize.
 * Resolves 'denied' when the person says no; throws when the token cannot be got or sent (no connection, no FCM).
 */
export async function registerForPush(): Promise<PushResult> {
  if (DEMO) {
    await postPushToken('demo-push-token-0000000000', 'fcm');
    return 'registered';
  }
  await ensureChannels();
  let perm = await Notifications.getPermissionsAsync();
  if (!perm.granted && perm.canAskAgain) perm = await Notifications.requestPermissionsAsync();
  if (!perm.granted) return 'denied';
  await sendToken();
  return 'registered';
}

/** The token on its way to Growtize: the same token asked again meanwhile joins this send instead of posting twice. */
let sending: { token: string; done: Promise<void> } | null = null;

/** Sends this token to Growtize unless it is already on its way or was already sent for this session. */
function sendTokenValue(token: string, force = false): Promise<void> {
  if (sending?.token === token) return sending.done;
  const done: Promise<void> = (async () => {
    if (!force && (await SecureStore.getItemAsync(K_TOKEN)) === token) return;
    await postPushToken(token, 'fcm');
    await SecureStore.setItemAsync(K_TOKEN, token);
  })().finally(() => {
    if (sending?.done === done) sending = null;
  });
  sending = { token, done };
  return done;
}

/** Sends the current FCM device token to Growtize unless this exact token was already sent for this session. */
async function sendToken(force = false) {
  const { data } = await Notifications.getDevicePushTokenAsync();
  await sendTokenValue(String(data), force);
}

/**
 * For app start once signed in: makes sure the channels exist and, if notifications are allowed, that Growtize has the
 * current token (it can change, and an earlier send may have failed offline). Never asks for permission, never throws.
 */
export async function ensurePushRegistered(): Promise<void> {
  if (DEMO) return;
  try {
    await ensureChannels();
    const perm = await Notifications.getPermissionsAsync();
    if (perm.granted) await sendToken();
  } catch {
    /* try again next start */
  }
}

/** Forget the sent token: Growtize removes it with the session, so the next session sends it again. */
export const forgetPushToken = () => SecureStore.deleteItemAsync(K_TOKEN);

/**
 * A new device session on this phone (a password change gives one): Growtize dropped the token with the old session,
 * and the phone's token itself has not changed, so it is sent again for the new one. Never asks, never throws.
 */
export async function registerPushForNewSession(): Promise<void> {
  await forgetPushToken().catch(() => undefined);
  await ensurePushRegistered();
}

/**
 * Keeps Growtize up to date when FCM rotates the token. Returns the unsubscribe function. The event carries the token:
 * it is never fetched again here, because expo-notifications fires this event on every getDevicePushTokenAsync() call
 * (fetching it here looped: 1,684 posts a minute, 2 Dec 2026). A token already sent is not sent again.
 */
export function watchPushToken(): () => void {
  if (DEMO) return () => undefined;
  const sub = Notifications.addPushTokenListener((t) => {
    sendTokenValue(String(t.data)).catch(() => undefined);
  });
  return () => sub.remove();
}

/** The alert link in a notification's data ({ screen, id }, strings; id empty when none); null when it has none. */
export function pushLink(data: Record<string, unknown> | undefined | null): AlertLink | null {
  const screen = typeof data?.screen === 'string' ? data.screen : '';
  if (!screen) return null;
  const id = typeof data?.id === 'string' || typeof data?.id === 'number' ? String(data.id) : '';
  return { screen, id: id === '' ? null : id };
}

/**
 * Opens the screen a tapped notification points at, and marks that alert read. Mount once, only while the app is
 * unlocked.
 */
export function useNotificationTaps(enabled: boolean) {
  const last = Notifications.useLastNotificationResponse();
  const handled = useRef<string | null>(null);
  useEffect(() => {
    if (!enabled || !last) return;
    const id = last.notification.request.identifier;
    if (handled.current === id) return;
    handled.current = id;
    const data = last.notification.request.content.data as Record<string, unknown> | undefined;
    const alertId = Number(data?.alertId);
    if (Number.isInteger(alertId) && alertId > 0) markAlertsRead({ ids: [alertId] }).catch(() => undefined);
    const href = alertHref(pushLink(data));
    if (href) router.push(href);
  }, [enabled, last]);
}

/**
 * The app screen an alert's link (or an inbox card's link) opens, or null when it has none in the app. Growtize's
 * screens (§5): courier_payment, courier_payments, approval, price_batch, market_size, competitor_sites, cash,
 * operations, couriers, parcels, market, today, devices, people (the portal only), brief; inbox links add order,
 * customer (the portal only) and stock_repair.
 */
export function alertHref(link: AlertLink | null | undefined): Href | null {
  if (!link) return null;
  const id = link.id === null || link.id === undefined || link.id === '' ? null : String(link.id);
  const withId = (pathname: string): Href | null => (id ? ({ pathname, params: { id } } as Href) : null);
  switch (link.screen) {
    case 'today':
      return '/(tabs)';
    case 'cash':
      return { pathname: '/(tabs)/numbers', params: { tab: 'cash' } } as Href;
    case 'operations':
      return { pathname: '/(tabs)/numbers', params: { tab: 'operations' } } as Href;
    case 'couriers':
      return '/(tabs)/couriers';
    case 'parcels':
      return { pathname: '/(tabs)/couriers', params: { tab: 'parcels' } } as Href;
    case 'courier_payments':
      return { pathname: '/(tabs)/couriers', params: { tab: 'payments' } } as Href;
    case 'market':
      return '/(tabs)/market';
    case 'competitor_sites':
      return '/competitors';
    case 'brief':
      return '/brief';
    case 'devices':
      return '/me/devices';
    case 'approval':
      return withId('/approval/[id]');
    case 'price_batch':
      return withId('/price-batch/[id]');
    case 'stock_repair':
      return withId('/stock-repair/[id]');
    case 'order':
      return withId('/orders/[id]');
    case 'courier_payment':
      return withId('/payment/[id]') ?? ({ pathname: '/(tabs)/couriers', params: { tab: 'payments' } } as Href);
    case 'market_size':
      return withId('/market/[id]') ?? '/(tabs)/market';
    default:
      return null;
  }
}
