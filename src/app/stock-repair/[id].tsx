import { useState } from 'react';
import { router, useLocalSearchParams } from 'expo-router';
import { useMutation, useQuery, useQueryClient } from '@tanstack/react-query';
import { approveStockRepair, decisionProblem, getStockRepair, invalidateAfterDecision, rejectStockRepair, type RepairRow } from '@/api/approvals';
import { ago, date, dateTime, rs, toNumber } from '@/lib/format';
import { AppBar, Button, Card, Empty, ErrorState, KV, Loading, Pill, Row, Screen } from '@/ui/components';
import { T } from '@/ui/Text';
import { colors, type Tone } from '@/ui/theme';
import { RejectSheet, ResultSheet } from '@/ui/DecisionSheets';

const UNIT: Record<RepairRow['unit'], string> = { g: 'g', ml: 'ml', pc: 'pieces' };

const STATE: Record<RepairRow['state'], { label: string; tone: Tone }> = {
  open: { label: 'Waiting', tone: 'warn' },
  approved: { label: 'Approved', tone: 'ok' },
  rejected: { label: 'Rejected', tone: 'bad' },
  reversed: { label: 'Reversed', tone: 'muted' },
  gone: { label: 'No longer needed', tone: 'muted' },
};

const qty = (v: string | null) => (v === null ? '–' : toNumber(v).toLocaleString('en-US', { maximumFractionDigits: 3 }));
/** A cost per base unit: paisa matter below Rs 10. */
const unitCost = (v: string | null) => {
  if (v === null) return '–';
  const n = toNumber(v);
  return Math.abs(n) < 10 ? `Rs ${n.toFixed(2)}` : rs(n);
};
const signedRs = (v: string | null) => {
  if (v === null) return '–';
  const n = toNumber(v);
  return n > 0 ? `+${rs(n)}` : rs(n);
};

/** "lastCount" → "Last count" */
const words = (k: string) => {
  const s = k.replace(/([a-z])([A-Z])/g, '$1 $2').replace(/_/g, ' ').toLowerCase();
  return s.charAt(0).toUpperCase() + s.slice(1);
};
const show = (v: unknown): string => {
  if (v === null || v === undefined) return '–';
  if (typeof v === 'string' && /^\d{4}-\d{2}-\d{2}/.test(v)) return date(v);
  if (typeof v === 'boolean') return v ? 'Yes' : 'No';
  if (typeof v === 'number') return v.toLocaleString('en-US', { maximumFractionDigits: 4 });
  return String(v);
};

/** The proposal's evidence, as Growtize found it (its shape differs by kind): plain lines, and notes apart. */
function evidenceLines(e: Record<string, unknown>): { lines: { k: string; v: string }[]; notes: string[] } {
  const lines: { k: string; v: string }[] = [];
  const notes: string[] = [];
  for (const [k, v] of Object.entries(e)) {
    if ((k === 'note' || k === 'unclear') && typeof v === 'string') notes.push(v.charAt(0).toUpperCase() + v.slice(1));
    else if (Array.isArray(v)) lines.push({ k: words(k), v: v.every((x) => typeof x !== 'object' || x === null) ? v.map(show).join(', ') : `${v.length} ${v.length === 1 ? 'entry' : 'entries'}` });
    else if (v && typeof v === 'object') {
      for (const [k2, v2] of Object.entries(v as Record<string, unknown>)) if (typeof v2 !== 'object' || v2 === null) lines.push({ k: `${words(k)} · ${words(k2).toLowerCase()}`, v: show(v2) });
    } else lines.push({ k: words(k), v: show(v) });
  }
  return { lines, notes };
}

