import { useState } from 'react';
import { View } from 'react-native';
import { router, useLocalSearchParams } from 'expo-router';
import { useMutation, useQuery, useQueryClient } from '@tanstack/react-query';
import { ApiError } from '@/api/client';
import { cachedSizes, decideMatch, getMarketSize, notCounted, packText, POSITION_LABEL, profitOf, sizeName, suggestedBelowFloor, type CompetitorOffer, type CompetitorRow } from '@/api/market';
import { count, date, pct, rs, rsShort, time, toNumber } from '@/lib/format';
import { AppBar, Button, Card, Empty, ErrorState, Loading, Pill, Row, Screen, Stack } from '@/ui/components';
import { Legend } from '@/ui/charts';
import { T } from '@/ui/Text';
import { colors, type Tone } from '@/ui/theme';
import { Table, type Cell } from '@/features/numbers/parts';

const POSITION_TONE: Record<CompetitorRow['advice']['position'], Tone> = { cheapest: 'ok', below_market: 'ok', at_market: 'muted', above_market: 'muted', dearest: 'warn', alone: 'muted' };

/** One size against the competitors (contract §2: GET /owner/market/:catalogItemId; a push link opens it by id alone). */
export default function MarketItemScreen() {
  const params = useLocalSearchParams<{ id: string }>();
  const id = Number(params.id);
  const qc = useQueryClient();
  const valid = Number.isInteger(id) && id > 0;
  const item = useQuery({
    queryKey: ['market', 'item', id],
    queryFn: () => getMarketSize(id),
    enabled: valid,
  });
  // 404: the Owner's report has no such size (no longer matched)
  const gone = !valid || (item.error instanceof ApiError && item.error.status === 404);
  // while it loads, the row Market already has
  const r = item.data ?? (item.isPending && valid ? cachedSizes(qc).get(id) : undefined) ?? null;
  const sales30 = r?.sales30;

  const title = r ? sizeName(r) : 'Product';
  const sub = r ? [r.store, sales30 ? `${count(sales30.qty)} sold in 30 days` : null, sales30 ? rsShort(sales30.amount) : null].filter(Boolean).join(' · ') : undefined;

  return (
    <Screen header={<AppBar title={title} sub={sub} />} onRefresh={() => item.refetch()}>
      {item.isPending && valid && !r ? <Loading /> : null}
      {item.isError && !gone && !r ? <ErrorState error={item.error} onRetry={() => item.refetch()} /> : null}
      {gone ? <Empty title="No offers for this size" detail="Its competitor matches were rejected or have not been seen for days." icon="tag" /> : null}
      {r ? <Body r={r} /> : null}
    </Screen>
  );
}

function Body({ r }: { r: CompetitorRow }) {
  const suggested = r.advice.suggested;
  return (
    <>
      <Card>
        <Row between>
          <T v="eyebrow">Where we stand</T>
          <Pill tone={POSITION_TONE[r.advice.position]}>{POSITION_LABEL[r.advice.position]}</Pill>
        </Row>
        <Strip r={r} />
        <Legend items={[{ label: 'below cost', color: colors.badSoft }, { label: 'below floor', color: colors.warnSoft }, { label: 'healthy', color: colors.okSoft }]} />
      </Card>

      <Costs r={r} />
      <Offers r={r} />

      {suggested && suggestedBelowFloor(r.advice) ? (
        <Card kind="amber" tight>
          <T v="sm" color="#3D2A05">{`The suggested ${rs(suggested)} is below your full cost of ${rs(r.advice.floor)}: every sale would lose money. Check it before using it.`}</T>
        </Card>
      ) : null}
      {suggested ? (
        <Button
          title={`Use ${rs(suggested)} in a price draft`}
          full
          onPress={() => router.push({ pathname: '/price-draft', params: { store: String(r.storeId), ids: String(r.catalogItemId), prices: suggested } })}
        />
      ) : null}
    </>
  );
}

