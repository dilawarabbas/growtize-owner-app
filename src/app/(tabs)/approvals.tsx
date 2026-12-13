import { useMemo, useState } from 'react';
import { Pressable, View } from 'react-native';
import { router } from 'expo-router';
import { useInfiniteQuery, useMutation, useQuery, useQueryClient, type InfiniteData } from '@tanstack/react-query';
import {
  INBOX_KINDS,
  INBOX_LABEL,
  INBOX_TONE,
  decideCard,
  decisionProblem,
  getCampaign,
  getInbox,
  inboxAmount,
  inboxOrderId,
  inboxReason,
  invalidateAfterDecision,
  reviewRoute,
  type ApprovalStatus,
  type Inbox,
  type InboxFilter,
  type InboxItem,
  type InboxKind,
} from '@/api/approvals';
import { ago, rs, toNumber } from '@/lib/format';
import { Button, Card, Chip, ChipRow, Empty, ErrorState, IconButton, Loading, MeButton, Pill, Row, Screen, Sheet, Stack } from '@/ui/components';
import { T } from '@/ui/Text';
import { colors, fonts, TOUCH } from '@/ui/theme';
import { RejectSheet } from '@/ui/DecisionSheets';

/** Each kind's chip. The design's five always show; phone orders and write-offs show when any are waiting. */
const FILTERS: { key: InboxFilter; label: string; always: boolean }[] = [
  { key: 'all', label: 'All', always: true },
  { key: 'refund', label: 'Refunds', always: true },
  { key: 'discount', label: 'Discounts', always: true },
  { key: 'phone_order', label: 'Phone orders', always: false },
  { key: 'writeoff', label: 'Write-offs', always: false },
  { key: 'price', label: 'Prices', always: true },
  { key: 'stock', label: 'Stock', always: true },
  { key: 'points', label: 'Points', always: true },
  { key: 'campaign', label: 'Campaigns', always: false },
];

type Decided = { item: InboxItem; index: number; status: ApprovalStatus; message: string };
const keyOf = (it: InboxItem) => `${it.source}:${it.id}`;
/** Counted in Growtize's totalAmount: the rupees people ask for (approvals in rupees; not price batches or stock repairs). */
const inTotalAmount = (it: InboxItem) => it.source === 'approval' && it.unit === 'rupees' && it.amount !== null;

function meta(it: InboxItem): string {
  if (it.askedBy === null) return it.kind === 'stock' ? 'Found by the stock check, with its evidence' : '';
  switch (it.kind) {
    case 'refund':
      return `Asked by ${it.askedBy} · refunds need owner approval`;
    case 'discount':
    case 'phone_order':
      return `Asked by ${it.askedBy} · above their role’s discount limit`;
    case 'points':
      return `Asked by ${it.askedBy} · above their role’s points limit`;
    case 'writeoff':
      return `Asked by ${it.askedBy} · write-offs need owner approval`;
    case 'price':
      return `Made by ${it.askedBy} · preview, apply and undo in the portal`;
    case 'stock':
      return `Proposed by ${it.askedBy} with its evidence`;
    case 'campaign':
      return `Made by ${it.askedBy} · approving schedules it, rejecting cancels it`;
  }
}

/** "Approve refund of Rs 1,180?", "Send Winter honey offer to 1,240 people?" */
function approveTitle(it: InboxItem): string {
  if (it.kind === 'campaign') return `Send “${it.title}” to ${inboxAmount(it)}?`;
  return `Approve ${INBOX_LABEL[it.kind].toLowerCase()} of ${inboxAmount(it).replace(/ off$/, '').replace(' pts', ' points')}?`;
}

/** "Reject refund of Rs 1,180?", "Reject 750 points?", "Discard this price batch?" */
function rejectTitle(it: InboxItem): string {
  if (it.source === 'price_batch') return 'Discard this price batch?';
  if (it.source === 'stock_repair') return 'Reject this stock fix?';
  if (it.source === 'campaign') return 'Cancel this campaign?';
  if (it.kind === 'points') return `Reject ${inboxAmount(it).replace(' pts', ' points')}?`;
  return `Reject ${INBOX_LABEL[it.kind].toLowerCase()} of ${inboxAmount(it).replace(/ off$/, '')}?`;
}

function rejectSub(it: InboxItem): string {
  if (it.source === 'price_batch') return `No price changes. ${it.askedBy ?? 'Whoever made it'} can make a new batch.`;
  if (it.source === 'stock_repair') return `${it.title}. Stock stays as it is. It is not proposed again unless what is found changes.`;
  if (it.source === 'campaign') return `${it.title} is not sent. ${it.askedBy ?? 'Marketing'} can make it again.`;
  return `Nothing is done. ${it.askedBy ?? 'The person who asked'} sees your note.`;
}

