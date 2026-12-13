import { useState } from 'react';
import { View } from 'react-native';
import { router, useLocalSearchParams } from 'expo-router';
import { useMutation, useQuery, useQueryClient } from '@tanstack/react-query';
import { getAdvances, getCash, payAdvance, setSalary, type AdvancePerson, type Advances, type Cash } from '@/api/money';
import { rs, toNumber } from '@/lib/format';
import { Field } from '@/features/couriers/ui';
import { advanceLeft, afterPaying } from '@/features/money/logic';
import { AmountField, ChoiceChips, DayField, DoneCard, ErrorNote, FootNote, grouped, rupees, useDay, useKey } from '@/features/money/ui';
import { AppBar, Button, Card, Chip, Divider, ErrorState, KV, Loading, Row, Screen, Stack } from '@/ui/components';
import { T } from '@/ui/Text';

const QUICK = [5_000, 10_000, 20_000];

/** Pay a salary advance: who, how much (and what is left of their salary), from where, and why. */
export default function PayAdvanceScreen() {
  const p = useLocalSearchParams<{ person?: string }>();
  const adv = useQuery({ queryKey: ['money', 'advances'], queryFn: getAdvances });
  const cash = useQuery({ queryKey: ['money', 'cash'], queryFn: () => getCash() });
  return (
    <Screen white header={<AppBar title="Pay a salary advance" sub="Counted against the salary" />}>
      {adv.isPending ? <Loading /> : null}
      {adv.error ? <ErrorState error={adv.error} onRetry={() => adv.refetch()} /> : null}
      {adv.data ? <Form d={adv.data} cash={cash.data} first={Number(p.person) || adv.data.people[0]?.accountId || 0} /> : null}
    </Screen>
  );
}

function Form({ d, cash, first }: { d: Advances; cash: Cash | undefined; first: number }) {
  const qc = useQueryClient();
  const [who, setWho] = useState(first);
  const [amount, setAmount] = useState('');
  const [from, setFrom] = useState(d.payFrom.find((a) => /cash/i.test(a.name))?.id ?? d.payFrom[0]?.id ?? 0);
  const day = useDay();
  const [reason, setReason] = useState('');
  const { key } = useKey();

  const s = d.people.find((x) => x.accountId === who);
  const balance = cash?.rows.find((r) => r.accountId === from) ?? null;
  const n = rupees(amount) ?? 0;
  const left = advanceLeft(s?.leftThisMonth == null ? null : toNumber(s.leftThisMonth), n);
  const bal = balance ? afterPaying(toNumber(balance.closing), n) : null;
  const reasonOk = reason.trim().length >= 3;
  // Growtize accepts a payment above the book balance: the help line warns, it does not block
  const ready = n > 0 && reasonOk && !day.error && !!s && from > 0;

  const save = useMutation({
    mutationFn: () => payAdvance({ accountId: who, amount: n.toFixed(2), fromAccountId: from, date: day.ymd!, reason: reason.trim(), key }),
    onSuccess: () => {
      void qc.invalidateQueries({ queryKey: ['money'] });
      void qc.invalidateQueries({ queryKey: ['today'] });
    },
  });

  if (save.isSuccess) {
    const a = save.data;
    const fromName = d.payFrom.find((x) => x.id === from)?.name ?? '';
    return (
      <DoneCard
        title={`${rs(n)} paid to ${s?.name ?? ''}`}
        detail={`V-${a.entryId} from ${fromName}. ${rs(a.countedAgainstSalary)} counted against the salary.${a.warning ? ` ${a.warning}` : ''}`}
        action="Back to salary advances"
        onAction={() => router.navigate('/money/advances')}
      />
    );
  }
  if (!d.people.length) return <T v="sm" muted>Nobody is on a salary account yet.</T>;

  return (
    <Stack gap={16}>
      <ChoiceChips label="Who" items={d.people.map((x) => ({ key: x.accountId, label: x.name }))} value={who} onChange={setWho} />
      {s ? <SalaryCard s={s} n={n} left={left} /> : null}
      <AmountField
        value={amount}
        onChange={setAmount}
        help={amount && n <= 0 ? 'Enter the amount.' : left?.beyond ? 'More than what is left of this month’s salary. It is paid all the same; the rest comes off the next salary.' : undefined}
        helpTone={amount && n <= 0 ? 'bad' : left?.beyond ? 'warn' : undefined}
      />
      <Row wrap gap={8}>
        {QUICK.map((q) => (
          <Chip key={q} label={rs(q)} on={n === q} onPress={() => setAmount(grouped(q))} />
        ))}
      </Row>
      <ChoiceChips
        label="Pay from"
        items={d.payFrom.map((a) => ({ key: a.id, label: a.name }))}
        value={from}
        onChange={setFrom}
        help={balance && bal ? (bal.enough ? `${balance.name} has ${rs(balance.closing)} · ${rs(bal.after)} after this` : `${balance.name} has only ${rs(balance.closing)} in the books; this takes it below zero`) : undefined}
        helpTone={bal && !bal.enough ? 'warn' : undefined}
      />
      <DayField day={day} />
      <Field label="Reason (required)" value={reason} onChangeText={setReason} placeholder="e.g. Family need" maxLength={300} help={reason && !reasonOk ? 'At least 3 letters.' : undefined} helpTone={reason && !reasonOk ? 'bad' : undefined} />
      <ErrorNote error={save.error} />
      <Button title={`Pay ${rs(n)} with fingerprint`} icon="fingerprint" full busy={save.isPending} disabled={!ready} onPress={() => save.mutate()} />
      <FootNote>{`Posted at once on ${s?.name ?? 'the person'}'s salary account. A mistake is reversed in the portal.`}</FootNote>
    </Stack>
  );
}

/** The person's salary this month, with a way to enter it when Growtize has none (it changes no books). */
function SalaryCard({ s, n, left }: { s: AdvancePerson; n: number; left: { left: number; beyond: boolean } | null }) {
  const qc = useQueryClient();
  const [text, setText] = useState('');
  const salary = rupees(text);
  const save = useMutation({
    mutationFn: () => setSalary(s.accountId, salary!.toFixed(2)),
    onSuccess: () => void qc.invalidateQueries({ queryKey: ['money', 'advances'] }),
  });
  if (s.salary === null) {
    return (
      <Card kind="amber">
        <T v="sm" b>{`No monthly salary is entered for ${s.name}.`}</T>
        <T v="xs" muted>The advance can be paid without it, but the app cannot show what is left. Entering it changes no books.</T>
        <Row gap={8} top>
          <Field style={{ flex: 1 }} label="Monthly salary (Rs)" value={text} onChangeText={setText} keyboardType="decimal-pad" inputMode="decimal" />
          <View style={{ marginTop: 22 }}>
            <Button title="Save" kind="secondary" busy={save.isPending} disabled={!salary || salary <= 0} onPress={() => save.mutate()} />
          </View>
        </Row>
        <ErrorNote error={save.error} />
      </Card>
    );
  }
  return (
    <Card style={{ backgroundColor: '#F3F6F3' }}>
      <KV k="Monthly salary" v={rs(s.salary)} />
      <KV k="Taken this month" v={rs(s.takenThisMonth)} />
      <KV k="This advance" v={rs(n)} />
      <Divider />
      <KV k="Left of this month's salary" v={rs(left?.left ?? 0)} vTone={left?.beyond ? 'warn' : 'ok'} bold />
    </Card>
  );
}
