import { useEffect, useMemo, useState, type ReactNode } from 'react';
import { FlatList, RefreshControl, View } from 'react-native';
import { router } from 'expo-router';
import { useSafeAreaInsets } from 'react-native-safe-area-context';
import { keepPreviousData, useInfiniteQuery, useQuery } from '@tanstack/react-query';
import { getOwnerCouriers, getParcels, PARCEL_PAGE, type Parcel, type ParcelFilters, type ParcelStatus } from '@/api/couriers';
import { count, date, rs } from '@/lib/format';
import { STORES, storeName, useStore, type StoreId } from '@/lib/stores';
import { Button, Card, Chip, ChipRow, Empty, ErrorState, Loading, Pill, Row, Sheet, Stack, usePullRefresh } from '@/ui/components';
import { T } from '@/ui/Text';
import { colors } from '@/ui/theme';
import { periodRange } from './Overview';
import { ChoiceRow, DropChip, Field, SearchBox } from './ui';
import { daysBetween, pkDay, pkDayOf, PARCEL_STATUSES, plural, statusInfo, when } from './util';

/** A filter handed in from elsewhere (Overview's tiles, Apply outcomes' "See them"); `nonce` makes a repeat apply. */
export type ParcelPreset = { status: ParcelStatus | null; courier: number | null; nonce: number };

/** the same window as the Overview's "With the courier now" counts (Growtize's PARCELS_MAX_DAYS) */
const DAYS = 90;

