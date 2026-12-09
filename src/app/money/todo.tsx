import { router } from 'expo-router';
import { useQuery } from '@tanstack/react-query';
import { getMoneyTodo, type MoneyTodo } from '@/api/money';
import { rs, rsShort } from '@/lib/format';
import { ymdToDmy } from '@/features/couriers/util';
import { RoundIcon } from '@/features/money/ui';
import { AppBar, Card, ErrorState, Grid, List, ListRow, Loading, Pill, Screen, Stack, Tile } from '@/ui/components';
import { T } from '@/ui/Text';
import { colors } from '@/ui/theme';

/** Money to-do: everything in the books that needs the owner, in one list. */
export default function MoneyTodoScreen() {
  const q = useQuery({ queryKey: ['money', 'todo'], queryFn: getMoneyTodo });
  return (
    <Screen header={<AppBar title="Money to-do" sub="What needs you in the books" />} onRefresh={() => q.refetch()}>
      {q.isPending ? <Loading /> : null}
      {q.isError ? <ErrorState error={q.error} onRetry={() => q.refetch()} /> : null}
      {q.data ? <Body d={q.data} /> : null}
    </Screen>
  );
}

const plural = (n: number, one: string, many = `${one}s`) => `${n} ${n === 1 ? one : many}`;

const MONTHS = ['January', 'February', 'March', 'April', 'May', 'June', 'July', 'August', 'September', 'October', 'November', 'December'];
export const monthWord = (ym: string) => MONTHS[Number(ym.slice(5, 7)) - 1] ?? ym;

function Body({ d }: { d: MoneyTodo }) {
  const i = d.issues;
  return (
    <>
      <Card kind="mint">
        <T v="eyebrow" color={colors.accentDark}>Waiting for you</T>
        <T v="kpi">{plural(d.count, 'thing')}</T>
        <T v="sm" color={colors.fg2}>{`${plural(i.you, 'issue')} · close ${monthWord(d.close.month)} · ${plural(d.dues.count, 'payment')}${d.cash.days > 0 ? ' · 1 cash count' : ''}`}</T>
      </Card>

      <Card kind="amber" onPress={() => router.push('/money/close')} label={`Close ${d.close.label}`} style={{ flexDirection: 'row', alignItems: 'center', gap: 12 }}>
        <RoundIcon name="calendar" tone="amber" />
        <Stack gap={2} style={{ flex: 1 }}>
          <T v="sm" b>{`Close ${d.close.label}`}</T>
          <T v="xs" color="#6E4300">{d.close.blocked ?? 'Ready to check and close'}</T>
        </Stack>
        <Pill tone={d.close.blocked ? 'warn' : 'ok'}>{d.close.blocked ? 'Blocked' : 'Ready'}</Pill>
      </Card>

      <List>
        <ListRow
          first
          chevron
          onPress={() => router.push('/money/issues')}
          left={<RoundIcon name="alert" tone="red" size={36} />}
          title="Money issues"
          sub={`${i.all} to do: ${i.you} for you · ${i.staff} waiting on staff · ${i.sonic} on Sonic · ${i.statement} on a statement`}
          right={<Pill tone="bad">{String(i.you)}</Pill>}
        />
        <ListRow
          chevron
          onPress={() => router.push('/money/dues')}
          left={<RoundIcon name="receipt" tone="amber" size={36} />}
          title="Due this week"
          sub={[`Bills ${rs(d.dues.bills)}`, `salaries ${rs(d.dues.salaries)}`, d.dues.overdue ? `${d.dues.overdue} overdue${d.dues.duplicates ? ', may be a duplicate' : ''}` : null].filter(Boolean).join(' · ')}
          right={<Pill tone="warn">{rsShort(d.dues.total)}</Pill>}
        />
        <ListRow
          chevron
          onPress={() => router.push({ pathname: '/(tabs)/couriers', params: { tab: 'payments' } })}
          left={<RoundIcon name="truck" tone="grey" size={36} />}
          title="Courier payments to confirm"
          sub={`${d.courierPayments.couriers.join(' and ')} · ${rs(d.courierPayments.amount)}`}
          right={<Pill>{String(d.courierPayments.count)}</Pill>}
        />
        {d.wallet ? (
          <ListRow
            chevron
            onPress={() => router.push({ pathname: '/money/issue/[code]', params: { code: d.wallet!.issue } })}
            left={<RoundIcon name="wallet" tone="blue" size={36} />}
            title="LogiPay wallet differs from the books"
            sub={`Wallet ${rs(d.wallet.diff)} more · issue ${d.wallet.issue}, ready to fix`}
            right={<Pill tone="info">{rs(d.wallet.diff)}</Pill>}
          />
        ) : null}
        <ListRow
          chevron
          onPress={() => router.push('/money/count')}
          left={<RoundIcon name="cash" tone="grey" size={36} />}
          title="Count the cash"
          sub={`Cash in hand ${rs(d.cash.books)} in the books · ${d.cash.lastCounted ? `last counted ${ymdToDmy(d.cash.lastCounted).slice(0, 5)}` : 'never counted'}`}
          right={<Pill>{d.cash.days > 0 ? plural(d.cash.days, 'day') : 'Today'}</Pill>}
        />
      </List>

      <Card>
        <T v="eyebrow">This month so far</T>
        <Grid cols={3}>
          <Tile label="Net profit" value={rsShort(d.month.netProfit)} sub={`${d.month.recordedPct}% recorded`} />
          <Tile label="Expenses" value={rsShort(d.month.expenses)} sub={d.month.expensesVsLastPct === null ? undefined : `${d.month.expensesVsLastPct > 0 ? '+' : '−'}${Math.abs(d.month.expensesVsLastPct)}% vs last month`} />
          <Tile label="Owed to owners" value={rsShort(d.month.owedToOwners)} sub="loans" />
        </Grid>
      </Card>
    </>
  );
}