/** The price-position strip: cost, floor, lowest competitor, suggested and ours on one line, over the bands. */
function Strip({ r }: { r: CompetitorRow }) {
  const cost = r.fullCost === null ? null : toNumber(r.fullCost);
  const floor = r.advice.floor === null ? null : toNumber(r.advice.floor);
  const marks: { v: number; label: string; color: string }[] = [];
  if (cost !== null) marks.push({ v: cost, label: 'cost', color: colors.bad });
  if (floor !== null && floor !== cost) marks.push({ v: floor, label: 'floor', color: colors.warn });
  if (r.advice.lowest) marks.push({ v: toNumber(r.advice.lowest), label: 'lowest', color: colors.muted });
  if (r.advice.suggested) marks.push({ v: toNumber(r.advice.suggested), label: 'suggested', color: colors.ok });
  marks.push({ v: toNumber(r.price), label: 'ours', color: colors.fg });
  const vals = marks.map((m) => m.v);
  const lo = Math.min(...vals) * 0.92;
  const hi = Math.max(...vals) * 1.04;
  const at = (v: number) => Math.max(0, Math.min(100, ((v - lo) / (hi - lo || 1)) * 100));
  const costAt = cost === null ? 0 : at(cost);
  const floorAt = floor === null ? costAt : Math.max(costAt, at(floor));
  const words = [
    cost !== null ? `full cost ${rs(cost)}` : null,
    floor !== null && floor !== cost ? `floor ${rs(floor)}` : null,
    r.advice.lowest ? `lowest competitor ${rs(r.advice.lowest)}` : null,
    r.advice.suggested ? `suggested ${rs(r.advice.suggested)}` : null,
    r.advice.median ? `median ${rs(r.advice.median)}` : null,
    `ours ${rs(r.price)}`,
  ].filter(Boolean).join(', ');
  const sorted = [...marks].sort((a, b) => a.v - b.v);
  return (
    <View accessible accessibilityRole="image" accessibilityLabel={`Price position: ${words}`} style={{ height: 92, marginHorizontal: 30, marginTop: 4 }}>
      <View style={{ position: 'absolute', left: 0, right: 0, top: 44, height: 6, borderRadius: 3, overflow: 'hidden', flexDirection: 'row' }}>
        <View style={{ width: `${costAt}%`, backgroundColor: colors.badSoft }} />
        <View style={{ width: `${floorAt - costAt}%`, backgroundColor: colors.warnSoft }} />
        <View style={{ flex: 1, backgroundColor: colors.okSoft }} />
      </View>
      {sorted.map((m, i) => {
        const up = i % 2 === 1;
        const text = (
          <>
            <T v="xs" b num color={m.color} numberOfLines={1}>{rs(m.v)}</T>
            <T v="xs" muted numberOfLines={1}>{m.label}</T>
          </>
        );
        return (
          <View key={m.label} style={{ position: 'absolute', left: `${at(m.v)}%`, width: 72, marginLeft: -36, alignItems: 'center', top: up ? 0 : 50 }}>
            {up ? text : null}
            <View style={{ width: 3, height: up ? 12 : 8, borderRadius: 2, backgroundColor: m.color }} />
            {up ? null : text}
          </View>
        );
      })}
    </View>
  );
}

function Costs({ r }: { r: CompetitorRow }) {
  if (!r.costs || r.fullCost === null) {
    return (
      <Card>
        <T v="eyebrow">Our cost and floor</T>
        <T v="sm" muted>This size has no full cost yet: its supplier price or packing is missing in Growtize.</T>
      </Card>
    );
  }
  const full = toNumber(r.fullCost);
  const floor = r.advice.floor === null ? null : toNumber(r.advice.floor);
  const gain = profitOf(r)!;
  const loss = gain.amount < 0;
  // the floor is the full cost rounded up to the rupee (growtize-node catalog/competitors.ts): shown only when it differs by a rupee or more
  const floorLabel = floor === null || floor - full < 1 ? null : 'Lowest price without a loss';
  const rows: Cell[][] = [
    [{ text: 'Goods', muted: true }, { text: r.costs.purchase === null ? '–' : rs(r.costs.purchase) }],
    [{ text: 'Packing', muted: true }, { text: rs(r.costs.packing) }],
    [{ text: 'Other (wastage, shipping in, overhead, labour)', muted: true }, { text: rs(r.costs.other) }],
    [{ text: 'Full cost', bold: true }, { text: rs(full), bold: true }],
    [{ text: 'Our price' }, { text: rs(r.price) }],
    ...(gain.marketing === null ? [] : [[{ text: 'Marketing (share of our price)', muted: true }, { text: rs(gain.marketing) }]]),
    [
      { text: `${loss ? 'Loss' : 'Profit'} a sale ${gain.marketing === null ? 'before' : 'after'} marketing (${loss ? '−' : ''}${pct(Math.abs(gain.pct))} of our price)`, bold: true, tone: loss ? 'bad' : 'ok' },
      { text: rs(Math.abs(gain.amount)), bold: true, tone: loss ? 'bad' : 'ok' },
    ],
    ...(floorLabel && floor !== null ? [[{ text: floorLabel }, { text: rs(floor) }]] : []),
    ...(r.advice.nightlyFloor ? [[{ text: 'Lowest price nightly pricing keeps' }, { text: rs(r.advice.nightlyFloor) }]] : []),
    ...(r.advice.beatCheapest ? [[{ text: 'Price to beat the cheapest' }, { text: rs(r.advice.beatCheapest) }]] : []),
  ];
  return (
    <Card>
      <T v="eyebrow">Our cost and floor</T>
      <Table rows={rows} label="Our cost and floor" />
    </Card>
  );
}

