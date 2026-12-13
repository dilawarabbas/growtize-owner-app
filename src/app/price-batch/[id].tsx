import { useState } from 'react';
import { router, useLocalSearchParams } from 'expo-router';
import { useMutation, useQuery, useQueryClient } from '@tanstack/react-query';
import { applyPriceBatch, decisionProblem, discardPriceBatch, getInboxCard, getPriceBatch, invalidateAfterDecision, type BatchStatus, type PriceBatch } from '@/api/approvals';
import { ago, count, rs, rsShort, toNumber } from '@/lib/format';
import { AppBar, Button, Card, Empty, ErrorState, Grid, List, ListRow, Loading, Pill, Row, Screen, Stack } from '@/ui/components';
import { T } from '@/ui/Text';
import { colors, type Tone } from '@/ui/theme';
import { RejectSheet, ResultSheet } from '@/ui/DecisionSheets';

const FIRST = 8;

const STATUS: Record<BatchStatus, { label: string; tone: Tone }> = {
  draft: { label: 'Draft', tone: 'muted' },
  pending: { label: 'Waiting', tone: 'warn' },
  applied: { label: 'Applied', tone: 'ok' },
  undone: { label: 'Undone', tone: 'muted' },
  discarded: { label: 'Discarded', tone: 'bad' },
};

const pctText = (n: number | null) => (n === null ? '–' : `${Math.round(n)}%`);
const signedPct = (n: number) => `${n >= 0 ? '+' : '−'}${Math.abs(n).toFixed(1)}%`;

/** The plain average of each size's price change, over the lines loaded. */
function averageChange(b: PriceBatch): number | null {
  const ch = b.lines.filter((l) => toNumber(l.oldPrice) > 0).map((l) => ((toNumber(l.newPrice) - toNumber(l.oldPrice)) / toNumber(l.oldPrice)) * 100);
  return ch.length ? ch.reduce((a, n) => a + n, 0) / ch.length : null;
}

type Outcome = { tone: 'ok' | 'bad'; title: string; detail: string };

