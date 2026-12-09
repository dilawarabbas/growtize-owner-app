import { useState } from 'react';
import { router } from 'expo-router';
import { useQuery } from '@tanstack/react-query';
import { getIssues, type IssueList, type IssueTab } from '@/api/money';
import { rs } from '@/lib/format';
import { ISSUE_STATE, issuesFor } from '@/features/money/logic';
import { AppBar, Card, Chip, ChipRow, Empty, ErrorState, Loading, Pill, Row, Screen, Stack } from '@/ui/components';
import { T } from '@/ui/Text';
import { fonts } from '@/ui/theme';

const TABS: { key: IssueTab | 'all'; label: string }[] = [
  { key: 'you', label: 'For you' },
  { key: 'staff', label: 'Waiting on staff' },
  { key: 'sonic', label: 'Sonic' },
  { key: 'statement', label: 'Statements' },
  { key: 'all', label: 'All' },
];

/** Money issues: every finance discrepancy, by who it is waiting on. */
export default function IssuesScreen() {
  const q = useQuery({ queryKey: ['money', 'issues'], queryFn: getIssues });
  const [tab, setTab] = useState<IssueTab | 'all'>('you');
  const all = q.data?.counts.all;
  return (
    <Screen padded={false} header={<AppBar title="Money issues" sub={all === undefined ? undefined : `${all} to do · every finance discrepancy`} />} onRefresh={() => q.refetch()}>
      {q.data ? (
        <ChipRow>
          {TABS.map((t) => (
            <Chip key={t.key} label={t.label} count={q.data.counts[t.key]} on={tab === t.key} onPress={() => setTab(t.key)} />
          ))}
        </ChipRow>
      ) : null}
      <Stack style={{ paddingHorizontal: 16 }}>
        {q.isPending ? <Loading /> : null}
        {q.isError ? <ErrorState error={q.error} onRetry={() => q.refetch()} /> : null}
        {q.data ? <Rows list={q.data} tab={tab} /> : null}
      </Stack>
    </Screen>
  );
}

function Rows({ list, tab }: { list: IssueList; tab: IssueTab | 'all' }) {
  const v = issuesFor(list, tab);
  if (!v.rows.length && !v.total) return <Empty title="Nothing here" detail="No money issue is waiting on this." />;
  return (
    <>
      {v.rows.map((r) => {
        const st = ISSUE_STATE[r.state];
        return (
          <Card key={r.code} tight onPress={() => router.push({ pathname: '/money/issue/[code]', params: { code: r.code } })} label={`${r.code}, ${r.title}, ${st.label}${r.amount ? `, ${rs(r.amount)}` : ''}`}>
            <Row between>
              <Row gap={8}>
                <T v="sm" style={{ fontFamily: fonts.bold }}>{r.code}</T>
                <Pill tone={st.tone}>{st.label}</Pill>
              </Row>
              {r.amount ? <T v="sm" b num>{rs(r.amount)}</T> : null}
            </Row>
            <T v="sm" b>{r.title}</T>
            <T v="xs" muted>{r.sub}</T>
          </Card>
        );
      })}
      {v.more ? <T v="xs" muted center>{`Showing ${v.rows.length} of ${v.total} · the rest are in Money › Issues in the portal`}</T> : null}
    </>
  );
}
