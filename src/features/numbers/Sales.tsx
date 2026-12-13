import { useQuery } from '@tanstack/react-query';
import { getSales, getSalesProducts, getSources, type SalesReport, type SourcesReport } from '@/api/numbers';
import { getToday } from '@/api/owner';
import type { StoreId } from '@/lib/stores';
import { count, pct, rs, rsShort, toNumber } from '@/lib/format';
import { View } from 'react-native';
import { Card, Empty, Grid, Row } from '@/ui/components';
import { Legend, PairBars, StackedBar } from '@/ui/charts';
import { T } from '@/ui/Text';
import { colors, type Tone } from '@/ui/theme';
import { Block, delta, LineRow, openDrill, Table } from './parts';
import { daysOf, dm, type Period } from './period';

type Props = { period: Period; store: StoreId | null };

/** Sums a day_store report by day and by store (the one call gives both). */
function split(r: SalesReport) {
  const byDay = new Map<string, number>();
  const byStore = new Map<number, { orders: number; sales: number }>();
  for (const row of r.rows) {
    const [day = '', sid = ''] = row.key.split('|');
    byDay.set(day, (byDay.get(day) ?? 0) + toNumber(row.sales));
    const s = byStore.get(Number(sid)) ?? { orders: 0, sales: 0 };
    byStore.set(Number(sid), { orders: s.orders + row.orders, sales: s.sales + toNumber(row.sales) });
  }
  return { byDay, byStore };
}

export function Sales({ period, store }: Props) {
  const range = { from: period.from, to: period.to, store };
  const prevRange = { from: period.prevFrom, to: period.prevTo, store };
  const cur = useQuery({ queryKey: ['sales', store, period.key, period.to, 'now'], queryFn: () => getSales(range, 'day_store') });
  const prev = useQuery({ queryKey: ['sales', store, period.key, period.to, 'before'], queryFn: () => getSales(prevRange, 'day_store') });
  const sources = useQuery({ queryKey: ['sales', store, period.key, period.to, 'sources'], queryFn: () => getSources(range) });
  const products = useQuery({ queryKey: ['sales', store, period.key, period.to, 'products'], queryFn: () => getSalesProducts(range) });
  // Today is compared up to the same hour last week (the Today screen's own answer, shared cache), not with that whole day
  const today = useQuery({ queryKey: ['today', store], queryFn: () => getToday(store), enabled: period.key === 'today' });
  const soFar = period.key === 'today' ? (today.data?.sales.sameWeekdayLastWeek ?? null) : null;

  return (
    <>
      <Block q={cur} title="Sales">
        {(c) => {
          if (!c.total.orders) return <Empty title="No sales in this period" detail="Orders placed in these days show here." icon="numbers" />;
          const p = prev.data;
          return (
            <>
              <Tiles c={c} p={p} sources={sources.data} period={period} soFar={soFar} />
              <ByDay c={c} p={p} period={period} />
            </>
          );
        }}
      </Block>

      <Block q={sources} title="By channel">
        {(s) => <Channels s={s} />}
      </Block>

      {cur.data && !store ? <ByStore c={cur.data} p={prev.data} period={period} /> : null}

      <Block q={products} title="Top products">
        {(pr) => (
          <Card>
            <T v="eyebrow">Top products</T>
            {pr.rows.length ? (
              <View>
                {pr.rows.slice(0, 5).map((r, i) => (
                  <LineRow
                    key={`${r.productId ?? r.name}`}
                    first={i === 0}
                    title={r.name}
                    right={
                      <Row gap={12}>
                        <T v="sm" num muted>{count(r.qty)}</T>
                        <T v="sm" num b>{rsShort(r.amount)}</T>
                      </Row>
                    }
                    label={`${r.name}: ${count(r.qty)} sold for ${rs(r.amount)}. Opens its finished orders.`}
                    onPress={() =>
                      openDrill({
                        title: r.name,
                        sub: `Finished orders · ${period.label}`,
                        source: 'realised-profit',
                        from: period.from,
                        to: period.to,
                        store,
                        by: 'product',
                        key: r.productId !== null ? String(r.productId) : `item:${r.name}`,
                      })
                    }
                  />
                ))}
              </View>
            ) : (
              <T v="sm" muted>Nothing sold in this period.</T>
            )}
          </Card>
        )}
      </Block>
    </>
  );
}

