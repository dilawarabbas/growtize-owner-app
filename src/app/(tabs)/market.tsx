import { useState } from 'react';
import { Pressable, View } from 'react-native';
import { router, useLocalSearchParams } from 'expo-router';
import { useInfiniteQuery, useQuery } from '@tanstack/react-query';
import { FLAG_LABEL, getMarket, getSites, profitOf, sizeName, suggestedBelowFloor, type CompetitorFlag, type CompetitorSites, type MarketRow } from '@/api/market';
import { useStore } from '@/lib/stores';
import { count, date, pct, rs, rsShort, time, toNumber } from '@/lib/format';
import { AppBar, Button, Empty, ErrorState, Grid, List, Loading, Pill, Row, Screen, Stack } from '@/ui/components';
import { Icon } from '@/ui/Icon';
import { StoreChips } from '@/ui/StoreChips';
import { T } from '@/ui/Text';
import { colors, TOUCH, type Tone } from '@/ui/theme';

type Filter = CompetitorFlag | 'all';
const FLAGS: Filter[] = ['below_floor', 'below_cost', 'above_market', 'below_market', 'to_review', 'all'];
const TILE: Record<Filter, { label: string; color: string; bg: string }> = {
  below_floor: { label: FLAG_LABEL.below_floor, color: colors.bad, bg: colors.badSofter },
  below_cost: { label: FLAG_LABEL.below_cost, color: colors.warn, bg: colors.warnSofter },
  above_market: { label: FLAG_LABEL.above_market, color: colors.fg, bg: colors.surface },
  below_market: { label: FLAG_LABEL.below_market, color: colors.ok, bg: colors.accentSofter },
  to_review: { label: FLAG_LABEL.to_review, color: colors.info, bg: colors.surface },
  all: { label: 'All matched', color: colors.fg, bg: colors.surface },
};

type Ticked = Record<number, { price: string; storeId: number }>;

/** The row's flag pill (the service's `flags`): under a flag filter, that flag; else the most pressing one. */
function pill(r: MarketRow, filter: Filter): { text: string; tone: Tone } {
  const review = r.offers.filter((o) => o.state === 'suggested').length;
  const flags = r.flags;
  const of = (f: CompetitorFlag): { text: string; tone: Tone } => {
    switch (f) {
      case 'below_floor':
        return { text: 'Selling at a loss', tone: 'bad' };
      case 'below_cost':
        return { text: 'Competitor under cost', tone: 'warn' };
      case 'above_market':
        return { text: 'Above market', tone: 'muted' };
      case 'below_market':
        return { text: 'Room to raise', tone: 'ok' };
      case 'to_review':
        return { text: `${review} to review`, tone: 'info' };
    }
  };
  if (filter !== 'all' && flags.includes(filter)) return of(filter);
  const first = (['below_floor', 'below_cost', 'above_market', 'below_market', 'to_review'] as CompetitorFlag[]).find((f) => flags.includes(f));
  return first ? of(first) : { text: 'At the market', tone: 'muted' };
}

function readLine(s?: CompetitorSites): string {
  const last = s?.sites.map((x) => x.lastOkAt).filter((x): x is string => !!x).sort().pop();
  if (!last) return 'Competitor prices';
  const today = date(new Date());
  return `Competitor prices · read ${time(last)} ${date(last) === today ? 'today' : date(last)}`;
}

