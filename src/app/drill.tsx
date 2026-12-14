import { useMemo, useState } from 'react';
import { router, useLocalSearchParams } from 'expo-router';
import { useInfiniteQuery, useQuery } from '@tanstack/react-query';
import { getIntelOrders, getRealisedOrders, paymentLabel, realisedOutcome, stateLabel, stateTone, type IntelQuery, type RealisedOrder, type RealisedQuery } from '@/api/orders';
import { count, date, rs, toNumber } from '@/lib/format';
import { AppBar, Button, Chip, ChipRow, Empty, ErrorState, List, ListRow, Loading, Pill, Row, Screen, Stack } from '@/ui/components';
import { T } from '@/ui/Text';
import type { Tone } from '@/ui/theme';

type Params = Record<'title' | 'sub' | 'source' | 'from' | 'to' | 'store' | 'by' | 'key' | 'outcome' | 'losing' | 'view' | 'dim' | 'bands', string | string[] | undefined>;
const one = (v: string | string[] | undefined): string | undefined => (Array.isArray(v) ? v[0] : v) || undefined;

type ChipKey = 'all' | 'came_back' | 'losing';
const CHIPS: { key: ChipKey; label: string }[] = [
  { key: 'all', label: 'All' },
  { key: 'came_back', label: 'Came back' },
  { key: 'losing', label: 'Losing' },
];

/** One row as the list shows it, whichever report it came from. No customer names: those stay in the portal. */
type Line = { id: number; no: string; placed: string; what: string; result: string; resultTone?: Tone; status: string; statusTone: Tone };

const dayMonth = (iso: string) => date(iso).slice(0, 5);

const OUTCOME: Record<ReturnType<typeof realisedOutcome>, { label: string; tone: Tone; note: string }> = {
  delivered: { label: 'Delivered', tone: 'ok', note: '' },
  returned: { label: 'Came back', tone: 'bad', note: ' · came back' },
  // its goods count as a loss until the parcel is received back
  not_received: { label: 'Not received yet', tone: 'warn', note: ' · coming back, counted as a loss for now' },
  lost: { label: 'Lost', tone: 'bad', note: ' · lost' },
};

function realisedLine(r: RealisedOrder): Line {
  const c = r.contribution === null ? null : toNumber(r.contribution);
  const o = OUTCOME[realisedOutcome(r)];
  return {
    id: r.id,
    no: r.orderNo ?? `#${r.id}`,
    placed: dayMonth(r.placedAt),
    what: `${r.paymentMethod ? `${paymentLabel(r.paymentMethod)} ` : ''}${rs(r.revenue)}${o.note}`,
    result: c === null ? 'cost unknown' : c > 0 ? `+${rs(c)}` : rs(c),
    resultTone: c === null ? undefined : c < 0 ? 'bad' : 'ok',
    status: o.label,
    statusTone: o.tone,
  };
}

export default function DrillScreen() {
  const p = useLocalSearchParams<Params>();
  const source = one(p.source);
  const title = one(p.title) ?? 'Orders';
  const sub = one(p.sub);

  return (
    <Screen header={<AppBar title={title} sub={sub} />} padded={false}>
      {source === 'realised-profit' ? <RealisedList p={p} /> : source === 'order-intel' ? <IntelList p={p} /> : (
        <Stack style={{ padding: 16 }}>
          <Empty title="Nothing to show" detail="This list was opened without saying which figure it is for." icon="alert" />
        </Stack>
      )}
    </Screen>
  );
}

function Rows({ lines }: { lines: Line[] }) {
  return (
    <List>
      {lines.map((l, i) => (
        <ListRow
          key={l.id}
          first={i === 0}
          label={`Order ${l.no}, placed ${l.placed}, ${l.status}, ${l.result}`}
          onPress={() => router.push({ pathname: '/orders/[id]', params: { id: String(l.id) } })}
          title={
            <Row gap={6}>
              <T v="sm" b style={{ fontFamily: 'monospace' }}>{l.no}</T>
              <T v="xs" muted>{l.placed}</T>
            </Row>
          }
          sub={l.what}
          right={
            <Stack gap={4} style={{ alignItems: 'flex-end' }}>
              <T v="sm" b num tone={l.resultTone}>{l.result}</T>
              <Pill tone={l.statusTone}>{l.status}</Pill>
            </Stack>
          }
        />
      ))}
    </List>
  );
}