export function Parcels({ header, preset }: { header: (sub: string) => ReactNode; preset: ParcelPreset | null }) {
  const insets = useSafeAreaInsets();
  const [store, setStore] = useStore();
  const [text, setText] = useState('');
  const [q, setQ] = useState('');
  const [status, setStatus] = useState<ParcelStatus | null>(preset?.status ?? null);
  const [courier, setCourier] = useState<number | null>(preset?.courier ?? null);
  const [city, setCity] = useState<string | null>(null);
  const [codUnpaid, setCodUnpaid] = useState(false);
  const [sheet, setSheet] = useState<null | 'courier' | 'city' | 'store'>(null);

  // a new preset (a repeat one too: it is a new object) replaces the status and courier filters
  const [seenPreset, setSeenPreset] = useState(preset);
  if (preset !== seenPreset) {
    setSeenPreset(preset);
    if (preset) {
      setStatus(preset.status);
      setCourier(preset.courier);
    }
  }

  // search as the owner types, once they pause
  useEffect(() => {
    const t = setTimeout(() => setQ(text.trim()), 400);
    return () => clearTimeout(t);
  }, [text]);

  const filters: ParcelFilters = { days: DAYS, status, courier, city, store, codUnpaid, q };
  const list = useInfiniteQuery({
    queryKey: ['parcels', filters],
    queryFn: ({ pageParam }) => getParcels(filters, pageParam),
    initialPageParam: 0,
    getNextPageParam: (last, pages) => {
      const loaded = pages.reduce((a, p) => a + p.rows.length, 0);
      return last.rows.length >= PARCEL_PAGE && loaded < last.total ? loaded : undefined;
    },
    placeholderData: keepPreviousData,
  });
  const pull = usePullRefresh(() => list.refetch());
  // the courier filter's accounts come with /owner/couriers (the Overview's default answer, so usually from the cache)
  const accounts = useQuery({ queryKey: ['couriers', store, '30d'], queryFn: () => getOwnerCouriers({ ...periodRange('30d'), store }), select: (d) => d.courierAccounts, staleTime: 300_000 });

  const pages = list.data?.pages;
  const rows = useMemo(() => pages?.flatMap((p) => p.rows) ?? [], [pages]);
  const first = pages?.[0];
  const counts = first?.counts;
  const all = counts ? Object.values(counts).reduce((a, b) => a + b, 0) : undefined;
  const courierName = courier === null ? null : (accounts.data?.find((a) => a.id === courier)?.name ?? `Courier ${courier}`);

  const top = (
    <View style={{ backgroundColor: colors.bg }}>
      <View style={{ paddingHorizontal: 16, paddingTop: 12 }}>
        <SearchBox value={text} onChangeText={setText} placeholder="Order or tracking number" label="Search parcels by order or tracking number" />
      </View>
      <ChipRow>
        <Chip label="All" count={all === undefined ? undefined : count(all)} on={status === null} onPress={() => setStatus(null)} />
        {PARCEL_STATUSES.map((s) => (
          <Chip key={s.key} label={s.label} count={counts ? count(counts[s.key] ?? 0) : undefined} on={status === s.key} onPress={() => setStatus(status === s.key ? null : s.key)} />
        ))}
      </ChipRow>
      <View style={{ marginTop: -12 }}>
        <ChipRow>
          <DropChip label="Courier" value={courierName} onPress={() => setSheet('courier')} />
          <DropChip label="City" value={city} onPress={() => setSheet('city')} />
          <DropChip label="Store" value={store === null ? null : storeName(store)} onPress={() => setSheet('store')} />
          <Chip label="COD not paid" on={codUnpaid} onPress={() => setCodUnpaid(!codUnpaid)} />
        </ChipRow>
      </View>
    </View>
  );

  const footer = rows.length ? (
    <Stack gap={8} style={{ paddingTop: 4, alignItems: 'center' }}>
      <T v="xs" muted center>{`Newest dispatched first · showing ${count(rows.length)} of ${count(first?.total ?? rows.length)}`}</T>
      {list.hasNextPage ? <Button kind="secondary" title={`Show ${PARCEL_PAGE} more`} busy={list.isFetchingNextPage} onPress={() => list.fetchNextPage()} /> : null}
      {list.isFetchNextPageError ? <T v="xs" tone="bad">Could not load more. Try again.</T> : null}
    </Stack>
  ) : null;

  const empty = list.isPending ? (
    <Loading />
  ) : list.isError ? (
    <ErrorState error={list.error} onRetry={() => list.refetch()} />
  ) : (
    <Empty icon="search" title="No parcels" detail={q ? `Nothing dispatched in the last ${DAYS} days matches “${q}”.` : `No parcel dispatched in the last ${DAYS} days matches these filters.`} />
  );

  return (
    <View style={{ flex: 1, backgroundColor: colors.bg, paddingTop: insets.top }}>
      {header(`Parcels dispatched in the last ${DAYS} days`)}
      {top}
      <FlatList
        data={rows}
        keyExtractor={(p) => String(p.orderId)}
        renderItem={({ item }) => <ParcelCard p={item} />}
        contentContainerStyle={{ paddingHorizontal: 16, paddingBottom: 24, gap: 8 }}
        ListEmptyComponent={empty}
        ListFooterComponent={footer ?? undefined}
        onEndReached={() => list.hasNextPage && !list.isFetchingNextPage && list.fetchNextPage()}
        onEndReachedThreshold={0.5}
        keyboardShouldPersistTaps="handled"
        keyboardDismissMode="on-drag"
        refreshControl={<RefreshControl refreshing={pull.refreshing} onRefresh={pull.onRefresh} colors={[colors.accent]} />}
      />

      <Sheet visible={sheet === 'courier'} onClose={() => setSheet(null)} label="Filter by courier">
        <T v="h2">Courier</T>
        <View>
          <ChoiceRow title="All couriers" on={courier === null} onPress={() => (setCourier(null), setSheet(null))} />
          {accounts.isPending ? <Loading /> : null}
          {accounts.isError ? <ErrorState error={accounts.error} onRetry={() => accounts.refetch()} /> : null}
          {accounts.data?.map((a) => (
            <ChoiceRow key={a.id} title={a.name} sub={a.company && a.company !== a.name ? a.company : undefined} on={courier === a.id} onPress={() => (setCourier(a.id), setSheet(null))} />
          ))}
        </View>
      </Sheet>

      <CitySheet visible={sheet === 'city'} value={city} onClose={() => setSheet(null)} onPick={(c) => (setCity(c), setSheet(null))} />

      <Sheet visible={sheet === 'store'} onClose={() => setSheet(null)} label="Filter by store">
        <T v="h2">Store</T>
        <View>
          <ChoiceRow title="All stores" on={store === null} onPress={() => (setStore(null), setSheet(null))} />
          {STORES.map((s) => (
            <ChoiceRow key={s.id} title={s.name} on={store === s.id} onPress={() => (setStore(s.id as StoreId), setSheet(null))} />
          ))}
        </View>
        <T v="xs" muted>The store you pick applies on every tab.</T>
      </Sheet>
    </View>
  );
}

