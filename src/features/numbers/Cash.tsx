import { View } from 'react-native';
import { router } from 'expo-router';
import { useQuery } from '@tanstack/react-query';
import { getCashForecast, type CashForecast, type CashLine } from '@/api/numbers';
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

  return (
    <Block q={forecast} title="Cash and bank today">
      {(f) => (
        <>
          <Balances f={f} />
          <Forecast f={f} />
          <ComingIn f={f} />
          <GoingOut f={f} />
        </>
      )}
    </Block>
  );
}

/** The forecast's money coming in, by kind. Courier payments already listed are not in COD owed (the server leaves them out). */
const IN_KINDS: { kind: CashLine['kind']; title: string; sub: string }[] = [
  { kind: 'courier_payment', title: 'Courier payments expected', sub: 'the courier says it paid; not marked received yet' },
  { kind: 'cod_owed', title: 'COD delivered, not yet paid out', sub: "expected by each courier's usual days" },
  { kind: 'in_transit', title: 'COD parcels with the courier', sub: 'if delivered, by the usual days' },
];

/** Money coming in over the same 7 days as Going out, from the forecast's own lines, so nothing is counted twice. */
export function comingIn(f: CashForecast) {
  const lines = f.daily.slice(0, 7).flatMap((d) => d.lines.filter((l) => l.direction === 'in'));
  const sum = (ls: CashLine[]) => ls.reduce((a, l) => a + toNumber(l.amount), 0);
  const groups = IN_KINDS.map((g) => {
    const ls = lines.filter((l) => l.kind === g.kind);
    return { ...g, amount: sum(ls), orders: ls.reduce((a, l) => a + (l.orders ?? 0), 0), n: ls.length };
  }).filter((g) => g.n > 0);
  const other = lines.filter((l) => !IN_KINDS.some((g) => g.kind === l.kind));
  return { groups, other: sum(other), total: sum(lines) };
}

function ComingIn({ f }: { f: CashForecast }) {
  const c = comingIn(f);
  return (
    <Card>
      <T v="eyebrow">Coming in, next 7 days</T>
      {c.total ? (
        <View>
          {c.groups.map((g, i) => (
            <LineRow
              key={g.kind}
              first={i === 0}
              title={g.title}
              sub={[g.sub, g.orders ? `${count(g.orders)} ${g.orders === 1 ? 'order' : 'orders'}` : null].filter(Boolean).join(' · ')}
              right={<T v="sm" num b tone="ok">{`+${rs(g.amount)}`}</T>}
              label={`${g.title}: ${rs(g.amount)}${g.kind === 'courier_payment' ? '. Opens courier payments.' : ''}`}
              onPress={g.kind === 'courier_payment' ? () => router.push({ pathname: '/(tabs)/couriers', params: { tab: 'payments' } }) : undefined}
              chevron={g.kind === 'courier_payment'}
            />
          ))}
          {c.other ? <LineRow first={!c.groups.length} title="Other money in" sub="recurring and posted vouchers" right={<T v="sm" num b tone="ok">{`+${rs(c.other)}`}</T>} label={`Other money in: ${rs(c.other)}`} /> : null}
          <LineRow title="Total" right={<T v="sm" num b>{`+${rs(c.total)}`}</T>} label={`Total coming in, next 7 days: ${rs(c.total)}`} />
        </View>
      ) : (
        <T v="sm" muted>Nothing expected in the next 7 days.</T>
      )}
    </Card>
  );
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
      <T v="eyebrow">Going out, next 7 days</T>
      {lines.length || total ? <Table rows={rows} totalRow label="Money going out, next 7 days" /> : <T v="sm" muted>Nothing falls due in the next 7 days.</T>}
    </Card>
  );
}
