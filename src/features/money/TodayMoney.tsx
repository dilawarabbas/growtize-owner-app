import { useState, type ReactNode } from 'react';
import { router } from 'expo-router';
import { useQuery } from '@tanstack/react-query';
import { getCash, getMoneyTodo, getWaitingPayments } from '@/api/money';
import { date, dayLine, rsShort, toNumber } from '@/lib/format';
import { Button, Card, CardHead, Pill, Row, Sheet, Stack } from '@/ui/components';
import { T } from '@/ui/Text';
import { colors } from '@/ui/theme';
import { countDue, moneyNow, todoCount } from './logic';
import { ActionTile, TileRow } from './ui';

const MONTHS = ['January', 'February', 'March', 'April', 'May', 'June', 'July', 'August', 'September', 'October', 'November', 'December'];
const monthWord = (ym: string) => MONTHS[Number(ym.slice(5, 7)) - 1] ?? ym;

/** Today's quick actions, and the More sheet with every owner action. */
export function QuickActions({ approvals, courierPayments }: { approvals: number; courierPayments: number }) {
  const [more, setMore] = useState(false);
  const todo = useQuery({ queryKey: ['money', 'todo'], queryFn: getMoneyTodo });
  const dues = todo.data ? todo.data.dues.overdue + todo.data.dues.thisWeek || undefined : undefined;
  const issues = todo.data?.issues.me || undefined;
  const waiting = useQuery({ queryKey: ['money', 'pay', 'waiting'], queryFn: getWaitingPayments });
  const toOk = waiting.data?.rows.length || undefined;
  const go = (href: Parameters<typeof router.push>[0]) => () => {
    setMore(false);
    router.push(href);
  };
  return (
    <>
      <Card tight style={{ paddingHorizontal: 6 }}>
        <TileRow>
          {[
            <ActionTile key="lend" icon="up" tone="green" label="Lend money" onPress={go({ pathname: '/money/loan', params: { kind: 'lent' } })} />,
            <ActionTile key="exp" icon="receipt" tone="amber" label="I paid something" onPress={go('/money/pay')} />,
            <ActionTile key="due" icon="card" tone="blue" label="Pay a due" badge={dues} onPress={go('/money/dues')} />,
            <ActionTile key="more" icon="dots" tone="grey" label="More" onPress={() => setMore(true)} />,
          ]}
        </TileRow>
      </Card>
      <Sheet visible={more} onClose={() => setMore(false)} label="All owner actions">
        <Stack gap={4}>
          <T v="h2" accessibilityRole="header">What do you want to do?</T>
          <T v="xs" muted>{dayLine()}</T>
        </Stack>
        <Group title="Money">
          {[
            <ActionTile key="a" icon="up" tone="green" label="Lend money" onPress={go({ pathname: '/money/loan', params: { kind: 'lent' } })} />,
            <ActionTile key="b" icon="down" tone="amber" label="Repayment" onPress={go({ pathname: '/money/loan', params: { kind: 'repaid' } })} />,
            <ActionTile key="c" icon="receipt" tone="amber" label="I paid something" onPress={go('/money/pay')} />,
            <ActionTile key="d" icon="card" tone="blue" label="Pay a due" badge={dues} onPress={go('/money/dues')} />,
            <ActionTile key="e" icon="user" tone="blue" label="Salary advance" onPress={go('/money/advances')} />,
            <ActionTile key="f" icon="inbox" tone="green" label="Money received" onPress={go({ pathname: '/money/dues', params: { tab: 'receive' } })} />,
            <ActionTile key="g" icon="cash" tone="grey" label="Count the cash" onPress={go('/money/count')} />,
            <ActionTile key="h" icon="wallet" tone="green" label="Cash position" onPress={go('/money/cash')} />,
            <ActionTile key="i" icon="up" tone="blue" label="Send money" onPress={go('/money/send')} />,
            <ActionTile key="j" icon="history" tone="grey" label="Wallet payments" onPress={go('/money/payments-out')} />,
          ]}
        </Group>
        <Group title="Approve and confirm">
          {[
            <ActionTile key="a" icon="check" tone="green" label="Approvals" badge={approvals || undefined} onPress={go('/(tabs)/approvals')} />,
            <ActionTile key="p" icon="receipt" tone="amber" label="Payments to OK" badge={toOk} onPress={go('/money/waiting')} />,
            <ActionTile key="b" icon="truck" tone="blue" label="Courier payment" badge={courierPayments || undefined} onPress={go({ pathname: '/(tabs)/couriers', params: { tab: 'payments' } })} />,
            <ActionTile key="c" icon="alert" tone="red" label="Money issues" badge={issues} onPress={go('/money/issues')} />,
            <ActionTile key="d" icon="calendar" tone="amber" label="Close the month" onPress={go(todo.data?.monthClose ? { pathname: '/money/close', params: { month: todo.data.monthClose.month } } : '/money/close')} />,
          ]}
        </Group>
        <Group title="Business">
          {[
            <ActionTile key="a" icon="tag" tone="green" label="Price change" onPress={go('/price-draft')} />,
            <ActionTile key="b" icon="refresh" tone="blue" label="Ask the couriers" onPress={go('/(tabs)/couriers')} />,
            <ActionTile key="c" icon="target" tone="grey" label="Monthly targets" onPress={go('/me/targets')} />,
            <ActionTile key="d" icon="receipt" tone="amber" label="Expenses" onPress={go('/money/expenses')} />,
            <ActionTile key="e" icon="box" tone="blue" label="Stock count" onPress={go('/stock-count')} />,
          ]}
        </Group>
      </Sheet>
    </>
  );
}