function CitySheet({ visible, value, onClose, onPick }: { visible: boolean; value: string | null; onClose: () => void; onPick: (c: string | null) => void }) {
  const [draft, setDraft] = useState(value ?? '');
  // while open, the draft starts from the current city each time the sheet opens or the city changes
  const [seen, setSeen] = useState({ visible, value });
  if (seen.visible !== visible || seen.value !== value) {
    setSeen({ visible, value });
    if (visible) setDraft(value ?? '');
  }
  return (
    <Sheet visible={visible} onClose={onClose} label="Filter by city">
      <T v="h2">City</T>
      <Field label="City name" value={draft} onChangeText={setDraft} placeholder="e.g. Lahore" autoCapitalize="words" returnKeyType="done" onSubmitEditing={() => onPick(draft.trim() || null)} />
      <Row gap={8}>
        <Button kind="secondary" title="Any city" flex={1} onPress={() => onPick(null)} />
        <Button title="Show" flex={1.5} onPress={() => onPick(draft.trim() || null)} />
      </Row>
    </Sheet>
  );
}

function codText(p: Parcel): { text: string; warn: boolean } {
  if (!p.cod) return { text: 'Prepaid', warn: false };
  if (p.cod.paid) return { text: `COD ${rs(p.cod.amount)}${p.cod.paidAt ? ` · paid ${date(p.cod.paidAt).slice(0, 5)}` : ' · paid'}`, warn: false };
  // received in the books before the courier says paid (an early payment, a remittance)
  if (p.cod.paidInBooks) return { text: `COD ${rs(p.cod.amount)} · paid in the books`, warn: false };
  // before delivery nothing is owed yet; the design shows "not paid" on open COD parcels
  return { text: `COD ${rs(p.cod.amount)}${p.status === 'returned' || p.status === 'lost' ? '' : ' · not paid'}`, warn: p.status !== 'returned' && p.status !== 'lost' };
}

function ParcelCard({ p }: { p: Parcel }) {
  const st = statusInfo(p.status);
  const silentDays = p.lastEvent ? daysBetween(pkDayOf(p.lastEvent.at), pkDay(0)) : null;
  const label = p.status === 'no_news' && silentDays !== null ? `No news ${silentDays} d` : st.short;
  const cod = codText(p);
  const days = plural(p.daysWithCourier, 'day');
  const store = p.storeName;
  return (
    <Card
      tight
      onPress={() => router.push({ pathname: '/parcel/[id]', params: { id: String(p.orderId) } })}
      label={`${p.orderNo ?? 'Order'} ${store}, ${label}. ${p.courier ?? ''} ${p.trackingNo}. ${p.city ?? ''}, sent ${date(p.dispatchedAt)}, ${days} with the courier. ${cod.text}`}
    >
      <Row between>
        <Row gap={6} style={{ flexShrink: 1 }}>
          <T v="sm" b num>{p.orderNo ?? `#${p.orderId}`}</T>
          <T v="xs" muted numberOfLines={1}>{store}</T>
        </Row>
        <Pill tone={st.tone}>{label}</Pill>
      </Row>
      <Row between>
        <T v="xs" muted numberOfLines={1} style={{ flexShrink: 1 }}>{`${p.courier ?? 'No courier'} · `}<T v="xs" muted num>{p.trackingNo}</T></T>
        <T v="xs" muted>{p.lastEvent ? when(p.lastEvent.at) : '–'}</T>
      </Row>
      <Row between>
        <T v="sm" numberOfLines={1} style={{ flexShrink: 1 }}>{`${p.city ?? '–'} · sent ${date(p.dispatchedAt).slice(0, 5)} · ${days}`}</T>
        <T v="sm" num tone={cod.warn ? 'warn' : undefined} b={cod.warn} muted={!cod.warn}>{cod.text}</T>
      </Row>
    </Card>
  );
}
