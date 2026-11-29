import { useState } from 'react';
import { TextInput, View } from 'react-native';
import { router, useLocalSearchParams } from 'expo-router';
import { useMutation, useQuery, useQueryClient } from '@tanstack/react-query';
import { ApiError } from '@/api/client';
import { applyPriceBatch, cachedSizes, draftFromPrices, getMarketSize, getPriceBatch, sizeName } from '@/api/market';
import { storeName } from '@/lib/stores';
import { parseAmount, rs, toNumber } from '@/lib/format';
import { AppBar, Button, Card, Empty, ErrorState, Loading, Row, Screen, Stack } from '@/ui/components';
import { T } from '@/ui/Text';
import { colors, fonts, radius, TOUCH } from '@/ui/theme';

type Outcome = { kind: 'applied'; applied: number; skipped: number } | { kind: 'saved'; id: number; sizes: number };
type Failure = { error: unknown; savedId: number | null };

const MAX_PRICE = 1_000_000;
const list = (s: string | undefined) => (s ? s.split(',').filter(Boolean) : []);
const whole = (s: string) => String(Math.round(toNumber(s)));
/** a size the report no longer has (404) is null; any other failure stays a failure */
const gone = (e: unknown): null => {
  if (e instanceof ApiError && e.status === 404) return null;
  throw e;
};

