import { View } from 'react-native';
import { router } from 'expo-router';
import { useQuery } from '@tanstack/react-query';
import { getOwnerLoans, type OwnerLoans } from '@/api/money';
import { rs } from '@/lib/format';
import { ymdToDmy } from '@/features/couriers/util';
import { Avatar, FootNote, RoundIcon } from '@/features/money/ui';
import { AppBar, Button, Card, Divider, ErrorState, ListRow, List, Loading, Row, Screen, SectionLabel, Stack } from '@/ui/components';
import { T } from '@/ui/Text';
import { colors } from '@/ui/theme';

const TONES = ['green', 'blue', 'amber', 'purple'] as const;

/** Owner loans: what the business owes each owner, and the latest money lent and repaid. */
export default function LoansScreen() {
  const q = useQuery({ queryKey: ['money', 'loans'], queryFn: getOwnerLoans });
  return (
    <Screen header={<AppBar title="Owner loans" sub="Money lent to the business, and repaid" />} onRefresh={() => q.refetch()}>
      {q.isPending ? <Loading /> : null}
      {q.isError ? <ErrorState error={q.error} onRetry={() => q.refetch()} /> : null}
      {q.data ? <Body d={q.data} /> : null}
    </Screen>
  );
}

function Body({ d }: { d: OwnerLoans }) {
  return (
    <>
      <Card>
        <T v="eyebrow">The business owes</T>
        <T v="kpiL">{rs(d.total)}</T>
        <T v="sm" muted>{`to ${d.owners.length} ${d.owners.length === 1 ? 'person' : 'people'} · tax year from ${ymdToDmy(d.taxYearFrom)}`}</T>
      </Card>
      <Row gap={10} top>
        {d.owners.map((o, i) => (
          <Card key={o.id} style={{ flex: 1 }}>
            <Row gap={8}>
              <Avatar name={o.name} tone={TONES[i % TONES.length]!} />
              <T v="body" b>{o.name}</T>
            </Row>
            <Stack gap={0}>
              <T v="kpi" numberOfLines={1} adjustsFontSizeToFit>{rs(o.owed)}</T>
              <T v="xs" muted>owed</T>
            </Stack>
            <Divider />
            <T v="xs" muted>Lent this year <T v="xs" b>{rs(o.lentThisYear)}</T></T>
            <T v="xs" muted>Repaid <T v="xs" b>{rs(o.repaidThisYear)}</T></T>
          </Card>
        ))}
      </Row>
      <Row gap={10}>
        <Button flex={1} title="Record money lent" onPress={() => router.push({ pathname: '/money/loan', params: { kind: 'lent' } })} />
        <Button flex={1} title="Record repayment" kind="secondary" onPress={() => router.push({ pathname: '/money/loan', params: { kind: 'repaid' } })} />
      </Row>
      <SectionLabel>Recent</SectionLabel>
      <List>
        {d.recent.map((e, i) => {
          const lent = e.kind === 'lent';
          const sub = [ymdToDmy(e.on).slice(0, 5), e.where, e.note ?? (e.issue ? `no note yet (issue ${e.issue})` : null)].filter(Boolean).join(' · ');
          return (
            <ListRow
              key={e.id}
              first={i === 0}
              left={<RoundIcon name={lent ? 'up' : 'down'} tone={lent ? 'green' : 'amber'} size={36} />}
              title={`${e.owner} ${lent ? 'lent' : 'repaid'}`}
              sub={sub}
              right={<T v="sm" b num color={lent ? colors.ok : colors.warn}>{rs(e.amount)}</T>}
            />
          );
        })}
      </List>
      <View>
        <FootNote>Each entry is a posted voucher on the person’s loan account in Growtize.</FootNote>
      </View>
    </>
  );
}
