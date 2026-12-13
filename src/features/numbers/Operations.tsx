import { View } from 'react-native';
import { useQuery } from '@tanstack/react-query';
import { getCancellations, getCourierScorecard, getFunnel, getReturns, getRunningLow, getSpeed, getStaff, type FunnelReport, type FunnelStep, type RunningLowList, type SpeedReport, type StaffPerformance } from '@/api/numbers';
import type { StoreId } from '@/lib/stores';
import { count, hours, pct, toNumber } from '@/lib/format';
import { Bar, Card, Grid, Row, Tile } from '@/ui/components';
import { T } from '@/ui/Text';
import { colors } from '@/ui/theme';
import { Block, Table } from './parts';
import type { Period } from './period';

type Props = { period: Period; store: StoreId | null };

/** the average of medians, weighted by how many orders each is of (Growtize gives a median per person) */
function weighted(rows: { v: number | null; n: number }[]): number | null {
  const known = rows.filter((r) => r.v !== null && r.n > 0);
  const n = known.reduce((a, r) => a + r.n, 0);
  return n ? known.reduce((a, r) => a + (r.v as number) * r.n, 0) / n : null;
}

export function Operations({ period, store }: Props) {
  const range = { from: period.from, to: period.to, store };
  const k = (part: string) => ['operations', store, period.key, period.to, part];
  const funnel = useQuery({ queryKey: k('funnel'), queryFn: () => getFunnel(range) });
  const staff = useQuery({ queryKey: k('staff'), queryFn: () => getStaff(range) });
  const speed = useQuery({ queryKey: k('speed'), queryFn: () => getSpeed(range) });
  const couriers = useQuery({ queryKey: k('couriers'), queryFn: () => getCourierScorecard(range) });
  const cancels = useQuery({ queryKey: k('cancellations'), queryFn: () => getCancellations(range) });
  const returns = useQuery({ queryKey: k('returns'), queryFn: () => getReturns(range) });
  const low = useQuery({ queryKey: ['operations', 'running-low'], queryFn: getRunningLow });

  return (
    <>
      <Block q={funnel} title="From order to money">
        {(f) => <Funnel f={f} />}
      </Block>

      <Block q={staff} title="Speed">
        {(s) => <Speed s={s} sp={speed.data} deliverDays={couriers.data?.totals.medianDays ?? null} />}
      </Block>

      <Card>
        <T v="eyebrow">Cancelled and returned</T>
        <Grid cols={2}>
          <Tile
            label="Stopped"
            value={cancels.data ? pct(cancels.data.stopped.share) : cancels.isError ? '–' : '…'}
            sub={cancels.data?.byReason[0] ? `cancelled, fake, no answer… top: ${cancels.data.byReason[0].name.toLowerCase()}` : 'cancelled, fake, no answer…'}
          />
          <Tile
            label="Returned"
            value={returns.data ? pct(returns.data.total.returnRate) : returns.isError ? '–' : '…'}
            sub={returns.data ? `${count(returns.data.total.cameBack)} of ${count(returns.data.total.delivered + returns.data.total.cameBack)} finished` : undefined}
          />
        </Grid>
      </Card>

      {staff.data ? <Packers s={staff.data} period={period} /> : null}

      {low.data ? <Stock l={low.data} /> : null}
    </>
  );
}

/** causes that are not a loss yet: the order is still moving or its money is still to come */
const IN_PROGRESS = new Set(['open', 'on_hold', 'with_courier', 'unpaid']);

/** the share of a step's orders that stopped there for good (cancelled, came back, lost…), leaving out those still in progress */
export function lostShare(prev: FunnelStep): number {
  if (!prev.orders) return 0;
  const lost = prev.drops.filter((d) => !IN_PROGRESS.has(d.cause)).reduce((a, d) => a + d.orders, 0);
  return lost / prev.orders;
}

