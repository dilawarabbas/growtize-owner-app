import { useEffect, useMemo, useState } from 'react';
import { Pressable, View } from 'react-native';
import { router } from 'expo-router';
import { useSafeAreaInsets } from 'react-native-safe-area-context';
import { useMutation, useQuery, useQueryClient } from '@tanstack/react-query';
import { applyOutcomes, getOwnerCouriers, type ApplyResult, type Outcome, type ProposedGroup } from '@/api/couriers';
import { ApiError } from '@/api/client';
import { count, time } from '@/lib/format';
import { useStore } from '@/lib/stores';
import { periodRange } from '@/features/couriers/Overview';
import { CheckBox } from '@/features/couriers/ui';
import { actionError, OUTCOME, OUTCOME_STATUS, outcomeNote, plural } from '@/features/couriers/util';
import { AppBar, Button, Card, Empty, ErrorState, Loading, Pill, Row, Screen, Stack } from '@/ui/components';
import { Icon } from '@/ui/Icon';
import { T } from '@/ui/Text';
import { colors, TOUCH } from '@/ui/theme';

/** A group the apply route takes (the summary also counts cancelled / moving / unclear, which are not applied). */
type Group = ProposedGroup & { outcome: Outcome };
const applicable = (g: ProposedGroup): g is Group => g.outcome === 'delivered' || g.outcome === 'returned' || g.outcome === 'lost';
const groupKey = (g: ProposedGroup) => `${g.courierAccountId}:${g.outcome}`;

type Done = { applied: number; skipped: ApplyResult['skipped']; failed: { group: Group; message: string }[] };

