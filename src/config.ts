import Constants from 'expo-constants';

/**
 * Growtize Pulse has no backend of its own: every call goes to Growtize's API.
 * The address is fixed in release builds (plan §7: "pinned to our server").
 */
export const API_BASE = 'https://portal.growtize.com/api/v2';

/**
 * Demo mode (`npm run demo`, or EXPO_PUBLIC_DEMO=1): every call answers with the design's sample data instead of
 * calling Growtize. For building and showing screens before Growtize's new APIs exist. Never on in a release build.
 */
export const DEMO = process.env.EXPO_PUBLIC_DEMO === '1';

/** How long the app may sit in the background before the fingerprint is asked again. */
export const LOCK_AFTER_MS = 5 * 60 * 1000;

/** The version in app.json, sent at sign-in and shown on Me. */
export const APP_VERSION = Constants.expoConfig?.version ?? '0.0.0';
