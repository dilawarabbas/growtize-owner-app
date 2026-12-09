import { Image, View } from 'react-native';
import { router } from 'expo-router';
import { useQuery } from '@tanstack/react-query';
import { getToday } from '@/api/owner';
import { useStore } from '@/lib/stores';
import { change, count, date, dayLine, hours, pct, rs, rsShort, toNumber } from '@/lib/format';
import { Banner, Bar, Button, Card, CardHead, Divider, ErrorState, Grid, IconButton, Loading, MeButton, Pill, Row, Screen, Stack, Tile } from '@/ui/components';
import { Legend, PairBars } from '@/ui/charts';
import { StoreChips } from '@/ui/StoreChips';
import { T } from '@/ui/Text';
import { colors } from '@/ui/theme';
import { MONEY_ON } from '@/api/money';
import { CashPositionCard, MoneyTodoCard, QuickActions } from '@/features/money/TodayMoney';

export default function TodayScreen() {
  const [store] = useStore();
  const q = useQuery({ queryKey: ['today', store], queryFn: () => getToday(store), refetchInterval: 60_000 });
  const d = q.data;

  const header = (
    <View style={{ backgroundColor: colors.surface, borderBottomWidth: 1, borderBottomColor: colors.line, flexDirection: 'row', alignItems: 'center', paddingVertical: 12, paddingLeft: 16, paddingRight: 8, gap: 12 }}>
      <Image source={require('../../../assets/icon.png')} style={{ width: 36, height: 36, borderRadius: 9 }} accessibilityIgnoresInvertColors />
      <View style={{ flex: 1 }}>
        <T v="title" accessibilityRole="header">Today</T>
        <T v="xs" muted>{dayLine()}</T>
      </View>
      <IconButton icon="bell" label="Alerts" badge={d?.alertsUnread || undefined} onPress={() => router.push('/alerts')} />
      <MeButton />
    </View>
  );

  return (
    <Screen header={header} padded={false} onRefresh={() => q.refetch()}>
      {q.isError && d ? <Banner action={<Button kind="text" title="Retry" onPress={() => q.refetch()} />}>{`No connection. Showing figures from ${new Date(d.asOf).toTimeString().slice(0, 5)}.`}</Banner> : null}
      <StoreChips />
      <Stack style={{ paddingHorizontal: 16 }}>
        {q.isPending ? <Loading /> : null}
        {q.isError && !d ? <ErrorState error={q.error} onRetry={() => q.refetch()} /> : null}
        {d ? <TodayBody d={d} /> : null}
      </Stack>
    </Screen>
  );
}

