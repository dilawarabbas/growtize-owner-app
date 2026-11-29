import { useEffect, useRef } from 'react';
import * as Notifications from 'expo-notifications';
import { AndroidImportance } from 'expo-notifications';
import * as SecureStore from 'expo-secure-store';
import { router, type Href } from 'expo-router';
import { DEMO } from '@/config';
import { postPushToken, type AlertLink } from '@/api/settings';

/**
 * Push notifications for Growtize Pulse (Android, Firebase Cloud Messaging).
 * Growtize sends alerts to the device's FCM token (POST /owner/push-tokens, provider "fcm"); the token is kept per device
 * session on Growtize's side and removed when the session ends.
 */

/** Android 13+ shows the permission prompt only once a channel exists. */
const CHANNEL = 'alerts';
const K_TOKEN = 'gz.push-token';

async function ensureChannel() {
  await Notifications.setNotificationChannelAsync(CHANNEL, {
    name: 'Alerts',
    description: 'Approvals waiting, money coming in, and problems',
    importance: AndroidImportance.HIGH,
    lightColor: '#1D6A50',
  });
}

export type PushResult = 'registered' | 'denied';

/**
 * Asks for permission (once), gets this phone's push token and gives it to Growtize.
 * Resolves 'denied' when the person says no; throws when the token cannot be got or sent (no connection, no FCM).
 */
export async function registerForPush(): Promise<PushResult> {
  if (DEMO) {
    await postPushToken('demo-push-token', 'fcm');
    return 'registered';
  }
  await ensureChannel();
  let perm = await Notifications.getPermissionsAsync();
  if (!perm.granted && perm.canAskAgain) perm = await Notifications.requestPermissionsAsync();
  if (!perm.granted) return 'denied';
  await sendToken();
  return 'registered';
}

/** Sends the current device token to Growtize unless this exact token was already sent. */
async function sendToken(force = false) {
  const { data } = await Notifications.getDevicePushTokenAsync();
  const token = String(data);
  if (!force && (await SecureStore.getItemAsync(K_TOKEN)) === token) return;
  await postPushToken(token, 'fcm');
  await SecureStore.setItemAsync(K_TOKEN, token);
}

/**
 * For app start once signed in: if notifications are allowed, make sure Growtize has the current token (it can change,
 * and an earlier send may have failed offline). Never asks for permission and never throws.
 */
export async function ensurePushRegistered(): Promise<void> {
  if (DEMO) return;
  try {
    const perm = await Notifications.getPermissionsAsync();
    if (perm.granted) await sendToken();
  } catch {
    /* try again next start */
  }
}

/** Forget the sent token (sign-out): Growtize removes it with the session, so the next sign-in sends it again. */
export const forgetPushToken = () => SecureStore.deleteItemAsync(K_TOKEN);

/** Keeps Growtize up to date when FCM rotates the token. Returns the unsubscribe function. */
export function watchPushToken(): () => void {
  if (DEMO) return () => undefined;
  const sub = Notifications.addPushTokenListener(() => {
    sendToken(true).catch(() => undefined);
  });
  return () => sub.remove();
}

/**
 * Opens the screen a tapped notification points at. Growtize puts the alert's link in the push data as
 * `link: { screen, id }` (an object, or the same as JSON text). Mount once, only while the app is unlocked.
 */
export function useNotificationTaps(enabled: boolean) {
  const last = Notifications.useLastNotificationResponse();
  const handled = useRef<string | null>(null);
  useEffect(() => {
    if (!enabled || !last) return;
    const id = last.notification.request.identifier;
    if (handled.current === id) return;
    handled.current = id;
    const raw = (last.notification.request.content.data as Record<string, unknown> | undefined)?.link;
    let link: AlertLink | null = null;
    try {
      link = typeof raw === 'string' ? (JSON.parse(raw) as AlertLink) : ((raw as AlertLink | undefined) ?? null);
    } catch {
      link = null;
    }
    const href = alertHref(link);
    if (href) router.push(href);
  }, [enabled, last]);
}

/** The app screen an alert (or a notification's data.link) opens, or null when it has none. */
export function alertHref(link: AlertLink | null | undefined): Href | null {
  if (!link) return null;
  const id = link.id === null || link.id === undefined ? null : String(link.id);
  const withId = (pathname: string): Href | null => (id ? ({ pathname, params: { id } } as Href) : null);
  switch (link.screen) {
    case 'today':
      return '/(tabs)';
    case 'approvals':
      return '/(tabs)/approvals';
    case 'numbers':
      return '/(tabs)/numbers';
    case 'couriers':
      return '/(tabs)/couriers';
    case 'parcels':
      return { pathname: '/(tabs)/couriers', params: { tab: 'parcels' } } as Href;
    case 'courier_payments':
      return { pathname: '/(tabs)/couriers', params: { tab: 'payments' } } as Href;
    case 'market':
      return '/(tabs)/market';
    case 'competitors':
      return '/competitors';
    case 'brief':
      return id ? ({ pathname: '/brief', params: { day: id } } as Href) : '/brief';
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
    case 'parcel':
      return withId('/parcel/[id]');
    case 'courier_payment':
      return withId('/payment/[id]');
    case 'market_item':
      return withId('/market/[id]');
    default:
      return null;
  }
}
