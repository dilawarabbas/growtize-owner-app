import { useQuery } from '@tanstack/react-query';
import { getProfitAndLoss, getRealisedProfit, type ProfitAndLoss, type RealisedSummary } from '@/api/numbers';
import type { StoreId } from '@/lib/stores';
import { count, pct, rs, rsShort, toNumber } from '@/lib/format';
import { View } from 'react-native';
import { Card, Grid, Pill, Row, Tile } from '@/ui/components';
import { ValueBars } from '@/ui/charts';
import { T } from '@/ui/Text';
import { colors } from '@/ui/theme';
import { Block, LineRow, openDrill, Table, type Cell } from './parts';
import { pkToday, type Period } from './period';

type Props = { period: Period; store: StoreId | null };

const MONTH_SHORT = ['Jan', 'Feb', 'Mar', 'Apr', 'May', 'Jun', 'Jul', 'Aug', 'Sep', 'Oct', 'Nov', 'Dec'];
/** the first day of the month five months before this one: six months of net profit */
function sixMonthsFrom(today: string): string {
  const y = Number(today.slice(0, 4));
  const m0 = Number(today.slice(5, 7)) - 1 - 5;
  return new Date(Date.UTC(y, m0, 1)).toISOString().slice(0, 10);
}

export function Profit({ period, store }: Props) {
  const range = { from: period.from, to: period.to, store };
  const today = pkToday();
  const pl = useQuery({ queryKey: ['profit', store, period.key, period.to, 'pl'], queryFn: () => getProfitAndLoss(range) });
  const months = useQuery({ queryKey: ['profit', store, 'months', today], queryFn: () => getProfitAndLoss({ from: sixMonthsFrom(today), to: today, store }) });
  const realised = useQuery({ queryKey: ['profit', store, period.key, period.to, 'realised'], queryFn: () => getRealisedProfit(range, 'city_courier') });

  return (
    <>
      <Block q={pl} title="Net profit">
        {(d) => <NetProfit d={d} period={period} />}
      </Block>
      <Block q={months} title="Net profit by month">
        {(d) => <ByMonth d={d} />}
      </Block>
      <Block q={realised} title="What finished orders earned before marketing">
        {(d) => (
          <>
            <Earned d={d} />
            <Losses d={d} period={period} store={store} />
          </>
        )}
      </Block>
    </>
  );
}

function NetProfit({ d, period }: { d: ProfitAndLoss; period: Period }) {
  const income = toNumber(d.totals.income);
  const net = toNumber(d.totals.netProfit);
  const c = d.completeness;
  const pill = c.provisional ? { tone: 'warn' as const, text: 'Provisional' } : !c.costOfSaleKnown ? { tone: 'warn' as const, text: 'No separate cost of sale' } : { tone: 'ok' as const, text: 'From the books' };
  // expenses by their group, the biggest three named, the rest together
  const groups = new Map<string, number>();
  for (const e of d.expenses) groups.set(e.group ?? e.name, (groups.get(e.group ?? e.name) ?? 0) + toNumber(e.amount));
  const sorted = [...groups].sort((a, b) => b[1] - a[1]);
  const named = sorted.slice(0, 3);
  const rest = sorted.slice(3);
  const restSum = rest.reduce((a, [, v]) => a + v, 0);
  const minus = (k: string, v: number): Cell[] => [{ text: k, muted: true }, { text: rsShort(-v), muted: true }];
  const rows: Cell[][] = [
    [{ text: 'Sales' }, { text: rsShort(income) }],
    ...(d.costOfSaleNotSet ? [] : [minus('Cost of goods', toNumber(d.totals.costOfSale))]),
    ...named.map(([k, v]) => minus(k, v)),
    ...(rest.length ? [minus(`Other expenses (${rest.map(([k]) => k.toLowerCase()).join(', ')})`, restSum)] : []),
    [{ text: 'Net profit' }, { text: rsShort(net) }],
  ];
  const heading = period.key === 'month' ? 'Net profit this month' : period.key === 'year' ? 'Net profit this year' : `Net profit · ${period.label}`;
  return (
    <Card>
      <Row between>
        <T v="eyebrow">{heading}</T>
        <Pill tone={pill.tone}>{pill.text}</Pill>
      </Row>
      <T v="kpiL" tone={net >= 0 ? 'ok' : 'bad'}>{rsShort(net)}</T>
      <T v="xs" muted>{[income ? `${pct((net / income) * 100)} of sales.` : null, c.warning].filter(Boolean).join(' ')}</T>
      <Table rows={rows} totalRow label="Profit and loss" />
    </Card>
  );
}

