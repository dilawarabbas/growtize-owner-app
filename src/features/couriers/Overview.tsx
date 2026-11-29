import { useState, type ReactNode } from 'react';
import { Pressable, View } from 'react-native';
import { router } from 'expo-router';
import { useQuery } from '@tanstack/react-query';
import { getAnalytics, getCourierLearning, getOwnerCouriers, getParcels, type LearningCity, type OwnerCouriers, type ParcelBucket, type ParcelStatus } from '@/api/couriers';
import { count, toNumber } from '@/lib/format';
import { storeName, useStore } from '@/lib/stores';
import { Legend, StackedBar } from '@/ui/charts';
import { Card, CardHead, Chip, ChipRow, ErrorState, Grid, Loading, Row, Screen, Stack, Tile } from '@/ui/components';
import { T } from '@/ui/Text';
import { colors } from '@/ui/theme';
import { GroupedBars, Table } from './ui';
import { addDays, daysBetween, pctText, pkDay, plural, pts, when } from './util';

export type Period = '7d' | '30d' | '3m' | 'year';
const PERIODS: { key: Period; label: string; sub: string }[] = [
  { key: '7d', label: '7 days', sub: 'dispatched in the last 7 days' },
  { key: '30d', label: '30 days', sub: 'dispatched in the last 30 days' },
  { key: '3m', label: '3 months', sub: 'dispatched in the last 3 months' },
  { key: 'year', label: 'This year', sub: 'dispatched this year' },
];

/** The period as Pakistan days, both ends included (as /courier-tracking/analytics counts them). */
export function periodRange(p: Period): { from: string; to: string } {
  const to = pkDay(0);
  if (p === 'year') return { from: `${to.slice(0, 4)}-01-01`, to };
  return { from: pkDay(p === '7d' ? -6 : p === '30d' ? -29 : -90), to };
}

const MONTHS = ['Jan', 'Feb', 'Mar', 'Apr', 'May', 'Jun', 'Jul', 'Aug', 'Sep', 'Oct', 'Nov', 'Dec'];
const monthName = (key: string) => MONTHS[Number(key.slice(5, 7)) - 1] ?? key;
/** Rs 0.94 m, as the design's table shows owed COD */
const rsM = (v: number) => `Rs ${(v / 1_000_000).toFixed(2)} m`;

export function Overview({ header, openParcels }: { header: (sub: string) => ReactNode; openParcels: (s: ParcelStatus | null) => void }) {
  const [store] = useStore();
  const [period, setPeriod] = useState<Period>('30d');
  const range = periodRange(period);
  const q = useQuery({ queryKey: ['couriers', store, period], queryFn: () => getOwnerCouriers({ ...range, store }) });
  // "best courier there" for the worst cities; its own call, so the screen still shows without it
  const learning = useQuery({ queryKey: ['courier-learning'], queryFn: getCourierLearning, staleTime: 3600_000 });
  // the period before, for "+1.4 pts": /courier-tracking/analytics has no store filter, so only for all stores
  const len = daysBetween(range.from, range.to) + 1;
  const before = { from: addDays(range.from, -len), to: addDays(range.from, -1) };
  const prev = useQuery({ queryKey: ['courier-analytics', before.from, before.to], queryFn: () => getAnalytics(before), enabled: store === null, staleTime: 3600_000 });
  // "with the courier now": the Parcels counts (last 30 days' parcels by latest courier status)
  const now = useQuery({
    queryKey: ['parcels', 'counts', store],
    queryFn: () => getParcels({ days: 30, status: null, courier: null, city: null, store, codUnpaid: false, q: '' }, 0),
    select: (p) => p.counts,
  });
  const sub = `${storeName(store)} · ${PERIODS.find((p) => p.key === period)!.sub}`;

  return (
    <Screen header={header(sub)} padded={false} refreshing={q.isRefetching} onRefresh={() => q.refetch()}>
      <ChipRow>
        {PERIODS.map((p) => (
          <Chip key={p.key} label={p.label} on={p.key === period} onPress={() => setPeriod(p.key)} />
        ))}
      </ChipRow>
      <Stack style={{ paddingHorizontal: 16 }}>
        {q.isPending ? <Loading /> : null}
        {q.isError && !q.data ? <ErrorState error={q.error} onRetry={() => q.refetch()} /> : null}
        {q.data ? <Body d={q.data} prev={store === null ? (prev.data?.totals ?? null) : null} counts={now.data ?? null} cities={learning.data?.cities ?? []} openParcels={openParcels} /> : null}
      </Stack>
    </Screen>
  );
}

