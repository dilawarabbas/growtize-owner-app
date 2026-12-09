import { useState, type ReactNode } from 'react';
import { router } from 'expo-router';
import { useQuery } from '@tanstack/react-query';
import { getCashPosition, getMoneyTodo, MONEY_ON } from '@/api/money';
import { dayLine, rsShort } from '@/lib/format';
import { Button, Card, CardHead, Pill, Row, Sheet, Stack } from '@/ui/components';
import { T } from '@/ui/Text';
import { colors } from '@/ui/theme';
import { ActionTile, TileRow } from './ui';

const MONTHS = ['January', 'February', 'March', 'April', 'May', 'June', 'July', 'August', 'September', 'October', 'November', 'December'];
const monthWord = (ym: string) => MONTHS[Number(ym.slice(5, 7)) - 1] ?? ym;

/** Today's quick actions (and the More sheet with every owner action). Money only shows once Growtize opens it. */
export function QuickActions({ approvals, courierPayments }: { approvals: number; courierPayments: number }) {
  const [more, setMore] = useState(false);
  const todo = useQuery({ queryKey: ['money', 'todo'], queryFn: getMoneyTodo, enabled: MONEY_ON });
  if (!MONEY_ON) return null;
  const dues = todo.data?.dues.count;
  const issues = todo.data?.issues.you;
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
            <ActionTile key="exp" icon="receipt" tone="amber" label="Record expense" onPress={go('/money/expense')} />,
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
            <ActionTile key="c" icon="receipt" tone="amber" label="Record expense" onPress={go('/money/expense')} />,
            <ActionTile key="d" icon="card" tone="blue" label="Pay a due" badge={dues} onPress={go('/money/dues')} />,
            <ActionTile key="e" icon="user" tone="blue" label="Salary advance" onPress={go('/money/advances')} />,
            <ActionTile key="f" icon="inbox" tone="green" label="Money received" onPress={go({ pathname: '/money/dues', params: { tab: 'receive' } })} />,
            <ActionTile key="g" icon="cash" tone="grey" label="Count the cash" onPress={go('/money/count')} />,
          ]}
        </Group>
        <Group title="Approve and confirm">
          {[
            <ActionTile key="a" icon="check" tone="green" label="Approvals" badge={approvals || undefined} onPress={go('/(tabs)/approvals')} />,
            <ActionTile key="b" icon="truck" tone="blue" label="Courier payment" badge={courierPayments || undefined} onPress={go({ pathname: '/(tabs)/couriers', params: { tab: 'payments' } })} />,
            <ActionTile key="c" icon="alert" tone="red" label="Money issues" badge={issues} onPress={go('/money/issues')} />,
            <ActionTile key="d" icon="calendar" tone="amber" label="Close the month" onPress={go('/money/close')} />,
          ]}
        </Group>
        <Group title="Business">
          {[
            <ActionTile key="a" icon="tag" tone="green" label="Price change" onPress={go('/price-draft')} />,
            <ActionTile key="b" icon="refresh" tone="blue" label="Ask the couriers" onPress={go('/(tabs)/couriers')} />,
            <ActionTile key="c" icon="target" tone="grey" label="Monthly targets" onPress={go('/me/targets')} />,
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

/** Today's Money to-do card. */
export function MoneyTodoCard() {
  const todo = useQuery({ queryKey: ['money', 'todo'], queryFn: getMoneyTodo, enabled: MONEY_ON });
  const t = todo.data;
  if (!MONEY_ON || !t) return null;
  return (
    <Card kind="amber" onPress={() => router.push('/money/todo')} label={`Money to-do, ${t.count} things`} style={{ flexDirection: 'row', alignItems: 'center', gap: 12 }}>
      <Stack gap={2} style={{ flex: 1 }}>
        <T v="eyebrow" color="#6E4300">Money to-do</T>
        <T v="kpi">{`${t.count} ${t.count === 1 ? 'thing' : 'things'}`}</T>
        <T v="sm" color={colors.fg2}>{`${t.issues.you} ${t.issues.you === 1 ? 'issue' : 'issues'} · close ${monthWord(t.close.month)} · ${rsShort(t.dues.total)} due this week`}</T>
      </Stack>
      <Button title="Open" onPress={() => router.push('/money/todo')} />
    </Card>
  );
}

/** Today's Cash position card (in place of the forecast card while Money is on). */
export function CashPositionCard() {
  const cash = useQuery({ queryKey: ['money', 'cash'], queryFn: getCashPosition, enabled: MONEY_ON });
  const c = cash.data;
  if (!MONEY_ON || !c) return null;
  return (
    <Card onPress={() => router.push('/money/cash')} label="Cash position. Details">
      <CardHead title="Cash position" link="Details" />
      <Row between>
        <T v="kpi">{rsShort(c.total)}</T>
        <Pill tone={c.firstShortDay ? 'bad' : 'ok'}>{c.firstShortDay ? 'Short within 30 days' : 'No shortfall in 30 days'}</Pill>
      </Row>
      <T v="sm" muted>{`Cash and bank ${rsShort(c.cashAndBank)} · LogiPay wallet ${rsShort(c.wallet.available)} · due this week ${rsShort(c.dueThisWeek)}`}</T>
    </Card>
  );
}