function TodayBody({ d }: { d: NonNullable<Awaited<ReturnType<typeof getToday>>> }) {
  const s = d.sales;
  const up = toNumber(s.today.sales) >= toNumber(s.sameWeekdayLastWeek.sales);
  const target = toNumber(s.month.target);
  const behind = toNumber(s.month.paceTarget) - toNumber(s.month.sales);
  const op = d.operations;
  return (
    <>
      <QuickActions approvals={d.approvals.count} courierPayments={d.courierPayments?.count ?? 0} />
      <Card style={{ gap: 14 }}>
        <Stack gap={2}>
          <T v="eyebrow">Sales today so far</T>
          <T v="kpiL" style={{ fontSize: 38, lineHeight: 42 }}>{rs(s.today.sales)}</T>
          <Row wrap>
            <T v="sm" muted>{`${count(s.today.orders)} ${s.today.orders === 1 ? 'order' : 'orders'}${s.today.avgOrder === null ? '' : ` · avg ${rs(s.today.avgOrder)}`}`}</T>
            <Pill tone={up ? 'ok' : 'bad'}>{`${change(toNumber(s.today.sales), toNumber(s.sameWeekdayLastWeek.sales))} vs same day last week`}</Pill>
          </Row>
        </Stack>
        <Stack gap={6}>
          <PairBars
            height={64}
            now={s.byHour.map((h) => toNumber(h.today))}
            prev={s.byHour.map((h) => toNumber(h.lastWeek))}
            label={`Sales by hour today against the same day last week. Today ${rs(s.today.sales)}, last week ${rs(s.sameWeekdayLastWeek.sales)}.`}
          />
          <Row between>
            <T v="xs" muted>00:00</T>
            <Legend items={[{ label: 'Today', color: colors.accent }, { label: 'Last week', color: colors.chartPrev }]} />
          </Row>
        </Stack>
        {target ? (
          <>
            <Divider />
            <Stack gap={8}>
              <Row between>
                <T v="sm">Month to date <T v="sm" b num>{rsShort(s.month.sales)}</T></T>
                <T v="sm" muted num>{`target ${rsShort(target)}`}</T>
              </Row>
              <Bar value={toNumber(s.month.sales) / target} marker={toNumber(s.month.paceTarget) / target} />
              <T v="xs" b tone={behind > 0 ? 'warn' : 'ok'}>
                {behind > 0 ? `${rsShort(behind)} behind pace · ${rsShort(s.month.neededPerDay)} needed a day` : 'On pace for the target'}
              </T>
            </Stack>
          </>
        ) : null}
      </Card>

      <Card kind="mint" onPress={() => router.push('/(tabs)/approvals')} label={`${d.approvals.count} approvals waiting`} style={{ flexDirection: 'row', alignItems: 'center', gap: 12 }}>
        <Stack gap={2} style={{ flex: 1 }}>
          <T v="eyebrow" color={colors.accentDark}>Waiting for you</T>
          <T v="kpi">{d.approvals.count === 1 ? '1 approval' : `${d.approvals.count} approvals`}</T>
          <T v="sm" color={colors.fg2}>{`${rs(d.approvals.total)} in total${d.approvals.oldestHours ? ` · oldest ${hours(d.approvals.oldestHours)}` : ''}`}</T>
        </Stack>
        <Button title="Review" onPress={() => router.push('/(tabs)/approvals')} />
      </Card>

      <MoneyTodoCard />

      <Card onPress={() => router.push({ pathname: '/(tabs)/numbers', params: { tab: 'operations' } })} label="Operations now. Details">
        <CardHead title="Operations now" link="Details" />
        <Grid cols={3}>
          <Tile label="To verify" value={count(op.toVerify)} sub={`oldest ${hours(op.oldestHours.toVerify)}`} />
          <Tile label="To pack" value={count(op.toPack)} sub={`oldest ${hours(op.oldestHours.toPack)}`} kind={(op.oldestHours.toPack ?? 0) > 4 ? 'warn' : undefined} subTone={(op.oldestHours.toPack ?? 0) > 4 ? 'warn' : undefined} />
          <Tile label="To book" value={count(op.toBook)} sub={`oldest ${hours(op.oldestHours.toBook)}`} />
        </Grid>
        <Row wrap gap={6}>
          {op.stuckOverADay ? <Pill tone="bad">{`${op.stuckOverADay} stuck over a day`}</Pill> : null}
          <Pill>{`${op.onHold} on hold`}</Pill>
          <Pill>{`${op.notResponding} not responding`}</Pill>
        </Row>
      </Card>

      <Card onPress={() => router.push('/(tabs)/couriers')} label="Couriers">
        <CardHead title="Couriers · last 30 days" link="Couriers" />
        <Grid cols={3}>
          <Stack gap={0}><T v="kpi" tone="ok">{pct(d.couriers.deliveredPct)}</T><T v="xs" muted>delivered</T></Stack>
          <Stack gap={0}><T v="kpi">{pct(d.couriers.returnedPct)}</T><T v="xs" muted>returned</T></Stack>
          <Stack gap={0}><T v="kpi" tone={d.couriers.silent ? 'warn' : undefined}>{count(d.couriers.silent)}</T><T v="xs" muted>silent 5+ days</T></Stack>
        </Grid>
        <T v="sm" muted>COD couriers owe <T v="sm" b num>{rsShort(d.couriers.codOwed)}</T>{` · ${rsShort(d.couriers.codOver15Days)} over 15 days`}</T>
      </Card>

      {d.courierPayments?.count ? (
        <Card onPress={() => router.push({ pathname: '/(tabs)/couriers', params: { tab: 'payments' } })} label="Expected from couriers">
          <CardHead title="Expected from couriers" link="Payments" />
          <Row between>
            <T v="kpi">{rs(d.courierPayments.expectedTotal)}</T>
            <Pill tone="warn">{d.courierPayments.count === 1 ? '1 payment to confirm' : `${d.courierPayments.count} payments to confirm`}</Pill>
          </Row>
          {d.courierPayments.overdue ? <T v="sm" b tone="bad">{d.courierPayments.overdue === 1 ? '1 overdue' : `${d.courierPayments.overdue} overdue`}</T> : null}
          <T v="sm" muted>{d.courierPayments.items.map((p) => `${p.courier}${p.amount === null ? '' : ` ${rs(p.amount)}`}${p.overdue ? ' (overdue)' : ''}`).join(' · ')}</T>
        </Card>
      ) : null}

      <Card onPress={() => router.push('/(tabs)/market')} label="Market">
        <CardHead title="Market · competitor prices" link="Market" />
        <Row wrap gap={6}>
          <Pill tone="bad">{`${d.market.belowCost} below our cost`}</Pill>
          <Pill tone="ok">{`${d.market.roomToRaise} room to raise`}</Pill>
          <Pill>{`${d.market.toReview} matches to review`}</Pill>
        </Row>
      </Card>

      <CashPositionCard />
      {/* null when Growtize cannot work out the cash forecast; replaced by Cash position while Money is on */}
      {d.cash && !MONEY_ON ? (
        <Card onPress={() => router.push({ pathname: '/(tabs)/numbers', params: { tab: 'cash' } })} label="Cash">
          <CardHead title="Cash" link="Numbers" />
          <Row between>
            <T v="kpi">{rsShort(d.cash.total)}</T>
            <Pill tone={d.cash.firstShortDay ? 'bad' : 'ok'}>{d.cash.firstShortDay ? `Short on ${date(`${d.cash.firstShortDay}T12:00:00Z`)}` : 'No shortfall in 30 days'}</Pill>
          </Row>
          <T v="sm" muted>{`In cash and bank · bills due this week ${rsShort(d.cash.billsDueThisWeek)}`}</T>
        </Card>
      ) : null}
    </>
  );
}
