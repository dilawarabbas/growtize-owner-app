import type { ConfigContext, ExpoConfig } from 'expo/config';

/**
 * app.json holds the settings; this adds the Firebase file for push notifications (FCM).
 * On EAS the file comes from the file secret GOOGLE_SERVICES_JSON; locally from ./google-services.json
 * (git-ignored, never committed).
 */
export default ({ config }: ConfigContext): ExpoConfig => ({
  ...(config as ExpoConfig),
  android: {
    ...config.android,
    googleServicesFile: process.env.GOOGLE_SERVICES_JSON ?? './google-services.json',
  },
});