function RealisedList({ p }: { p: Params }) {
  const base = useMemo<RealisedQuery>(
    () => ({
      from: one(p.from) ?? '',
      to: one(p.to) ?? '',
      store: one(p.store),
      by: one(p.by),
      key: one(p.key),
      // came back and losing are chips, not part of "All": opened from a loss row, All still shows the group's every order
      outcome: one(p.outcome) === 'delivered' ? 'delivered' : undefined,
      sort: 'placed',
    }),
    [p.from, p.to, p.store, p.by, p.key, p.outcome],
  );
  const [chip, setChip] = useState<ChipKey>(one(p.losing) === '1' ? 'losing' : one(p.outcome) === 'came_back' ? 'came_back' : 'all');
  const withChip = (c: ChipKey): RealisedQuery => (c === 'came_back' ? { ...base, outcome: 'came_back' } : c === 'losing' ? { ...base, losing: '1' } : base);

  const list = useInfiniteQuery({
    queryKey: ['drill', 'realised', withChip(chip)],
    queryFn: ({ pageParam }) => getRealisedOrders({ ...withChip(chip), offset: pageParam || undefined }),
    initialPageParam: 0,
    getNextPageParam: (last) => (last.offset + last.rows.length < last.total && last.rows.length > 0 ? last.offset + last.page : undefined),
  });
  // how many each chip holds (the open chip's own count comes from its list)
  const others = CHIPS.filter((c) => c.key !== chip);
  const c1 = useQuery({ queryKey: ['drill', 'realised', 'count', withChip(others[0]!.key)], queryFn: () => getRealisedOrders(withChip(others[0]!.key)), select: (d) => d.total });
  const c2 = useQuery({ queryKey: ['drill', 'realised', 'count', withChip(others[1]!.key)], queryFn: () => getRealisedOrders(withChip(others[1]!.key)), select: (d) => d.total });
  const counts: Partial<Record<ChipKey, number>> = { [chip]: list.data?.pages[0]?.total, [others[0]!.key]: c1.data, [others[1]!.key]: c2.data };

  const lines = useMemo(() => (list.data?.pages.flatMap((pg) => pg.rows) ?? []).map(realisedLine), [list.data]);
  const total = list.data?.pages[0]?.total ?? 0;

  return (
    <>
      <ChipRow>
        {CHIPS.map((c) => (
          <Chip key={c.key} label={c.label} count={counts[c.key] !== undefined ? count(counts[c.key]) : undefined} on={chip === c.key} onPress={() => setChip(c.key)} />
        ))}
      </ChipRow>
      <Stack style={{ paddingHorizontal: 16 }}>
        {list.isPending ? <Loading /> : null}
        {list.isError && !list.data ? <ErrorState error={list.error} onRetry={() => void list.refetch()} /> : null}
        {list.isSuccess && !lines.length ? <Empty title="No orders" detail="No finished order matches this figure." /> : null}
        {lines.length ? <Rows lines={lines} /> : null}
        {list.hasNextPage ? <Button title="Show more" kind="secondary" busy={list.isFetchingNextPage} onPress={() => void list.fetchNextPage()} /> : null}
        {list.isSuccess && lines.length ? <T v="xs" muted center>{`Newest placed first · ${count(lines.length)} of ${count(total)} · names shown only in the portal`}</T> : null}
      </Stack>
    </>
  );
}

function IntelList({ p }: { p: Params }) {
  const query: IntelQuery = {
    view: one(p.view) ?? '',
    dim: one(p.dim) ?? '',
    key: one(p.key),
    from: one(p.from) ?? '',
    to: one(p.to) ?? '',
    store: one(p.store),
    bands: one(p.bands),
  };
  const q = useQuery({ queryKey: ['drill', 'order-intel', query], queryFn: () => getIntelOrders(query) });
  const lines: Line[] = (q.data?.rows ?? []).map((r) => ({
    id: r.id,
    no: r.orderNo ?? `#${r.id}`,
    placed: dayMonth(r.placedAt),
    what: [r.note, r.city].filter(Boolean).join(' · '),
    result: rs(r.total),
    status: stateLabel(r.state),
    statusTone: stateTone(r.state),
  }));
  return (
    <Stack style={{ padding: 16 }}>
      {q.isPending ? <Loading /> : null}
      {q.isError ? <ErrorState error={q.error} onRetry={() => void q.refetch()} /> : null}
      {q.isSuccess && !lines.length ? <Empty title="No orders" detail="No order matches this figure." /> : null}
      {lines.length ? <Rows lines={lines} /> : null}
      {q.data && lines.length ? (
        <T v="xs" muted center>{`${count(lines.length)} of ${count(q.data.total)}${q.data.more ? ' (the first 500; the rest in the portal)' : ''} · names shown only in the portal`}</T>
      ) : null}
    </Stack>
  );
}
