import { useState } from 'react';
import { View } from 'react-native';
import { router, useLocalSearchParams } from 'expo-router';
import { useMutation, useQuery, useQueryClient } from '@tanstack/react-query';
import { getAccounts, getOwnerLoans, recordLoan, type LoanKind } from '@/api/money';
import { rs, toNumber } from '@/lib/format';
import { Field } from '@/features/couriers/ui';
import { AmountField, ChoiceChips, DayField, DoneCard, ErrorNote, FootNote, grouped, rupees, useDay, useKey } from '@/features/money/ui';
import { AppBar, Button, ErrorState, Loading, Screen, Stack, Tabs } from '@/ui/components';
import { T } from '@/ui/Text';

const BILL = -1;

/**
 * Record money an owner lent the business, or a repayment to them. Opened from Owner loans, Today's quick actions, or
 * a money issue's fix (?issue=B7&amount=25000&account=1&on=2026-12-02&note=…).
 */
export default function RecordLoanScreen() {
  const p = useLocalSearchParams<{ kind?: string; issue?: string; amount?: string; account?: string; on?: string; note?: string }>();
  const loans = useQuery({ queryKey: ['money', 'loans'], queryFn: getOwnerLoans });
  const accounts = useQuery({ queryKey: ['money', 'accounts'], queryFn: getAccounts });
  const err = loans.error ?? accounts.error;
  return (
    <Screen white header={<AppBar title={p.kind === 'repaid' ? 'Record a repayment' : 'Record a loan'} sub="Owner loans" />}>
      {loans.isPending || accounts.isPending ? <Loading /> : null}
      {err ? <ErrorState error={err} onRetry={() => { void loans.refetch(); void accounts.refetch(); }} /> : null}
      {loans.data && accounts.data ? <Form p={p} owners={loans.data.owners} accounts={accounts.data} /> : null}
    </Screen>
  );
}

function Form({ p, owners, accounts }: { p: { kind?: string; issue?: string; amount?: string; account?: string; on?: string; note?: string }; owners: { id: number; name: string; owed: string }[]; accounts: { id: number; name: string; balance: string }[] }) {
  const qc = useQueryClient();
  const [kind, setKind] = useState<LoanKind>(p.kind === 'repaid' ? 'repaid' : 'lent');
  const [owner, setOwner] = useState<number>(owners[0]?.id ?? 0);
  const [amount, setAmount] = useState(p.amount ? grouped(Number(p.amount)) : '');
  const [where, setWhere] = useState<number>(Number(p.account) || accounts[0]?.id || 0);
  const day = useDay(p.on);
  const [note, setNote] = useState(p.note ?? '');
  const { key } = useKey();

  const person = owners.find((o) => o.id === owner);
  const acc = accounts.find((a) => a.id === where);
  const n = rupees(amount);
  const owed = toNumber(person?.owed);
  const amountHelp =
    n === null || n <= 0
      ? 'Enter the amount.'
      : kind === 'repaid' && n > owed
        ? `More than the business owes ${person?.name} (${rs(owed)}).`
        : kind === 'repaid' && acc && n > toNumber(acc.balance)
          ? `${acc.name} has only ${rs(acc.balance)}.`
          : undefined;
  const ready = !amountHelp && !day.error && owner > 0 && where !== 0;

  const save = useMutation({
    mutationFn: () =>
      recordLoan({
        ownerId: owner,
        kind,
        amount: n!.toFixed(2),
        accountId: where === BILL ? null : where,
        ...(where === BILL ? { bill: 'Utilities' } : {}),
        on: day.ymd!,
        note: note.trim(),
        ...(p.issue ? { issue: p.issue } : {}),
        key,
      }),
    onSuccess: () => {
      void qc.invalidateQueries({ queryKey: ['money'] });
      void qc.invalidateQueries({ queryKey: ['today'] });
    },
  });

  if (save.isSuccess) {
    const e = save.data;
    return (
      <DoneCard
        title={`${rs(e.amount)} ${e.kind === 'lent' ? 'lent' : 'repaid'}`}
        detail={`Posted on ${e.owner}'s loan account, ${e.where}.${p.issue ? ` Issue ${p.issue} is fixed.` : ''}`}
        action={p.issue ? 'Back to money issues' : 'Back to owner loans'}
        onAction={() => (p.issue ? router.navigate('/money/issues') : router.navigate('/money/loans'))}
      />
    );
  }

  const switchKind = (k: LoanKind) => {
    setKind(k);
    if (k === 'repaid' && where === BILL) setWhere(accounts[0]?.id ?? 0);
  };
  const whereItems = [...accounts.map((a) => ({ key: a.id, label: a.name })), ...(kind === 'lent' ? [{ key: BILL, label: 'A bill they paid' }] : [])];

  return (
    <Stack gap={16}>
      <View style={{ marginHorizontal: -16, marginTop: -16 }}>
        <Tabs items={[{ key: 'lent', label: 'Money lent' }, { key: 'repaid', label: 'Repayment' }]} value={kind} onChange={switchKind} />
      </View>
      <ChoiceChips
        label={kind === 'lent' ? 'Who lent it' : 'Paid back to'}
        items={owners.map((o) => ({ key: o.id, label: o.name }))}
        value={owner}
        onChange={setOwner}
        help={kind === 'repaid' && person ? `The business owes ${person.name} ${rs(person.owed)}` : undefined}
      />
      <AmountField value={amount} onChange={setAmount} help={amount ? amountHelp : undefined} helpTone={amountHelp ? 'bad' : undefined} />
      <ChoiceChips
        label={kind === 'lent' ? 'Where the money went' : 'Paid back from'}
        items={whereItems}
        value={where}
        onChange={setWhere}
        help={where === BILL ? 'Recorded against the expense they paid, e.g. Electricity, so the bill is in the books too.' : acc ? `${acc.name} has ${rs(acc.balance)}` : undefined}
      />
      <DayField day={day} />
      <Field label="Note" value={note} onChangeText={setNote} placeholder={kind === 'lent' ? 'e.g. My deposit from the personal account' : 'e.g. Part repayment'} maxLength={200} />
      {p.issue ? <T v="xs" b tone="ok">{`Saving this fixes issue ${p.issue}.`}</T> : null}
      <ErrorNote error={save.error} />
      <Button title="Confirm with fingerprint" icon="fingerprint" full busy={save.isPending} disabled={!ready} onPress={() => save.mutate()} />
      <FootNote>{`Posted at once as a voucher on ${person?.name ?? 'the person'}'s loan account. A mistake is reversed in the portal.`}</FootNote>
    </Stack>
  );
}
