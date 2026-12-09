import { useState } from 'react';
import { router } from 'expo-router';
import { useMutation, useQuery, useQueryClient } from '@tanstack/react-query';
import { getCashCount, saveCashCount, type CashCount } from '@/api/money';
import { rs, toNumber } from '@/lib/format';
import { Field } from '@/features/couriers/ui';
import { ymdToDmy } from '@/features/couriers/util';
import { countResult } from '@/features/money/logic';
import { AmountField, DayField, ErrorNote, FootNote, rupees, useDay } from '@/features/money/ui';
import { AppBar, Button, Card, Chip, ErrorState, List, ListRow, Loading, Pill, Row, Screen, SectionLabel, Stack } from '@/ui/components';
import { T } from '@/ui/Text';

/** Count the cash: compare a count with the books. Posts nothing; a difference raises a money issue. */
export default function CountScreen() {
  const [account, setAccount] = useState<number | undefined>(undefined);
  const q = useQuery({ queryKey: ['money', 'count', account ?? 'first'], queryFn: () => getCashCount(account) });
  return (
    <Screen white header={<AppBar title="Count the cash" sub="Cash book" />} onRefresh={() => q.refetch()}>
      {q.isPending ? <Loading /> : null}
      {q.isError ? <ErrorState error={q.error} onRetry={() => q.refetch()} /> : null}
      {q.data ? <Body key={q.data.account.id} d={q.data} pick={setAccount} /> : null}
    </Screen>
  );
}

function Body({ d, pick }: { d: CashCount; pick: (id: number) => void }) {
  const qc = useQueryClient();
  const [counted, setCounted] = useState('');
  const [note, setNote] = useState('');
  const day = useDay();
  const books = toNumber(d.balance);
  const n = rupees(counted);
  const r = countResult(books, n);
  const last = d.counts[0];
  const save = useMutation({
    mutationFn: () => saveCashCount({ accountId: d.account.id, countedOn: day.ymd!, counted: n!.toFixed(2), note: note.trim() || null }),
    onSuccess: () => {
      setCounted('');
      void qc.invalidateQueries({ queryKey: ['money'] });
    },
  });
  const help = !r ? undefined : r.kind === 'match' ? 'Matches the books.' : `${r.kind === 'short' ? 'Short' : 'Over'} by ${rs(r.diff)} against the books.`;
  const saved = save.data;
  const savedDiff = toNumber(saved?.difference);

  return (
    <Stack gap={16}>
      <Row wrap gap={8}>
        {d.accounts.map((a) => (
          <Chip key={a.id} label={a.name} on={a.id === d.account.id} onPress={() => pick(a.id)} />
        ))}
      </Row>
      <Card>
        <T v="eyebrow">The books say</T>
        <T v="kpiL">{rs(books)}</T>
        <T v="xs" muted>{last ? `last counted ${ymdToDmy(last.countedOn)} (${toNumber(last.difference) ? 'differed' : 'matched'})` : 'not counted yet'}</T>
      </Card>
      {saved ? (
        <Card kind={savedDiff ? 'amber' : 'mint'}>
          <T v="sm" b>{savedDiff ? `Saved. A money issue is raised for the ${rs(Math.abs(savedDiff))} difference.` : 'Saved. The count matches the books.'}</T>
          {saved.issueId ? <Button title="Open the issue" kind="text" onPress={() => router.push({ pathname: '/money/issue/[id]', params: { id: String(saved.issueId) } })} /> : null}
        </Card>
      ) : null}
      <AmountField label="You counted (Rs)" value={counted} onChange={setCounted} help={help} helpTone={!r ? undefined : r.kind === 'match' ? 'ok' : 'warn'} />
      <DayField day={day} label="Counted on" />
      <Field label="Note" value={note} onChangeText={setNote} placeholder="e.g. Counted with Imran" maxLength={600} />
      <ErrorNote error={save.error} />
      <Button title="Save the count" full busy={save.isPending} disabled={n === null || n < 0 || !!day.error} onPress={() => save.mutate()} />
      <FootNote>A difference raises a money issue for someone to explain; nothing is posted by the count itself.</FootNote>
      {d.counts.length ? (
        <>
          <SectionLabel>Recent counts</SectionLabel>
          <List>
            {d.counts.map((c, i) => {
              const diff = toNumber(c.difference);
              return (
                <ListRow
                  key={c.id}
                  first={i === 0}
                  title={[ymdToDmy(c.countedOn), c.countedBy].filter(Boolean).join(' · ')}
                  sub={`${rs(c.counted)} counted · books ${rs(c.book)}`}
                  right={<Pill tone={diff ? 'bad' : 'ok'}>{diff ? `${diff < 0 ? '−' : '+'}${rs(Math.abs(diff))}` : 'Matched'}</Pill>}
                />
              );
            })}
          </List>
        </>
      ) : null}
    </Stack>
  );
}
