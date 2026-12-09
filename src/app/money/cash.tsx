import { View } from 'react-native';
import { router } from 'expo-router';
import { useQuery } from '@tanstack/react-query';
import { getCashPosition, type CashPosition } from '@/api/money';
import { count, dayLine, rs, rsShort, time, toNumber } from '@/lib/format';
import { RoundIcon } from '@/features/money/ui';
import { AppBar, Button, Card, Divider, ErrorState, Grid, KV, ListRow, Loading, Row, Screen, Stack, Tile } from '@/ui/components';
import { Legend, StackedBar } from '@/ui/charts';
import { Icon } from '@/ui/Icon';
import { T } from '@/ui/Text';
import { colors } from '@/ui/theme';

const WALLET_BLUE = '#2A78D6';
const ICON = { bank: 'bank', wallet: 'phone', cash: 'cash' } as const;

/** Cash position: cash and bank today, the courier wallet, and the ways on to the other Money screens. */
export default function CashScreen() {
  const q = useQuery({ queryKey: ['money', 'cash'], queryFn: getCashPosition });
  return (
    <Screen header={<AppBar title="Cash position" sub={dayLine()} />} onRefresh={() => q.refetch()}>
      {q.isPending ? <Loading /> : null}
      {q.isError ? <ErrorState error={q.error} onRetry={() => q.refetch()} /> : null}
      {q.data ? <Body d={q.data} /> : null}
    </Screen>
  );
}

function Body({ d }: { d: CashPosition }) {
  const w = d.wallet;
  const diff = toNumber(w.available) - toNumber(w.books);
  return (
    <>
      <Card>
        <T v="eyebrow">Cash, bank and courier wallet</T>
        <T v="kpiL">{rs(d.total)}</T>
        <StackedBar
          height={10}
          parts={[{ value: toNumber(d.cashAndBank), color: colors.accent }, { value: toNumber(w.available), color: WALLET_BLUE }]}
          label={`Cash and bank ${rs(d.cashAndBank)}, LogiPay wallet ${rs(w.available)}`}
        />
        <Legend items={[{ label: `Cash and bank ${rsShort(d.cashAndBank)}`, color: colors.accent }, { label: `LogiPay wallet ${rsShort(w.available)}`, color: WALLET_BLUE }]} />
      </Card>

      <Card>
        <Row between>
          <T v="eyebrow">Cash and bank today</T>
          <T v="xs" muted>in · out</T>
        </Row>
        <View style={{ marginHorizontal: -16 }}>
          {d.accounts.map((a, i) => (
            <ListRow
              key={a.id}
              first={i === 0}
              left={<RoundIcon name={ICON[a.kind]} tone="grey" size={36} />}
              title={a.name}
              sub={a.sub}
              right={
                <Stack gap={0} style={{ alignItems: 'flex-end' }}>
                  <T v="sm" b num>{rs(a.balance)}</T>
                  <T v="xs" num>
                    <T v="xs" num color={toNumber(a.in) ? colors.ok : colors.muted}>{`+${count(toNumber(a.in))}`}</T>
                    <T v="xs" muted>{' · '}</T>
                    <T v="xs" num color={colors.bad}>{`−${count(toNumber(a.out))}`}</T>
                  </T>
                </Stack>
              }
            />
          ))}
        </View>
      </Card>

      <Card>
        <Row between>
          <T v="eyebrow">{w.name}</T>
          <T v="xs" muted>{`read ${time(w.readAt)}`}</T>
        </Row>
        <Row between>
          <T v="kpi">{rs(w.available)}</T>
          <T v="xs" muted>available to pay out</T>
        </Row>
        <Grid cols={3}>
          <Tile label="Delivered, to settle" value={rsShort(w.toSettle.amount)} sub={`${count(w.toSettle.parcels)} parcels`} />
          <Tile label="Processing" value={rsShort(w.processing.amount)} sub={`${count(w.processing.parcels)} parcels`} />
          <Tile label="COD still to come" value={rsShort(w.toCome.amount)} sub={`${count(w.toCome.parcels)} parcels`} />
        </Grid>
        {diff ? (
          <Card tight kind="amber" onPress={() => (w.issue ? router.push({ pathname: '/money/issue/[code]', params: { code: w.issue } }) : router.push('/money/issues'))} label="Wallet differs from the books. Review it">
            <Row top gap={8}>
              <Icon name="alert" size={18} color={colors.warn} />
              <T v="sm" color="#3D2A05" style={{ flex: 1 }}>
                {'The wallet shows '}
                <T v="sm" b color="#3D2A05">{`${rs(Math.abs(diff))} ${diff > 0 ? 'more' : 'less'}`}</T>
                {` than the books (${rs(w.books)}). Review it in Money › Issues.`}
              </T>
            </Row>
          </Card>
        ) : null}
      </Card>

      <Card>
        <T v="eyebrow">Wallet, last 7 days</T>
        <KV k="COD settled into the wallet" v={`+${rs(w.lastSevenDays.settled)}`} vTone="ok" />
        <KV k={`Paid out to ${w.lastSevenDays.paidOutTo}`} v={`−${rs(w.lastSevenDays.paidOut)}`} />
        <KV k="Courier charges" v={`−${rs(w.lastSevenDays.charges)}`} />
        <KV k="Withholding tax" v={`−${rs(w.lastSevenDays.tax)}`} />
        <Divider />
        <T v="xs" muted>{`Due to pay this week ${rs(d.dueThisWeek)}`}</T>
      </Card>

      <Grid cols={2}>
        <Button title="Record expense" onPress={() => router.push('/money/expense')} />
        <Button title="Owner loans" kind="secondary" onPress={() => router.push('/money/loans')} />
        <Button title="Count the cash" kind="secondary" onPress={() => router.push('/money/count')} />
        <Button title="Due to pay" kind="secondary" onPress={() => router.push('/money/dues')} />
      </Grid>
    </>
  );
}
