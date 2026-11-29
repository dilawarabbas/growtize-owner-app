import { useState } from 'react';
import { View } from 'react-native';
import { useSafeAreaInsets } from 'react-native-safe-area-context';
import { useAuth } from '@/auth/AuthProvider';
import { date, time } from '@/lib/format';
import { Button, Card, KV } from '@/ui/components';
import { Icon } from '@/ui/Icon';
import { T } from '@/ui/Text';
import { colors } from '@/ui/theme';

const WHY: Record<'expired' | 'revoked' | 'signedOut', string> = {
  revoked: 'Signed out from the portal',
  expired: 'Password changed, or not used for 7 days',
  signedOut: 'You signed out',
};

/** The session ended on its own (status "sessionEnded"). */
export default function SignedOut() {
  const { endedWhy, goToSignIn } = useAuth();
  const insets = useSafeAreaInsets();
  const [endedAt] = useState(() => new Date());

  return (
    <View style={{ flex: 1, backgroundColor: colors.surface, paddingTop: insets.top + 120, paddingBottom: insets.bottom + 32, paddingHorizontal: 24 }}>
      <View style={{ alignItems: 'center', gap: 14 }}>
        <View style={{ width: 88, height: 88, borderRadius: 44, backgroundColor: colors.warnSofter, alignItems: 'center', justifyContent: 'center' }}>
          <Icon name="lock" size={40} color={colors.warn} strokeWidth={1.8} />
        </View>
        <T v="h1" accessibilityRole="header" center>You were signed out</T>
        <T v="sm" muted center style={{ maxWidth: 300 }}>
          This phone’s session ended. That happens when the password is changed or reset, the phone is signed out from the portal, or after 7 days.
        </T>
      </View>

      <Card tight style={{ marginTop: 28 }}>
        <KV k="Ended" v={<T v="sm" b num>{`${date(endedAt)} · ${time(endedAt)}`}</T>} />
        <KV k="Why" v={<T v="sm" b style={{ flexShrink: 1, textAlign: 'right' }}>{WHY[endedWhy ?? 'expired']}</T>} />
      </Card>

      <View style={{ flex: 1 }} />
      <View style={{ gap: 10 }}>
        <Button title="Sign in again" onPress={goToSignIn} full />
        <T v="xs" muted center>Didn’t do this yourself? Change your password from the portal now.</T>
      </View>
    </View>
  );
}
