import { useCallback, useEffect, useRef, useState } from 'react';
import { Image, View } from 'react-native';
import { useSafeAreaInsets } from 'react-native-safe-area-context';
import { useAuth } from '@/auth/AuthProvider';
import { Button } from '@/ui/components';
import { Icon } from '@/ui/Icon';
import { T } from '@/ui/Text';
import { colors } from '@/ui/theme';

/** Fingerprint unlock (status "locked"). The AuthGate opens the app once unlock() moves the status on. */
export default function Unlock() {
  const { unlock, goToSignIn } = useAuth();
  const insets = useSafeAreaInsets();
  const [busy, setBusy] = useState(false);
  const [error, setError] = useState<string | null>(null);
  const asked = useRef(false);

  const tryUnlock = useCallback(async () => {
    setBusy(true);
    setError(null);
    try {
      const ok = await unlock();
      if (!ok) setError('Not unlocked. Touch the sensor again, or sign in with your password.');
    } catch (e) {
      setError((e as { message?: string }).message ?? 'Could not unlock. Try again.');
    } finally {
      setBusy(false);
    }
  }, [unlock]);

  // ask for the fingerprint straight away, once
  useEffect(() => {
    if (asked.current) return;
    asked.current = true;
    void tryUnlock();
  }, [tryUnlock]);

  return (
    <View style={{ flex: 1, backgroundColor: colors.surface, paddingTop: insets.top + 104, paddingBottom: insets.bottom + 40, paddingHorizontal: 28 }}>
      <View style={{ alignItems: 'center', gap: 14 }}>
        <Image source={require('../../assets/icon.png')} style={{ width: 72, height: 72, borderRadius: 18 }} accessibilityIgnoresInvertColors accessibilityLabel="Growtize" />
        <T v="h1" accessibilityRole="header" style={{ fontSize: 30, lineHeight: 36 }}>Growtize Pulse</T>
        <T v="body" muted center style={{ fontSize: 15, lineHeight: 21, maxWidth: 290 }}>Approvals, sales, couriers and the market for Pansari, Organic Kitchen and Aansa.</T>
      </View>

      <View style={{ flex: 1, alignItems: 'center', justifyContent: 'center', gap: 16 }}>
        <View style={{ width: 128, height: 128, borderRadius: 64, backgroundColor: '#E8F4EE', alignItems: 'center', justifyContent: 'center' }}>
          <Icon name="fingerprint" size={64} color={colors.accent} strokeWidth={1.6} />
        </View>
        <T v="body" muted center accessibilityLiveRegion="polite">{error ?? 'Touch the fingerprint sensor'}</T>
      </View>

      <View style={{ gap: 12 }}>
        <Button title="Unlock with fingerprint" icon="fingerprint" onPress={tryUnlock} busy={busy} full />
        <Button title="Sign in with password" kind="secondary" onPress={goToSignIn} full />
        <T v="xs" muted center style={{ marginTop: 8 }}>Lost this phone? Sign it out from the portal: Settings › People › Devices.</T>
      </View>
    </View>
  );
}
