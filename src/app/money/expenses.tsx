import { View } from 'react-native';
import { router } from 'expo-router';
import { useQuery } from '@tanstack/react-query';
import { getExpenses, type Expenses } from '@/api/money';
import { useStore } from '@/lib/stores';
import { rs, toNumber } from '@/lib/format';
import { ymdToDmy } from '@/features/couriers/util';
import { barPct } from '@/features/money/logic';
import { AppBar, Bar, Button, Card, ErrorState, List, ListRow, Loading, Pill, Row, Screen, SectionLabel, Stack } from '@/ui/components';
import { StoreChips } from '@/ui/StoreChips';
import { T } from '@/ui/Text';
import { colors } from '@/ui/theme';

const MONTHS = ['January', 'February', 'March', 'April', 'May', 'June', 'July', 'August', 'September', 'October', 'November', 'December'];
const monthLabel = (ym: string) => `${MONTHS[Number(ym.slice(5, 7)) - 1] ?? ''} ${ym.slice(0, 4)}`;

/** Expenses this month, by head and the latest ones, for one store or all. */
export default function ExpensesScreen() {
  const [store] = useStore();
  const q = useQuery({ queryKey: ['money', 'expenses', store], queryFn: () => getExpenses(store) });
  return (
    <Screen
      padded={false}
      header={<AppBar title="Expenses" sub={q.data ? monthLabel(q.data.month) : undefined} />}
      onRefresh={() => q.refetch()}
      footer={
        <View style={{ padding: 16, paddingBottom: 24, backgroundColor: colors.bg }}>
          <Button title="+ Record expense" full onPress={() => router.push('/money/expense')} />
        </View>
      }
    >
      <StoreChips />
      <Stack style={{ paddingHorizontal: 16 }}>
        {q.isPending ? <Loading /> : null}
        {q.isError ? <ErrorState error={q.error} onRetry={() => q.refetch()} /> : null}
        {q.data ? <Body d={q.data} /> : null}
      </Stack>
    </Screen>
  );
}

function Body({ d }: { d: Expenses }) {
  const max = Math.max(0, ...d.heads.map((h) => toNumber(h.amount)));
  return (
    <>
      <Card>
        <T v="eyebrow">Spent this month</T>
        <Row between>
          <T v="kpiL">{rs(d.total)}</T>
          {d.vsLastMonthPct !== null ? <Pill tone={d.vsLastMonthPct > 0 ? 'warn' : 'ok'}>{`${d.vsLastMonthPct > 0 ? '+' : '−'}${Math.abs(d.vsLastMonthPct)}% vs last month to date`}</Pill> : null}
        </Row>
        <Stack gap={10}>
          {d.heads.map((h) => (
            <Stack key={h.name} gap={4}>
              <Row between>
                <T v="sm">{h.name}</T>
                <T v="sm" b num>{rs(h.amount)}</T>
              </Row>
              <Bar value={barPct(toNumber(h.amount), max) / 100} height={6} />
            </Stack>
          ))}
        </Stack>
      </Card>
      <SectionLabel>Recent</SectionLabel>
      <List>
        {d.recent.map((e, i) => (
          <ListRow
            key={e.id}
            first={i === 0}
            title={e.what}
            sub={`${ymdToDmy(e.on).slice(0, 5)} · ${e.store} · ${e.from}`}
            right={
              <Stack gap={0} style={{ alignItems: 'flex-end' }}>
                <T v="sm" b num>{rs(e.amount)}</T>
                {e.receipt ? <T v="xs" b tone="ok">Receipt</T> : null}
              </Stack>
            }
          />
        ))}
      </List>
      {!d.recent.length ? <T v="sm" muted center>No expenses recorded for this store this month.</T> : null}
    </>
  );
}