export default function StockRepairScreen() {
  const { id } = useLocalSearchParams<{ id: string }>();
  const rid = Number(id);
  const qc = useQueryClient();
  // GET /stock-repair/:id: any state, so a push link opens the proposal even after it was decided
  const q = useQuery({ queryKey: ['stock-repair', rid], queryFn: () => getStockRepair(rid), enabled: Number.isFinite(rid) });
  const r = q.data ?? null;

  const [problem, setProblem] = useState<string | null>(null);
  const [rejecting, setRejecting] = useState(false);
  const [rejectError, setRejectError] = useState<string | null>(null);
  const [outcome, setOutcome] = useState<{ tone: 'ok' | 'bad'; title: string; detail: string } | null>(null);

  const after = () => {
    invalidateAfterDecision(qc);
    void qc.invalidateQueries({ queryKey: ['stock-repair'] });
  };
  const failed = (e: unknown) => {
    const p = decisionProblem(e);
    setProblem(p.text);
    if (p.reload) void q.refetch();
  };

  const approve = useMutation({
    mutationFn: (x: RepairRow) => approveStockRepair(x.id, x.version),
    onMutate: () => setProblem(null),
    onSuccess: (_res, x) => {
      after();
      setOutcome({
        tone: 'ok',
        title: 'Fix applied',
        detail: x.action === 'set_qty' ? `${x.name} is now ${qty(x.proposedQty)} ${UNIT[x.unit]}, booked as a stock adjustment.` : `${x.name} now costs ${unitCost(x.proposedCost)} a ${x.unit === 'pc' ? 'piece' : x.unit}.`,
      });
    },
    onError: failed,
  });

  const reject = useMutation({
    mutationFn: ({ x, note }: { x: RepairRow; note: string }) => rejectStockRepair(x.id, x.version, note),
    onMutate: () => setRejectError(null),
    onSuccess: () => {
      after();
      setRejecting(false);
      setOutcome({ tone: 'bad', title: 'Fix rejected', detail: 'Stock stays as it is. It is not proposed again unless what is found changes.' });
    },
    onError: (e) => {
      const p = decisionProblem(e);
      if (p.reload) {
        setRejecting(false);
        failed(e);
      } else setRejectError(p.text);
    },
  });

  const ev = r ? evidenceLines(r.evidence) : null;
  const loss = r ? toNumber(r.valueChange) < 0 : false;
  // a quantity fix adds or removes by the quantities, not the value's sign (a negative stock raised to 0 adds stock but its value can still go down)
  const removes = r?.action === 'set_qty' && r.proposedQty !== null ? toNumber(r.proposedQty) < toNumber(r.currentQty) : loss;

  return (
    <Screen header={<AppBar title="Stock repair" sub={r ? `${r.name} · proposed ${ago(r.foundAt)}` : undefined} />} onRefresh={() => q.refetch()}>
      {q.isPending ? <Loading /> : null}
      {q.isError ? <ErrorState error={q.error} onRetry={() => void q.refetch()} /> : null}
      {q.isSuccess && !r ? <Empty title="Not found" detail="Growtize has no such stock fix." icon="history" /> : null}
      {r && ev ? (
        <>
          {problem ? (
            <Card kind="amber" tight>
              <T v="sm" color="#3D2A05" accessibilityRole="alert">{problem}</T>
            </Card>
          ) : null}

          <Card>
            <T v="eyebrow">The fix</T>
            {r.action === 'set_qty' ? (
              <Row gap={12} style={{ alignItems: 'baseline' }}>
                <T v="kpiL">{`${qty(r.currentQty)} → ${qty(r.proposedQty)}`}</T>
                <T v="sm" muted>{UNIT[r.unit]}</T>
              </Row>
            ) : r.action === 'set_cost' ? (
              <Row gap={12} style={{ alignItems: 'baseline' }}>
                <T v="kpiL">{`${unitCost(r.currentCost)} → ${unitCost(r.proposedCost)}`}</T>
                <T v="sm" muted>{`a ${r.unit === 'pc' ? 'piece' : r.unit}`}</T>
              </Row>
            ) : (
              <>
                <Row gap={12} style={{ alignItems: 'baseline' }}>
                  <T v="kpiL">{qty(r.currentQty)}</T>
                  <T v="sm" muted>{`${UNIT[r.unit]} in stock`}</T>
                </Row>
                <T v="sm" muted>Nothing to apply: count it in the portal (Stock › Count), then it is looked at again.</T>
              </>
            )}
            {r.valueChange !== null ? (
              <KV
                k="Stock value moves by"
                v={signedRs(r.valueChange)}
                vTone={loss ? 'bad' : 'ok'}
              />
            ) : null}
            <KV k="Stock value now" v={rs(r.valueBefore)} />
            <KV k="Booked as" v={r.action === 'set_qty' ? (removes ? 'Stock adjustment (remove)' : 'Stock adjustment (add)') : r.action === 'set_cost' ? 'The item’s cost per unit' : 'Nothing yet'} />
          </Card>

          <Card>
            <T v="eyebrow">The evidence</T>
            <T v="sm" b>{r.label}</T>
            {ev.lines.map((l) => (
              <KV key={l.k} k={l.k} v={l.v} />
            ))}
            {ev.notes.map((n) => (
              <Card key={n} kind="amber" tight>
                <T v="sm" color="#3D2A05">{n}</T>
              </Card>
            ))}
          </Card>

          {r.state === 'open' ? (
            <>
              <Row gap={8}>
                <Button title="Reject" kind="secondary" flex={1} disabled={approve.isPending} onPress={() => { setRejectError(null); setRejecting(true); }} />
                {r.action !== 'investigate' ? <Button title="Approve the fix" flex={1.4} busy={approve.isPending} onPress={() => approve.mutate(r)} /> : null}
              </Row>
              <T v="xs" muted center>Each fix is applied on its own, only when you approve it. Approving asks for your fingerprint.</T>
            </>
          ) : (
            <Card>
              <Row between>
                <T v="eyebrow">Decided</T>
                <Pill tone={STATE[r.state].tone}>{STATE[r.state].label}</Pill>
              </Row>
              {r.decidedBy || r.decidedAt ? <T v="sm" muted>{[r.decidedBy ? `by ${r.decidedBy}` : null, r.decidedAt ? dateTime(r.decidedAt) : null].filter(Boolean).join(' · ')}</T> : null}
              {r.note ? <T v="sm" color={colors.fg2}>{`“${r.note}”`}</T> : null}
            </Card>
          )}

          <RejectSheet
            visible={rejecting}
            onClose={() => setRejecting(false)}
            title={`Reject the fix for ${r.name}?`}
            sub="Stock stays as it is. It is not proposed again unless what is found changes."
            kind="stock"
            note="optional"
            busy={reject.isPending}
            error={rejectError}
            onReject={(note) => reject.mutate({ x: r, note })}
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
