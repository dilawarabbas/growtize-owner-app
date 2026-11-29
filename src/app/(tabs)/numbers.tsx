import { useState } from 'react';
import { View } from 'react-native';
import { useLocalSearchParams } from 'expo-router';
import { useQueryClient } from '@tanstack/react-query';
import { storeName, useStore } from '@/lib/stores';
import { AppBar, Screen, Stack, Tabs } from '@/ui/components';
import { StoreChips } from '@/ui/StoreChips';
import { Cash } from '@/features/numbers/Cash';
import { Operations } from '@/features/numbers/Operations';
import { PeriodChips } from '@/features/numbers/parts';
import { periodOf, type PeriodKey } from '@/features/numbers/period';
import { Profit } from '@/features/numbers/Profit';
import { Sales } from '@/features/numbers/Sales';

type TabKey = 'sales' | 'profit' | 'cash' | 'operations';
const TABS: { key: TabKey; label: string }[] = [
  { key: 'sales', label: 'Sales' },
  { key: 'profit', label: 'Profit' },
  { key: 'cash', label: 'Cash' },
  { key: 'operations', label: 'Operations' },
];
/** the periods each tab offers (Cash is always today and the next 30 days) */
const PERIODS: Record<TabKey, PeriodKey[]> = {
  sales: ['today', '7d', 'month', 'last_month'],
  profit: ['7d', 'month', 'last_month', 'year'],
  cash: [],
  operations: ['7d', 'month', 'last_month'],
};
/** the query keys each tab reads, for pull to refresh */
const KEYS: Record<TabKey, string[]> = { sales: ['sales'], profit: ['profit'], cash: ['cash', 'today'], operations: ['operations'] };

export default function NumbersScreen() {
  const params = useLocalSearchParams<{ tab?: string }>();
  const [tab, setTab] = useState<TabKey>(TABS.some((t) => t.key === params.tab) ? (params.tab as TabKey) : 'sales');
  const [chosen, setChosen] = useState<PeriodKey>('month');
  const [store] = useStore();
  const qc = useQueryClient();
  const [refreshing, setRefreshing] = useState(false);

  // a period a tab does not offer falls back to this month
  const periodKey = PERIODS[tab].includes(chosen) ? chosen : 'month';
  const period = periodOf(periodKey);
  const sub = `${storeName(store)} · ${tab === 'cash' ? 'today' : period.label}`;

  const refresh = async () => {
    setRefreshing(true);
    try {
      await Promise.all(KEYS[tab].map((k) => qc.refetchQueries({ queryKey: [k], type: 'active' })));
    } finally {
      setRefreshing(false);
    }
  };

  const header = (
    <View>
      <AppBar title="Numbers" sub={sub} back={false} avatar />
      <Tabs items={TABS} value={tab} onChange={setTab} />
    </View>
  );

  return (
    <Screen header={header} padded={false} refreshing={refreshing} onRefresh={refresh}>
      <StoreChips />
      {PERIODS[tab].length ? <View style={{ marginTop: -12 }}><PeriodChips keys={PERIODS[tab]} value={periodKey} onChange={setChosen} /></View> : null}
      <Stack style={{ paddingHorizontal: 16 }}>
        {tab === 'sales' ? <Sales period={period} store={store} /> : null}
        {tab === 'profit' ? <Profit period={period} store={store} /> : null}
        {tab === 'cash' ? <Cash store={store} /> : null}
        {tab === 'operations' ? <Operations period={period} store={store} /> : null}
      </Stack>
    </Screen>
  );
}
