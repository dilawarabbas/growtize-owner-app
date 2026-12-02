import { useState } from 'react';
import { Pressable } from 'react-native';
import { router, useLocalSearchParams } from 'expo-router';
import { useMutation, useQuery, useQueryClient, type InfiniteData } from '@tanstack/react-query';
import {
  ACTION_SHORT,
  ACTION_TONE,
  actionKind,
  approvalAmount,
  approvalRef,
  approveRequest,
  decisionProblem,
  getApproval,
  inboxWaiting,
  invalidateAfterDecision,
  rejectRequest,
  type ApprovalAction,
  type ApprovalDecision,
  type ApprovalRow,
  type Inbox,
} from '@/api/approvals';
import { getOrder, paymentLabel, stateLabel, type OrderPage } from '@/api/orders';
import { ago, date, dateTime, rs, toNumber } from '@/lib/format';
import { AppBar, Button, Card, Divider, Empty, ErrorState, KV, Loading, Pill, Row, Screen } from '@/ui/components';
import { T } from '@/ui/Text';
import { colors, TOUCH } from '@/ui/theme';
import { RejectSheet, ResultSheet, STATUS_LABEL, STATUS_TONE } from '@/ui/DecisionSheets';

/** Why each kind of request reached the owner (the card's right-hand note). */
const WHY: Record<ApprovalAction, string> = {
  refund: 'Refunds need owner approval',
  order_discount: 'Above the role’s discount limit',
  phone_order: 'Discount above the role’s limit',
  points: 'Above the role’s points limit',
  courier_writeoff: 'Write-offs need owner approval',
  exchange_waiver: 'Letting off an exchange’s price difference needs owner approval',
};

export default function ApprovalDetailScreen() {
  const { id } = useLocalSearchParams<{ id: string }>();
  const rid = Number(id);
  const qc = useQueryClient();
  // GET /approvals/:id: any status, so a push link opens the request even after it was decided
  const q = useQuery({ queryKey: ['approvals', 'one', rid], queryFn: () => getApproval(rid), enabled: Number.isFinite(rid) });
  const r = q.data ?? null;
  const orderId = r?.entity?.type === 'order' ? r.entity.id : null;
  const oq = useQuery({ queryKey: ['order', orderId], queryFn: () => getOrder(orderId!), enabled: orderId !== null });

  const [problem, setProblem] = useState<string | null>(null);
  const [rejecting, setRejecting] = useState(false);
  const [rejectError, setRejectError] = useState<string | null>(null);
  const [done, setDone] = useState<ApprovalDecision | null>(null);
  // counted before the reload after a decision, which already leaves the decided card out
  const [left, setLeft] = useState<number | null>(null);

  const approve = useMutation({
    mutationFn: (row: ApprovalRow) => approveRequest(row.id, row.version),
    onMutate: () => setProblem(null),
    onSuccess: (d) => {
      setLeft(inboxLeft(qc));
      invalidateAfterDecision(qc);
      setDone(d);
    },
    onError: (e) => {
      const p = decisionProblem(e);
      setProblem(p.text);
      if (p.reload) void q.refetch();
    },
  });

  const reject = useMutation({
    mutationFn: ({ row, note }: { row: ApprovalRow; note: string }) => rejectRequest(row.id, row.version, note),
    onMutate: () => setRejectError(null),
    onSuccess: (d) => {
      setLeft(inboxLeft(qc));
      invalidateAfterDecision(qc);
      setRejecting(false);
      setDone(d);
    },
    onError: (e) => {
      const p = decisionProblem(e);
      if (p.reload) {
        setRejecting(false);
        setProblem(p.text);
        void q.refetch();
      } else setRejectError(p.text);
    },
  });

  const short = r ? ACTION_SHORT[r.action] : 'Approval';
  const ref = r ? approvalRef(r) : '';

  return (
    <Screen
      header={<AppBar title={r ? `${short}${ref ? ` · ${ref}` : ''}` : 'Approval'} sub={r ? `${r.store} · asked by ${r.requestedBy} ${ago(r.requestedAt)}` : undefined} />}
      onRefresh={() => q.refetch()}
    >
      {q.isPending ? <Loading /> : null}
      {q.isError ? <ErrorState error={q.error} onRetry={() => void q.refetch()} /> : null}
      {q.isSuccess && !r ? (
        <>
          <Empty title="Not found" detail="Growtize has no such request." icon="history" />
          <Button title="Approval history" kind="secondary" onPress={() => router.push('/approvals/history')} />
        </>
      ) : null}
      {r ? (
        <>
          {problem ? (
            <Card kind="amber" tight>
              <T v="sm" color="#3D2A05">{problem}</T>
            </Card>
          ) : null}

          <Card>
            <Row between>
              <Pill tone={ACTION_TONE[r.action]}>{short}</Pill>
              <T v="xs" muted style={{ flexShrink: 1, textAlign: 'right' }}>{WHY[r.action]}</T>
            </Row>
            <T v="kpiL">{approvalAmount(r)}</T>
            {r.reason ? <T v="sm" color={colors.fg2}>{`“${r.reason}”`}</T> : null}
          </Card>

          {r.changedSince && r.status === 'pending' ? (
            <Card kind="amber" tight>
              <T v="sm" color="#3D2A05">The order changed after this was asked. Approving it now expires the request instead, and nothing is done.</T>
            </Card>
          ) : null}

          {orderId !== null ? <OrderCard order={oq.data} loading={oq.isPending} error={oq.isError ? oq.error : null} orderId={orderId} /> : null}
          {r.entity?.type === 'customer' ? (
            <Card>
              <T v="eyebrow">The customer</T>
              <KV k="Customer" v={`C-${r.entity.id}`} />
              <T v="xs" muted>Names show only in the portal.</T>
            </Card>
          ) : null}

          {r.status === 'pending' ? (
            <>
              <Row gap={8}>
                <Button title="Reject" kind="secondary" flex={1} disabled={approve.isPending} onPress={() => { setRejectError(null); setRejecting(true); }} />
                <Button title="Approve" flex={1} busy={approve.isPending} onPress={() => approve.mutate(r)} />
              </Row>
              <T v="xs" muted center>Approving runs the action as the person who asked. Approving and rejecting ask for your fingerprint.</T>
            </>
          ) : (
            <Card>
              <Row between>
                <T v="eyebrow">Decided</T>
                <Pill tone={STATUS_TONE[r.status]}>{STATUS_LABEL[r.status]}</Pill>
              </Row>
              <T v="sm" muted>{[r.decidedBy ? `by ${r.decidedBy}` : null, r.decidedAt ? dateTime(r.decidedAt) : null].filter(Boolean).join(' · ')}</T>
              {r.decisionNote ? <T v="sm" color={colors.fg2}>{`“${r.decisionNote}”`}</T> : null}
            </Card>
          )}

          <RejectSheet
            visible={rejecting}
            onClose={() => setRejecting(false)}
            title={`Reject ${short.toLowerCase()} of ${approvalAmount(r).replace(/ off$/, '')}?`}
            sub={`Nothing is done. ${r.requestedBy} sees your note.`}
            kind={actionKind(r.action)}
            note="required"
            busy={reject.isPending}
            error={rejectError}
            onReject={(note) => reject.mutate({ row: r, note })}
          />
        </>
      ) : null}

      <ResultSheet
        visible={done !== null}
        onClose={() => setDone(null)}
        tone={done?.status === 'approved' ? 'ok' : done?.status === 'expired' ? 'warn' : 'bad'}
        title={done?.status === 'approved' ? `${short} approved` : done?.status === 'expired' ? 'The request expired' : `${short} rejected`}
        detail={done?.status === 'rejected' ? `Nothing was done. ${r?.requestedBy ?? 'The person who asked'} sees your note.` : (done?.message ?? '')}
        action={left !== null ? `Back to approvals (${left} left)` : 'Back to approvals'}
        onAction={() => {
          setDone(null);
          if (router.canGoBack()) router.back();
          else router.replace('/(tabs)/approvals');
        }}
      />
    </Screen>
  );
}

