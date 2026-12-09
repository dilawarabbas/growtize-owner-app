import { useState } from 'react';
import { View } from 'react-native';
import { router, useLocalSearchParams } from 'expo-router';
import { useMutation, useQuery, useQueryClient } from '@tanstack/react-query';
import { answerIssue, askAboutIssue, dismissIssue, getIssue, getIssues, type IssuePage } from '@/api/money';
import { ago, rs, toNumber } from '@/lib/format';
import { Field } from '@/features/couriers/ui';
import { pkDay } from '@/features/couriers/util';
import { ErrorNote, FootNote } from '@/features/money/ui';
import { ISSUE_STATE } from '@/features/money/logic';
import { monthLabel } from '../expenses';
import { AppBar, Button, Card, Chip, ErrorState, Loading, Pill, Row, Screen, Stack } from '@/ui/components';
import { T } from '@/ui/Text';
import { colors } from '@/ui/theme';

const DOT = { raised: colors.bad, answer: colors.info, state: colors.turmeric, note: colors.muted, fixed: colors.ok, edit: colors.muted } as const;
const OPEN = ['open', 'waiting', 'ready'];

/** One money issue: what happened, and the owner's ways to settle it. */
export default function IssueScreen() {
  const { id } = useLocalSearchParams<{ id: string }>();
  const q = useQuery({ queryKey: ['money', 'issue', id], queryFn: () => getIssue(Number(id)) });
  const d = q.data;
  return (
    <Screen header={<AppBar title={d ? [d.code, d.title].filter(Boolean).join(' · ') : 'Money issue'} sub={d ? `raised ${ago(d.createdAt)}${d.createdBy ? ` by ${d.createdBy}` : ''}` : undefined} />} onRefresh={() => q.refetch()}>
      {q.isPending ? <Loading /> : null}
      {q.isError ? <ErrorState error={q.error} onRetry={() => q.refetch()} /> : null}
      {d ? <Body d={d} /> : null}
    </Screen>
  );
}

function Body({ d }: { d: IssuePage }) {
  const qc = useQueryClient();
  const people = useQuery({ queryKey: ['money', 'issues', 'all'], queryFn: () => getIssues('all'), select: (l) => l.people });
  const [text, setText] = useState(d.answer ?? '');
  const [askWho, setAskWho] = useState<string | null>(null);
  const [dismissing, setDismissing] = useState(false);
  const [why, setWhy] = useState('');
  const st = ISSUE_STATE[d.state];
  const open = OPEN.includes(d.state);

  const done = () => {
    void qc.invalidateQueries({ queryKey: ['money'] });
    void qc.invalidateQueries({ queryKey: ['today'] });
  };
  const send = useMutation({ mutationFn: () => answerIssue(d.id, text.trim(), d.version), onSuccess: done });
  const ask = useMutation({ mutationFn: (who: string) => askAboutIssue(d.id, who, text.trim(), d.version), onSuccess: done });
  const dismiss = useMutation({ mutationFn: () => dismissIssue(d.id, why.trim(), d.version), onSuccess: done });
  const err = send.error ?? ask.error ?? dismiss.error;
  const busy = send.isPending || ask.isPending || dismiss.isPending;
  const amount = toNumber(d.amount);
  /** Money in the bank with no voucher may be an owner's deposit; wallet, courier and count issues never are. */
  const loanFix = d.source === 'bank' && amount > 0;
  const n = text.trim().length;

  return (
    <>
      <Card>
        <Row between>
          <Pill tone={st.tone}>{st.label}</Pill>
          {d.month ? <T v="xs" muted>{monthLabel(d.month)}</T> : null}
        </Row>
        {d.amount ? <T v="kpiL">{rs(d.amount)}</T> : null}
        {d.detail ? <T v="sm" color={colors.fg2}>{d.detail}</T> : null}
        {d.state === 'waiting' && d.askedOf ? <T v="sm" muted>{`Asked ${d.askedOf}: ${d.question ?? ''}`}</T> : null}
        {d.answer ? <T v="sm"><T v="sm" b>Answer: </T>{d.answer}</T> : null}
        {d.closingNote ? <T v="sm" muted>{d.closingNote}</T> : null}
      </Card>

      {d.events.length ? (
        <Card>
          <T v="eyebrow">What happened</T>
          {d.events.map((h, i) => (
            <Row key={i} top gap={10}>
              <View style={{ width: 10, height: 10, borderRadius: 5, marginTop: 5, backgroundColor: DOT[h.kind] }} />
              <T v="sm" style={{ flex: 1 }}>{h.by ? `${h.detail} (${h.by})` : h.detail}</T>
              <T v="xs" muted>{ago(h.at)}</T>
            </Row>
          ))}
        </Card>
      ) : null}

      {open ? (
        <>
          {loanFix ? (
            <Card kind="mint" style={{ flexDirection: 'row', alignItems: 'center', gap: 12 }}>
              <Stack gap={2} style={{ flex: 1 }}>
                <T v="sm" b>{"It was an owner's money"}</T>
                <T v="xs" color={colors.fg2}>{`Record ${rs(amount)} as an owner's loan; saving it fixes this issue.`}</T>
              </Stack>
              <Button
                title="Record"
                onPress={() =>
                  router.push({
                    pathname: '/money/loan',
                    params: { kind: 'lent', issue: String(d.id), version: String(d.version), code: d.code ?? '', amount: String(amount), on: pkDay(0), note: d.answer ?? d.title },
                  })
                }
              />
            </Card>
          ) : null}
          {d.draftEntryId ? (
            <Card kind="amber">
              <T v="sm" color="#3D2A05">{`A correcting voucher (V-${d.draftEntryId}) is ready in the portal. Post it there and this issue closes by itself.`}</T>
            </Card>
          ) : null}

          <Field label="Answer, or a question to ask" value={text} onChangeText={setText} placeholder="What was it?" multiline maxLength={600} />
          <Row gap={10}>
            <Button flex={1} title="Send answer" busy={send.isPending} disabled={busy || n < 1} onPress={() => send.mutate()} />
            <Button flex={1} title="Ask someone" kind="secondary" busy={ask.isPending} disabled={busy || !askWho || n < 3} onPress={() => askWho && ask.mutate(askWho)} />
          </Row>
          {people.data?.length ? (
            <Row wrap gap={8}>
              <T v="sm" muted>Ask:</T>
              {people.data.map((p) => (
                <Chip key={p} label={p} on={askWho === p} onPress={() => setAskWho(p)} />
              ))}
            </Row>
          ) : null}
          {dismissing ? (
            <Stack gap={10}>
              <Field label="Why it is not an issue (needed)" value={why} onChangeText={setWhy} multiline maxLength={600} help={why.trim().length < 3 ? 'Write at least 3 characters.' : undefined} />
              <Button title="Not an issue: confirm with fingerprint" icon="fingerprint" full busy={dismiss.isPending} disabled={busy || why.trim().length < 3} onPress={() => dismiss.mutate()} />
            </Stack>
          ) : (
            <Button title="Not an issue (with a note)" kind="text" icon="fingerprint" onPress={() => setDismissing(true)} />
          )}
        </>
      ) : null}
      <ErrorNote error={err} />
      <FootNote>A fix that needs a correcting voucher is posted in the portal; the issue then closes by itself.</FootNote>
    </>
  );
}
