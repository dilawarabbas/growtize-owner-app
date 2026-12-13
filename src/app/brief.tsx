import { View } from 'react-native';
import { router, useLocalSearchParams } from 'expo-router';
import { useQuery } from '@tanstack/react-query';
import { getBrief, type Brief } from '@/api/settings';
import { count, date, rs } from '@/lib/format';
import { AppBar, Button, Card, ErrorState, Grid, Loading, Pill, Row, Screen, Stack, Tile } from '@/ui/components';
import { T } from '@/ui/Text';
import { colors } from '@/ui/theme';

const WEEKDAYS = ['Sunday', 'Monday', 'Tuesday', 'Wednesday', 'Thursday', 'Friday', 'Saturday'];
/** The brief's day ("2026-11-28") is a calendar date, so read it as one, not as a moment in some time zone. */
const weekday = (day: string) => WEEKDAYS[new Date(`${day}T12:00:00Z`).getUTCDay()] ?? '';
const dayText = (day: string) => date(`${day}T12:00:00Z`);
/** "website" → "Website", "phone_order" → "Phone order" */
const sourceName = (s: string) => {
  const t = s.replace(/_/g, ' ');
  return t.charAt(0).toUpperCase() + t.slice(1);
};
const plural = (n: number, one: string, many = `${one}s`) => `${count(n)} ${n === 1 ? one : many}`;

/** The daily brief (the morning e-mail's figures, Growtize's daily summary): GET /owner/brief?day=. */
export default function BriefScreen() {
  const { day } = useLocalSearchParams<{ day?: string }>();
  const q = useQuery({ queryKey: ['brief', day ?? null], queryFn: () => getBrief(day) });
  const b = q.data;

  return (
    <Screen header={<AppBar title="Daily brief" sub={b ? `${weekday(b.day)} ${dayText(b.day)}` : undefined} />} onRefresh={() => q.refetch()}>
      {q.isPending ? <Loading /> : null}
      {q.isError && !b ? <ErrorState error={q.error} onRetry={() => q.refetch()} /> : null}
      {b ? <BriefBody b={b} /> : null}
    </Screen>
  );
}

/** What waits now, in words (the e-mail's "needs attention" lines); empty when nothing does. */
function lookAt(b: Brief): string[] {
  const out: string[] = [];
  if (b.stuck.toVerify) out.push(`${plural(b.stuck.toVerify, 'order')} waiting over a day to be verified.`);
  const l = b.late;
  if (l.pack) out.push(`${plural(l.pack, 'order')} late to be packed.`);
  if (l.book) out.push(`${plural(l.book, 'order')} late to be booked with a courier.`);
  if (l.handover) out.push(`${plural(l.handover, 'parcel')} late to be handed to the courier.`);
  if (l.deliver) out.push(`${plural(l.deliver, 'parcel')} late to be delivered.`);
  if (b.held.items) out.push(`${plural(b.held.items, 'courier line')} (${rs(b.held.amount)}) waiting for someone in Courier remittances.`);
  if (b.belowZero.items) out.push(`${plural(b.belowZero.items, 'item')} below zero in stock${b.belowZero.names.length ? `: ${b.belowZero.names.join(', ')}${b.belowZero.items > b.belowZero.names.length ? ', …' : ''}` : ''}.`);
  if (b.lowStock) out.push(`${plural(b.lowStock, 'item')} below their minimum stock.`);
  if (b.failedDeliveries?.n) out.push(`${plural(b.failedDeliveries.n, 'failed delivery', 'failed deliveries')} to call (${count(b.failedDeliveries.notCalled)} not called yet).`);
  if (b.emailsWaiting?.n) {
    const w = b.emailsWaiting;
    out.push(`${plural(w.n, 'customer e-mail')} waiting past ${plural(w.targetHours, 'working hour')}${w.oldestHours !== null ? ` (oldest ${count(w.oldestHours)} h)` : ''}.`);
  }
  if (b.failedMessages) out.push(`${plural(b.failedMessages, 'customer message')} failed to send.`);
  out.push(...b.monthClose);
  if (b.customerData?.newIssues) out.push(`${plural(b.customerData.newIssues, 'new customer-data issue')} this week (${b.customerData.bySection.map((x) => `${x.label} ${count(x.count)}`).join(', ')}).`);
  return out;
}

