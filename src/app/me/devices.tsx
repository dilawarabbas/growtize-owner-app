import { useState } from 'react';
import { Alert, Switch, View } from 'react-native';
import { useMutation, useQuery, useQueryClient } from '@tanstack/react-query';
import { devices, endDevice, signOutOthers, type Device } from '@/api/auth';
import { LOCK_AFTER_MS } from '@/config';
import { ago, date } from '@/lib/format';
import { AppBar, Button, Card, Empty, ErrorState, List, ListRow, Loading, Pill, Screen, SectionLabel } from '@/ui/components';
import { Icon } from '@/ui/Icon';
import { T } from '@/ui/Text';
import { colors } from '@/ui/theme';

const KEY = ['devices'];

function meta(d: Device): string {
  const where = d.appVersion ? `Growtize Pulse ${d.appVersion} · ` : '';
  return d.current ? `${where}since ${date(d.createdAt)} · active now` : `${where}last used ${ago(d.lastUsedAt)}`;
}

function failure(e: unknown): string {
  const err = e as { code?: string; message?: string };
  if (err.code === 'FINGERPRINT_CANCELLED') return 'Cancelled. Nothing was signed out.';
  if (err.code === 'NETWORK') return 'No connection. Nothing was signed out.';
  return err.message ?? 'Could not sign it out. Try again.';
}

export default function DevicesScreen() {
  const qc = useQueryClient();
  const q = useQuery({ queryKey: KEY, queryFn: devices });
  const [problem, setProblem] = useState<string | null>(null);

  const end = useMutation({
    mutationFn: (d: Device) => endDevice(d.id),
    onMutate: () => setProblem(null),
    onError: (e) => setProblem(failure(e)),
    onSettled: () => qc.invalidateQueries({ queryKey: KEY }),
  });
  const others = useMutation({
    mutationFn: signOutOthers, // Growtize asks for the fingerprint first; the API client handles that
    onMutate: () => setProblem(null),
    onError: (e) => setProblem(failure(e)),
    onSettled: () => qc.invalidateQueries({ queryKey: KEY }),
  });

  const askEnd = (d: Device) =>
    Alert.alert(`Sign out ${d.name}?`, 'It will need the username and password again.', [
      { text: 'Cancel', style: 'cancel' },
      { text: 'Sign out', style: 'destructive', onPress: () => end.mutate(d) },
    ]);
  const askOthers = () =>
    Alert.alert('Sign out every other device?', 'Every other phone and browser will need the username and password again. This phone stays signed in.', [
      { text: 'Cancel', style: 'cancel' },
      { text: 'Sign out others', style: 'destructive', onPress: () => others.mutate() },
    ]);

  const list = q.data ?? [];
  const hasOthers = list.some((d) => !d.current);
  const lockMinutes = Math.round(LOCK_AFTER_MS / 60000);

  return (
    <Screen header={<AppBar title="Devices and security" />} refreshing={q.isRefetching} onRefresh={() => q.refetch()}>
      <SectionLabel>Signed in</SectionLabel>
      {q.isPending ? <Loading /> : null}
      {q.isError && !q.data ? <ErrorState error={q.error} onRetry={() => q.refetch()} /> : null}
      {q.data && !list.length ? <Empty title="No sessions" detail="Nothing is signed in." icon="device" /> : null}
      {list.length ? (
        <List>
          {list.map((d, i) => (
            <ListRow
              key={d.id}
              first={i === 0}
              left={
                <View style={{ width: 40, height: 40, borderRadius: 20, backgroundColor: colors.sunk, alignItems: 'center', justifyContent: 'center' }}>
                  <Icon name="device" size={20} />
                </View>
              }
              title={d.name}
              sub={meta(d)}
              right={
                d.current ? (
                  <Pill tone="ok">This phone</Pill>
                ) : (
                  <Button title="Sign out" kind="text" onPress={() => askEnd(d)} busy={end.isPending && end.variables?.id === d.id} disabled={end.isPending || others.isPending} />
                )
              }
            />
          ))}
        </List>
      ) : null}

      {problem ? (
        <Card kind="rose" tight>
          <T v="sm" b tone="bad" accessibilityRole="alert">{problem}</T>
        </Card>
      ) : null}

      <SectionLabel>Security</SectionLabel>
      <List>
        <ListRow first title="Fingerprint to open the app" sub="Required for the owner" right={<LockedOn label="Fingerprint to open the app" />} />
        <ListRow title="Fingerprint again for money" sub="Approvals, price changes and payments" right={<LockedOn label="Fingerprint again for money" />} />
        <ListRow
          title="Lock when in the background for"
          sub="Then the fingerprint is asked again"
          right={<T v="sm" b num>{`${lockMinutes} minutes`}</T>}
        />
      </List>

      {hasOthers ? <Button title="Sign out every other device" kind="danger" onPress={askOthers} busy={others.isPending} disabled={end.isPending} full /> : null}
      <T v="xs" muted center>To change your password, use the portal on a computer. It signs out every phone and browser.</T>
    </Screen>
  );
}

/** A switch that shows a setting Growtize requires: on, and not changeable here. */
function LockedOn({ label }: { label: string }) {
  return <Switch accessibilityLabel={`${label}, always on`} value disabled trackColor={{ false: colors.line, true: colors.accent }} thumbColor={colors.surface} />;
}
