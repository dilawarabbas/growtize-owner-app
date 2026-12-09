import { useState } from 'react';
import { View } from 'react-native';
import { router, useLocalSearchParams } from 'expo-router';
import { useMutation, useQuery, useQueryClient } from '@tanstack/react-query';
import { closeMonth, getMonth, reopenMonth, REASON_MAX, REASON_MIN, type MonthCheck } from '@/api/money';
import { Field } from '@/features/couriers/ui';
import { pkDay } from '@/features/couriers/util';
import { closeState } from '@/features/money/logic';
import { ErrorNote, FootNote } from '@/features/money/ui';
import { monthLabel } from './expenses';
import { AppBar, Button, Card, ErrorState, Loading, Row, Screen, SectionLabel, Stack } from '@/ui/components';
import { Icon } from '@/ui/Icon';
import { T } from '@/ui/Text';
import { colors } from '@/ui/theme';

/** The month before this one: the one usually waiting to close. */
function lastMonth(today = pkDay(0)): string {
  const y = Number(today.slice(0, 4));
  const m = Number(today.slice(5, 7));
  return m === 1 ? `${y - 1}-12` : `${y}-${String(m - 1).padStart(2, '0')}`;
}

/** Close a month (?month=YYYY-MM, default last month): what blocks it, and the owner's reason when closing over it. */
export default function CloseScreen() {
  const p = useLocalSearchParams<{ month?: string }>();
  const month = p.month && /^\d{4}-\d{2}$/.test(p.month) ? p.month : lastMonth();
  const q = useQuery({ queryKey: ['money', 'month', month], queryFn: () => getMonth(month) });
  return (
    <Screen white header={<AppBar title={`Close ${monthLabel(month)}`} sub="Nothing can be posted into a closed month" />} onRefresh={() => q.refetch()}>
      {q.isPending ? <Loading /> : null}
      {q.isError ? <ErrorState error={q.error} onRetry={() => q.refetch()} /> : null}
      {q.data ? <Body d={q.data} /> : null}
    </Screen>
  );
}

function Check({ ok, title, sub }: { ok: boolean; title: string; sub?: string }) {
  return (
    <Row top gap={12}>
      <View style={{ width: 24, height: 24, borderRadius: 12, backgroundColor: ok ? colors.okSoft : colors.warnSoft, alignItems: 'center', justifyContent: 'center' }}>
        {ok ? <Icon name="check" size={14} color={colors.ok} strokeWidth={3} /> : <T v="xs" b color={colors.warn}>!</T>}
      </View>
      <Stack gap={2} style={{ flex: 1 }}>
        <T v="sm" b>{title}</T>
        {sub ? <T v="xs" muted>{sub}</T> : null}
      </Stack>
    </Row>
  );
}

function Body({ d }: { d: MonthCheck }) {
  const qc = useQueryClient();
  const [reason, setReason] = useState('');
  const s = closeState(d, reason);
  const label = monthLabel(d.month);
  const done = () => {
    setReason('');
    void qc.invalidateQueries({ queryKey: ['money'] });
    void qc.invalidateQueries({ queryKey: ['today'] });
  };
  const close = useMutation({ mutationFn: () => closeMonth(d.month, d.version, s.needsReason ? reason.trim() : null), onSuccess: done });
  const reopen = useMutation({ mutationFn: () => reopenMonth(d.month, d.version, reason.trim()), onSuccess: done });

  if (d.closed) {
    return (
      <Stack gap={14}>
        <Card kind="mint">
          <T v="h2">{`${label} is closed`}</T>
          <T v="sm" muted>Nothing more can be posted into it.</T>
        </Card>
        <Field label="Reason to reopen it" value={reason} onChangeText={setReason} multiline maxLength={REASON_MAX} help={`${reason.length} / ${REASON_MAX} · at least ${REASON_MIN} characters`} helpTone={reason && !s.reasonOk ? 'bad' : undefined} />
        <ErrorNote error={reopen.error} />
        <Button title="Reopen with fingerprint" icon="fingerprint" kind="secondary" full busy={reopen.isPending} disabled={!s.reasonOk} onPress={() => reopen.mutate()} />
        <Button title="Back to the money to-do" kind="text" onPress={() => router.navigate('/money/todo')} />
      </Stack>
    );
  }

  return (
    <Stack gap={14}>
      <SectionLabel>Before it can close</SectionLabel>
      <Check ok={d.ended} title={d.ended ? 'The month has ended' : 'The month has not ended yet'} />
      <Check ok={!d.earlierOpen.length} title={d.earlierOpen.length ? `An earlier month is open: ${d.earlierOpen.map(monthLabel).join(', ')}` : 'Every earlier month is closed'} />
      <Check ok={!d.drafts} title={d.drafts ? `${d.drafts} draft ${d.drafts === 1 ? 'voucher is' : 'vouchers are'} dated in the month` : 'No draft vouchers'} sub={d.drafts ? 'Post or discard them in the portal first.' : undefined} />
      <Check ok={!d.openIssues} title={d.openIssues ? `${d.openIssues} money ${d.openIssues === 1 ? 'issue is' : 'issues are'} still open` : 'No open money issues'} sub={d.openIssues ? 'You may close over them with a reason.' : undefined} />
      <Check
        ok={!d.missingStatements.length}
        title={d.missingStatements.length ? `No statement yet: ${d.missingStatements.join(', ')}` : 'Every bank and wallet statement is in'}
        sub={d.missingStatements.length ? 'You may close over it with a reason.' : undefined}
      />
      {s.blocked ? (
        <Card kind="amber">
          {d.blockers.map((b, i) => (
            <T key={i} v="sm" color="#3D2A05">{b}</T>
          ))}
          <T v="sm" b color="#3D2A05">{`${label} cannot close yet.`}</T>
        </Card>
      ) : null}
      {s.needsReason && !s.blocked ? (
        <Field
          label="Your reason (required)"
          value={reason}
          onChangeText={setReason}
          placeholder="e.g. The Alfalah statement is late; nothing else moved."
          multiline
          maxLength={REASON_MAX}
          help={`${reason.length} / ${REASON_MAX} · at least ${REASON_MIN} characters`}
          helpTone={reason && !s.reasonOk ? 'bad' : undefined}
        />
      ) : null}
      <ErrorNote error={close.error} />
      <Button title="Close with fingerprint" icon="fingerprint" full busy={close.isPending} disabled={!s.canClose} onPress={() => close.mutate()} />
      <FootNote>Only you can close over open issues or a missing statement; your reason is kept with the close.</FootNote>
    </Stack>
  );
}