export default function MarketScreen() {
  const params = useLocalSearchParams<{ flag?: string }>();
  const [store] = useStore();
  const [filter, setFilter] = useState<Filter>(FLAGS.includes(params.flag as Filter) ? (params.flag as Filter) : 'all');
  const [ticked, setTicked] = useState<Ticked>({});

  // a new flag from a link (Competitor sites › Review) picks that tile; a price draft is for one store, so a new
  // store starts the ticks again (state adjusted while rendering, not in an effect)
  const [seen, setSeen] = useState({ flag: params.flag, store });
  if (seen.flag !== params.flag || seen.store !== store) {
    if (seen.flag !== params.flag && FLAGS.includes(params.flag as Filter)) setFilter(params.flag as Filter);
    if (seen.store !== store) setTicked({});
    setSeen({ flag: params.flag, store });
  }

  const list = useInfiniteQuery({
    queryKey: ['market', store, filter],
    queryFn: ({ pageParam }) => getMarket({ store, flag: filter === 'all' ? null : filter, offset: pageParam }),
    initialPageParam: 0,
    getNextPageParam: (last, all) => {
      const loaded = all.reduce((a, p) => a + p.rows.length, 0);
      return last.rows.length && loaded < last.total ? loaded : undefined;
    },
  });
  // the counts, and every matched size (the "All matched" tile: the total with no flag)
  const summary = useQuery({ queryKey: ['market', store, 'summary'], queryFn: () => getMarket({ store }), enabled: filter !== 'all' });
  const sites = useQuery({ queryKey: ['market', 'sites'], queryFn: getSites });

  const first = list.data?.pages[0];
  const allMatched = filter === 'all' ? first?.total : summary.data?.total;
  const counts = first?.counts ?? summary.data?.counts;
  const rows = list.data?.pages.flatMap((p) => p.rows) ?? [];
  const errors = sites.data?.sites.filter((s) => s.active && s.lastError).length ?? 0;
  const siteCount = sites.data?.sites.filter((s) => s.active).length ?? 0;

  const tickedIds = Object.keys(ticked).map(Number);
  const storesTicked = new Set(Object.values(ticked).map((t) => t.storeId));
  const oneStore = storesTicked.size === 1 ? [...storesTicked][0]! : null;

  const toggle = (r: MarketRow) => {
    if (!r.advice.suggested) return;
    setTicked((t) => {
      const next = { ...t };
      if (next[r.catalogItemId]) delete next[r.catalogItemId];
      else next[r.catalogItemId] = { price: r.advice.suggested!, storeId: r.storeId };
      return next;
    });
  };

  const makeDraft = () => {
    if (!oneStore) return;
    router.push({
      pathname: '/price-draft',
      params: { store: String(oneStore), ids: tickedIds.join(','), prices: tickedIds.map((id) => ticked[id]!.price).join(',') },
    });
  };

  const footer = (
    <View style={{ backgroundColor: colors.surface, borderTopWidth: 1, borderTopColor: colors.line, paddingVertical: 10, paddingHorizontal: 16, flexDirection: 'row', alignItems: 'center', gap: 12 }}>
      <View style={{ flex: 1 }}>
        <T v="body" b>{`${tickedIds.length} ticked`}</T>
        <T v="xs" muted>{storesTicked.size > 1 ? 'Tick sizes of one store for a draft' : 'at their suggested prices'}</T>
      </View>
      <Button title="Make price draft" onPress={makeDraft} disabled={!oneStore} />
    </View>
  );

  return (
    <Screen
      header={<AppBar title="Market" sub={readLine(sites.data)} back={false} avatar />}
      padded={false}
      onRefresh={() => Promise.all([list.refetch(), sites.refetch(), filter !== 'all' ? summary.refetch() : null])}
      footer={footer}
    >
      <StoreChips />
      <Stack style={{ paddingHorizontal: 16 }}>
        <Grid cols={3}>
          {FLAGS.map((f) => {
            const t = TILE[f];
            const n = f === 'all' ? (allMatched ?? null) : counts ? counts[f] : null;
            const on = filter === f;
            return (
              <Pressable
                key={f}
                accessibilityRole="button"
                accessibilityState={{ selected: on }}
                accessibilityLabel={`${t.label}: ${n === null ? 'loading' : count(n)}. Shows these sizes.`}
                onPress={() => setFilter(f)}
                style={{ minHeight: 72, paddingVertical: 10, paddingHorizontal: 12, borderRadius: 14, backgroundColor: t.bg, borderWidth: on ? 2 : 1, borderColor: on ? colors.accent : colors.line, gap: 2 }}
              >
                <T v="kpi" color={t.color}>{n === null ? '–' : count(n)}</T>
                <T v="xs" color={colors.fg2}>{t.label}</T>
              </Pressable>
            );
          })}
        </Grid>

        <Row between style={{ paddingHorizontal: 4, paddingTop: 2 }}>
          <T v="eyebrow" style={{ flex: 1 }}>{`${TILE[filter].label} · by sales at stake`}</T>
          {sites.data ? (
            <Pressable
              accessibilityRole="link"
              accessibilityLabel={`${siteCount} competitor sites${errors ? `, ${errors} with an error` : ''}. Opens competitor sites.`}
              onPress={() => router.push('/competitors')}
              style={{ minHeight: TOUCH, justifyContent: 'center' }}
              hitSlop={4}
            >
              <T v="sm" b color={colors.accent}>
                {`${siteCount} sites`}
                {errors ? <T v="sm" b tone="bad">{` · ${errors} ${errors === 1 ? 'error' : 'errors'}`}</T> : null}
              </T>
            </Pressable>
          ) : null}
        </Row>

        {list.isPending ? <Loading /> : null}
        {list.isError && !rows.length ? <ErrorState error={list.error} onRetry={() => list.refetch()} /> : null}
        {first && !rows.length ? <Empty title="Nothing here" detail={filter === 'all' ? 'No size has a matched competitor offer yet.' : `No size is flagged “${TILE[filter].label.toLowerCase()}”.`} /> : null}
        {rows.length ? (
          <List>
            {rows.map((r, i) => (
              <MarketItemRow key={r.catalogItemId} r={r} first={i === 0} on={!!ticked[r.catalogItemId]} onToggle={() => toggle(r)} filter={filter} />
            ))}
          </List>
        ) : null}
        {list.hasNextPage ? <Button title="Show more" kind="secondary" busy={list.isFetchingNextPage} onPress={() => list.fetchNextPage()} /> : null}
      </Stack>
    </Screen>
  );
}

