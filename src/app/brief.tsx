import { View } from 'react-native';
import { router, useLocalSearchParams } from 'expo-router';
import { useQuery } from '@tanstack/react-query';
import { getBrief, type Brief } from '@/api/settings';
import { change, count, date, rs, time, toNumber } from '@/lib/format';
import { AppBar, Button, Card, ErrorState, Grid, Loading, Pill, Row, Screen, Stack, Tile } from '@/ui/components';
import { T } from '@/ui/Text';
import { colors } from '@/ui/theme';

/** "Rs 1.90 m", "Rs 0.24 m": the brief shows every store in millions so the column lines up. */
const rsM = (v: string) => `Rs ${(toNumber(v) / 1_000_000).toFixed(2)} m`;

const WEEKDAYS = ['Sunday', 'Monday', 'Tuesday', 'Wednesday', 'Thursday', 'Friday', 'Saturday'];
/** The brief's day ("2026-11-28") is a calendar date, so read it as one, not as a moment in some time zone. */
const weekday = (day: string) => WEEKDAYS[new Date(`${day}T12:00:00Z`).getUTCDay()] ?? '';
const dayText = (day: string) => date(`${day}T12:00:00Z`);

/** The daily brief (the morning e-mail's figures): GET /owner/brief?day=. */
export default function BriefScreen() {
  const { day } = useLocalSearchParams<{ day?: string }>();
  const q = useQuery({ queryKey: ['brief', day ?? null], queryFn: () => getBrief(day) });
  const b = q.data;

  const sub = b ? `${weekday(b.day)} ${dayText(b.day)}${b.sentAt ? ` · sent ${time(b.sentAt)}` : ''}` : undefined;

  return (
    <Screen header={<AppBar title="Daily brief" sub={sub} />} refreshing={q.isRefetching} onRefresh={() => q.refetch()}>
      {q.isPending ? <Loading /> : null}
      {q.isError && !b ? <ErrorState error={q.error} onRetry={() => q.refetch()} /> : null}
      {b ? <BriefBody b={b} /> : null}
    </Screen>
  );
}

function BriefBody({ b }: { b: Brief }) {
  const s = b.sales;
  const up = toNumber(s.total) >= toNumber(s.sameWeekdayLastWeek);
  const vs = change(toNumber(s.total), toNumber(s.sameWeekdayLastWeek));
  return (
    <>
      <Card>
        <T v="eyebrow">Yesterday</T>
        <Row wrap gap={10}>
          <T v="kpiL">{rsM(s.total)}</T>
          {vs !== '–' ? <Pill tone={up ? 'ok' : 'bad'}>{`${vs} vs last ${weekday(b.day)}`}</Pill> : null}
        </Row>
        <T v="sm" muted>{`${count(s.orders)} orders · avg ${rs(s.avgOrder)}`}</T>
        <View accessibilityRole="list" accessibilityLabel="Sales by store">
          <TableRow head cells={['Store', 'Orders', 'Sales']} />
          {s.byStore.map((st) => (
            <TableRow key={st.storeId} cells={[st.name, count(st.orders), rsM(st.sales)]} label={`${st.name}: ${count(st.orders)} orders, ${rs(st.sales)}`} />
          ))}
        </View>
      </Card>

      <Card>
        <T v="eyebrow">What happened</T>
        <Grid cols={2}>
          <Tile label="Delivered" value={count(b.delivered)} />
          <Tile label="Came back" value={count(b.returned)} />
          <Tile label="Money received" value={rsM(b.moneyReceived)} />
          <Tile label="You approved" value={count(b.approvals.approved)} sub={b.approvals.rejected ? `${count(b.approvals.rejected)} rejected` : 'none rejected'} />
        </Grid>
      </Card>

      {b.bestSellers.length ? (
        <Card>
          <T v="eyebrow">Best sellers</T>
          <Stack gap={0}>
            {b.bestSellers.map((p, i) => (
              <Row key={p.name} between style={{ paddingVertical: 8, minHeight: 40, borderTopWidth: i ? 1 : 0, borderTopColor: colors.sunk }}>
                <T v="body" style={{ flex: 1 }}>{p.name}</T>
                <T v="body" b num>{`${count(p.sold)} sold`}</T>
              </Row>
            ))}
          </Stack>
        </Card>
      ) : null}

      {b.lookAt.length ? (
        <Card kind="amber">
          <T v="eyebrow" color="#6E4300">Worth a look today</T>
          <Stack gap={6}>
            {b.lookAt.map((line) => (
              <Row key={line} top gap={8}>
                <T v="sm" color="#3D2A05">•</T>
                <T v="sm" color="#3D2A05" style={{ flex: 1 }}>{line}</T>
              </Row>
            ))}
          </Stack>
        </Card>
      ) : null}

      <Row gap={8}>
        <Button
          flex={1}
          title={b.approvalsWaiting === 1 ? '1 approval waiting' : b.approvalsWaiting ? `${b.approvalsWaiting} approvals waiting` : 'Approvals'}
          onPress={() => router.push('/(tabs)/approvals')}
        />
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
