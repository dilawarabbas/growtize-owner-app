import { useCallback, useEffect, useState } from 'react';
import { AppState, Linking, ScrollView, View } from 'react-native';
import { useSafeAreaInsets } from 'react-native-safe-area-context';
import { useAuth } from '@/auth/AuthProvider';
import { fingerprintAvailable } from '@/auth/biometrics';
import { Button, Card } from '@/ui/components';
import { Icon } from '@/ui/Icon';
import { T } from '@/ui/Text';
import { colors } from '@/ui/theme';

type Why = 'no_hardware' | 'not_enrolled' | undefined;

/** Turn on fingerprint (status "fingerprintSetup"). Required for the owner. */
export default function FingerprintSetup() {
  const { enableFingerprint } = useAuth();
  const insets = useSafeAreaInsets();
  const [missing, setMissing] = useState<Why | null>(null);
  const [busy, setBusy] = useState(false);
  const [error, setError] = useState<string | null>(null);

  const check = useCallback(async () => {
    const r = await fingerprintAvailable();
    setMissing(r.ok ? null : r.why);
    return r.ok;
  }, []);

  // check now, and again when the person comes back from Android settings (the state is set when the answer arrives)
  useEffect(() => {
    const recheck = () => {
      void fingerprintAvailable().then((r) => setMissing(r.ok ? null : r.why));
    };
    recheck();
    const sub = AppState.addEventListener('change', (s) => {
      if (s === 'active') recheck();
    });
    return () => sub.remove();
  }, []);

  const turnOn = async () => {
    setBusy(true);
    setError(null);
    try {
      if (await check()) await enableFingerprint();
    } catch (e) {
      const err = e as { code?: string; message?: string };
      setError(err.code === 'NETWORK' ? 'No connection. Check the phone’s internet and try again.' : (err.message ?? 'Could not turn on the fingerprint. Try again.'));
    } finally {
      setBusy(false);
    }
  };

  const openSettings = () => {
    Linking.sendIntent('android.settings.SECURITY_SETTINGS').catch(() => Linking.openSettings());
  };

  return (
    <ScrollView style={{ flex: 1, backgroundColor: colors.surface }} contentContainerStyle={{ flexGrow: 1, paddingTop: insets.top + 72, paddingBottom: insets.bottom + 32, paddingHorizontal: 24 }}>
      <View style={{ gap: 8 }}>
        <T v="eyebrow">Step 2 of 3</T>
        <T v="h1" accessibilityRole="header">Turn on fingerprint</T>
        <T v="sm" muted>This phone can approve refunds and price changes, so Growtize Pulse opens only with your fingerprint.</T>
      </View>

      <View style={{ flex: 1, minHeight: 240, alignItems: 'center', justifyContent: 'center' }}>
        <View style={{ width: 192, height: 192, borderRadius: 96, backgroundColor: '#F3FAF6', alignItems: 'center', justifyContent: 'center' }}>
          <View style={{ width: 160, height: 160, borderRadius: 80, backgroundColor: '#E8F4EE', alignItems: 'center', justifyContent: 'center' }}>
            <Icon name="fingerprint" size={80} color={colors.accent} strokeWidth={1.5} />
          </View>
        </View>
      </View>

      <View style={{ gap: 10, marginBottom: 24 }}>
        {[
          'Opens the app, and confirms every approval, price change and payment before it goes through.',
          'Your fingerprint stays on the phone; Growtize never sees it.',
          'Uses the fingerprints already set up in Android settings.',
        ].map((line) => (
          <View key={line} style={{ flexDirection: 'row', alignItems: 'flex-start', gap: 10 }}>
            <View style={{ width: 8, height: 8, borderRadius: 4, backgroundColor: colors.accent, marginTop: 6 }} />
            <T v="sm" color={colors.fg2} style={{ flex: 1 }}>{line}</T>
          </View>
        ))}
      </View>

      {missing ? (
        <Card kind="amber" style={{ marginBottom: 16 }}>
          <T v="sm" b color="#6E4300" accessibilityRole="alert">{missing === 'no_hardware' ? 'This phone has no fingerprint sensor' : 'No fingerprint is set up on this phone'}</T>
          <T v="sm" color="#3D2A05">
            {missing === 'no_hardware'
              ? 'The owner’s app needs a phone with a fingerprint sensor. Sign in on a phone that has one.'
              : 'Add a fingerprint in Android Settings › Security, then come back here and tap Use fingerprint.'}
          </T>
          {missing === 'not_enrolled' ? <Button title="Open Android settings" kind="secondary" onPress={openSettings} /> : null}
        </Card>
      ) : null}

      {error ? (
        <Card kind="rose" style={{ marginBottom: 16 }}>
          <T v="sm" b tone="bad" accessibilityRole="alert">{error}</T>
        </Card>
      ) : null}

      <View style={{ gap: 10 }}>
        <Button title="Use fingerprint" icon="fingerprint" onPress={turnOn} busy={busy} disabled={missing === 'no_hardware'} full />
        <T v="xs" muted center>Required for the owner. No fingerprint on this phone? Add one in Android Settings › Security first.</T>
      </View>
    </ScrollView>
  );
}
