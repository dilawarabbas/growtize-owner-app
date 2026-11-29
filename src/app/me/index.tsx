import { useState } from 'react';
import { Alert, View } from 'react-native';
import { router, type Href } from 'expo-router';
import { useQuery } from '@tanstack/react-query';
import { useAuth } from '@/auth/AuthProvider';
import { devices } from '@/api/auth';
import { getAlertRules, getNotificationSettings, getTargets, monthName, targetMonths } from '@/api/settings';
import { APP_VERSION } from '@/config';
import { forgetPushToken } from '@/lib/push';
import { date, rsShort, toNumber } from '@/lib/format';
import { AppBar, Button, Card, List, ListRow, Screen } from '@/ui/components';
import { Icon, type IconName } from '@/ui/Icon';
import { T } from '@/ui/Text';
import { colors } from '@/ui/theme';

export default function Me() {
  const { me, signOut } = useAuth();
  const [month] = useState(() => targetMonths().initial);
  const devs = useQuery({ queryKey: ['devices'], queryFn: devices });
  const rules = useQuery({ queryKey: ['alert-rules'], queryFn: getAlertRules });
  const notif = useQuery({ queryKey: ['notification-settings'], queryFn: getNotificationSettings });
  const targets = useQuery({ queryKey: ['targets', month], queryFn: () => getTargets(month) });
  const [leaving, setLeaving] = useState(false);

  const current = devs.data?.find((d) => d.current);
  const rulesOn = rules.data?.rules.filter((r) => r.on).length;
  const n = notif.data;
  const channels = n ? [n.push && 'Push', n.whatsapp && 'WhatsApp', n.email && 'e-mail'].filter(Boolean).join(' and ') || 'All channels off' : null;
  const targetTotal = targets.data?.stores.reduce((t, s) => t + toNumber(s.sales), 0);
  const targetStores = targets.data?.stores.filter((s) => toNumber(s.sales) > 0).length ?? 0;

  const confirmSignOut = () =>
    Alert.alert('Sign out of this phone?', 'You will need your username and password, and your fingerprint again, to use Growtize Pulse here.', [
      { text: 'Cancel', style: 'cancel' },
      {
        text: 'Sign out',
        style: 'destructive',
        onPress: async () => {
          setLeaving(true);
          await forgetPushToken().catch(() => undefined);
          await signOut(); // the AuthGate takes the person to sign-in
        },
      },
    ]);

  return (
    <Screen header={<AppBar title="Me" />} refreshing={devs.isRefetching} onRefresh={() => void Promise.all([devs.refetch(), rules.refetch(), notif.refetch(), targets.refetch()])}>
      <Card style={{ flexDirection: 'row', alignItems: 'center', gap: 14 }}>
        <View style={{ width: 56, height: 56, borderRadius: 28, backgroundColor: colors.accentSoft, alignItems: 'center', justifyContent: 'center' }}>
          <Icon name="user" size={28} color={colors.accentDark} />
        </View>
        <View style={{ flex: 1, gap: 2 }}>
          <T v="h2">{me?.role.name ?? 'Owner'}</T>
          <T v="sm" muted>{me?.role.isOwner ? 'All stores · every right' : (me?.username ?? '')}</T>
          {current ? <T v="xs" muted>{`Signed in on this phone since ${date(current.createdAt)}`}</T> : null}
        </View>
      </Card>

      <List>
        <MenuRow first icon="bell" title="Alert rules" sub={rules.data ? `${rules.data.rules.length} rules · ${rulesOn} on` : 'What Growtize tells you about'} to="/me/alert-rules" />
        <MenuRow
          icon="moon"
          title="Notifications and quiet hours"
          sub={n ? `${channels}${n.quietFrom && n.quietTo ? ` · quiet ${n.quietFrom} to ${n.quietTo}` : ' · no quiet hours'}` : 'How and when alerts reach you'}
          to="/me/notifications"
        />
        <MenuRow
          icon="target"
          title="Monthly targets"
          sub={targets.data ? (targetTotal ? `${monthName(month)}: ${rsShort(targetTotal)} across ${targetStores} ${targetStores === 1 ? 'store' : 'stores'}` : `${monthName(month)}: no target set`) : 'Today shows your pace against these'}
          to="/me/targets"
        />
        <MenuRow icon="shield" title="Devices and security" sub={devs.data ? `${devs.data.length} signed in · fingerprint on` : 'Phones and browsers signed in'} to="/me/devices" />
        <MenuRow icon="history" title="Approval history" sub="What was approved and rejected" to="/approvals/history" />
      </List>

      <Button title="Sign out of this phone" kind="danger" onPress={confirmSignOut} busy={leaving} full />
      <T v="xs" muted center>{`Growtize Pulse ${APP_VERSION.replace(/\.0$/, '')} for Android · portal.growtize.com`}</T>
    </Screen>
  );
}

function MenuRow({ icon, title, sub, to, first }: { icon: IconName; title: string; sub: string; to: Href; first?: boolean }) {
  return (
    <ListRow
      first={first}
      label={`${title}. ${sub}`}
      onPress={() => router.push(to)}
      chevron
      left={
        <View style={{ width: 40, height: 40, borderRadius: 20, backgroundColor: colors.sunk, alignItems: 'center', justifyContent: 'center' }}>
          <Icon name={icon} size={20} />
        </View>
      }
      title={title}
      sub={sub}
    />
  );
}