type Gain = ReturnType<typeof profitOf>;

/** "loss Rs 250 a sale (−9.1%)" / "profit Rs 200 a sale after marketing (20.0%)": the percent is of our price. */
function gainText(g: NonNullable<Gain>): string {
  const word = g.amount < 0 ? 'loss' : 'profit';
  return `${word} ${rs(Math.abs(g.amount))} a sale${g.marketing === null ? '' : ' after marketing'} (${g.pct < 0 ? '−' : ''}${pct(Math.abs(g.pct))})`;
}

const gainWords = (g: Gain) => (g ? `Our cost ${rs(g.cost)}, ${gainText(g)} of our price` : 'Our cost not set yet');

/** Growtize's "below our cost" is about the market: its cheapest offer is under our full cost (not our own price). */
function marketUnder(r: MarketRow): string | null {
  if (!r.advice.belowOurCost || !r.advice.lowest || r.fullCost === null) return null;
  return `Cheapest competitor ${rs(r.advice.lowest)} is ${rs(toNumber(r.fullCost) - toNumber(r.advice.lowest))} under our cost`;
}

function MarketItemRow({ r, first, on, onToggle, filter }: { r: MarketRow; first: boolean; on: boolean; onToggle: () => void; filter: Filter }) {
  const name = sizeName(r);
  const p = pill(r, filter);
  const canTick = !!r.advice.suggested;
  const gain = profitOf(r);
  const under = marketUnder(r);
  return (
    <View style={{ flexDirection: 'row', alignItems: 'flex-start', borderTopWidth: first ? 0 : 1, borderTopColor: colors.sunk }}>
      <Pressable
        accessibilityRole="checkbox"
        accessibilityState={{ checked: on, disabled: !canTick }}
        accessibilityLabel={canTick ? `Tick ${name} at ${rs(r.advice.suggested)}` : `${name} has no suggested price`}
        disabled={!canTick}
        onPress={onToggle}
        style={{ width: TOUCH, height: TOUCH + 8, alignItems: 'center', justifyContent: 'center', marginLeft: 4 }}
      >
        <View style={{ width: 22, height: 22, borderRadius: 5, borderWidth: 2, borderColor: on ? colors.accent : canTick ? colors.line2 : colors.sunk, backgroundColor: on ? colors.accent : colors.surface, alignItems: 'center', justifyContent: 'center' }}>
          {on ? <Icon name="check" size={16} color={colors.accentFg} strokeWidth={3} /> : null}
        </View>
      </Pressable>
      <Pressable
        accessibilityRole="button"
        accessibilityLabel={`${name}, ${p.text}. Ours ${rs(r.price)}, lowest ${rs(r.advice.lowest)}, median ${rs(r.advice.median)}, suggested ${rs(r.advice.suggested)}${suggestedBelowFloor(r.advice) ? ', below your full cost' : ''}. ${gainWords(gain)}.${under ? ` ${under}.` : ''} ${rs(r.sales30.amount)} sold in 30 days. Opens the size.`}
        onPress={() => router.push({ pathname: '/market/[id]', params: { id: String(r.catalogItemId) } })}
        style={({ pressed }) => [{ flex: 1, paddingVertical: 12, paddingRight: 16, gap: 3 }, pressed && { backgroundColor: colors.surface2 }]}
      >
        <Row between top>
          <T v="sm" b style={{ flex: 1 }}>{name}</T>
          <Pill tone={p.tone}>{p.text}</Pill>
        </Row>
        <T v="xs" muted>
          {'Ours '}
          <T v="xs" b color={colors.fg}>{rs(r.price)}</T>
          {` · lowest ${r.advice.lowest ? rs(r.advice.lowest) : '–'} · median ${r.advice.median ? rs(r.advice.median) : '–'}`}
        </T>
        <T v="xs" muted>
          {gain ? `Our cost ${rs(gain.cost)} · ` : 'Our cost not set yet'}
          {gain ? <T v="xs" b tone={gain.amount < 0 ? 'bad' : 'ok'}>{gainText(gain)}</T> : null}
        </T>
        {under ? <T v="xs" tone="warn">{under}</T> : null}
        <Row between>
          <T v="xs" muted>
            {'Suggested '}
            <T v="xs" b tone={suggestedBelowFloor(r.advice) ? 'warn' : 'ok'}>{r.advice.suggested ? rs(r.advice.suggested) : '–'}</T>
            {suggestedBelowFloor(r.advice) ? <T v="xs" tone="warn">{' · below your full cost'}</T> : null}
          </T>
          <T v="xs" muted>{`${rsShort(r.sales30.amount)} in 30 days`}</T>
        </Row>
      </Pressable>
    </View>
  );
}