/** The outcomes the couriers report, in groups to tick and apply. Nothing closes until it is applied here. */
export default function ApplyOutcomesScreen() {
  const insets = useSafeAreaInsets();
  const qc = useQueryClient();
  const [store] = useStore();
  // the same answer the Overview's default period loads, so it usually comes from the cache
  const q = useQuery({ queryKey: ['couriers', store, '30d'], queryFn: () => getOwnerCouriers({ ...periodRange('30d'), store }) });
  const groups = useMemo(() => (q.data?.groups ?? []).filter(applicable).filter((g) => g.parcels > 0), [q.data]);
  const [off, setOff] = useState<Record<string, boolean>>({});
  const [seeded, setSeeded] = useState(false);
  const [done, setDone] = useState<Done | null>(null);

  // lost groups start unticked: a claim goes to the courier, so they are checked first
  useEffect(() => {
    if (seeded || !groups.length) return;
    setOff(Object.fromEntries(groups.filter((g) => g.outcome === 'lost').map((g) => [groupKey(g), true])));
    setSeeded(true);
  }, [groups, seeded]);

  const ticked = groups.filter((g) => !off[groupKey(g)]);
  const total = ticked.reduce((a, g) => a + g.parcels, 0);

  const apply = useMutation({
    mutationFn: async (list: Group[]): Promise<Done> => {
      const out: Done = { applied: 0, skipped: [], failed: [] };
      // One group at a time, each as { group: { courierAccountId, outcome } }: the contract's groups carry no order
      // ids (and the per-parcel tracking list is not open to the phone), so the grouped apply is used at any size.
      // The client asks for the fingerprint on the first call; the confirmation then covers the rest.
      for (let i = 0; i < list.length; i++) {
        const g = list[i]!;
        try {
          const r = await applyOutcomes({ group: { courierAccountId: g.courierAccountId, outcome: g.outcome } });
          out.applied += r.applied.length;
          out.skipped.push(...r.skipped);
        } catch (e) {
          // nothing applied yet and the fingerprint was refused or missing: stop and let the owner try again
          if (out.applied === 0 && !out.failed.length && e instanceof ApiError && (e.code === 'FINGERPRINT_FAILED' || e.code === 'FINGERPRINT_NEEDED')) throw e;
          out.failed.push({ group: g, message: actionError(e) });
        }
      }
      return out;
    },
    onSuccess: (r) => setDone(r),
    onSettled: () => {
      qc.invalidateQueries({ queryKey: ['couriers'] });
      qc.invalidateQueries({ queryKey: ['parcels'] });
      qc.invalidateQueries({ queryKey: ['today'] });
    },
  });

  const checked = q.data?.lastCheck?.at;
  const sub = `What the couriers report${checked ? ` · checked ${time(checked)}` : ''}`;

  if (done) {
    return (
      <Screen header={<AppBar title="Apply outcomes" sub={sub} />}>
        <Card style={{ alignItems: 'center', paddingVertical: 24 }}>
          <View style={{ width: 72, height: 72, borderRadius: 36, backgroundColor: done.failed.length ? colors.warnSoft : colors.okSoft, alignItems: 'center', justifyContent: 'center' }}>
            <Icon name={done.failed.length ? 'alert' : 'check'} size={36} color={done.failed.length ? colors.warn : colors.ok} strokeWidth={2.4} />
          </View>
          <T v="h2" center accessibilityRole="header">{`${plural(done.applied, 'parcel')} applied`}</T>
          <T v="sm" muted center>Their orders are closed. Delivered COD stays owed until the courier pays it.</T>
        </Card>
        {done.skipped.length ? (
          <Card kind="amber">
            <T v="eyebrow" color={colors.warn}>{`${plural(done.skipped.length, 'parcel')} left as they were`}</T>
            {done.skipped.slice(0, 8).map((s) => (
              <T key={s.orderId} v="sm">{`Order ${s.orderId}: ${s.reason}`}</T>
            ))}
            {done.skipped.length > 8 ? <T v="xs" muted>{`and ${count(done.skipped.length - 8)} more`}</T> : null}
          </Card>
        ) : null}
        {done.failed.length ? (
          <Card kind="rose">
            <T v="eyebrow" color={colors.bad}>Not applied</T>
            {done.failed.map((f) => (
              <T key={groupKey(f.group)} v="sm">{`${OUTCOME[f.group.outcome].label} per ${f.group.courier} (${count(f.group.parcels)}): ${f.message}`}</T>
            ))}
          </Card>
        ) : null}
        <Button title="Back to couriers" onPress={() => (router.canGoBack() ? router.back() : router.replace('/(tabs)/couriers'))} />
      </Screen>
    );
  }

  const bar = groups.length ? (
    <View style={{ backgroundColor: colors.surface, borderTopWidth: 1, borderTopColor: colors.line, paddingTop: 12, paddingHorizontal: 16, paddingBottom: 20 + insets.bottom, flexDirection: 'row', alignItems: 'center', gap: 12 }}>
      <View style={{ flex: 1 }} accessibilityLiveRegion="polite">
        <T v="body" b>{`${count(total)} parcels ticked`}</T>
        <T v="xs" muted>{plural(ticked.length, 'group')}</T>
      </View>
      <Button title="Apply" busy={apply.isPending} disabled={!ticked.length} onPress={() => apply.mutate(ticked)} />
    </View>
  ) : null;

  return (
    <Screen header={<AppBar title="Apply outcomes" sub={sub} />} footer={bar} refreshing={q.isRefetching} onRefresh={() => q.refetch()}>
      <T v="sm" muted>Nothing closes until you apply it. Delivered COD stays owed until the courier pays it.</T>
      {q.isPending ? <Loading /> : null}
      {q.isError && !q.data ? <ErrorState error={q.error} onRetry={() => q.refetch()} /> : null}
      {q.data && !groups.length ? <Empty title="Nothing to apply" detail="No courier has reported a final outcome waiting to be applied." /> : null}
      {apply.isError ? (
        <Card tight kind="rose">
          <T v="sm" tone="bad">{actionError(apply.error)}</T>
        </Card>
      ) : null}
      <Stack gap={10}>
        {groups.map((g) => {
          const k = groupKey(g);
          const on = !off[k];
          const o = OUTCOME[g.outcome];
          return (
            <View key={k} style={{ flexDirection: 'row', alignItems: 'stretch', backgroundColor: colors.surface, borderWidth: 1, borderColor: colors.line, borderRadius: 16, overflow: 'hidden' }}>
              <Pressable
                accessibilityRole="checkbox"
                accessibilityState={{ checked: on }}
                accessibilityLabel={`${o.label} per ${g.courier}, ${plural(g.parcels, 'parcel')}. ${outcomeNote(g.outcome, g.courier)}`}
                onPress={() => setOff({ ...off, [k]: on })}
                style={({ pressed }) => [{ flex: 1, flexDirection: 'row', alignItems: 'center', gap: 12, paddingVertical: 12, paddingLeft: 14, minHeight: TOUCH }, pressed && { backgroundColor: colors.surface2 }]}
              >
                <CheckBox on={on} />
                <View style={{ flex: 1, gap: 2 }}>
                  <Row gap={6} wrap>
                    <Pill tone={o.tone}>{o.label}</Pill>
                    <T v="xs" muted>{`per ${g.courier}`}</T>
                  </Row>
                  <T v="sm" color={colors.fg2}>{outcomeNote(g.outcome, g.courier)}</T>
                </View>
              </Pressable>
              <Pressable
                accessibilityRole="link"
                accessibilityLabel={`See the ${plural(g.parcels, 'parcel')}: ${o.label} per ${g.courier}`}
                onPress={() => router.push({ pathname: '/(tabs)/couriers', params: { tab: 'parcels', status: OUTCOME_STATUS[g.outcome], courier: String(g.courierAccountId) } })}
                style={({ pressed }) => [{ minWidth: 72, alignItems: 'flex-end', justifyContent: 'center', paddingHorizontal: 14, paddingVertical: 12 }, pressed && { backgroundColor: colors.surface2 }]}
              >
                <T v="kpi" style={{ fontSize: 20 }}>{count(g.parcels)}</T>
                <T v="xs" b color={colors.accent}>See them</T>
              </Pressable>
            </View>
          );
        })}
      </Stack>
    </Screen>
  );
}
