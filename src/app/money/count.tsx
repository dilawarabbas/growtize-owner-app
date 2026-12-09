import { useState } from 'react';
import { useMutation, useQuery, useQueryClient } from '@tanstack/react-query';
import { getCashCount, saveCashCount, type CashCount } from '@/api/money';
import { rs, time, toNumber } from '@/lib/format';
import { Field } from '@/features/couriers/ui';
import { ymdToDmy } from '@/features/couriers/util';
import { countResult } from '@/features/money/logic';
import { AmountField, ErrorNote, FootNote, rupees } from '@/features/money/ui';
import { AppBar, Button, Card, Chip, ErrorState, List, ListRow, Loading, Pill, Row, Screen, SectionLabel, Stack } from '@/ui/components';
import { T } from '@/ui/Text';

/** Count the cash: compare a count with the books. Posts nothing; a difference raises a money issue. */
export default function CountScreen() {
  const q = useQuery({ queryKey: ['money', 'count'], queryFn: getCashCount });
  return (
    <Screen white header={<AppBar title="Count the cash" sub="Cash book" />} onRefresh={() => q.refetch()}>
      {q.isPending ? <Loading /> : null}
      {q.isError ? <ErrorState error={q.error} onRetry={() => q.refetch()} /> : null}
      {q.data ? <Body d={q.data} /> : null}
    </Screen>
  );
}

function Body({ d }: { d: CashCount }) {
  const qc = useQueryClient();
  const [boxId, setBoxId] = useState(d.boxes[0]?.id ?? 0);
  const [counted, setCounted] = useState('');
  const [note, setNote] = useState('');
  const box = d.boxes.find((b) => b.id === boxId);
  const books = toNumber(box?.books);
  const n = rupees(counted);
  const r = countResult(books, n);
  const save = useMutation({
    mutationFn: () => saveCashCount(boxId, n!.toFixed(2), note.trim()),
    onSuccess: () => {
      setCounted('');
      void qc.invalidateQueries({ queryKey: ['money'] });
    },
  });
  const help = !r ? undefined : r.kind === 'match' ? 'Matches the books.' : `${r.kind === 'short' ? 'Short' : 'Over'} by ${rs(r.diff)} against the books.`;
  const last = box?.lastCounted;
  const pick = (id: number) => {
    setBoxId(id);
    setCounted('');
    save.reset();
  };

  return (
    <Stack gap={16}>
      <Row wrap gap={8}>
        {d.boxes.map((b) => (
          <Chip key={b.id} label={b.name} on={b.id === boxId} onPress={() => pick(b.id)} />
        ))}
      </Row>
      <Card>
        <T v="eyebrow">The books say</T>
        <T v="kpiL">{rs(books)}</T>
        <T v="xs" muted>{`at ${time(d.at)} today · ${last ? `last counted ${ymdToDmy(last.on).slice(0, 5)} (${last.matched ? 'matched' : 'differed'})` : 'not counted yet'}`}</T>
      </Card>
      {save.isSuccess ? (
        <Card kind={toNumber(save.data.diff) ? 'amber' : 'mint'}>
          <T v="sm" b>{toNumber(save.data.diff) ? `Saved. Issue ${save.data.issue} raised for the ${rs(Math.abs(toNumber(save.data.diff)))} difference.` : 'Saved. The count matches the books.'}</T>
        </Card>
      ) : null}
      <AmountField label="You counted (Rs)" value={counted} onChange={setCounted} help={help} helpTone={!r ? undefined : r.kind === 'match' ? 'ok' : 'warn'} />
      <Field label="Note" value={note} onChangeText={setNote} placeholder="e.g. Counted with Imran" maxLength={200} />
      <ErrorNote error={save.error} />
      <Button title="Save the count" full busy={save.isPending} disabled={n === null} onPress={() => save.mutate()} />
      <FootNote>A difference raises a money issue for someone to explain; nothing is posted by the count itself.</FootNote>
      <SectionLabel>Recent counts</SectionLabel>
      <List>
        {d.recent.filter((c) => c.boxId === boxId).map((c, i) => {
          const diff = toNumber(c.diff);
          return (
            <ListRow
              key={c.id}
              first={i === 0}
              title={`${ymdToDmy(c.on).slice(0, 5)} · ${c.by === 'you' ? 'by you' : c.by}`}
              sub={rs(c.amount)}
              right={<Pill tone={diff ? 'bad' : 'ok'}>{diff ? `${diff < 0 ? '−' : '+'}${rs(Math.abs(diff))}${c.issue ? ` · ${c.issue}` : ''}` : 'Matched'}</Pill>}
            />
          );
        })}
      </List>
    </Stack>
  );
}
