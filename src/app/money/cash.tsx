import { View } from 'react-native';
import { router } from 'expo-router';
import { useQuery } from '@tanstack/react-query';
import { getCash, type Cash } from '@/api/money';
import { count, rs, rsShort, time, toNumber } from '@/lib/format';
import { moneyNow } from '@/features/money/logic';
import { ymdToDmy } from '@/features/couriers/util';
import { RoundIcon } from '@/features/money/ui';
import { AppBar, Button, Card, ErrorState, Grid, KV, ListRow, Loading, Row, Screen, Stack } from '@/ui/components';
import { Legend, StackedBar } from '@/ui/charts';
import { Icon } from '@/ui/Icon';
import { T } from '@/ui/Text';
import { colors } from '@/ui/theme';

const WALLET_BLUE = '#2A78D6';
const iconFor = (name: string) => (/cash|float|till/i.test(name) ? 'cash' : /easypaisa|jazzcash|wallet/i.test(name) ? 'phone' : 'bank');

/** Cash position: each pay-from account today, the LogiPay wallet against the books, and the ways on to the other Money screens. */
export default function CashScreen() {
  const q = useQuery({ queryKey: ['money', 'cash'], queryFn: () => getCash() });
  return (
    <Screen header={<AppBar title="Cash position" sub={q.data ? ymdToDmy(q.data.date) : undefined} />} onRefresh={() => q.refetch()}>
      {q.isPending ? <Loading /> : null}
      {q.isError ? <ErrorState error={q.error} onRetry={() => q.refetch()} /> : null}
      {q.data ? <Body d={q.data} /> : null}
    </Screen>
  );
}

function Body({ d }: { d: Cash }) {
  const w = d.wallet;
  const m = moneyNow(d);
  const diff = w?.difference == null ? null : toNumber(w.difference);
  return (
    <>
      <Card>
        <T v="eyebrow">{w ? 'Cash, bank and courier wallet' : 'Cash and bank'}</T>
        <T v="kpiL">{rs(m.total)}</T>
        {w && m.wallet !== null ? (
          <>
            <StackedBar
              height={10}
              parts={[{ value: m.cashBank, color: colors.accent }, { value: m.wallet, color: WALLET_BLUE }]}
              label={`Cash and bank ${rs(m.cashBank)}, LogiPay wallet ${rs(m.wallet)}`}
            />
            <Legend items={[{ label: `Cash and bank ${rsShort(m.cashBank)}`, color: colors.accent }, { label: `LogiPay wallet ${rsShort(m.wallet)}`, color: WALLET_BLUE }]} />
          </>
        ) : w ? (
          <T v="xs" muted>The LogiPay wallet balance is not read yet, so it is not in this total.</T>
        ) : null}
      </Card>

      <Card>
        <Row between>
          <T v="eyebrow">Cash and bank today</T>
          <T v="xs" muted>in · out</T>
        </Row>
        <View style={{ marginHorizontal: -16 }}>
          {d.rows.map((a, i) => (
            <ListRow
              key={a.accountId}
              first={i === 0}
              left={<RoundIcon name={iconFor(a.name)} tone="grey" size={36} />}
              title={a.name}
              sub={`opened ${rs(a.opening)}${a.entries ? ` · ${count(a.entries)} ${a.entries === 1 ? 'voucher' : 'vouchers'} today` : ''}`}
              right={
                <Stack gap={0} style={{ alignItems: 'flex-end' }}>
                  <T v="sm" b num>{rs(a.closing)}</T>
                  <T v="xs" num>
                    <T v="xs" num color={toNumber(a.in) ? colors.ok : colors.muted}>{`+${count(toNumber(a.in))}`}</T>
                    <T v="xs" muted>{' · '}</T>
                    <T v="xs" num color={toNumber(a.out) ? colors.bad : colors.muted}>{`−${count(toNumber(a.out))}`}</T>
                  </T>
                </Stack>
              }
            />
          ))}
        </View>
      </Card>

      {w ? (
        <Card>
          <Row between>
            <Stack gap={0} style={{ flex: 1 }}>
              <T v="eyebrow">{w.account ?? 'LogiPay wallet'}</T>
              {w.at ? <T v="xs" muted>{`read ${time(w.at)}`}</T> : null}
            </Stack>
            <Button title="Send money" icon="up" onPress={() => router.push('/money/send')} />
          </Row>
          <Row between>
            <T v="kpi">{m.wallet === null ? '–' : rs(m.wallet)}</T>
            <T v="xs" muted>in the wallet</T>
          </Row>
          <KV k="The books say" v={rs(w.booksBalance)} />
          {diff === null ? (
            <T v="xs" muted>Cannot compare with the books yet: the wallet balance or its account is not set.</T>
          ) : diff ? (
            <Card tight kind="amber" label="Wallet differs from the books">
              <Row top gap={8}>
                <Icon name="alert" size={18} color={colors.warn} />
                <T v="sm" color="#3D2A05" style={{ flex: 1 }}>
                  {'The wallet shows '}
                  <T v="sm" b color="#3D2A05">{`${rs(Math.abs(diff))} ${diff > 0 ? 'more' : 'less'}`}</T>
                  {' than the books. Usually wallet lines not booked yet: book them in the portal (Money › LogiPay wallet).'}
                </T>
              </Row>
            </Card>
          ) : (
            <T v="xs" tone="ok" b>Matches the books</T>
          )}
          <Button title="Money out of the wallet" kind="secondary" full onPress={() => router.push('/money/payments-out')} />
        </Card>
      ) : (
        <Card tight>
          <T v="sm" muted>LogiPay is not connected, so the courier wallet is not shown.</T>
        </Card>
      )}

      <Grid cols={2}>
        <Button title="I paid something" onPress={() => router.push('/money/pay')} />
        <Button title="Owner loans" kind="secondary" onPress={() => router.push('/money/loans')} />
        <Button title="Count the cash" kind="secondary" onPress={() => router.push('/money/count')} />
        <Button title="Due to pay" kind="secondary" onPress={() => router.push('/money/dues')} />
      </Grid>
    </>
  );
}
