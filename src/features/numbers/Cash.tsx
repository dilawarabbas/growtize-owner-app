import { View } from 'react-native';
import { router } from 'expo-router';
import { useQuery } from '@tanstack/react-query';
import { getCashForecast, getCodAgeing, type CashForecast, type CashLine } from '@/api/numbers';
import { getToday } from '@/api/owner';
import type { StoreId } from '@/lib/stores';
import { count, rs, rsShort, toNumber } from '@/lib/format';
import { Card, Grid, Pill, Row } from '@/ui/components';
import { LineChart } from '@/ui/charts';
import { T } from '@/ui/Text';
import { colors, radius } from '@/ui/theme';
import { Block, LineRow, Table, type Cell } from './parts';
import { dm, dmy } from './period';

type Props = { store: StoreId | null };

export function Cash({ store }: Props) {
  const forecast = useQuery({ queryKey: ['cash', store, 'forecast'], queryFn: () => getCashForecast(store) });
  const cod = useQuery({ queryKey: ['cash', store, 'cod-ageing'], queryFn: () => getCodAgeing(store) });
  // the same query as the Today screen (shared cache): the courier payments expected (every store's: a courier's money
  // is the company's). Today's answer may say null for it, and for its cash figures (read here from the forecast instead)
  const today = useQuery({ queryKey: ['today', store], queryFn: () => getToday(store) });
  const cp = today.data?.courierPayments ?? null;

  return (
    <Block q={forecast} title="Cash and bank today">
      {(f) => (
        <>
          <Balances f={f} />
          <Forecast f={f} />
          <Card>
            <T v="eyebrow">Coming in this week</T>
            <View>
              {cp && cp.count ? (
                <LineRow
                  first
                  title="Courier payments expected"
                  sub={[joinAnd([...new Set(cp.items.map((i) => i.courier))]), cp.count === 1 ? '1 payment' : `${count(cp.count)} payments`, cp.overdue ? `${count(cp.overdue)} overdue` : null].filter(Boolean).join(' · ')}
                  right={<T v="sm" num b tone="ok">{`+${rs(cp.expectedTotal)}`}</T>}
                  label={`Courier payments expected: ${rs(cp.expectedTotal)}. Opens courier payments.`}
                  onPress={() => router.push({ pathname: '/(tabs)/couriers', params: { tab: 'payments' } })}
                  chevron
                />
              ) : null}
              {cod.data ? (
                <LineRow
                  first={!cp?.count}
                  title="COD delivered, not yet paid out"
                  sub="expected by each courier's usual days"
                  right={<T v="sm" num b>{`+${rsShort(cod.data.total.forecast.thisWeek.amount)}`}</T>}
                  label={`COD delivered, not yet paid out, expected this week: ${rs(cod.data.total.forecast.thisWeek.amount)} from ${count(cod.data.total.forecast.thisWeek.orders)} ${cod.data.total.forecast.thisWeek.orders === 1 ? 'order' : 'orders'}`}
                />
              ) : cod.isError ? (
                <T v="xs" muted>COD collection could not be read.</T>
              ) : null}
            </View>
          </Card>
          <GoingOut f={f} />
        </>
      )}
    </Block>
  );
}

function joinAnd(xs: string[]): string {
  if (xs.length <= 1) return xs[0] ?? '';
  return `${xs.slice(0, -1).join(', ')} and ${xs[xs.length - 1]}`;
}

function Balances({ f }: { f: CashForecast }) {
  const accounts = f.opening.accounts.slice(0, 6);
  return (
    <Card>
      <T v="eyebrow">Cash and bank today</T>
      <T v="kpiL">{rsShort(f.opening.balance)}</T>
      {accounts.length ? (
        <Grid cols={accounts.length === 2 || accounts.length === 4 ? 2 : 3}>
          {accounts.map((a) => (
            <View key={a.id} style={{ backgroundColor: colors.surface2, borderRadius: radius.md, paddingVertical: 10, paddingHorizontal: 12, gap: 2 }}>
              <T v="xs" muted numberOfLines={1}>{a.name}</T>
              <T v="body" b num numberOfLines={1} adjustsFontSizeToFit>{rsShort(a.balance)}</T>
            </View>
          ))}
        </Grid>
      ) : null}
    </Card>
  );
}

function Forecast({ f }: { f: CashForecast }) {
  const values = f.daily.map((d) => toNumber(d.balance));
  if (values.length < 2) return null;
  const min = toNumber(f.minimum);
  const short = f.firstShort;
  const mid = f.daily[Math.floor((f.daily.length - 1) / 2)]!.day;
  const last = f.daily[f.daily.length - 1]!.day;
  const lowest = toNumber(f.lowest.balance);
  const label = short
    ? `Cash forecast: short on ${dmy(short.day)}, ${rs(short.short)} below ${min ? `the ${rsShort(min)} minimum` : 'nothing'}. Lowest ${rsShort(lowest)} on ${dmy(f.lowest.day)}.`
    : `Cash forecast for 30 days: lowest ${rsShort(lowest)} on ${dmy(f.lowest.day)}${min ? `, above the ${rsShort(min)} minimum` : ''}.`;
  return (
    <Card>
      <Row between>
        <T v="eyebrow">Next 30 days</T>
        <Pill tone={short ? 'bad' : 'ok'}>{short ? `Short on ${dm(short.day)}` : 'No shortfall'}</Pill>
      </Row>
      <LineChart values={values} min={min > 0 ? min : undefined} lowestLabel={`${rsShort(lowest)} · ${dm(f.lowest.day)}`} label={label} />
      <Row between>
        <T v="xs" muted>Today</T>
        <T v="xs" muted>{dm(mid)}</T>
        <T v="xs" muted>{dm(last)}</T>
      </Row>
      {min > 0 ? <T v="xs" tone="warn">{`Dashed line: minimum ${rsShort(min)}`}</T> : null}
    </Card>
  );
}

function GoingOut({ f }: { f: CashForecast }) {
  const week = f.daily.slice(0, 7);
  const lines: CashLine[] = week.flatMap((d) => d.lines.filter((l) => l.direction === 'out')).sort((a, b) => toNumber(b.amount) - toNumber(a.amount));
  const total = week.reduce((a, d) => a + toNumber(d.out), 0);
  const shown = lines.slice(0, 5);
  const restSum = lines.slice(5).reduce((a, l) => a + toNumber(l.amount), 0);
  const rows: Cell[][] = [
    ...shown.map((l): Cell[] => [{ text: l.what }, { text: rs(l.amount) }]),
    ...(lines.length > 5 ? [[{ text: `${lines.length - 5} more`, muted: true }, { text: rs(restSum), muted: true }]] : []),
    [{ text: 'Total' }, { text: rs(total) }],
  ];
  return (
    <Card>
      <T v="eyebrow">Going out this week</T>
      {lines.length || total ? <Table rows={rows} totalRow label="Money going out this week" /> : <T v="sm" muted>Nothing falls due this week.</T>}
    </Card>
  );
}