export default function ApprovalsScreen() {
  const qc = useQueryClient();
  const [filter, setFilter] = useState<InboxFilter>('all');
  const [decided, setDecided] = useState<Record<string, Decided>>({});
  const [confirm, setConfirm] = useState<InboxItem | null>(null);
  const [rejectFor, setRejectFor] = useState<InboxItem | null>(null);
  const [rejectError, setRejectError] = useState<string | null>(null);
  const [problem, setProblem] = useState<string | null>(null);

  const q = useInfiniteQuery({
    queryKey: ['inbox', filter],
    queryFn: ({ pageParam }) => getInbox(filter, pageParam),
    initialPageParam: 0,
    getNextPageParam: (last, pages) => {
      const n = pages.reduce((a, p) => a + p.rows.length, 0);
      return n < last.total && last.rows.length > 0 ? n : undefined;
    },
  });

  const first = q.data?.pages[0];
  const fetched = useMemo(() => q.data?.pages.flatMap((p) => p.rows) ?? [], [q.data]);

  // the rows as shown: fetched ones, with the cards decided here kept in place (no longer in Growtize's list)
  const rows = useMemo(() => {
    const out = fetched.filter((it) => !decided[keyOf(it)]).map((it) => ({ it, done: undefined as Decided | undefined }));
    const mine = Object.values(decided)
      .filter((d) => filter === 'all' || d.item.kind === filter)
      .sort((a, b) => a.index - b.index);
    for (const d of mine) out.splice(Math.min(d.index, out.length), 0, { it: d.item, done: d });
    return out;
  }, [fetched, decided, filter]);

  // Growtize counts every kind and adds up the rupees whatever the filter (counts, totalAmount). A card decided here
  // still counts until the list reloads without it, so those are taken off meanwhile.
  const fetchedKeys = useMemo(() => new Set(fetched.map(keyOf)), [fetched]);
  const stale = Object.values(decided).filter((d) => fetchedKeys.has(keyOf(d.item)));
  const counts = first
    ? (Object.fromEntries(INBOX_KINDS.map((k) => [k, Math.max(0, first.counts[k] - stale.filter((d) => d.item.kind === k).length)])) as Record<InboxKind, number>)
    : null;
  const waiting = counts ? INBOX_KINDS.reduce((n, k) => n + counts[k], 0) : null;
  const rupees = first ? toNumber(first.totalAmount) - stale.filter((d) => inTotalAmount(d.item)).reduce((a, d) => a + toNumber(d.item.amount), 0) : null;
  // oldest asked first: the oldest card is the first of "All" (this list, or the one loaded before)
  const allFirst = filter === 'all' ? first : qc.getQueryData<InfiniteData<Inbox>>(['inbox', 'all'])?.pages[0];
  const oldestAt = allFirst?.rows.find((it) => !decided[keyOf(it)])?.askedAt ?? null;

  const remember = (it: InboxItem, status: ApprovalStatus, message: string) => {
    const index = rows.findIndex((r) => keyOf(r.it) === keyOf(it));
    setDecided((d) => ({ ...d, [keyOf(it)]: { item: it, index: index < 0 ? 0 : index, status, message } }));
  };

  const onProblem = (e: unknown) => {
    const p = decisionProblem(e);
    setProblem(p.text);
    if (p.reload) void q.refetch();
    return p;
  };

  const approve = useMutation({
    mutationFn: (it: InboxItem) => decideCard(it, 'approve'),
    onMutate: () => setProblem(null),
    onSuccess: (d, it) => {
      setConfirm(null);
      remember(it, d?.status ?? 'approved', d?.message ?? '');
      invalidateAfterDecision(qc);
    },
    onError: (e) => {
      setConfirm(null);
      onProblem(e);
    },
  });

  const reject = useMutation({
    mutationFn: ({ it, note }: { it: InboxItem; note: string }) => decideCard(it, 'reject', note),
    onMutate: () => {
      setProblem(null);
      setRejectError(null);
    },
    onSuccess: (_d, { it }) => {
      setRejectFor(null);
      remember(it, 'rejected', '');
      invalidateAfterDecision(qc);
    },
    onError: (e) => {
      const p = decisionProblem(e);
      if (p.reload) {
        setRejectFor(null);
        onProblem(e);
      } else setRejectError(p.text);
    },
  });

  const oldest = oldestAt ? ago(oldestAt).replace(/ ago$/, '') : null;
  const summary =
    waiting === null ? '' : [`${waiting} waiting`, waiting && rupees !== null ? `${rs(rupees)} asked` : null, oldest && waiting ? `oldest ${oldest}` : null].filter(Boolean).join(' · ');

  const header = (
    <View style={{ backgroundColor: colors.bg, flexDirection: 'row', alignItems: 'flex-start', paddingTop: 16, paddingLeft: 16, paddingRight: 8, gap: 8 }}>
      <View style={{ flex: 1, gap: 2 }}>
        <T v="h1" accessibilityRole="header" style={{ fontSize: 28, lineHeight: 34 }}>Approvals</T>
        {summary ? <T v="sm" muted num>{summary}</T> : null}
      </View>
      <IconButton icon="history" label="Approval history" onPress={() => router.push('/approvals/history')} />
      <MeButton />
    </View>
  );

  return (
    <Screen
      header={header}
      padded={false}
      onRefresh={() => {
        setDecided({});
        setProblem(null);
        return q.refetch();
      }}
    >
      <ChipRow>
        {FILTERS.filter((f) => f.always || filter === f.key || (f.key !== 'all' && (counts?.[f.key] ?? 0) > 0)).map((f) => (
          <Chip key={f.key} label={f.label} count={f.key === 'all' ? (waiting ?? undefined) : counts?.[f.key]} on={filter === f.key} onPress={() => setFilter(f.key)} />
        ))}
      </ChipRow>

      <Stack gap={10} style={{ paddingHorizontal: 16 }}>
        {problem ? (
          <Card kind="amber" tight>
            <T v="sm" color="#3D2A05" accessibilityRole="alert">{problem}</T>
          </Card>
        ) : null}
        {q.isPending ? <Loading /> : null}
        {q.isError && !q.data ? <ErrorState error={q.error} onRetry={() => void q.refetch()} /> : null}
        {q.isSuccess && rows.length === 0 ? (
          <Empty
            title={filter === 'all' ? 'Nothing waiting for you' : `No ${FILTERS.find((f) => f.key === filter)?.label.toLowerCase()} waiting`}
            detail="New requests show here as soon as someone asks."
          />
        ) : null}

        {rows.map(({ it, done }) => (
          <InboxCard
            key={keyOf(it)}
            it={it}
            done={done}
            busy={approve.isPending && approve.variables?.id === it.id && approve.variables.source === it.source}
            onApprove={() => setConfirm(it)}
            onReject={() => {
              setRejectError(null);
              setRejectFor(it);
            }}
          />
        ))}

        {q.hasNextPage ? <Button title="Show more" kind="secondary" busy={q.isFetchingNextPage} onPress={() => void q.fetchNextPage()} /> : null}

        {q.isSuccess ? (
          <T v="xs" muted style={{ marginTop: 4, marginHorizontal: 2 }}>
            Approving runs the action as the person who asked. If the order changed since they asked, the request expires instead. Approving asks for your fingerprint, and so does rejecting a request.
          </T>
        ) : null}
      </Stack>

      <Sheet visible={confirm !== null} onClose={() => (approve.isPending ? undefined : setConfirm(null))} label="Confirm approval">
        {confirm ? (
          <>
            <Stack gap={4}>
              <T v="h2" style={{ fontSize: 20, lineHeight: 26 }}>{approveTitle(confirm)}</T>
              <T v="sm" muted>{[confirm.title, confirm.store, confirm.askedBy ? `asked by ${confirm.askedBy}` : null].filter(Boolean).join(' · ')}</T>
            </Stack>
            {confirm.kind === 'campaign' ? (
              <>
                <CampaignPreview it={confirm} />
                <T v="xs" muted>{`${inboxReason(confirm) ?? 'It goes at the next send slot'}${confirm.needsFingerprint ? ', after your fingerprint' : ''}. To stop it after that, use the portal.`}</T>
              </>
            ) : (
              <>
                {confirm.reason ? <T v="sm" color={colors.fg2}>{`“${confirm.reason}”`}</T> : null}
                <T v="xs" muted>{`It runs as they asked, straight away${confirm.needsFingerprint ? ', after your fingerprint' : ''}. It cannot be undone from the phone.`}</T>
              </>
            )}
            <Row gap={8}>
              <Button title="Cancel" kind="secondary" flex={1} disabled={approve.isPending} onPress={() => setConfirm(null)} />
              <Button title="Approve" flex={1} busy={approve.isPending} onPress={() => approve.mutate(confirm)} />
            </Row>
          </>
        ) : null}
      </Sheet>

      {rejectFor ? (
        <RejectSheet
          visible
          onClose={() => setRejectFor(null)}
          title={rejectTitle(rejectFor)}
          sub={rejectSub(rejectFor)}
          kind={rejectFor.kind}
          note={rejectFor.source === 'price_batch' || rejectFor.source === 'campaign' ? 'none' : rejectFor.source === 'stock_repair' ? 'optional' : 'required'}
          confirmLabel={rejectFor.source === 'price_batch' ? 'Discard' : rejectFor.source === 'campaign' ? 'Cancel it' : 'Reject'}
          busy={reject.isPending}
          error={rejectError}
          onReject={(note) => reject.mutate({ it: rejectFor, note })}
        />
      ) : null}
    </Screen>
  );
}

