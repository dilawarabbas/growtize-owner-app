import { View } from 'react-native';
import { router } from 'expo-router';
import { useQuery } from '@tanstack/react-query';
import { getAdvances, type Advances } from '@/api/money';
import { rs, toNumber } from '@/lib/format';
import { ymdToDmy } from '@/features/couriers/util';
import { staffLine } from '@/features/money/logic';
import { Avatar, FootNote, RoundIcon } from '@/features/money/ui';
import { monthLabel } from './expenses';
import { AppBar, Bar, Button, Card, ErrorState, List, ListRow, Loading, Row, Screen, SectionLabel, Stack } from '@/ui/components';
import { T } from '@/ui/Text';
import { colors } from '@/ui/theme';

const TONES = ['green', 'blue', 'amber', 'purple', 'grey'] as const;

/** Salary advances this month: what each person has taken against their salary, and the latest advances. */
export default function AdvancesScreen() {
  const q = useQuery({ queryKey: ['money', 'advances'], queryFn: getAdvances });
  return (
    <Screen
      header={<AppBar title="Salary advances" sub="Counted against the salary" />}
      onRefresh={() => q.refetch()}
      footer={
        q.data?.people.length ? (
          <View style={{ padding: 16, paddingBottom: 24, backgroundColor: colors.surface, borderTopWidth: 1, borderTopColor: colors.line }}>
            <Button title="Pay an advance" full onPress={() => router.push('/money/advance')} />
          </View>
        ) : undefined
      }
    >
      {q.isPending ? <Loading /> : null}
      {q.isError ? <ErrorState error={q.error} onRetry={() => q.refetch()} /> : null}
      {q.data ? <Body d={q.data} /> : null}
    </Screen>
  );
}

function Body({ d }: { d: Advances }) {
  const taken = d.people.reduce((t, p) => t + toNumber(p.takenThisMonth), 0);
  const takers = d.people.filter((p) => toNumber(p.takenThisMonth) > 0).length;
  if (!d.people.length) {
    return (
      <Card tight>
        <T v="sm" muted>Nobody is on a salary account yet. People show here once a salary voucher is posted for them in the portal.</T>
      </Card>
    );
  }
  return (
    <>
      <Card>
        <T v="eyebrow">{`Advances taken in ${monthLabel(d.month)}`}</T>
        <T v="kpiL">{rs(taken)}</T>
        <T v="sm" muted>{`${takers} ${takers === 1 ? 'person' : 'people'} · counted against their salary`}</T>
      </Card>
      <SectionLabel>By person</SectionLabel>
      <List>
        {d.people.map((s, i) => {
          const l = staffLine(s.salary === null ? null : toNumber(s.salary), toNumber(s.takenThisMonth));
          return (
            <ListRow
              key={s.accountId}
              first={i === 0}
              chevron
              label={`${s.name}, took ${rs(s.takenThisMonth)} this month. Pay an advance`}
              onPress={() => router.push({ pathname: '/money/advance', params: { person: String(s.accountId) } })}
              left={<Avatar name={s.name} tone={TONES[i % TONES.length]!} />}
              title={
                <Row between>
                  <T v="sm" b>{s.name}</T>
                  <T v="sm" b num>{rs(s.takenThisMonth)}</T>
                </Row>
              }
              sub={
                <Stack gap={4}>
                  <T v="xs" muted>{`${s.salary === null ? 'No salary entered' : `Salary ${rs(s.salary)}`} · ${s.lastAdvance ? `last advance ${ymdToDmy(s.lastAdvance.date)}` : 'no advance yet'}`}</T>
                  {l ? <Bar value={Math.min(1, l.pct / 100)} height={6} color={l.high ? '#C77700' : colors.accent} /> : null}
                  {s.leftThisMonth !== null ? (
                    <T v="xs" b={!!l?.high} tone={l?.high ? 'warn' : undefined} muted={!l?.high}>{`${rs(Math.max(0, toNumber(s.leftThisMonth)))} of this month's salary left${l?.high ? ' · half or more taken' : ''}`}</T>
                  ) : (
                    <T v="xs" tone="warn" b>Enter a monthly salary to see what is left</T>
                  )}
                </Stack>
              }
            />
          );
        })}
      </List>
      {d.recent.length ? (
        <>
          <SectionLabel>Recent advances</SectionLabel>
          <List>
            {d.recent.map((e, i) => (
              <ListRow
                key={e.entryId}
                first={i === 0}
                left={<RoundIcon name="up" tone="amber" size={36} />}
                title={e.name}
                sub={[ymdToDmy(e.date), e.paidFrom ? `from ${e.paidFrom}` : null, e.reason].filter(Boolean).join(' · ')}
                right={<T v="sm" b num>{rs(e.amount)}</T>}
              />
            ))}
          </List>
        </>
      ) : null}
      <FootNote>{"Each advance is posted at once on the person's salary account. It settles their open salary first; the rest comes off the next salary."}</FootNote>
    </>
  );
}