function Funnel({ f }: { f: FunnelReport }) {
  const placed = f.steps[0]?.orders ?? f.placed;
  if (!placed) return null;
  return (
    <Card>
      <T v="eyebrow">From order to money</T>
      {f.steps.map((s, i) => {
        const before = i ? f.steps[i - 1]!.orders : s.orders;
        const drop = i && before ? (before - s.orders) / before : 0;
        // red only when real losses are big; orders still with the courier or money still to come stay grey
        const big = i > 0 && lostShare(f.steps[i - 1]!) > 0.08;
        return (
          <View key={s.key} style={{ gap: 3 }} accessible accessibilityLabel={`${s.name}: ${count(s.orders)} orders${i ? `, ${(drop * 100).toFixed(1)}% fewer than ${f.steps[i - 1]!.name.toLowerCase()}` : ''}`}>
            <Row between>
              <T v="sm">{s.name}</T>
              <T v="sm" num>
                <T v="sm" b num>{count(s.orders)}</T>
                {i ? <T v="xs" color={big ? colors.bad : colors.muted} b={big}>{`  −${(drop * 100).toFixed(1)}%`}</T> : null}
              </T>
            </Row>
            <Bar value={s.orders / placed} />
          </View>
        );
      })}
    </Card>
  );
}

function Speed({ s, sp, deliverDays }: { s: StaffPerformance; sp?: SpeedReport; deliverDays: number | null }) {
  const verify = weighted(s.verifiers.map((v) => ({ v: v.medianHours, n: v.orders })));
  const packMin = weighted(s.packers.map((p) => ({ v: p.medianMinutes, n: p.timed })));
  const fast = sp?.rows.find((r) => r.key === 'lt1');
  const all = sp?.total;
  let note: string | null = null;
  if (fast && all && fast.cancelRate !== null && all.cancelRate !== null && fast.orders && fast.orders < all.orders) {
    note = `Orders verified within an hour are cancelled ${fast.cancelRate < all.cancelRate ? 'less' : 'more'} often (${pct(fast.cancelRate)} against ${pct(all.cancelRate)} for all orders).`;
  }
  return (
    <Card>
      <T v="eyebrow">Speed</T>
      <Grid cols={3}>
        <Tile label="To verify" value={hours(verify)} sub="typical" />
        <Tile label="To pack" value={hours(packMin === null ? null : packMin / 60)} sub="typical" />
        <Tile label="To deliver" value={deliverDays === null ? '–' : `${deliverDays.toFixed(1)} d`} sub="median" />
      </Grid>
      {note ? <T v="xs" muted>{note}</T> : null}
    </Card>
  );
}

function Packers({ s, period }: { s: StaffPerformance; period: Period }) {
  const rows = [...s.packers].sort((a, b) => b.orders - a.orders).slice(0, 8);
  if (!rows.length) return null;
  return (
    <Card>
      <T v="eyebrow">Packing team</T>
      <Table
        head={['Packer', 'Packed', 'Per day', 'Complaints']}
        rows={rows.map((p) => [p.name, count(p.orders), count(Math.round(p.orders / Math.max(1, period.days))), count(p.complaints)])}
        label="Packing team: orders packed, per day and complaints"
      />
    </Card>
  );
}

function Stock({ l }: { l: RunningLowList }) {
  const below = l.short.length + l.needsSupplier.length;
  if (!below) return null;
  const onOrder = [...l.short, ...l.needsSupplier].filter((r) => toNumber(r.onOrder) > 0).length;
  const soon = [...l.short, ...l.needsSupplier].filter((r) => r.daysLeft !== null && r.daysLeft <= 7).sort((a, b) => (a.daysLeft ?? 0) - (b.daysLeft ?? 0));
  return (
    <Card kind="amber">
      <T v="eyebrow" color="#6E4300">Stock</T>
      <T v="sm" color="#3D2A05">
        <T v="sm" b color="#3D2A05">{count(below)}</T>
        {below === 1 ? ' item below minimum' : ' items below minimum'}
        {onOrder ? ` (${count(onOrder)} already on order)` : ''}
        {soon.length ? (
          <>
            {' · '}
            <T v="sm" b color="#3D2A05">{count(soon.length)}</T>
            {` run out within 7 days at the current pace: ${soon.slice(0, 5).map((r) => r.name).join(', ')}${soon.length > 5 ? ' and more' : ''}.`}
          </>
        ) : (
          '.'
        )}
      </T>
    </Card>
  );
}