function ByMonth({ d }: { d: ProfitAndLoss }) {
  const ms = d.months.slice(-6);
  if (!ms.length) return null;
  const values = ms.map((m) => toNumber(m.netProfit));
  const labels = ms.map((m) => MONTH_SHORT[Number(m.month.slice(5, 7)) - 1] ?? m.month);
  const words = ms.map((m, i) => `${labels[i]} ${rsShort(m.netProfit)}`).join(', ');
  return (
    <Card>
      <T v="eyebrow">Net profit by month</T>
      <ValueBars values={values} labels={labels} format={(n) => (n / 1_000_000).toFixed(2)} height={70} label={`Net profit by month, in millions of rupees: ${words}`} />
    </Card>
  );
}

/** what the per-order figure takes off, which orders are not in it, and whether courier estimates have a shipment cost */
export function earnedNote(d: RealisedSummary): string {
  const parts = [`${count(d.total.orders)} finished orders`];
  if (d.left.missingCost) parts.push(`${count(d.left.missingCost)} left out: a product has no cost`);
  if (d.left.notFinished) parts.push(`${count(d.left.notFinished)} still on the way are not counted`);
  if (d.coverage.returnNotReceived) parts.push(`${count(d.coverage.returnNotReceived)} came back but are not received yet: their goods count as a loss until they are`);
  const ship = d.shipmentCostSet ? '' : ' No shipment cost is set in Settings › Costing, so courier charges the courier has not reported count as Rs 0.';
  return `Before marketing. After goods, packing, courier, returns, refunds, payment fees and points. ${parts.join('; ')}.${ship}`;
}

function Earned({ d }: { d: RealisedSummary }) {
  const t = d.total;
  const perReturn = t.cameBack ? toNumber(t.returnCost) / t.cameBack : null;
  return (
    <Card>
      <T v="eyebrow">What finished orders earned before marketing</T>
      <Grid cols={2}>
        <Tile label="Per finished order" value={t.perOrder === null ? '–' : rs(t.perOrder)} />
        <Tile label="Cost per parcel back" value={perReturn === null ? '–' : rs(-perReturn)} />
      </Grid>
      <T v="xs" muted>{earnedNote(d)}</T>
    </Card>
  );
}

function Losses({ d, period, store }: { d: RealisedSummary; period: Period; store: StoreId | null }) {
  if (!d.losses.length) {
    return (
      <Card>
        <T v="eyebrow">Where we lose money</T>
        <T v="sm" muted>{`No city and courier lost money over ${d.lossMinOrders} or more finished orders.`}</T>
      </Card>
    );
  }
  const byKey = new Map(d.groups.map((g) => [g.key, g]));
  return (
    <Card kind="rose">
      <T v="eyebrow" color="#7A1F1F">Where we lose money</T>
      <View>
        {d.losses.map((l, i) => {
          const g = byKey.get(l.key);
          const returned = g && g.orders ? `${pct((g.cameBack / g.orders) * 100, 0)} returned · ` : '';
          const sub = `${returned}${count(l.orders)} ${l.orders === 1 ? 'order' : 'orders'}`;
          return (
            <LineRow
              key={l.key}
              first={i === 0}
              line={colors.badLine}
              title={l.name}
              sub={sub}
              right={<T v="sm" num b tone="bad">{rsShort(l.contribution)}</T>}
              label={`${l.name}: lost ${rs(-toNumber(l.contribution))} over ${count(l.orders)} orders. Opens the orders.`}
              onPress={() =>
                openDrill({ title: l.name, sub: `Losing orders · ${period.label}`, source: 'realised-profit', from: period.from, to: period.to, store, by: d.by, key: l.key, losing: true })
              }
            />
          );
        })}
      </View>
      <T v="xs" color={colors.fg2}>{`Groups with at least ${d.lossMinOrders} finished orders, by city and courier.`}</T>
    </Card>
  );
}
