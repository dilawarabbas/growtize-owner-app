import { View } from 'react-native';
import { router } from 'expo-router';
import { useQuery } from '@tanstack/react-query';
import { getOwnerLoans, type OwnerLoans } from '@/api/money';
import { rs } from '@/lib/format';
import { pkDay, ymdToDmy } from '@/features/couriers/util';
import { Avatar, FootNote, RoundIcon } from '@/features/money/ui';
import { AppBar, Button, Card, Divider, ErrorState, ListRow, List, Loading, Row, Screen, SectionLabel, Stack } from '@/ui/components';
import { T } from '@/ui/Text';
import { colors } from '@/ui/theme';

const TONES = ['green', 'blue', 'amber', 'purple'] as const;

/** The tax year starts on 1 July: "this year" on the owner cards. */
function taxYearFrom(today = pkDay(0)): string {
  const y = Number(today.slice(0, 4));
  return `${Number(today.slice(5, 7)) >= 7 ? y : y - 1}-07-01`;
}

/** Owner loans: what the business owes each person who lends to it, and the latest money lent and repaid. */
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
  const n = d.lenders.length;
  return (
    <>
      <Card>
        <T v="eyebrow">The business owes</T>
        <T v="kpiL">{rs(d.totalOwed)}</T>
        <T v="sm" muted>{`to ${n} ${n === 1 ? 'person' : 'people'} · tax year from ${ymdToDmy(taxYearFrom())}`}</T>
      </Card>
      {n ? (
        <View style={{ flexDirection: 'row', flexWrap: 'wrap', gap: 10 }}>
          {d.lenders.map((o, i) => (
            <Card key={o.accountId} style={{ flexGrow: 1, flexBasis: '45%' }}>
              <Row gap={8}>
                <Avatar name={o.person || o.account} tone={TONES[i % TONES.length]!} />
                <T v="body" b style={{ flex: 1 }} numberOfLines={1}>{o.person || o.account}</T>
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
        </View>
      ) : (
        <Card tight>
          <T v="sm" muted>No owner loan accounts are set up in Growtize yet.</T>
        </Card>
      )}
      {n ? (
        <Row gap={10}>
          <Button flex={1} title="Record money lent" onPress={() => router.push({ pathname: '/money/loan', params: { kind: 'lent' } })} />
          <Button flex={1} title="Record repayment" kind="secondary" onPress={() => router.push({ pathname: '/money/loan', params: { kind: 'repaid' } })} />
        </Row>
      ) : null}
      {d.lines.length ? (
        <>
          <SectionLabel>Recent</SectionLabel>
          <List>
            {d.lines.slice(0, 30).map((e, i) => {
              const lent = e.kind === 'lent';
              const sub = [ymdToDmy(e.date), e.other, e.memo].filter(Boolean).join(' · ');
              return (
                <ListRow
                  key={`${e.entryId}-${e.accountId}-${i}`}
                  first={i === 0}
                  left={<RoundIcon name={lent ? 'up' : 'down'} tone={lent ? 'green' : 'amber'} size={36} />}
                  title={`${e.person || 'Owner'} ${lent ? 'lent' : 'repaid'}`}
                  sub={sub}
                  right={<T v="sm" b num color={lent ? colors.ok : colors.warn}>{rs(e.amount)}</T>}
                />
              );
            })}
          </List>
        </>
      ) : null}
      <View>
        <FootNote>Each entry is a posted voucher on the person’s loan account in Growtize.</FootNote>
      </View>
    </>
  );
}
