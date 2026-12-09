import { useState } from 'react';
import { router, useLocalSearchParams } from 'expo-router';
import { useQuery } from '@tanstack/react-query';
import { getIssues, type IssueFilter, type IssueList } from '@/api/money';
import { ago, rs } from '@/lib/format';
import { ISSUE_STATE, ISSUE_TABS } from '@/features/money/logic';
import { AppBar, Card, Chip, ChipRow, Empty, ErrorState, Loading, Pill, Row, Screen, Stack } from '@/ui/components';
import { T } from '@/ui/Text';
import { fonts } from '@/ui/theme';

const isFilter = (v: unknown): v is IssueFilter => ISSUE_TABS.some((t) => t.key === v);

/** Money issues: every finance discrepancy still to do, by who acts on it. */
export default function IssuesScreen() {
  const p = useLocalSearchParams<{ tab?: string }>();
  const [tab, setTab] = useState<IssueFilter>(isFilter(p.tab) ? p.tab : 'me');
  const q = useQuery({ queryKey: ['money', 'issues', tab], queryFn: () => getIssues(tab) });
  const all = q.data?.counts.all;
  return (
    <Screen padded={false} header={<AppBar title="Money issues" sub={all === undefined ? undefined : `${all} to do · every finance discrepancy`} />} onRefresh={() => q.refetch()}>
      <ChipRow>
        {ISSUE_TABS.map((t) => (
          <Chip key={t.key} label={t.label} count={q.data?.counts[t.key]} on={tab === t.key} onPress={() => setTab(t.key)} />
        ))}
      </ChipRow>
      <Stack style={{ paddingHorizontal: 16 }}>
        {q.isPending ? <Loading /> : null}
        {q.isError ? <ErrorState error={q.error} onRetry={() => q.refetch()} /> : null}
        {q.data ? <Rows list={q.data} tab={tab} /> : null}
      </Stack>
    </Screen>
  );
}

function Rows({ list, tab }: { list: IssueList; tab: IssueFilter }) {
  const total = list.counts[tab];
  if (!list.rows.length) return <Empty title="Nothing here" detail="No money issue is waiting on this." />;
  return (
    <>
      {list.rows.map((r) => {
        const st = ISSUE_STATE[r.state];
        const sub = [r.askedOf && r.state === 'waiting' ? `asked ${r.askedOf}` : null, r.answered ? 'answered' : null, `changed ${ago(r.updatedAt)}`].filter(Boolean).join(' · ');
        return (
          <Card key={r.id} tight onPress={() => router.push({ pathname: '/money/issue/[id]', params: { id: String(r.id) } })} label={`${r.code ?? ''} ${r.title}, ${st.label}${r.amount ? `, ${rs(r.amount)}` : ''}`}>
            <Row between>
              <Row gap={8}>
                {r.code ? <T v="sm" style={{ fontFamily: fonts.bold }}>{r.code}</T> : null}
                <Pill tone={st.tone}>{st.label}</Pill>
              </Row>
              {r.amount ? <T v="sm" b num>{rs(r.amount)}</T> : null}
            </Row>
            <T v="sm" b>{r.title}</T>
            <T v="xs" muted>{sub}</T>
          </Card>
        );
      })}
      {list.rows.length < total ? <T v="xs" muted center>{`Showing ${list.rows.length} of ${total} · the rest are in Money › Issues in the portal`}</T> : null}
    </>
  );
}
