import { router } from 'expo-router';
import { useQuery } from '@tanstack/react-query';
import { getMoneyTodo, type MoneyTodo } from '@/api/money';
import { rs, rsShort, toNumber } from '@/lib/format';
import { ymdToDmy } from '@/features/couriers/util';
import { countDue, todoCount } from '@/features/money/logic';
import { RoundIcon } from '@/features/money/ui';
import { monthLabel } from './expenses';
import { AppBar, Card, ErrorState, List, ListRow, Loading, Pill, Screen, Stack } from '@/ui/components';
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

function Body({ d }: { d: MoneyTodo }) {
  const i = d.issues;
  const due = d.dues.overdue + d.dues.thisWeek;
  const counts = d.cashCounts.filter(countDue);
  const total = todoCount(d);
  const parts = [i.me ? plural(i.me, 'issue') : null, d.monthClose ? `close ${monthLabel(d.monthClose.month)}` : null, due ? plural(due, 'payment') : null, counts.length ? plural(counts.length, 'cash count') : null].filter(Boolean);
  const dueAmount = toNumber(d.dues.overdueAmount) + toNumber(d.dues.thisWeekAmount);
  return (
    <>
      <Card kind="mint">
        <T v="eyebrow" color={colors.accentDark}>Waiting for you</T>
        <T v="kpi">{total ? plural(total, 'thing') : 'Nothing'}</T>
        <T v="sm" color={colors.fg2}>{parts.length ? parts.join(' · ') : 'The books need nothing from you right now.'}</T>
      </Card>

      {d.monthClose ? (
        <Card kind="amber" onPress={() => router.push({ pathname: '/money/close', params: { month: d.monthClose!.month } })} label={`Close ${monthLabel(d.monthClose.month)}`} style={{ flexDirection: 'row', alignItems: 'center', gap: 12 }}>
          <RoundIcon name="calendar" tone="amber" />
          <Stack gap={2} style={{ flex: 1 }}>
            <T v="sm" b>{`Close ${monthLabel(d.monthClose.month)}`}</T>
            <T v="xs" color="#6E4300">{d.monthClose.blockers[0] ?? 'Ready to check and close'}</T>
          </Stack>
          <Pill tone={d.monthClose.blockers.length ? 'warn' : 'ok'}>{d.monthClose.blockers.length ? 'Blocked' : 'Ready'}</Pill>
        </Card>
      ) : null}

      <List>
        <ListRow
          first
          chevron
          onPress={() => router.push('/money/issues')}
          left={<RoundIcon name="alert" tone="red" size={36} />}
          title="Money issues"
          sub={`${i.all} to do: ${i.me} for you · ${i.staff} waiting on staff · ${i.courier} couriers · ${i.statement} bank statements`}
          right={<Pill tone={i.me ? 'bad' : 'ok'}>{String(i.me)}</Pill>}
        />
        <ListRow
          chevron
          onPress={() => router.push('/money/dues')}
          left={<RoundIcon name="receipt" tone="amber" size={36} />}
          title="Due to pay"
          sub={[
            d.dues.overdue ? `${d.dues.overdue} overdue (${rs(d.dues.overdueAmount)})` : 'nothing overdue',
            d.dues.thisWeek ? `${d.dues.thisWeek} this week (${rs(d.dues.thisWeekAmount)})` : null,
            d.dues.noDate ? `${d.dues.noDate} with no pay-by date` : null,
          ]
            .filter(Boolean)
            .join(' · ')}
          right={<Pill tone={due ? 'warn' : 'ok'}>{rsShort(dueAmount)}</Pill>}
        />
        {d.cashCounts.map((c) => (
          <ListRow
            key={c.accountId}
            chevron
            onPress={() => router.push('/money/count')}
            left={<RoundIcon name="cash" tone="grey" size={36} />}
            title={`Count ${c.name}`}
            sub={c.lastCountedOn ? `last counted ${ymdToDmy(c.lastCountedOn)}` : 'never counted'}
            right={<Pill tone={countDue(c) ? 'warn' : 'ok'}>{c.daysAgo === null ? 'Never' : c.daysAgo === 0 ? 'Today' : plural(c.daysAgo, 'day')}</Pill>}
          />
        ))}
      </List>
    </>
  );
}
