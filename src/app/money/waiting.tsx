import { useState } from 'react';
import { useMutation, useQuery, useQueryClient } from '@tanstack/react-query';
import { getWaitingPayments, okPayment, okPaymentsWithReceipts, sendBackPayment, type WaitingPayment } from '@/api/money';
import { rs } from '@/lib/format';
import { Field } from '@/features/couriers/ui';
import { ymdToDmy } from '@/features/couriers/util';
import { ErrorNote } from '@/features/money/ui';
import { AppBar, Button, Card, Empty, ErrorState, Loading, Pill, Row, Screen, Stack } from '@/ui/components';
import { T } from '@/ui/Text';

const WAITING_KEY = ['money', 'pay', 'waiting'];

/**
 * Payments to OK (Growtize §8.11, owner 10-12-2026): payments staff recorded count in the books only after Dilawar or
 * Ghazala OK them. OK posts one; Send back keeps it a draft with a note; OK all with a receipt posts every one that has
 * a receipt and was not sent back.
 */
export default function PaymentsToOkScreen() {
  const qc = useQueryClient();
  const q = useQuery({ queryKey: WAITING_KEY, queryFn: getWaitingPayments });
  const [said, setSaid] = useState<string | null>(null);
  const done = (text: string) => {
    setSaid(text);
    void qc.invalidateQueries({ queryKey: ['money'] });
    void qc.invalidateQueries({ queryKey: ['today'] });
  };
  const all = useMutation({
    mutationFn: okPaymentsWithReceipts,
    onMutate: () => setSaid(null),
    onSuccess: (r) => done(`${r.posted} payment${r.posted === 1 ? '' : 's'} OK’d.${r.failed.length ? ` Not done: ${r.failed.map((x) => `V-${x.entryId} (${x.reason})`).join('; ')}` : ''}`),
  });
  const rows = q.data?.rows ?? [];
  const withReceipt = rows.filter((r) => r.hasReceipt && !r.sentBack).length;
  return (
    <Screen header={<AppBar title="Payments to OK" sub="Recorded by staff" />} onRefresh={() => q.refetch()}>
      <T v="sm" muted>They count in the books only after you or the other owner OK them.</T>
      {q.isPending ? <Loading /> : null}
      {q.error ? <ErrorState error={q.error} onRetry={() => q.refetch()} /> : null}
      {said ? (
        <Card tight kind="mint">
          <T v="sm">{said}</T>
        </Card>
      ) : null}
      <ErrorNote error={all.error} />
      {q.data && rows.length === 0 ? <Empty title="Nothing waits for your OK" detail="Payments staff record show here." /> : null}
      {withReceipt > 0 ? <Button title={`OK all ${withReceipt} with a receipt`} icon="fingerprint" full busy={all.isPending} onPress={() => all.mutate()} /> : null}
      {rows.map((w) => (
        <Waiting key={w.entryId} w={w} busy={all.isPending} onDone={done} />
      ))}
    </Screen>
  );
}

function Waiting({ w, busy, onDone }: { w: WaitingPayment; busy: boolean; onDone: (text: string) => void }) {
  const qc = useQueryClient();
  const [back, setBack] = useState<string | null>(null);
  /** Not waiting any more (the other owner OK'd it): say so; changed meanwhile: read the list again. */
  const stale = (e: unknown) => {
    const code = (e as { code?: string }).code;
    if (code === 'LINE_NOT_FOUND') onDone(`${w.code} is not waiting any more.`);
    else if (code === 'VERSION_CONFLICT') void qc.invalidateQueries({ queryKey: WAITING_KEY });
  };
  const ok = useMutation({ mutationFn: () => okPayment(w.entryId, w.version), onSuccess: () => onDone(`${w.code} is in the books.`), onError: stale });
  const send = useMutation({
    mutationFn: () => sendBackPayment(w.entryId, back!.trim()),
    onError: stale,
    onSuccess: () => {
      setBack(null);
      onDone(`${w.code} sent back with your note.`);
    },
  });
  const working = busy || ok.isPending || send.isPending;
  return (
    <Card label={`${rs(w.amount)} for ${w.account}`}>
      <Row between top>
        <Stack gap={2} style={{ flex: 1 }}>
          <T v="body" b>{w.account}</T>
          <T v="xs" muted>{[ymdToDmy(w.date), w.store, w.paidFrom ? `from ${w.paidFrom}` : null, w.askedBy ? `by ${w.askedBy}` : null].filter(Boolean).join(' · ')}</T>
        </Stack>
        <T v="body" b num>{rs(w.amount)}</T>
      </Row>
      {w.note ? <T v="sm">{w.note}</T> : null}
      <Row gap={6}>
        <Pill tone={w.hasReceipt ? 'ok' : 'muted'}>{w.hasReceipt ? 'Receipt' : 'No receipt'}</Pill>
        <Pill>{w.code}</Pill>
      </Row>
      {w.sentBack ? <T v="xs" b tone="bad">{`Sent back: ${w.sentBack.note}`}</T> : null}
      <ErrorNote error={ok.error ?? send.error} />
      {back === null ? (
        <Row gap={10}>
          <Button title="OK" icon="fingerprint" flex={1} busy={ok.isPending} disabled={working} onPress={() => ok.mutate()} />
          <Button title="Send back" kind="secondary" flex={1} disabled={working} onPress={() => setBack('')} />
        </Row>
      ) : (
        <Stack gap={10}>
          <Field label="What is wrong?" value={back} onChangeText={setBack} placeholder="e.g. Add the bill" maxLength={300} autoComplete="off" autoFocus help={back && back.trim().length < 3 ? 'At least 3 letters.' : undefined} />
          <Row gap={10}>
            <Button title="Send back" flex={1} busy={send.isPending} disabled={working || back.trim().length < 3} onPress={() => send.mutate()} />
            <Button
              title="Cancel"
              kind="secondary"
              flex={1}
              disabled={send.isPending}
              onPress={() => {
                setBack(null);
                send.reset();
              }}
            />
          </Row>
        </Stack>
      )}
    </Card>
  );
}