export default function PriceDraftScreen() {
  const params = useLocalSearchParams<{ store?: string; ids?: string; prices?: string }>();
  const storeId = Number(params.store);
  const ids = list(params.ids).map(Number).filter((n) => Number.isInteger(n) && n > 0);
  const asked = list(params.prices);
  const qc = useQueryClient();

  const [values, setValues] = useState<Record<number, string>>(() => Object.fromEntries(ids.map((id, i) => [id, asked[i] ? whole(asked[i]!) : ''])));
  const [outcome, setOutcome] = useState<Outcome | null>(null);
  const [failure, setFailure] = useState<Failure | null>(null);

  // names, costs and 30 days' sales come from Market's cache; a size not there is read on its own (GET /owner/market/:id)
  const known = cachedSizes(qc);
  const missing = ids.some((id) => !known.has(id));
  const lookup = useQuery({
    queryKey: ['market', 'draft-lookup', ids.join(',')],
    // a size no longer compared (404) is left out: its line shows by id
    queryFn: async () => (await Promise.all(ids.filter((id) => !cachedSizes(qc).has(id)).map((id) => getMarketSize(id).catch(gone)))).filter((r) => r !== null),
    enabled: missing,
  });

  const lines = ids.map((id) => {
    const r = known.get(id);
    const n = parseAmount(values[id] ?? '');
    const old = r ? toNumber(r.price) : null;
    const cost = r?.fullCost ? toNumber(r.fullCost) : null;
    return { id, r, n, old, cost, name: r ? sizeName(r) : `Size ${id}` };
  });
  const invalid = lines.filter((l) => l.n === null || l.n < 1 || l.n > MAX_PRICE);
  const priced = lines.filter((l) => l.n !== null && l.old);
  const avg = priced.length ? (priced.reduce((a, l) => a + (l.n! - l.old!) / l.old!, 0) / priced.length) * 100 : null;
  const withSales = priced.filter((l) => l.r?.sales30);
  const effect = withSales.reduce((a, l) => a + (l.n! - l.old!) * (l.r!.sales30!.qty), 0);

  const run = useMutation({
    mutationFn: async (apply: boolean): Promise<Outcome> => {
      const prices = lines.map((l) => ({ catalogItemId: l.id, price: String(l.n) }));
      const made = await draftFromPrices(storeId, prices, 'Chosen in Growtize Pulse › Market');
      if (!apply) return { kind: 'saved', id: made.id, sizes: made.sizes };
      try {
        // from-prices does not return the version: read it, then apply (the client asks for the fingerprint)
        const batch = await getPriceBatch(made.id);
        const done = await applyPriceBatch(made.id, batch.version);
        return { kind: 'applied', applied: done.applied, skipped: done.skipped };
      } catch (error) {
        throw { error, savedId: made.id } satisfies Failure;
      }
    },
    onMutate: () => setFailure(null),
    onSuccess: (o) => {
      setOutcome(o);
      qc.invalidateQueries({ queryKey: ['market'] });
      qc.invalidateQueries({ queryKey: ['today'] });
    },
    onError: (e) => {
      const f = e as unknown as Partial<Failure>;
      setFailure(f && 'savedId' in f ? { error: f.error, savedId: f.savedId ?? null } : { error: e, savedId: null });
      if (f && 'savedId' in f && f.savedId) qc.invalidateQueries({ queryKey: ['market'] });
    },
  });

  const header = <AppBar title="New price draft" sub={`${storeName(storeId)} · ${ids.length === 1 ? '1 size' : `${ids.length} sizes`} from Market`} />;

  if (!ids.length || !Number.isFinite(storeId)) {
    return (
      <Screen header={header}>
        <Empty title="No sizes chosen" detail="Tick sizes on Market, then make a price draft." icon="tag" />
      </Screen>
    );
  }

  if (outcome) {
    return (
      <Screen header={header}>
        <Card kind="mint">
          <T v="h2">{outcome.kind === 'applied' ? 'New prices applied' : 'Saved as a draft'}</T>
          <T v="sm" color={colors.fg2}>
            {outcome.kind === 'applied'
              ? `${outcome.applied === 1 ? '1 size' : `${outcome.applied} sizes`} now sell at the new prices${outcome.skipped ? `; ${outcome.skipped} left alone because their price changed meanwhile or they are off sale` : ''}. It can be undone from Catalog › Pricing.`
              : `${outcome.sizes === 1 ? '1 size' : `${outcome.sizes} sizes`} wait in Catalog › Pricing on the portal, to send for approval or apply there.`}
          </T>
        </Card>
        <Button title="Back to Market" onPress={() => router.navigate('/(tabs)/market')} full />
      </Screen>
    );
  }

  return (
    <Screen header={header}>
      {missing && lookup.isPending ? <Loading label="Loading the sizes" /> : null}
      {lines.map((l) => (
        <Card key={l.id} tight>
          <Row between>
            <T v="body" b style={{ flex: 1 }}>{l.name}</T>
            {l.old !== null ? <T v="xs" muted>{`now ${rs(l.old)}`}</T> : null}
          </Row>
          <Row gap={10} top>
            <Stack gap={4} style={{ flex: 1 }}>
              <T v="xs" muted nativeID={`price-${l.id}`}>New price (Rs)</T>
              <TextInput
                value={values[l.id] ?? ''}
                onChangeText={(t) => setValues((v) => ({ ...v, [l.id]: t.replace(/[^0-9]/g, '') }))}
                keyboardType="number-pad"
                inputMode="numeric"
                maxLength={7}
                accessibilityLabel={`New price for ${l.name}, in rupees`}
                accessibilityLabelledBy={`price-${l.id}`}
                style={{ height: TOUCH, borderWidth: 1, borderColor: l.n === null || l.n < 1 ? colors.bad : colors.line2, borderRadius: radius.sm, paddingHorizontal: 12, fontFamily: fonts.semibold, fontSize: 16, color: colors.fg, backgroundColor: colors.surface, fontVariant: ['tabular-nums'] }}
              />
            </Stack>
            <Margin l={l} />
          </Row>
        </Card>
      ))}

      <Card kind="mint">
        <T v="eyebrow" color={colors.accentDark}>If applied</T>
        <Row between>
          <T v="sm">Average change</T>
          <T v="sm" b num>{avg === null ? '–' : `${avg > 0 ? '+' : avg < 0 ? '−' : ''}${Math.abs(avg).toFixed(1)}%`}</T>
        </Row>
        <Row between>
          <T v="sm" style={{ flex: 1 }}>Margin a month, at 30 days’ sales</T>
          <T v="sm" b num tone={effect >= 0 ? 'ok' : 'bad'}>{withSales.length ? `${effect >= 0 ? '+' : '−'}${rs(Math.abs(effect))}` : '–'}</T>
        </Row>
        {withSales.length < priced.length ? <T v="xs" muted>Some sizes have no 30 days’ sales here and are left out of this figure.</T> : null}
      </Card>

      {invalid.length ? <T v="sm" tone="bad">{`A price is between Rs 1 and Rs ${MAX_PRICE.toLocaleString('en-US')}: check ${invalid.map((l) => l.name).join(', ')}.`}</T> : null}
      {failure ? (
        <View style={{ gap: 6 }}>
          {failure.savedId ? <T v="sm" tone="warn" b>{`The draft was saved but not applied. It waits in Catalog › Pricing on the portal.`}</T> : null}
          <ErrorState error={failure.error} />
        </View>
      ) : null}

      <Button title="Apply now" icon="fingerprint" full disabled={!!invalid.length || run.isPending || !!failure?.savedId} busy={run.isPending && run.variables === true} onPress={() => run.mutate(true)} />
      <Button title="Save as a draft for the portal" kind="secondary" full disabled={!!invalid.length || run.isPending || !!failure?.savedId} busy={run.isPending && run.variables === false} onPress={() => run.mutate(false)} />
      <T v="xs" muted center>Applying asks for your fingerprint and can be undone from Catalog › Pricing.</T>
    </Screen>
  );
}

function Margin({ l }: { l: { n: number | null; old: number | null; cost: number | null; r?: { advice: { median: string | null } } } }) {
  const m = l.cost !== null && l.n ? Math.round(((l.n - l.cost) / l.n) * 100) : null;
  const m0 = l.cost !== null && l.old ? Math.round(((l.old - l.cost) / l.old) * 100) : null;
  return (
    <View style={{ alignItems: 'flex-end', gap: 2, minWidth: 110, paddingTop: 2 }}>
      <T v="xs" muted>margin</T>
      <T v="body" b num tone={m === null ? undefined : m < 25 ? 'warn' : 'ok'}>{m === null ? '–' : `${m0 ?? '–'}% → ${m}%`}</T>
      {l.r?.advice.median ? <T v="xs" muted>{`median ${rs(l.r.advice.median)}`}</T> : null}
    </View>
  );
}