export default function PriceBatchScreen() {
  const { id } = useLocalSearchParams<{ id: string }>();
  const bid = Number(id);
  const qc = useQueryClient();
  const q = useQuery({ queryKey: ['price-batch', bid], queryFn: () => getPriceBatch(bid), enabled: Number.isFinite(bid) });
  const waiting = q.data?.status === 'pending';
  // the inbox card holds the margin a month at the last 30 days' sales
  const card = useQuery({ queryKey: ['inbox', 'card', 'price_batch', bid], queryFn: () => getInboxCard('price_batch', bid, 'price'), enabled: Number.isFinite(bid) && waiting });
  const b = q.data ?? null;

  const [all, setAll] = useState(false);
  const [problem, setProblem] = useState<string | null>(null);
  const [rejecting, setRejecting] = useState(false);
  const [rejectError, setRejectError] = useState<string | null>(null);
  const [outcome, setOutcome] = useState<Outcome | null>(null);

  const after = () => {
    invalidateAfterDecision(qc);
    void qc.invalidateQueries({ queryKey: ['price-batch', bid] });
  };
  const failed = (e: unknown) => {
    const p = decisionProblem(e);
    setProblem(p.text);
    if (p.reload) void q.refetch();
  };

  const apply = useMutation({
    mutationFn: (x: PriceBatch) => applyPriceBatch(x.id, x.version),
    onMutate: () => setProblem(null),
    onSuccess: (r) => {
      after();
      setOutcome({
        tone: 'ok',
        title: 'Prices applied',
        detail: [
          `${count(r.applied)} ${r.applied === 1 ? 'size' : 'sizes'} changed.`,
          r.skipped ? `${count(r.skipped)} left alone because their price changed since the preview.` : null,
          r.bundles ? `${count(r.bundles)} ${r.bundles === 1 ? 'bundle' : 'bundles'} re-summed.` : null,
          'The websites get the new prices on the next publish.',
        ]
          .filter(Boolean)
          .join(' '),
      });
    },
    onError: failed,
  });

  const discard = useMutation({
    mutationFn: (x: PriceBatch) => discardPriceBatch(x.id, x.version),
    onMutate: () => setRejectError(null),
    onSuccess: () => {
      after();
      setRejecting(false);
      setOutcome({ tone: 'bad', title: 'Price batch discarded', detail: 'No price was changed.' });
    },
    onError: (e) => {
      const p = decisionProblem(e);
      if (p.reload) {
        setRejecting(false);
        failed(e);
      } else setRejectError(p.text);
    },
  });

  const avg = b ? averageChange(b) : null;
  const margin = waiting ? (card.data?.amount ?? null) : null;
  const shown = b ? (all ? b.lines : b.lines.slice(0, FIRST)) : [];
  const open = b?.status === 'pending' || b?.status === 'draft';

  return (
    <Screen
      header={<AppBar title="Price batch" sub={b ? `${b.storeName} · ${count(b.sizes)} sizes · made by ${b.createdBy} ${ago(b.createdAt)}` : undefined} />}
      onRefresh={() => q.refetch()}
    >
      {q.isPending ? <Loading /> : null}
      {q.isError ? <ErrorState error={q.error} onRetry={() => void q.refetch()} /> : null}
      {q.isSuccess && !b ? <Empty title="Not found" detail="Growtize has no such price batch." icon="history" /> : null}
      {b ? (
        <>
          {problem ? (
            <Card kind="amber" tight>
              <T v="sm" color="#3D2A05" accessibilityRole="alert">{problem}</T>
            </Card>
          ) : null}

          <Card>
            <Row between>
              <T v="eyebrow">{open ? 'If you apply it' : 'This batch'}</T>
              {!open ? <Pill tone={STATUS[b.status].tone}>{STATUS[b.status].label}</Pill> : null}
            </Row>
            <Grid cols={3}>
              <Stack gap={0}>
                <T v="kpi">{avg === null ? '–' : signedPct(avg)}</T>
                <T v="xs" muted>{b.lines.length < b.sizes ? `average price, first ${count(b.lines.length)} sizes` : 'average price'}</T>
              </Stack>
              <Stack gap={0}>
                <T v="kpi" tone={margin === null ? undefined : toNumber(margin) >= 0 ? 'ok' : 'bad'}>{margin === null ? '–' : `${toNumber(margin) >= 0 ? '+' : ''}${rsShort(margin)}`}</T>
                <T v="xs" muted>margin a month*</T>
              </Stack>
              <Stack gap={0}>
                <T v="kpi" tone={b.totals.belowCostAfter ? 'bad' : undefined}>{count(b.totals.belowCostAfter)}</T>
                <T v="xs" muted>below cost after</T>
              </Stack>
            </Grid>
            <T v="xs" muted>
              {`* At the last 30 days' sales. ${b.note ?? card.data?.reason ?? b.summary}${/[.!?]$/.test(b.note ?? card.data?.reason ?? b.summary) ? '' : '.'} Applied prices can be undone in the portal.`}
            </T>
            <T v="xs" muted>{`${count(b.totals.raised)} raised · ${count(b.totals.lowered)} lowered${b.totals.bundles ? ` · ${count(b.totals.bundles)} ${b.totals.bundles === 1 ? 'bundle' : 'bundles'} re-summed` : ''}`}</T>
          </Card>

          <Row between style={{ paddingHorizontal: 4, paddingTop: 4 }}>
            <T v="eyebrow">Sizes</T>
            <T v="xs" muted>old → new · markup</T>
          </Row>
          {b.lines.length === 0 ? (
            <Empty title="No sizes" detail="This batch has no sizes left." />
          ) : (
            <List>
              {shown.map((l, i) => {
                const below = l.cost !== null && toNumber(l.cost) > 0 && toNumber(l.newPrice) < toNumber(l.cost);
                return (
                  <ListRow
                    key={l.catalogItemId}
                    first={i === 0}
                    title={l.name}
                    sub={<T v="xs" tone={below ? 'bad' : undefined} muted={!below}>{below ? `Below cost (${rs(l.cost)})` : l.cost !== null ? `Cost ${rs(l.cost)}${l.sku ? ` · ${l.sku}` : ''}` : (l.sku ?? 'No cost recorded')}</T>}
                    right={
                      <Stack gap={2} style={{ alignItems: 'flex-end' }}>
                        <T v="sm" num>
                          <T v="sm" muted num>{rs(l.oldPrice)}</T>
                          {' → '}
                          <T v="sm" b num>{rs(l.newPrice)}</T>
                        </T>
                        <T v="xs" num tone={below ? 'bad' : undefined} muted={!below} b={below}>{`${pctText(l.markupBefore)} → ${pctText(l.markupAfter)}`}</T>
                      </Stack>
                    }
                  />
                );
              })}
              {!all && b.lines.length > FIRST ? (
                <ListRow
                  title={<T v="sm" b color={colors.accent} center>{`Show ${count(b.lines.length - FIRST)} more ${b.lines.length - FIRST === 1 ? 'size' : 'sizes'}`}</T>}
                  label={`Show ${b.lines.length - FIRST} more sizes`}
                  onPress={() => setAll(true)}
                />
              ) : null}
            </List>
          )}
          {all && b.sizes > b.lines.length ? <T v="xs" muted center>{`The other ${count(b.sizes - b.lines.length)} sizes are in the portal.`}</T> : null}

          {open ? (
            <>
              <Row gap={8} style={{ marginTop: 4 }}>
                <Button title="Reject" kind="secondary" flex={1} disabled={apply.isPending} onPress={() => { setRejectError(null); setRejecting(true); }} />
                <Button title="Approve and apply" flex={1.4} busy={apply.isPending} onPress={() => apply.mutate(b)} />
              </Row>
              <T v="xs" muted center>Applying asks for your fingerprint. The websites get the new prices on the next publish.</T>
            </>
          ) : null}

          <RejectSheet
            visible={rejecting}
            onClose={() => setRejecting(false)}
            title="Discard this price batch?"
            sub={`No price changes. ${b.createdBy} can make a new batch.`}
            kind="price"
            note="none"
            confirmLabel="Discard"
            busy={discard.isPending}
            error={rejectError}
            onReject={() => discard.mutate(b)}
          />
        </>
      ) : null}

      <ResultSheet
        visible={outcome !== null}
        onClose={() => setOutcome(null)}
        tone={outcome?.tone ?? 'ok'}
        title={outcome?.title ?? ''}
        detail={outcome?.detail ?? ''}
        action="Back to approvals"
        onAction={() => {
          setOutcome(null);
          if (router.canGoBack()) router.back();
          else router.replace('/(tabs)/approvals');
        }}
      />
    </Screen>
  );
}
