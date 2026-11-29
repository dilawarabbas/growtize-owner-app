import { existsSync } from 'node:fs';
import type { ConfigContext, ExpoConfig } from 'expo/config';

/**
 * app.json holds the settings; this adds the Firebase file for push notifications (FCM).
 * On EAS the file comes from the file variable GOOGLE_SERVICES_JSON; locally from ./google-services.json (git-ignored,
 * never committed). Without either the app still builds, just without push notifications (fine for demo builds).
 */
const LOCAL = './google-services.json';

export default ({ config }: ConfigContext): ExpoConfig => {
  const fromEnv = process.env.GOOGLE_SERVICES_JSON;
  const file = fromEnv && existsSync(fromEnv) ? fromEnv : existsSync(LOCAL) ? LOCAL : undefined;
  if (!file) console.warn('[growtize-pulse] No google-services.json: building without push notifications.');
  return {
    ...(config as ExpoConfig),
    android: {
      ...config.android,
      ...(file ? { googleServicesFile: file } : {}),
    },
  };
};