function BriefBody({ b }: { b: Brief }) {
  const cp = b.courierPayments;
  const look = lookAt(b);
  const waiting = b.approvals ?? 0;
  return (
    <>
      <Card>
        <T v="eyebrow">{`${weekday(b.day)} ${dayText(b.day)}`}</T>
        <T v="kpiL">{rs(b.taken.amount)}</T>
        <T v="sm" muted>{`${plural(b.taken.orders, 'order')} taken, every store`}</T>
        {b.taken.bySource.length ? (
          <View accessibilityRole="list" accessibilityLabel="Orders by source">
            <TableRow head cells={['Source', 'Orders', 'Amount']} />
            {b.taken.bySource.map((r) => (
              <TableRow key={r.source} cells={[sourceName(r.source), count(r.orders), rs(r.amount)]} label={`${sourceName(r.source)}: ${plural(r.orders, 'order')}, ${rs(r.amount)}`} />
            ))}
          </View>
        ) : null}
      </Card>

      {b.salesByStore?.length ? (
        <Card>
          <T v="eyebrow">Sales by store</T>
          <T v="xs" muted>Sales only: cancelled orders are left out.</T>
          <View accessibilityRole="list" accessibilityLabel="Sales by store">
            <TableRow head cells={['Store', 'Orders', 'Sales']} />
            {b.salesByStore.map((r) => (
              <TableRow key={r.storeId} cells={[r.storeName, count(r.orders), rs(r.sales)]} label={`${r.storeName}: ${plural(r.orders, 'order')}, ${rs(r.sales)}`} />
            ))}
          </View>
        </Card>
      ) : null}

      <Card>
        <T v="eyebrow">What happened</T>
        <Grid cols={2}>
          <Tile label="Delivered" value={count(b.delivered.orders)} sub={rs(b.delivered.amount)} />
          <Tile label="Came back" value={count(b.returned.orders)} sub={rs(b.returned.amount)} />
          <Tile label="Cancelled" value={count(b.cancelled.orders)} sub={rs(b.cancelled.amount)} />
          <Tile label="Received from couriers" value={rs(b.collected.amount)} sub={plural(b.collected.orders, 'order')} />
        </Grid>
        {b.approvalsDecided ? (
          <T v="sm" muted>{`Requests approved ${count(b.approvalsDecided.approved)} · rejected ${count(b.approvalsDecided.rejected)} (by anyone)`}</T>
        ) : null}
      </Card>

      {b.bestSellers?.length ? (
        <Card>
          <T v="eyebrow">Best sellers</T>
          <View accessibilityRole="list" accessibilityLabel="Best sellers">
            <TableRow head cells={['Product', 'Sold', 'Sales']} />
            {b.bestSellers.map((r) => {
              const name = r.size ? `${r.name} ${r.size}` : r.name;
              return <TableRow key={r.catalogItemId} cells={[name, count(r.units), rs(r.sales)]} label={`${name}: ${count(r.units)} sold, ${rs(r.sales)}`} />;
            })}
          </View>
        </Card>
      ) : null}

      {cp ? (
        <Card onPress={() => router.push({ pathname: '/(tabs)/couriers', params: { tab: 'payments' } })} label={`Courier payments to confirm: ${rs(cp.amount)}`}>
          <Row between>
            <T v="eyebrow">Courier payments to confirm</T>
            {cp.overdue ? <Pill tone="bad">{`${count(cp.overdue)} overdue`}</Pill> : null}
          </Row>
          <T v="kpi">{rs(cp.amount)}</T>
          <T v="sm" muted>
            {[plural(cp.expected, 'payment'), cp.disputed ? `${count(cp.disputed)} disputed` : null, cp.oldest ? `oldest ${dayText(cp.oldest)}` : null].filter(Boolean).join(' · ')}
          </T>
        </Card>
      ) : null}

      {look.length ? (
        <Card kind="amber">
          <T v="eyebrow" color="#6E4300">Worth a look today</T>
          <Stack gap={6}>
            {look.map((line) => (
              <Row key={line} top gap={8}>
                <T v="sm" color="#3D2A05">•</T>
                <T v="sm" color="#3D2A05" style={{ flex: 1 }}>{line}</T>
              </Row>
            ))}
          </Stack>
        </Card>
      ) : (
        <Card kind="mint" tight>
          <T v="sm" color={colors.onAccentSoft}>Nothing else needs attention.</T>
        </Card>
      )}

      <Row gap={8}>
        <Button flex={1} title={waiting === 1 ? '1 request waiting' : waiting ? `${waiting} requests waiting` : 'Approvals'} onPress={() => router.push('/(tabs)/approvals')} />
        <Button flex={1} title="Full numbers" kind="secondary" onPress={() => router.push('/(tabs)/numbers')} />
      </Row>
    </>
  );
}

function TableRow({ cells, head, label }: { cells: [string, string, string]; head?: boolean; label?: string }) {
  return (
    <View
      accessible={!head}
      accessibilityLabel={label}
      importantForAccessibility={head ? 'no-hide-descendants' : 'auto'}
      style={{ flexDirection: 'row', paddingVertical: 8, borderBottomWidth: 1, borderBottomColor: head ? colors.line : colors.sunk }}
    >
      {cells.map((c, i) => (
        <T key={i} v={head ? 'xs' : 'sm'} b={head} muted={head} num={i > 0} style={{ flex: i === 0 ? 1.6 : 1, textAlign: i === 0 ? 'left' : 'right' }}>
          {c}
        </T>
      ))}
    </View>
  );
}