function InboxCard({ it, done, busy, onApprove, onReject }: { it: InboxItem; done?: Decided; busy: boolean; onApprove: () => void; onReject: () => void }) {
  const review = reviewRoute(it);
  const orderId = inboxOrderId(it);
  const doneText = !done
    ? ''
    : done.status === 'approved'
      ? it.source === 'approval'
        ? 'Approved just now · done as asked'
        : 'Approved just now'
      : done.status === 'expired'
        ? `Expired · ${done.message || 'it changed since it was asked, so nothing was done'}`
        : 'Rejected just now · nothing was changed';
  const doneTone = done?.status === 'approved' ? colors.ok : done?.status === 'expired' ? colors.warn : colors.bad;
  return (
    <Card style={done ? { opacity: 0.7 } : undefined}>
      <Row between>
        <Row gap={6} style={{ flexShrink: 1 }}>
          <Pill tone={INBOX_TONE[it.kind]}>{INBOX_LABEL[it.kind]}</Pill>
          <T v="xs" muted numberOfLines={1} style={{ flexShrink: 1 }}>{it.store ?? 'Every store'}</T>
        </Row>
        <T v="xs" muted>{ago(it.askedAt)}</T>
      </Row>
      <Row between top gap={12}>
        <T v="body" b style={{ flex: 1, fontSize: 15 }}>{it.title}</T>
        <T v="body" num style={{ fontFamily: fonts.display, fontSize: 17, lineHeight: 22 }}>{inboxAmount(it)}</T>
      </Row>
      {it.reason ? <T v="sm" color={colors.fg2}>{inboxReason(it)}</T> : null}
      {meta(it) ? <T v="xs" muted>{meta(it)}</T> : null}
      {orderId !== null && !done ? (
        <Pressable
          accessibilityRole="link"
          accessibilityLabel={`Open the order for ${it.title}`}
          onPress={() => router.push({ pathname: '/orders/[id]', params: { id: String(orderId) } })}
          style={{ minHeight: TOUCH, justifyContent: 'center', alignSelf: 'flex-start', marginVertical: -8 }}
        >
          <T v="sm" b color={colors.accent}>Open the order</T>
        </Pressable>
      ) : null}
      {done ? (
        <T v="sm" b color={doneTone} accessibilityLiveRegion="polite">{doneText}</T>
      ) : (
        <Row gap={8} style={{ marginTop: 2 }}>
          <Button title="Reject" kind="secondary" flex={1} disabled={busy} onPress={onReject} />
          {review ? <Button title="Review" flex={1} onPress={() => router.push(review)} /> : <Button title="Approve" flex={1} busy={busy} onPress={onApprove} />}
        </Row>
      )}
    </Card>
  );
}