function Tiles({ c, p, sources, period, soFar }: { c: SalesReport; p?: SalesReport; sources?: SourcesReport; period: Period; soFar: { orders: number; sales: string } | null }) {
  const sales = toNumber(c.total.sales);
  const avg = c.total.orders ? sales / c.total.orders : 0;
  // Today: against last week up to this hour; with that not read, no change is shown rather than one against a whole day
  const before = period.key === 'today' ? soFar : p ? { orders: p.total.orders, sales: p.total.sales } : null;
  const pSales = before ? toNumber(before.sales) : 0;
  const pOrders = before?.orders ?? 0;
  const pAvg = pOrders ? pSales / pOrders : 0;
  const vs = period.key === 'today' ? 'vs same time last week' : period.vs;
  const dSales = before ? delta(sales, pSales) : null;
  const dOrders = before ? delta(c.total.orders, pOrders) : null;
  const dAvg = before ? delta(avg, pAvg) : null;
  const repeat = sources?.total.repeatRate;
  const tile = (label: string, value: string, sub?: { text: string; tone?: Tone } | null, plain?: string) => (
    <Card tight>
      <T v="xs" muted>{label}</T>
      <T v="kpi" numberOfLines={1} adjustsFontSizeToFit>{value}</T>
      {sub ? <T v="xs" b tone={sub.tone}>{sub.text}</T> : <T v="xs" muted>{plain ?? ' '}</T>}
    </Card>
  );
  return (
    <Grid cols={2}>
      {tile('Sales', rsShort(sales), dSales ? { text: `${dSales.text} ${vs}`, tone: dSales.tone } : null)}
      {tile('Orders', count(c.total.orders), dOrders)}
      {tile('Average order', rs(avg), dAvg)}
      {tile('Returning customers', repeat === null || repeat === undefined ? '–' : pct(repeat, 0), null, 'of orders')}
    </Grid>
  );
}

function ByDay({ c, p, period }: { c: SalesReport; p?: SalesReport; period: Period }) {
  const days = daysOf(period.from, period.to);
  if (days.length < 2) return null;
  const now = split(c).byDay;
  const before = p ? split(p).byDay : null;
  const prevDays = daysOf(period.prevFrom, period.prevTo);
  const nowVals = days.map((d) => now.get(d) ?? 0);
  const prevVals = before ? days.map((_, i) => before.get(prevDays[i] ?? '') ?? 0) : undefined;
  const mid = days[Math.floor((days.length - 1) / 2)]!;
  return (
    <Card>
      <Row between>
        <T v="eyebrow">Sales by day</T>
        <Legend items={[{ label: period.nowName, color: colors.accent }, ...(prevVals ? [{ label: period.prevName, color: colors.chartPrev }] : [])]} />
      </Row>
      <PairBars
        height={120}
        now={nowVals}
        prev={prevVals}
        label={`Daily sales, ${period.nowName} against ${period.prevName}. ${period.nowName} ${rs(c.total.sales)}${p ? `, ${period.prevName} ${rs(p.total.sales)}` : ''}. Best day ${rs(Math.max(...nowVals))}.`}
      />
      <Row between>
        <T v="xs" muted>{dm(days[0]!)}</T>
        <T v="xs" muted>{dm(mid)}</T>
        <T v="xs" muted>{dm(days[days.length - 1]!)}</T>
      </Row>
    </Card>
  );
}

const CHANNELS = [
  { key: 'website', label: 'Website', color: colors.viz.website },
  { key: 'phone', label: 'Phone', color: colors.viz.phone },
  { key: 'whatsapp', label: 'WhatsApp', color: colors.viz.whatsapp },
  { key: 'agent', label: 'AI agents', color: colors.viz.agent },
  { key: 'other', label: 'Other', color: colors.viz.unknown },
] as const;

function Channels({ s }: { s: SourcesReport }) {
  const sums: Record<string, number> = {};
  for (const r of s.rows) {
    const k = r.key.startsWith('agent:') ? 'agent' : ['website', 'phone', 'whatsapp'].includes(r.key) ? r.key : 'other';
    sums[k] = (sums[k] ?? 0) + toNumber(r.amount);
  }
  const total = Object.values(sums).reduce((a, b) => a + b, 0);
  if (!total) return null;
  const parts = CHANNELS.map((c) => ({ ...c, value: sums[c.key] ?? 0, share: Math.round(((sums[c.key] ?? 0) / total) * 100) })).filter((c) => c.value > 0);
  const words = parts.map((c) => `${c.label} ${c.share}%`).join(', ');
  return (
    <Card>
      <T v="eyebrow">By channel</T>
      <T v="xs" muted>Orders placed, cancelled ones included.</T>
      <StackedBar parts={parts.map((c) => ({ value: c.value, color: c.color }))} label={`Sales by channel: ${words}`} />
      <Legend items={parts.map((c) => ({ label: `${c.label} ${c.share}%`, color: c.color }))} />
    </Card>
  );
}

function ByStore({ c, p, period }: { c: SalesReport; p?: SalesReport; period: Period }) {
  const now = split(c).byStore;
  const before = p ? split(p).byStore : null;
  const rows = c.stores
    .filter((s) => now.has(s.id))
    .map((s) => {
      const n = now.get(s.id)!;
      const d = before ? delta(n.sales, before.get(s.id)?.sales ?? 0, 0) : null;
      return [s.name, count(n.orders), rsShort(n.sales), d ? { text: d.text, tone: d.tone } : { text: '–', muted: true }];
    });
  if (rows.length < 2) return null;
  return (
    <Card>
      <T v="eyebrow">By store</T>
      <Table head={['Store', 'Orders', 'Sales', `vs ${period.prevName}`]} rows={rows} label="Sales by store" />
    </Card>
  );
}
