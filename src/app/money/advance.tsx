import { useState } from 'react';
import { router, useLocalSearchParams } from 'expo-router';
import { useMutation, useQuery, useQueryClient } from '@tanstack/react-query';
import { getAccounts, getAdvances, payAdvance, type MoneyAccount, type StaffAdvance } from '@/api/money';
import { rs, toNumber } from '@/lib/format';
import { Field } from '@/features/couriers/ui';
import { ymdToDmy } from '@/features/couriers/util';
import { advanceLeft, afterPaying } from '@/features/money/logic';
import { AmountField, ChoiceChips, DayField, DoneCard, ErrorNote, FootNote, grouped, rupees, useDay, useKey } from '@/features/money/ui';
import { AppBar, Button, Card, Chip, Divider, ErrorState, KV, Loading, Row, Screen, Stack } from '@/ui/components';

const QUICK = [5_000, 10_000, 20_000];

/** Pay a salary advance: who, how much (and what is left of their salary), from where. */
export default function PayAdvanceScreen() {
  const p = useLocalSearchParams<{ staff?: string }>();
  const adv = useQuery({ queryKey: ['money', 'advances'], queryFn: getAdvances });
  const accounts = useQuery({ queryKey: ['money', 'accounts'], queryFn: getAccounts });
  const err = adv.error ?? accounts.error;
  return (
    <Screen white header={<AppBar title="Pay a salary advance" sub="Taken off the next salary" />}>
      {adv.isPending || accounts.isPending ? <Loading /> : null}
      {err ? <ErrorState error={err} onRetry={() => { void adv.refetch(); void accounts.refetch(); }} /> : null}
      {adv.data && accounts.data ? <Form staff={adv.data.staff} payDay={adv.data.payDay} accounts={accounts.data} first={Number(p.staff) || adv.data.staff[0]?.id || 0} /> : null}
    </Screen>
  );
}

function Form({ staff, payDay, accounts, first }: { staff: StaffAdvance[]; payDay: string; accounts: MoneyAccount[]; first: number }) {
  const qc = useQueryClient();
  const [who, setWho] = useState(first);
  const [amount, setAmount] = useState('10,000');
  const [from, setFrom] = useState(accounts.find((a) => a.kind === 'cash')?.id ?? accounts[0]?.id ?? 0);
  const day = useDay();
  const [reason, setReason] = useState('');
  const { key } = useKey();

  const s = staff.find((x) => x.id === who);
  const acc = accounts.find((a) => a.id === from);
  const n = rupees(amount) ?? 0;
  const salary = toNumber(s?.salary);
  const taken = toNumber(s?.owed);
  const left = advanceLeft(salary, taken, n);
  const bal = afterPaying(toNumber(acc?.balance), n);
  const pay = ymdToDmy(payDay).slice(0, 5);
  const ready = n > 0 && bal.enough && !day.error && !!s && !!acc;

  const save = useMutation({
    mutationFn: () => payAdvance({ staffId: who, amount: n.toFixed(2), accountId: from, on: day.ymd!, reason: reason.trim(), key }),
    onSuccess: () => {
      void qc.invalidateQueries({ queryKey: ['money'] });
      void qc.invalidateQueries({ queryKey: ['today'] });
    },
  });

  if (save.isSuccess) {
    return <DoneCard title={`${rs(save.data.amount)} paid to ${save.data.name}`} detail={`From ${save.data.from}. It comes off the salary due ${pay}.`} action="Back to salary advances" onAction={() => router.navigate('/money/advances')} />;
  }

  return (
    <Stack gap={16}>
      <ChoiceChips label="Who" items={staff.map((x) => ({ key: x.id, label: x.name }))} value={who} onChange={setWho} />
      <Card style={{ backgroundColor: '#F3F6F3' }}>
        <KV k="Monthly salary" v={rs(salary)} />
        <KV k="Advance already taken" v={rs(taken)} />
        <KV k="This advance" v={rs(n)} />
        <Divider />
        <KV k={`Left to pay on ${pay}`} v={rs(left.left)} vTone={left.low ? 'warn' : 'ok'} bold />
      </Card>
      <AmountField
        value={amount}
        onChange={setAmount}
        help={n <= 0 ? 'Enter the amount.' : left.beyond ? 'More than the rest of this salary. What’s left over comes off next month’s salary.' : undefined}
        helpTone={n <= 0 ? 'bad' : left.beyond ? 'warn' : undefined}
      />
      <Row wrap gap={8}>
        {QUICK.map((q) => (
          <Chip key={q} label={rs(q)} on={n === q} onPress={() => setAmount(grouped(q))} />
        ))}
      </Row>
      <ChoiceChips
        label="Pay from"
        items={accounts.map((a) => ({ key: a.id, label: a.name }))}
        value={from}
        onChange={setFrom}
        help={acc ? (bal.enough ? `${acc.name} has ${rs(acc.balance)} · ${rs(bal.after)} after this` : `${acc.name} has only ${rs(acc.balance)}`) : undefined}
        helpTone={bal.enough ? undefined : 'bad'}
      />
      <DayField day={day} />
      <Field label="Reason (optional)" value={reason} onChangeText={setReason} placeholder="e.g. Family need" maxLength={200} />
      <ErrorNote error={save.error} />
      <Button title={`Pay ${rs(n)} with fingerprint`} icon="fingerprint" full busy={save.isPending} disabled={!ready} onPress={() => save.mutate()} />
      <FootNote>{`Posted at once as a payment on the Staff account, naming ${s?.name ?? 'the person'}. A mistake is reversed in the portal.`}</FootNote>
    </Stack>
  );
}
