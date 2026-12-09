import { useState } from 'react';
import { View } from 'react-native';
import { router, useLocalSearchParams } from 'expo-router';
import { useMutation, useQuery, useQueryClient } from '@tanstack/react-query';
import { answerIssue, askAboutIssue, dismissIssue, getIssue, type IssueDetail } from '@/api/money';
import { rs } from '@/lib/format';
import { Field } from '@/features/couriers/ui';
import { ymdToDmy } from '@/features/couriers/util';
import { ErrorNote, FootNote } from '@/features/money/ui';
import { ISSUE_STATE } from '@/features/money/logic';
import { AppBar, Button, Card, Chip, ErrorState, Loading, Pill, Row, Screen, Stack } from '@/ui/components';
import { T } from '@/ui/Text';
import { colors } from '@/ui/theme';

const MONTHS = ['January', 'February', 'March', 'April', 'May', 'June', 'July', 'August', 'September', 'October', 'November', 'December'];
const DOT = { info: colors.info, warn: colors.turmeric, bad: colors.bad, ok: colors.ok } as const;

/** One money issue: what happened, and the owner's ways to settle it. */
export default function IssueScreen() {
  const { code } = useLocalSearchParams<{ code: string }>();
  const q = useQuery({ queryKey: ['money', 'issue', code], queryFn: () => getIssue(code) });
  const d = q.data;
  return (
    <Screen header={<AppBar title={d ? `${d.code} · ${d.title}` : (code ?? 'Money issue')} sub={d ? `${d.sub.split(' · ')[0]} · raised ${ymdToDmy(d.raised).slice(0, 5)}` : undefined} />} onRefresh={() => q.refetch()}>
      {q.isPending ? <Loading /> : null}
      {q.isError ? <ErrorState error={q.error} onRetry={() => q.refetch()} /> : null}
      {d ? <Body d={d} /> : null}
    </Screen>
  );
}

function Body({ d }: { d: IssueDetail }) {
  const qc = useQueryClient();
  const [answer, setAnswer] = useState(d.answer ?? '');
  const [askWho, setAskWho] = useState<string | null>(null);
  const [dismissing, setDismissing] = useState(false);
  const [why, setWhy] = useState('');
  const st = ISSUE_STATE[d.state];
  const closed = d.history.some((h) => h.tone === 'ok');

  const done = (next: IssueDetail) => {
    qc.setQueryData(['money', 'issue', d.code], next);
    void qc.invalidateQueries({ queryKey: ['money'] });
    void qc.invalidateQueries({ queryKey: ['today'] });
  };
  const send = useMutation({ mutationFn: () => answerIssue(d.code, answer), onSuccess: done });
  const ask = useMutation({ mutationFn: (who: string) => askAboutIssue(d.code, who, answer), onSuccess: done });
  const dismiss = useMutation({ mutationFn: () => dismissIssue(d.code, why), onSuccess: done });
  const err = send.error ?? ask.error ?? dismiss.error;

  const [y, m] = d.month.split('-');
  return (
    <>
      <Card>
        <Row between>
          <Pill tone={closed ? 'ok' : st.tone}>{closed ? 'Closed' : `${st.label}${d.tab === 'you' ? ' · for you' : ''}`}</Pill>
          <T v="xs" muted>{`${MONTHS[Number(m) - 1] ?? ''} ${y}`}</T>
        </Row>
        {d.amount ? <T v="kpiL">{rs(d.amount)}</T> : null}
        <T v="sm" color={colors.fg2}>{d.text}</T>
      </Card>

      {d.history.length ? (
        <Card>
          <T v="eyebrow">What happened</T>
          {d.history.map((h, i) => (
            <Row key={i} top gap={10}>
              <View style={{ width: 10, height: 10, borderRadius: 5, marginTop: 5, backgroundColor: DOT[h.tone] }} />
              <T v="sm" style={{ flex: 1 }}>{h.text}</T>
              <T v="xs" muted>{ymdToDmy(h.on).slice(0, 5)}</T>
            </Row>
          ))}
        </Card>
      ) : null}

      {closed ? null : (
        <>
          {d.ownerLoanFix ? (
            <Card kind="mint" style={{ flexDirection: 'row', alignItems: 'center', gap: 12 }}>
              <Stack gap={2} style={{ flex: 1 }}>
                <T v="sm" b>It was my money</T>
                <T v="xs" color={colors.fg2}>{`Record ${rs(d.ownerLoanFix.amount)} as your loan into ${d.ownerLoanFix.account}, which fixes this issue.`}</T>
              </Stack>
              <Button
                title="Record"
                onPress={() =>
                  router.push({
                    pathname: '/money/loan',
                    params: { kind: 'lent', issue: d.code, amount: d.ownerLoanFix!.amount, account: String(d.ownerLoanFix!.accountId), on: d.ownerLoanFix!.on, note: answer || 'My deposit from the personal account' },
                  })
                }
              />
            </Card>
          ) : null}
          {d.state === 'ready' ? (
            <Card kind="amber">
              <T v="sm" color="#3D2A05">A correcting voucher is ready in the portal. Post it there and this issue closes by itself.</T>
            </Card>
          ) : null}

          <Field label="Answer" value={answer} onChangeText={setAnswer} placeholder="What was it?" multiline maxLength={300} />
          <Row gap={10}>
            <Button flex={1} title="Send answer" busy={send.isPending} disabled={answer.trim().length < 3} onPress={() => send.mutate()} />
            <Button flex={1} title="Ask someone" kind="secondary" busy={ask.isPending} disabled={!askWho} onPress={() => askWho && ask.mutate(askWho)} />
          </Row>
          <Row wrap gap={8}>
            <T v="sm" muted>Ask:</T>
            {d.askable.map((p) => (
              <Chip key={p} label={p} on={askWho === p} onPress={() => setAskWho(p)} />
            ))}
          </Row>
          {dismissing ? (
            <Stack gap={10}>
              <Field label="Why it is not an issue (needed)" value={why} onChangeText={setWhy} multiline maxLength={300} help={why.trim().length < 3 ? 'Write at least 3 characters.' : undefined} />
              <Button title="Not an issue: confirm with fingerprint" icon="fingerprint" full busy={dismiss.isPending} disabled={why.trim().length < 3} onPress={() => dismiss.mutate()} />
            </Stack>
          ) : (
            <Button title="Not an issue (with a note)" kind="text" icon="fingerprint" onPress={() => setDismissing(true)} />
          )}
        </>
      )}
      <ErrorNote error={err} />
      <FootNote>A fix that needs a correcting voucher is posted in the portal; the issue then closes by itself.</FootNote>
    </>
  );
}