/** What the campaign says and who gets it (GET /marketing/:store/campaigns/:id), so it is seen before it is approved. */
function CampaignPreview({ it }: { it: InboxItem }) {
  const id = it.link?.screen === 'campaign' ? it.link.id : it.id;
  const q = useQuery({ queryKey: ['campaign', it.storeId, id], queryFn: () => getCampaign(it.storeId!, id), enabled: it.storeId != null });
  if (q.isPending && it.storeId != null) return <T v="xs" muted>Loading the campaign…</T>;
  // the approval does not depend on it: say so and let the owner go on
  if (!q.data) return <T v="xs" muted>The campaign could not be read; open it in the portal to see it.</T>;
  const c = q.data;
  const people = c.audienceCount.mailable;
  return (
    <Card tight label="The campaign">
      {c.subject ? <T v="sm" b>{c.subject}</T> : <T v="sm" muted>No subject yet</T>}
      {c.preheader ? <T v="xs" muted>{c.preheader}</T> : null}
      <T v="xs" color={colors.fg2}>
        {[c.templateName ? `Template: ${c.templateName}` : null, c.audienceName ? `To: ${c.audienceName}` : null, people !== null ? `${people.toLocaleString('en-US')} can be e-mailed` : null].filter(Boolean).join(' · ')}
      </T>
      {c.problems.length ? <T v="xs" tone="bad">{c.problems.join(' ')}</T> : null}
    </Card>
  );
}
