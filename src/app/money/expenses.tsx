import { View } from 'react-native';
import { router } from 'expo-router';
import { useQuery } from '@tanstack/react-query';
import { getExpenses, type Expenses } from '@/api/money';
import { useStore } from '@/lib/stores';
import { rs, toNumber } from '@/lib/format';
import { pkDay, ymdToDmy } from '@/features/couriers/util';
import { barPct } from '@/features/money/logic';
import { AppBar, Bar, Button, Card, ErrorState, List, ListRow, Loading, Row, Screen, SectionLabel, Stack } from '@/ui/components';
import { StoreChips } from '@/ui/StoreChips';
import { T } from '@/ui/Text';
import { colors } from '@/ui/theme';

const MONTHS = ['January', 'February', 'March', 'April', 'May', 'June', 'July', 'August', 'September', 'October', 'November', 'December'];
export const monthLabel = (ym: string) => `${MONTHS[Number(ym.slice(5, 7)) - 1] ?? ''} ${ym.slice(0, 4)}`;

/** Expenses this month, by head and the latest ones, for one store or all. */
export default function ExpensesScreen() {
  const [store] = useStore();
  const month = pkDay(0).slice(0, 7);
  const q = useQuery({ queryKey: ['money', 'expenses', month, store], queryFn: () => getExpenses(month, store) });
  return (
    <Screen
      padded={false}
      header={<AppBar title="Expenses" sub={monthLabel(month)} />}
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
  const max = Math.max(0, ...d.byHead.map((h) => toNumber(h.amount)));
  return (
    <>
      <Card>
        <T v="eyebrow">Spent this month</T>
        <T v="kpiL">{rs(d.total)}</T>
        <Stack gap={10}>
          {d.byHead.map((h) => (
            <Stack key={h.headId} gap={4}>
              <Row between>
                <T v="sm">{h.head}</T>
                <T v="sm" b num>{rs(h.amount)}</T>
              </Row>
              <Bar value={barPct(toNumber(h.amount), max) / 100} height={6} />
            </Stack>
          ))}
        </Stack>
      </Card>
      {d.items.length ? (
        <>
          <SectionLabel>Recent</SectionLabel>
          <List>
            {d.items.map((e, i) => (
              <ListRow
                key={`${e.entryId}-${e.headId}-${i}`}
                first={i === 0}
                title={e.description || e.head}
                sub={[ymdToDmy(e.date), e.head, e.store, e.paidFrom].filter(Boolean).join(' · ')}
                right={
                  <Stack gap={0} style={{ alignItems: 'flex-end' }}>
                    <T v="sm" b num>{rs(e.amount)}</T>
                    {e.hasReceipt ? <T v="xs" b tone="ok">Receipt</T> : null}
                  </Stack>
                }
              />
            ))}
          </List>
        </>
      ) : (
        <T v="sm" muted center>No expenses recorded for this store this month.</T>
      )}
    </>
  );
}
