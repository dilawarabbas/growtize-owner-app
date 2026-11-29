import { useEffect, useState } from 'react';
import { Stack, router, useSegments } from 'expo-router';
import { StatusBar } from 'expo-status-bar';
import { SafeAreaProvider } from 'react-native-safe-area-context';
import { QueryClient, QueryClientProvider } from '@tanstack/react-query';
import { useFonts, Inter_400Regular, Inter_500Medium, Inter_600SemiBold, Inter_700Bold } from '@expo-google-fonts/inter';
import { InstrumentSans_600SemiBold } from '@expo-google-fonts/instrument-sans';
import { AuthProvider, useAuth, type AuthStatus } from '@/auth/AuthProvider';
import { colors } from '@/ui/theme';
import { ApiError } from '@/api/client';
import * as Notifications from 'expo-notifications';
import { ensurePushRegistered, useNotificationTaps, watchPushToken } from '@/lib/push';

/** Where each sign-in step lives. Anything not listed needs a ready (unlocked) session. */
const STEP_ROUTE: Partial<Record<AuthStatus, string>> = {
  booting: '/',
  signedOut: '/sign-in',
  newPassword: '/new-password',
  fingerprintSetup: '/fingerprint',
  notifications: '/allow-notifications',
  locked: '/unlock',
  sessionEnded: '/signed-out',
};
const AUTH_SCREENS = new Set(['index', 'sign-in', 'new-password', 'fingerprint', 'allow-notifications', 'unlock', 'signed-out']);

// alerts that arrive while the app is open still show as a banner
Notifications.setNotificationHandler({
  handleNotification: async () => ({ shouldShowBanner: true, shouldShowList: true, shouldPlaySound: true, shouldSetBadge: false }),
});

/** Once unlocked: make sure Growtize has this phone's push token, keep it current, and open tapped alerts. */
function PushWiring() {
  const { status } = useAuth();
  const ready = status === 'ready';
  useEffect(() => {
    if (!ready) return;
    void ensurePushRegistered();
    return watchPushToken();
  }, [ready]);
  useNotificationTaps(ready);
  return null;
}

/** Keeps the person on the screen their sign-in step allows. */
function AuthGate() {
  const { status } = useAuth();
  const segments = useSegments();
  useEffect(() => {
    const here: string = segments[0] ?? 'index';
    const step = STEP_ROUTE[status];
    if (step) {
      const target = step === '/' ? 'index' : step.slice(1);
      if (here !== target) router.replace(step as never);
    } else if (AUTH_SCREENS.has(here)) {
      router.replace('/(tabs)' as never);
    }
  }, [status, segments]);
  return null;
}

export default function RootLayout() {
  const [fontsLoaded] = useFonts({ Inter_400Regular, Inter_500Medium, Inter_600SemiBold, Inter_700Bold, InstrumentSans_600SemiBold });
  const [queryClient] = useState(
    () =>
      new QueryClient({
        defaultOptions: {
          queries: {
            staleTime: 60_000,
            gcTime: 24 * 3600_000,
            // no point retrying "not allowed" or "not built yet"
            retry: (n, e) => n < 2 && !(e instanceof ApiError && [401, 403, 404, 422].includes(e.status)),
          },
          // money actions never retry by themselves
          mutations: { retry: false },
        },
      }),
  );
  if (!fontsLoaded) return null;
  return (
    <SafeAreaProvider>
      <QueryClientProvider client={queryClient}>
        <AuthProvider>
          <StatusBar style="dark" />
          <AuthGate />
          <PushWiring />
          <Stack screenOptions={{ headerShown: false, contentStyle: { backgroundColor: colors.bg }, animation: 'slide_from_right' }} />
        </AuthProvider>
      </QueryClientProvider>
    </SafeAreaProvider>
  );
}