function seenText(iso: string): string {
  const today = date(new Date());
  const yesterday = date(new Date(Date.now() - 86_400_000));
  if (date(iso) === today) return `today ${time(iso)}`;
  if (date(iso) === yesterday) return 'yesterday';
  return date(iso);
}

function Offers({ r }: { r: CompetitorRow }) {
  const qc = useQueryClient();
  const [decided, setDecided] = useState<Record<number, 'confirmed' | 'rejected'>>({});
  const decide = useMutation({
    mutationFn: (v: { matchId: number; state: 'confirmed' | 'rejected' }) => decideMatch(v.matchId, v.state),
    onSuccess: (_d, v) => {
      setDecided((d) => ({ ...d, [v.matchId]: v.state }));
      qc.invalidateQueries({ queryKey: ['market'] });
      qc.invalidateQueries({ queryKey: ['today'] });
    },
  });
  // a rejected offer leaves the report on the next read: keep showing it here with what was decided
  const [kept] = useState<CompetitorOffer[]>(() => r.offers);
  const offers = [...r.offers, ...kept.filter((k) => decided[k.matchId] === 'rejected' && !r.offers.some((o) => o.matchId === k.matchId))];
  const ours = packText(r.pack);
  return (
    <Card>
      <T v="eyebrow">Competitor offers</T>
      {!offers.length ? <T v="sm" muted>No offers seen in the last three days.</T> : null}
      {offers.length && r.basis === 'suggested' ? <T v="xs" muted>The lowest and median use matches nobody has checked yet. Confirm the right ones below.</T> : null}
      {offers.map((o) => {
        const d = decided[o.matchId];
        const pending = o.state === 'suggested' && !d;
        const per = o.comparable ? `${rs(o.comparable)} per ${ours}` : rs(o.price);
        const busy = decide.isPending && decide.variables?.matchId === o.matchId;
        // a rejected offer kept on screen is no longer in the row: nothing to say about counting it
        const why = r.offers.some((x) => x.matchId === o.matchId) ? notCounted(r, o) : null;
        return (
          <Stack key={o.matchId} gap={6} style={{ paddingTop: 8, borderTopWidth: 1, borderTopColor: colors.sunk }}>
            <Row between>
              <T v="sm" b style={{ flex: 1 }}>{o.competitor}</T>
              <T v="sm" b num>{per}</T>
            </Row>
            <T v="xs" muted>
              {`${rs(o.price)} for ${packText(o.pack)} · seen ${seenText(o.seen)} · ${o.state === 'confirmed' || d === 'confirmed' ? 'confirmed match' : 'suggested match'}${o.inStock ? '' : ' · out of stock'}`}
            </T>
            {why ? <T v="xs" tone="warn">{`Not counted in the lowest and median: ${why}`}</T> : null}
            {o.name ? <T v="xs" muted numberOfLines={2}>{`Their name: ${o.name}`}</T> : null}
            {pending ? (
              <Row gap={8}>
                <Button title="Not the same" kind="secondary" flex={1} disabled={decide.isPending} busy={busy && decide.variables?.state === 'rejected'} onPress={() => decide.mutate({ matchId: o.matchId, state: 'rejected' })} />
                <Button title="Same product" kind="tonal" flex={1} disabled={decide.isPending} busy={busy && decide.variables?.state === 'confirmed'} onPress={() => decide.mutate({ matchId: o.matchId, state: 'confirmed' })} />
              </Row>
            ) : null}
            {d ? <T v="xs" b tone={d === 'confirmed' ? 'ok' : 'bad'}>{d === 'confirmed' ? 'Confirmed as the same product' : 'Marked as not the same product'}</T> : null}
          </Stack>
        );
      })}
      {decide.isError ? <ErrorState error={decide.error} /> : null}
    </Card>
  );
}