function Group({ title, children }: { title: string; children: ReactNode[] }) {
  return (
    <Stack gap={6}>
      <T v="eyebrow">{title}</T>
      <TileRow>{children}</TileRow>
    </Stack>
  );
}

/** Today's Money to-do card (hidden when nothing needs the owner). */
export function MoneyTodoCard() {
  const todo = useQuery({ queryKey: ['money', 'todo'], queryFn: getMoneyTodo });
  const t = todo.data;
  if (!t) return null;
  const n = todoCount(t);
  if (!n) return null;
  const due = t.dues.overdue + t.dues.thisWeek;
  const counts = t.cashCounts.filter(countDue).length;
  const parts = [
    t.issues.me ? `${t.issues.me} ${t.issues.me === 1 ? 'issue' : 'issues'}` : null,
    t.monthClose ? `close ${monthWord(t.monthClose.month)}` : null,
    due ? `${rsShort(toNumber(t.dues.overdueAmount) + toNumber(t.dues.thisWeekAmount))} due` : null,
    counts ? `${counts} cash ${counts === 1 ? 'count' : 'counts'}` : null,
  ].filter(Boolean);
  return (
    <Card kind="amber" onPress={() => router.push('/money/todo')} label={`Money to-do, ${n} things`} style={{ flexDirection: 'row', alignItems: 'center', gap: 12 }}>
      <Stack gap={2} style={{ flex: 1 }}>
        <T v="eyebrow" color="#6E4300">Money to-do</T>
        <T v="kpi">{`${n} ${n === 1 ? 'thing' : 'things'}`}</T>
        <T v="sm" color={colors.fg2}>{parts.join(' · ')}</T>
      </Stack>
      <Button title="Open" onPress={() => router.push('/money/todo')} />
    </Card>
  );
}

/** Today's line for payments staff recorded that wait for an owner's OK (hidden when none). */
export function PaymentsToOkCard() {
  const q = useQuery({ queryKey: ['money', 'pay', 'waiting'], queryFn: getWaitingPayments });
  const rows = q.data?.rows ?? [];
  if (!rows.length) return null;
  const total = rows.reduce((t, r) => t + toNumber(r.amount), 0);
  const text = `${rows.length} staff payment${rows.length === 1 ? '' : 's'} wait for your OK`;
  return (
    <Card kind="amber" onPress={() => router.push('/money/waiting')} label={text} style={{ flexDirection: 'row', alignItems: 'center', gap: 12 }}>
      <Stack gap={2} style={{ flex: 1 }}>
        <T v="eyebrow" color="#6E4300">Payments to OK</T>
        <T v="body" b>{text}</T>
        <T v="sm" color={colors.fg2}>{`${rsShort(total)} in all`}</T>
      </Stack>
      <Button title="See them" onPress={() => router.push('/money/waiting')} />
    </Card>
  );
}

/** Today's forecast from the Today screen: the first short day and the bills due this week. */
type Forecast = { total: string; firstShortDay: string | null; billsDueThisWeek: string } | null | undefined;

/**
 * Today's Cash position card: cash, bank and the LogiPay wallet from Money, with Today's 30-day forecast. While the
 * Money answer is not in (or refused), the forecast card alone, as before.
 */
export function CashPositionCard({ forecast }: { forecast: Forecast }) {
  const cash = useQuery({ queryKey: ['money', 'cash'], queryFn: () => getCash() });
  const c = cash.data;
  const short = forecast?.firstShortDay;
  const pill = forecast ? <Pill tone={short ? 'bad' : 'ok'}>{short ? `Short on ${date(`${short}T12:00:00Z`)}` : 'No shortfall in 30 days'}</Pill> : null;
  if (!c) {
    if (!forecast) return null;
    return (
      <Card onPress={() => router.push({ pathname: '/(tabs)/numbers', params: { tab: 'cash' } })} label="Cash">
        <CardHead title="Cash" link="Numbers" />
        <Row between>
          <T v="kpi">{rsShort(forecast.total)}</T>
          {pill}
        </Row>
        <T v="sm" muted>{`In cash and bank · supplier bills, next 7 days ${rsShort(forecast.billsDueThisWeek)}`}</T>
      </Card>
    );
  }
  const m = moneyNow(c);
  const walletText = !c.wallet ? null : m.wallet === null ? 'LogiPay wallet not read yet' : `LogiPay wallet ${rsShort(m.wallet)}`;
  const parts = [`Cash and bank ${rsShort(m.cashBank)}`, walletText, forecast ? `supplier bills, next 7 days ${rsShort(forecast.billsDueThisWeek)}` : null].filter(Boolean);
  return (
    <Card onPress={() => router.push('/money/cash')} label="Cash position. Details">
      <CardHead title="Cash position" link="Details" />
      <Row between>
        <T v="kpi">{rsShort(m.total)}</T>
        {pill}
      </Row>
      <T v="sm" muted>{parts.join(' · ')}</T>
    </Card>
  );
}
