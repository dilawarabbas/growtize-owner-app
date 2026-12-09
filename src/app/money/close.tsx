import { useState } from 'react';
import { View } from 'react-native';
import { useMutation, useQuery, useQueryClient } from '@tanstack/react-query';
import { closeMonth, getMonthClose, REASON_MAX, type MonthClose } from '@/api/money';
import { Field } from '@/features/couriers/ui';
import { closeState } from '@/features/money/logic';
import { DoneCard, ErrorNote, FootNote } from '@/features/money/ui';
import { router } from 'expo-router';
import { AppBar, Button, Card, ErrorState, Loading, Row, Screen, SectionLabel, Stack } from '@/ui/components';
import { Icon } from '@/ui/Icon';
import { T } from '@/ui/Text';
import { colors } from '@/ui/theme';

const DOT = {
  ok: { bg: colors.okSoft, fg: colors.ok, icon: 'check' as const },
  stop: { bg: colors.badSoft, fg: colors.bad, icon: null },
  warn: { bg: colors.warnSoft, fg: colors.warn, icon: null },
};

/** Close a month: the checks, and the owner's reason when closing over open items. */
export default function CloseScreen() {
  const q = useQuery({ queryKey: ['money', 'close'], queryFn: getMonthClose });
  return (
    <Screen white header={<AppBar title={q.data ? `Close ${q.data.label}` : 'Close the month'} sub="Nothing can be posted into a closed month" />} onRefresh={() => q.refetch()}>
      {q.isPending ? <Loading /> : null}
      {q.isError ? <ErrorState error={q.error} onRetry={() => q.refetch()} /> : null}
      {q.data ? <Body d={q.data} /> : null}
    </Screen>
  );
}

function Body({ d }: { d: MonthClose }) {
  const qc = useQueryClient();
  const [reason, setReason] = useState('');
  const s = closeState(d.checks, reason);
  const blocker = d.checks.find((c) => c.state === 'stop');
  const save = useMutation({
    mutationFn: () => closeMonth(d.month, reason.trim()),
    onSuccess: (next) => {
      qc.setQueryData(['money', 'close'], next);
      void qc.invalidateQueries({ queryKey: ['money'] });
    },
  });

  if (d.closed) return <DoneCard title={`${d.label} is closed`} detail="Nothing more can be posted into it. Reopening is done in the portal." action="Back to the money to-do" onAction={() => router.navigate('/money/todo')} />;

  return (
    <Stack gap={14}>
      <SectionLabel>Before it can close</SectionLabel>
      {d.checks.map((c, i) => {
        const dot = DOT[c.state];
        return (
          <Row key={i} top gap={12}>
            <View style={{ width: 24, height: 24, borderRadius: 12, backgroundColor: dot.bg, alignItems: 'center', justifyContent: 'center' }}>
              {dot.icon ? <Icon name={dot.icon} size={14} color={dot.fg} strokeWidth={3} /> : <T v="xs" b color={dot.fg}>{c.state === 'stop' ? '✕' : '!'}</T>}
            </View>
            <Stack gap={2} style={{ flex: 1 }}>
              <T v="sm" b>{c.label}</T>
              <T v="xs" muted>{c.sub}</T>
            </Stack>
          </Row>
        );
      })}
      {s.blocked ? (
        <Card kind="amber">
          <T v="sm" color="#3D2A05">
            {`${d.label.split(' ')[0]} cannot close until this is sorted: `}
            <T v="sm" b color="#3D2A05">{blocker?.label}</T>
            {'. After that, '}
            <T v="sm" b color="#3D2A05">only you</T>
            {' can close over open issues; your reason is kept with the close.'}
          </T>
        </Card>
      ) : null}
      {s.needsReason ? (
        <Field
          label="Your reason (required)"
          value={reason}
          onChangeText={setReason}
          placeholder="e.g. O3 is a note to add; it does not change the totals."
          multiline
          maxLength={REASON_MAX}
          help={`${reason.length} / ${REASON_MAX} · at least 5 characters`}
          helpTone={reason && !s.reasonOk ? 'bad' : undefined}
        />
      ) : null}
      <ErrorNote error={save.error} />
      <Button title={s.blocked ? 'Waiting for the missing statement' : 'Close with fingerprint'} icon="fingerprint" full busy={save.isPending} disabled={!s.canClose} onPress={() => save.mutate()} />
      <FootNote>If a draft voucher is still dated in the month, the month cannot close: post or discard it in the portal first.</FootNote>
    </Stack>
  );
}
