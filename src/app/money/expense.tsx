import { useState } from 'react';
import { View } from 'react-native';
import { router } from 'expo-router';
import { useMutation, useQuery, useQueryClient } from '@tanstack/react-query';
import { EXPENSE_HEADS, getAccounts, getOwnerLoans, recordExpense } from '@/api/money';
import { STORES } from '@/lib/stores';
import { rs, toNumber } from '@/lib/format';
import { Field } from '@/features/couriers/ui';
import { AmountField, ChoiceChips, DayField, DoneCard, ErrorNote, FootNote, RoundIcon, rupees, useDay, useKey } from '@/features/money/ui';
import { AppBar, Button, ErrorState, Loading, Row, Screen, Stack } from '@/ui/components';
import { T } from '@/ui/Text';
import { colors } from '@/ui/theme';

/** "My own money (loan)": the first owner's own money, posted as their loan. */
const OWN = -1;
const SHARED = 0;

/** Record an expense: what for, paid from where, for which store, with the receipt. */
export default function RecordExpenseScreen() {
  const accounts = useQuery({ queryKey: ['money', 'accounts'], queryFn: getAccounts });
  const loans = useQuery({ queryKey: ['money', 'loans'], queryFn: getOwnerLoans });
  const err = accounts.error ?? loans.error;
  return (
    <Screen white header={<AppBar title="Record an expense" sub="Money going out" />}>
      {accounts.isPending || loans.isPending ? <Loading /> : null}
      {err ? <ErrorState error={err} onRetry={() => { void accounts.refetch(); void loans.refetch(); }} /> : null}
      {accounts.data && loans.data ? <Form accounts={accounts.data} owner={loans.data.owners[0] ?? null} /> : null}
    </Screen>
  );
}

function Form({ accounts, owner }: { accounts: { id: number; name: string; balance: string }[]; owner: { id: number; name: string } | null }) {
  const qc = useQueryClient();
  const [amount, setAmount] = useState('');
  const [head, setHead] = useState<string>(EXPENSE_HEADS[0]);
  const [from, setFrom] = useState<number>(accounts.find((a) => a.name === 'Cash in hand')?.id ?? accounts[0]?.id ?? 0);
  const [store, setStore] = useState<number>(STORES[0].id);
  const day = useDay();
  const [note, setNote] = useState('');
  const [receipt, setReceipt] = useState(false);
  const { key } = useKey();

  const n = rupees(amount);
  const acc = accounts.find((a) => a.id === from);
  const amountProblem = n === null || n <= 0 ? 'Enter the amount.' : acc && n > toNumber(acc.balance) ? `${acc.name} has only ${rs(acc.balance)}.` : undefined;
  const ready = !amountProblem && !day.error && from !== 0;

  const save = useMutation({
    mutationFn: () =>
      recordExpense({
        amount: n!.toFixed(2),
        head,
        from: from === OWN ? { ownerId: owner!.id } : { accountId: from },
        storeId: store === SHARED ? null : store,
        on: day.ymd!,
        note: note.trim(),
        receipt,
        key,
      }),
    onSuccess: () => {
      void qc.invalidateQueries({ queryKey: ['money'] });
      void qc.invalidateQueries({ queryKey: ['today'] });
    },
  });

  if (save.isSuccess) {
    return <DoneCard title={`${rs(save.data.amount)} recorded`} detail={`${save.data.what} · ${save.data.store} · paid from ${save.data.from}.`} action="Back to expenses" onAction={() => router.navigate('/money/expenses')} />;
  }

  const fromItems = [...accounts.map((a) => ({ key: a.id, label: a.name })), ...(owner ? [{ key: OWN, label: 'My own money (loan)' }] : [])];
  return (
    <Stack gap={16}>
      <AmountField value={amount} onChange={setAmount} help={amount ? amountProblem : undefined} helpTone={amountProblem ? 'bad' : undefined} />
      <ChoiceChips label="What for" items={EXPENSE_HEADS.map((h) => ({ key: h, label: h }))} value={head} onChange={setHead} />
      <ChoiceChips
        label="Paid from"
        items={fromItems}
        value={from}
        onChange={setFrom}
        help={from === OWN ? 'Recorded as money you lent the business, paid straight to this expense. It shows in Owner loans.' : acc ? `${acc.name} has ${rs(acc.balance)}` : undefined}
      />
      <ChoiceChips label="For which store" items={[...STORES.map((s) => ({ key: s.id as number, label: s.name })), { key: SHARED, label: 'Shared' }]} value={store} onChange={setStore} />
      <Row gap={10} top>
        <DayField day={day} style={{ flex: 1 }} />
        <Field style={{ flex: 1.3 }} label="Note" value={note} onChangeText={setNote} placeholder="e.g. Electricity, November" maxLength={200} />
      </Row>
      <Stack gap={6}>
        <T v="sm" b color={colors.fg2}>Receipt</T>
        <Row gap={12}>
          <View style={{ width: 72, height: 72, borderRadius: 12, borderWidth: 1, borderColor: colors.line2, alignItems: 'center', justifyContent: 'center', backgroundColor: receipt ? colors.accentSofter : colors.surface2 }}>
            <RoundIcon name="receipt" tone={receipt ? 'green' : 'grey'} size={36} />
          </View>
          <Stack gap={6} style={{ flex: 1 }}>
            <T v="xs" muted>{receipt ? 'Receipt photo attached (demo: no photo is taken)' : 'No receipt yet'}</T>
            <Button title={receipt ? 'Remove the photo' : 'Take a photo'} icon="camera" kind="secondary" onPress={() => setReceipt((r) => !r)} />
          </Stack>
        </Row>
      </Stack>
      <ErrorNote error={save.error} />
      <Button title="Save with fingerprint" icon="fingerprint" full busy={save.isPending} disabled={!ready} onPress={() => save.mutate()} />
      <FootNote>Posted in Growtize as a payment voucher, with the receipt attached.</FootNote>
    </Stack>
  );
}