/** Cards still waiting, from the inbox loaded before the decision (minus the one decided); null when not known. */
function inboxLeft(qc: ReturnType<typeof useQueryClient>): number | null {
  const first = qc.getQueryData<InfiniteData<Inbox>>(['inbox', 'all'])?.pages[0];
  return first ? Math.max(0, inboxWaiting(first) - 1) : null;
}


function OrderCard({ order, loading, error, orderId }: { order: OrderPage | undefined; loading: boolean; error: unknown; orderId: number }) {
  return (
    <Card>
      <T v="eyebrow">The order</T>
      {loading ? <T v="sm" muted>Loading the order…</T> : null}
      {error ? <T v="sm" muted>The order could not be loaded.</T> : null}
      {order ? (
        <>
          <KV k="Placed" v={`${date(order.placedAt)} · ${order.source}`} />
          <KV k="Paid" v={order.paid ? `${rs(order.totals.total)} · ${paymentLabel(order.paymentMethod).toLowerCase()}, confirmed` : `${rs(order.totals.total)} · ${paymentLabel(order.paymentMethod)}, not paid yet`} />
          {order.booking.courierName ? <KV k="Courier" v={`${order.booking.courierName} · ${stateLabel(order.state).toLowerCase()}`} /> : null}
          <Divider />
          {order.lines.map((l) => (
            <Row key={l.id} between gap={12}>
              <T v="sm" style={{ flex: 1 }}>{`${l.itemName ?? l.productName ?? 'Item'} × ${l.count}`}</T>
              <T v="sm" num>{rs(toNumber(l.unitPrice) * l.count)}</T>
            </Row>
          ))}
        </>
      ) : null}
      <Pressable
        accessibilityRole="link"
        accessibilityLabel="Open the order"
        onPress={() => router.push({ pathname: '/orders/[id]', params: { id: String(orderId) } })}
        style={{ minHeight: TOUCH, justifyContent: 'center', alignSelf: 'flex-start' }}
      >
        <T v="sm" b color={colors.accent}>Open the order</T>
      </Pressable>
    </Card>
  );
}
