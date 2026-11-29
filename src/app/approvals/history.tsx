import { useMemo, useState } from 'react';
import { router } from 'expo-router';
import { useInfiniteQuery } from '@tanstack/react-query';
import { ACTION_SHORT, approvalAmount, approvalRef, getApprovals, type ApprovalRow, type ApprovalStatus } from '@/api/approvals';
import { count, date, time } from '@/lib/format';
import { AppBar, Button, Chip, ChipRow, Empty, ErrorState, List, ListRow, Loading, Pill, Row, Screen, Stack } from '@/ui/components';
import { T } from '@/ui/Text';
import { STATUS_LABEL, STATUS_TONE } from '@/ui/DecisionSheets';

type Filter = 'all' | Exclude<ApprovalStatus, 'pending'>;
const FILTERS: { key: Filter; label: string }[] = [
  { key: 'all', label: 'All' },
  { key: 'approved', label: 'Approved' },
  { key: 'rejected', label: 'Rejected' },
  { key: 'expired', label: 'Expired' },
];

/** "Today 11:20", "Yesterday 18:40", "27-11-2026" */
function when(iso: string | null): string {
  if (!iso) return '';
  const d = date(iso);
  if (d === date(new Date())) return `Today ${time(iso)}`;
  if (d === date(new Date(Date.now() - 86_400_000))) return `Yesterday ${time(iso)}`;
  return d;
}

function line(r: ApprovalRow): string {
  const tail = r.status === 'expired' ? (r.decisionNote ? lowerFirst(firstClause(r.decisionNote)) : 'it changed since it was asked') : r.decisionNote ? `“${r.decisionNote}”` : r.decidedBy ? `by ${r.decidedBy}` : '';
  return [when(r.decidedAt ?? r.requestedAt), tail].filter(Boolean).join(' · ');
}
const firstClause = (s: string) => s.split(/[(,;]/)[0]!.trim();
const lowerFirst = (s: string) => s.charAt(0).toLowerCase() + s.slice(1);

export default function ApprovalHistoryScreen() {
  const [filter, setFilter] = useState<Filter>('all');
  const q = useInfiniteQuery({
    queryKey: ['approvals', 'history', filter],
    queryFn: ({ pageParam }) => getApprovals({ status: filter, offset: pageParam || undefined }),
    initialPageParam: 0,
    getNextPageParam: (last, pages) => {
      const n = pages.reduce((a, p) => a + p.rows.length, 0);
      return n < last.total && last.rows.length > 0 ? n : undefined;
    },
  });
  // "all" includes the ones still waiting: those are on the Approvals tab, not here
  const rows = useMemo(() => (q.data?.pages.flatMap((p) => p.rows) ?? []).filter((r) => r.status !== 'pending'), [q.data]);
  const first = q.data?.pages[0];
  const decided = first ? (filter === 'all' ? first.total - first.pending : first.total) : null;

  return (
    <Screen
      header={<AppBar title="Approval history" sub={decided !== null ? `${count(decided)} decided${filter === 'all' ? '' : ` · ${FILTERS.find((f) => f.key === filter)?.label.toLowerCase()}`}` : undefined} />}
      padded={false}
      refreshing={q.isRefetching && !q.isFetchingNextPage}
      onRefresh={() => void q.refetch()}
    >
      <ChipRow>
        {FILTERS.map((f) => (
          <Chip key={f.key} label={f.label} on={filter === f.key} onPress={() => setFilter(f.key)} />
        ))}
      </ChipRow>
      <Stack style={{ paddingHorizontal: 16 }}>
        {q.isPending ? <Loading /> : null}
        {q.isError && !q.data ? <ErrorState error={q.error} onRetry={() => void q.refetch()} /> : null}
        {q.isSuccess && rows.length === 0 ? <Empty title="Nothing decided yet" detail="Requests you approve or reject show here." icon="history" /> : null}
        {rows.length ? (
          <List>
            {rows.map((r, i) => {
              const ref = approvalRef(r);
              const orderId = r.entity?.type === 'order' ? r.entity.id : null;
              return (
                <ListRow
                  key={r.id}
                  first={i === 0}
                  title={
                    <Row gap={6}>
                      <T v="sm" b>{ACTION_SHORT[r.action]}</T>
                      {ref ? <T v="sm" muted numberOfLines={1} style={{ flexShrink: 1 }}>{ref}</T> : null}
                    </Row>
                  }
                  sub={line(r)}
                  right={
                    <Stack gap={4} style={{ alignItems: 'flex-end' }}>
                      <T v="sm" b num>{approvalAmount(r).replace(/ off$/, '')}</T>
                      <Pill tone={STATUS_TONE[r.status]}>{STATUS_LABEL[r.status]}</Pill>
                    </Stack>
                  }
                  chevron={orderId !== null}
                  label={orderId !== null ? `${ACTION_SHORT[r.action]} ${ref}, ${STATUS_LABEL[r.status]}. Open the order` : undefined}
                  onPress={orderId !== null ? () => router.push({ pathname: '/orders/[id]', params: { id: String(orderId) } }) : undefined}
                />
              );
            })}
          </List>
        ) : null}
        {q.hasNextPage ? <Button title="Show more" kind="secondary" busy={q.isFetchingNextPage} onPress={() => void q.fetchNextPage()} /> : null}
        {q.isSuccess && rows.length ? <T v="xs" muted center>Refunds, discounts, points and write-offs. Price batches and stock fixes keep their history in the portal.</T> : null}
      </Stack>
    </Screen>
  );
}
