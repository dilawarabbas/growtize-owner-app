import { View } from 'react-native';
import { router } from 'expo-router';
import { useQuery } from '@tanstack/react-query';
import { getAdvances, type Advances } from '@/api/money';
import { rs, toNumber } from '@/lib/format';
import { ymdToDmy } from '@/features/couriers/util';
import { staffLine } from '@/features/money/logic';
import { Avatar, FootNote, RoundIcon } from '@/features/money/ui';
import { AppBar, Bar, Button, Card, ErrorState, List, ListRow, Loading, Row, Screen, SectionLabel, Stack } from '@/ui/components';
import { T } from '@/ui/Text';
import { colors } from '@/ui/theme';

const TONES = ['green', 'blue', 'amber', 'purple', 'grey'] as const;

/** Salary advances: what each person owes, taken off the next salary. */
export default function AdvancesScreen() {
  const q = useQuery({ queryKey: ['money', 'advances'], queryFn: getAdvances });
  return (
    <Screen
      header={<AppBar title="Salary advances" sub="Taken off the next salary" />}
      onRefresh={() => q.refetch()}
      footer={
        <View style={{ padding: 16, paddingBottom: 24, backgroundColor: colors.surface, borderTopWidth: 1, borderTopColor: colors.line }}>
          <Button title="Pay an advance" full onPress={() => router.push('/money/advance')} />
        </View>
      }
    >
      {q.isPending ? <Loading /> : null}
      {q.isError ? <ErrorState error={q.error} onRetry={() => q.refetch()} /> : null}
      {q.data ? <Body d={q.data} /> : null}
    </Screen>
  );
}

function Body({ d }: { d: Advances }) {
  const pay = ymdToDmy(d.payDay).slice(0, 5);
  const owing = d.staff.filter((s) => toNumber(s.owed) > 0).length;
  return (
    <>
      <Card>
        <T v="eyebrow">Staff owe the business</T>
        <T v="kpiL">{rs(d.total)}</T>
        <T v="sm" muted>{`${owing} ${owing === 1 ? 'person' : 'people'} · comes off the ${d.month} salaries, due ${pay}`}</T>
      </Card>
      <SectionLabel>By person</SectionLabel>
      <List>
        {d.staff.map((s, i) => {
          const salary = toNumber(s.salary);
          const owed = toNumber(s.owed);
          const l = staffLine(salary, owed);
          return (
            <ListRow
              key={s.id}
              first={i === 0}
              chevron
              label={`${s.name}, owes ${rs(owed)}. Pay an advance`}
              onPress={() => router.push({ pathname: '/money/advance', params: { staff: String(s.id) } })}
              left={<Avatar name={s.name} tone={TONES[i % TONES.length]!} />}
              title={
                <Row between>
                  <T v="sm" b>{s.name}</T>
                  <T v="sm" b num>{rs(owed)}</T>
                </Row>
              }
              sub={
                <Stack gap={4}>
                  <T v="xs" muted>{`Salary ${rs(salary)} · ${s.last ? `last advance ${ymdToDmy(s.last).slice(0, 5)}` : 'no advance this month'}`}</T>
                  <Bar value={l.pct / 100} height={6} color={l.high ? '#C77700' : colors.accent} />
                  {owed > 0 ? (
                    <T v="xs" b={l.high} tone={l.high ? 'warn' : undefined} muted={!l.high}>{`${rs(l.left)} left to pay on ${pay}${l.high ? ' · half the salary or more' : ''}`}</T>
                  ) : (
                    <T v="xs" muted>{`Full salary on ${pay}`}</T>
                  )}
                </Stack>
              }
            />
          );
        })}
      </List>
      <SectionLabel>Recent advances</SectionLabel>
      <List>
        {d.recent.map((e, i) => (
          <ListRow
            key={e.id}
            first={i === 0}
            left={<RoundIcon name="up" tone="amber" size={36} />}
            title={e.name}
            sub={[ymdToDmy(e.on).slice(0, 5), `from ${e.from}`, e.reason].filter(Boolean).join(' · ')}
            right={<T v="sm" b num>{rs(e.amount)}</T>}
          />
        ))}
      </List>
      <FootNote>Each advance is a posted payment on the Staff account, naming the person. Their next salary due shows it taken off.</FootNote>
    </>
  );
}
