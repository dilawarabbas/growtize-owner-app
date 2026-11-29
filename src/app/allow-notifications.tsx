import { useState } from 'react';
import { Image, ScrollView, View } from 'react-native';
import { useSafeAreaInsets } from 'react-native-safe-area-context';
import { useAuth } from '@/auth/AuthProvider';
import { registerForPush } from '@/lib/push';
import { Button, Card } from '@/ui/components';
import { T } from '@/ui/Text';
import { colors } from '@/ui/theme';

/** Sample notifications from the design: what the owner will be told. No customer names. */
const SAMPLES = [
  { when: 'now', title: '2 refunds waiting for you', text: 'Rs 3,630 in total · oldest 3 h' },
  { when: '12 min ago', title: 'Sonic made a payment of Rs 486,200', text: 'Cheque 004417 · 212 orders · expected in your bank in 2 days' },
  { when: '1 h ago', title: 'Returns in Hyderabad at 24% this week', text: 'Sonic · 38 of 158 parcels' },
];

/** Allow notifications (status "notifications"), step 3 of 3. Either button ends the set-up. */
export default function AllowNotifications() {
  const { notificationsDone } = useAuth();
  const insets = useSafeAreaInsets();
  const [busy, setBusy] = useState(false);
  const [error, setError] = useState<string | null>(null);

  const allow = async () => {
    setBusy(true);
    setError(null);
    try {
      await registerForPush(); // 'denied' is the person's choice: carry on either way
      await notificationsDone();
    } catch (e) {
      const err = e as { code?: string };
      setError(
        err.code === 'NETWORK'
          ? 'No connection, so Growtize could not be told about this phone. Try again, or choose Not now and turn it on later.'
          : 'Notifications could not be set up on this phone. Try again, or choose Not now.',
      );
      setBusy(false);
    }
  };

  return (
    <ScrollView style={{ flex: 1, backgroundColor: colors.surface }} contentContainerStyle={{ flexGrow: 1, paddingTop: insets.top + 72, paddingBottom: insets.bottom + 32, paddingHorizontal: 24 }}>
      <View style={{ gap: 8 }}>
        <T v="eyebrow">Step 3 of 3</T>
        <T v="h1" accessibilityRole="header">Get told when something needs you</T>
        <T v="sm" muted>Only what matters: approvals waiting, money coming in, and problems. Never customer names on your lock screen.</T>
      </View>

      <View style={{ flex: 1, justifyContent: 'center', gap: 10, paddingVertical: 24 }} accessible accessibilityLabel={`Examples: ${SAMPLES.map((s) => s.title).join('; ')}`}>
        {SAMPLES.map((s) => (
          <Card key={s.title} tight style={{ elevation: 2, shadowColor: '#10261F', shadowOpacity: 0.08, shadowRadius: 8, shadowOffset: { width: 0, height: 2 } }}>
            <View style={{ flexDirection: 'row', alignItems: 'center', gap: 10 }}>
              <Image source={require('../../assets/icon.png')} style={{ width: 20, height: 20, borderRadius: 5 }} accessibilityIgnoresInvertColors />
              <T v="xs" muted>{`Growtize Pulse · ${s.when}`}</T>
            </View>
            <T v="sm" b>{s.title}</T>
            <T v="sm" muted>{s.text}</T>
          </Card>
        ))}
      </View>

      {error ? (
        <Card kind="rose" style={{ marginBottom: 12 }}>
          <T v="sm" b tone="bad" accessibilityRole="alert">{error}</T>
        </Card>
      ) : null}

      <View style={{ gap: 10 }}>
        <Button title={error ? 'Try again' : 'Allow notifications'} onPress={allow} busy={busy} full />
        <Button title="Not now" kind="text" onPress={() => void notificationsDone()} disabled={busy} full />
      </View>
    </ScrollView>
  );
}