function Body({ d, prev, counts, cities, openParcels }: { d: OwnerCouriers; prev: ParcelBucket | null; counts: Record<ParcelStatus, number> | null; cities: LearningCity[]; openParcels: (s: ParcelStatus | null) => void }) {
  const t = d.analytics.totals;
  const dChange = pts(t.deliveredPct, prev?.deliveredPct);
  const rChange = pts(t.returnedPct, prev?.returnedPct);
  const dUp = (t.deliveredPct ?? 0) >= (prev?.deliveredPct ?? 0);
  const rDown = (t.returnedPct ?? 0) <= (prev?.returnedPct ?? 0);
  const pctOf = (n: number) => (t.booked ? `${((n / t.booked) * 100).toFixed(1)}%` : '0%');

  // By courier: COD owed comes from COD ageing (per courier account name), added up per company
  const owedBy = (c: OwnerCouriers['analytics']['companies'][number]) => {
    const names = new Set([c.name, ...c.accounts.map((a) => a.name)]);
    return d.codAgeing.rows.filter((r) => names.has(r.courier)).reduce((a, r) => a + toNumber(r.total.amount), 0);
  };
  const bestDelivered = Math.max(...d.analytics.companies.map((c) => c.deliveredPct ?? 0));

  // month by month: analytics has months for all couriers together (not per courier), the last six
  const series = d.analytics.months.length ? [{ name: 'All couriers', color: colors.accent, months: d.analytics.months.slice(-6) }] : [];
  const monthKeys = series[0]?.months.map((m) => m.month) ?? [];
  const allVals = series.flatMap((x) => x.months.map((m) => m.deliveredPct).filter((v): v is number => v !== null));
  const floor = allVals.length ? Math.max(0, Math.floor((Math.min(...allVals) - 10) / 10) * 10) : 0;

  // worst cities for returns, with the courier that did best there (courier choice learning)
  const worst = d.analytics.cities
    .filter((c) => c.returnedPct !== null && c.known >= 20)
    .sort((a, b) => (b.returnedPct ?? 0) - (a.returnedPct ?? 0))
    .slice(0, 3);
  const bestThere = (city: string) => {
    const c = cities.find((x) => x.city.toLowerCase() === city.toLowerCase());
    if (!c) return '–';
    const judged = c.couriers.filter((x) => x.judged && x.returnPct !== null);
    const best = (c.best && judged.find((x) => x.accountId === c.best!.accountId)) ?? [...judged].sort((a, b) => (a.returnPct ?? 0) - (b.returnPct ?? 0))[0];
    return best ? `${best.name} ${pctText(best.returnPct)}` : '–';
  };

  const c = counts;
  const waiting = d.groups.filter((g) => g.outcome === 'delivered' || g.outcome === 'returned' || g.outcome === 'lost').reduce((a, g) => a + g.parcels, 0);
  const last = d.lastCheck;

  return (
    <>
      <Card>
        <Row between>
          <T v="eyebrow">{`${count(t.booked)} parcels booked`}</T>
          <T v="xs" muted>rates: finished parcels only</T>
        </Row>
        <Grid cols={3}>
          <Stack gap={0}>
            <T v="kpi" tone="ok">{pctText(t.deliveredPct)}</T>
            <T v="xs" muted>delivered</T>
            {dChange ? <T v="xs" b tone={dUp ? 'ok' : 'bad'}>{dChange}</T> : null}
          </Stack>
          <Stack gap={0}>
            <T v="kpi">{pctText(t.returnedPct)}</T>
            <T v="xs" muted>returned</T>
            {rChange ? <T v="xs" b tone={rDown ? 'ok' : 'bad'}>{rChange}</T> : null}
          </Stack>
          <Stack gap={0}>
            <T v="kpi">{t.medianDays === null ? '–' : `${t.medianDays} d`}</T>
            <T v="xs" muted>to deliver</T>
            <T v="xs" muted>median</T>
          </Stack>
        </Grid>
        <StackedBar
          height={10}
          parts={[
            { value: t.delivered, color: colors.accent },
            { value: t.returned, color: colors.viz.returned },
            { value: t.unknown, color: colors.viz.unknown },
            { value: t.lost, color: colors.bad },
            { value: t.cancelled, color: colors.line2 },
          ]}
          label={`Parcels: delivered ${pctOf(t.delivered)}, returned ${pctOf(t.returned)}, unknown ${pctOf(t.unknown)}, lost ${pctOf(t.lost)}`}
        />
        <Legend
          items={[
            { label: `Delivered ${count(t.delivered)}`, color: colors.accent },
            { label: `Returned ${count(t.returned)}`, color: colors.viz.returned },
            { label: `Unknown ${count(t.unknown)}`, color: colors.viz.unknown },
            { label: `Lost ${count(t.lost)}`, color: colors.bad },
            ...(t.cancelled ? [{ label: `Cancelled ${count(t.cancelled)}`, color: colors.line2 }] : []),
          ]}
        />
      </Card>

      {d.analytics.companies.length ? (
        <Card>
          <T v="eyebrow">By courier</T>
          <Table
            label="Parcels, delivered and returned rates, median days and COD owed by courier"
            cols={[{ title: 'Courier', flex: 1.4 }, { title: 'Parcels', flex: 1.1 }, { title: 'Deliv.' }, { title: 'Ret.' }, { title: 'Days', flex: 0.8 }, { title: 'COD owed', flex: 1.5 }]}
            rows={d.analytics.companies.map((c) => [
              { text: c.name, b: true },
              count(c.booked),
              c.deliveredPct !== null && c.deliveredPct === bestDelivered && d.analytics.companies.length > 1 ? { text: pctText(c.deliveredPct), tone: 'ok' } : pctText(c.deliveredPct),
              c.returnedPct !== null && c.returnedPct > 10 ? { text: pctText(c.returnedPct), tone: 'bad' } : pctText(c.returnedPct),
              c.medianDays === null ? '–' : c.medianDays.toFixed(1),
              rsM(owedBy(c)),
            ])}
          />
        </Card>
      ) : null}

      {series.length ? (
        <Card>
          <Row between wrap>
            <T v="eyebrow">Delivered, month by month</T>
            <Legend items={series.map((x) => ({ label: x.name, color: x.color }))} />
          </Row>
          <GroupedBars
            height={90}
            floor={floor}
            labels={monthKeys.map(monthName)}
            series={series.map((x) => ({ name: x.name, color: x.color, values: x.months.map((m) => m.deliveredPct) }))}
            label={`Delivered percentage by month, ${monthKeys.map(monthName).join(' to ')}: ${series.map((x) => `${x.name} ${x.months.map((m) => pctText(m.deliveredPct)).join(', ')}`).join('; ')}`}
          />
        </Card>
      ) : null}

      {worst.length ? (
        <Card>
          <T v="eyebrow">Worst cities for returns</T>
          <Table
            label="Cities with the most returns, and the courier that does best there"
            cols={[{ title: 'City', flex: 1.2 }, { title: 'Parcels', flex: 0.9 }, { title: 'Returned', flex: 1 }, { title: 'Best courier there', flex: 1.8 }]}
            rows={worst.map((c) => [c.city, count(c.booked), { text: pctText(c.returnedPct), tone: 'bad' }, bestThere(c.city)])}
          />
        </Card>
      ) : null}

      <Card>
        <Pressable accessibilityRole="button" accessibilityLabel="All parcels" onPress={() => openParcels(null)} style={{ minHeight: 32, justifyContent: 'center' }} hitSlop={{ top: 8, bottom: 8 }}>
          <CardHead title="With the courier now" link="All parcels" />
        </Pressable>
        <Grid cols={2}>
          <TileLink label="In transit" n={c?.in_transit} onPress={() => openParcels('in_transit')} />
          <TileLink label="Out for delivery" n={c?.out_for_delivery} onPress={() => openParcels('out_for_delivery')} />
          <TileLink label="Coming back" n={c?.coming_back} onPress={() => openParcels('coming_back')} />
          <TileLink label="No news" n={c?.no_news} warn={(c?.no_news ?? 0) > 0} onPress={() => openParcels('no_news')} />
        </Grid>
        {waiting ? (
          <Card kind="mint" tight onPress={() => router.push('/apply-outcomes')} label={`${plural(waiting, 'parcel')} have an outcome from the courier. Review`} style={{ flexDirection: 'row', alignItems: 'center', gap: 8, minHeight: 48 }}>
            <T v="sm" color={colors.onAccentSoft} style={{ flex: 1 }}>
              <T v="sm" b color={colors.onAccentSoft}>{plural(waiting, 'parcel')}</T>
              {waiting === 1 ? ' has an outcome from the courier, waiting to be applied.' : ' have an outcome from the courier, waiting to be applied.'}
            </T>
            <T v="sm" b color={colors.accent}>Review</T>
          </Card>
        ) : null}
        <T v="xs" muted>
          {last ? `Last check with couriers ${when(last.at).replace(/^Today /, '')}` : 'Not checked with the couriers yet'}
          {d.refusing.map((r) => (
            <T key={r.courierAccountId} v="xs" b tone="warn">{` · ${r.courier} refuses tracking`}</T>
          ))}
        </T>
      </Card>
    </>
  );
}

function TileLink({ label, n, warn, onPress }: { label: string; n: number | undefined; warn?: boolean; onPress: () => void }) {
  const v = n === undefined ? '–' : count(n);
  return (
    <Pressable accessibilityRole="button" accessibilityLabel={`${label}: ${v}. Show them`} onPress={onPress} style={({ pressed }) => [{ minHeight: 48 }, pressed && { opacity: 0.8 }]}>
      <View pointerEvents="none">
        {warn ? (
          <View style={{ backgroundColor: colors.warnSoft, borderRadius: 12, paddingVertical: 10, paddingHorizontal: 12, gap: 2 }}>
            <T v="xs" color="#6E4300">{label}</T>
            <T v="kpi" tone="warn">{v}</T>
          </View>
        ) : (
          <Tile label={label} value={v} />
        )}
      </View>
    </Pressable>
  );
}
