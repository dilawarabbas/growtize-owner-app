import { useState } from 'react';
import { View } from 'react-native';
import { router, useLocalSearchParams } from 'expo-router';
import { useMutation, useQuery, useQueryClient } from '@tanstack/react-query';
import { getCash, getOwnerLoans, recordLoan, type Cash, type LoanKind, type OwnerLoans } from '@/api/money';
import { rs, toNumber } from '@/lib/format';
import { Field } from '@/features/couriers/ui';
import { AmountField, ChoiceChips, DayField, DoneCard, ErrorNote, FootNote, grouped, rupees, useDay, useKey } from '@/features/money/ui';
import { AppBar, Button, ErrorState, Loading, Screen, Stack, Tabs } from '@/ui/components';
import { T } from '@/ui/Text';

/** "A bill they paid": the other side is an expense account, picked next. */
const BILL = -1;

type Params = { kind?: string; issue?: string; version?: string; code?: string; amount?: string; on?: string; note?: string };

/**
 * Record money a person lent the business, or a repayment to them. Opened from Owner loans, Today's quick actions, or a
 * money issue's fix (?issue=<id>&version=<n>&code=B7&amount=25000&on=2026-12-02&note=…): saving then closes that issue
 * as fixed with this voucher.
 */
export default function RecordLoanScreen() {
  const p = useLocalSearchParams<Params>();
  const loans = useQuery({ queryKey: ['money', 'loans'], queryFn: getOwnerLoans });
  const cash = useQuery({ queryKey: ['money', 'cash'], queryFn: () => getCash() });
  return (
    <Screen white header={<AppBar title={p.kind === 'repaid' ? 'Record a repayment' : 'Record a loan'} sub="Owner loans" />}>
      {loans.isPending || cash.isPending ? <Loading /> : null}
      {loans.error ? <ErrorState error={loans.error} onRetry={() => loans.refetch()} /> : cash.error ? <ErrorState error={cash.error} onRetry={() => cash.refetch()} /> : null}
      {loans.data && cash.data ? <Form p={p} d={loans.data} cash={cash.data} /> : null}
    </Screen>
  );
}

function Form({ p, d, cash }: { p: Params; d: OwnerLoans; cash: Cash }) {
  const qc = useQueryClient();
  /** Lent money comes into, and repayments go out of, a cash or bank account (§8.2), never any other asset. */
  const assets = cash.rows.map((r) => ({ id: r.accountId, name: r.name }));
  const bills = d.accounts.filter((a) => a.kind === 'expense');
  const [kind, setKind] = useState<LoanKind>(p.kind === 'repaid' ? 'repaid' : 'lent');
  const [lenderId, setLender] = useState<number>(d.lenders[0]?.accountId ?? 0);
  const [amount, setAmount] = useState(p.amount ? grouped(Number(p.amount)) : '');
  const [where, setWhere] = useState<number>(assets[0]?.id ?? 0);
  const [bill, setBill] = useState<number>(0);
  const day = useDay(p.on);
  const [note, setNote] = useState(p.note ?? '');
  const { key } = useKey();

  const person = d.lenders.find((l) => l.accountId === lenderId);
  const name = person?.person || person?.account || 'the person';
  const otherId = where === BILL ? bill : where;
  const balance = cash.rows.find((r) => r.accountId === where)?.closing ?? null;
  const n = rupees(amount);
  const owed = toNumber(person?.owed);
  const amountHelp =
    n === null || n <= 0
      ? 'Enter the amount.'
      : kind === 'repaid' && n > owed
        ? `More than the business owes ${name} (${rs(owed)}).`
        : undefined;
  // Growtize accepts a payment above the book balance (the books may be behind): warn, do not block
  const lowWarning = !amountHelp && kind === 'repaid' && balance !== null && n !== null && n > toNumber(balance) ? `That account has only ${rs(balance)} in the books; this takes it below zero.` : undefined;
  const ready = !amountHelp && !day.error && lenderId > 0 && otherId > 0;
  const issue = p.issue && p.version ? { id: Number(p.issue), version: Number(p.version) } : null;

  const save = useMutation({
    mutationFn: () => recordLoan({ lenderAccountId: lenderId, kind, amount: n!.toFixed(2), date: day.ymd!, otherAccountId: otherId, note: note.trim(), issue, key }),
    onSuccess: () => {
      void qc.invalidateQueries({ queryKey: ['money'] });
      void qc.invalidateQueries({ queryKey: ['today'] });
    },
  });

  if (save.isSuccess) {
    const other = (d.accounts.find((a) => a.id === otherId) ?? assets.find((a) => a.id === otherId))?.name ?? '';
    return (
      <DoneCard
        title={`${rs(n)} ${kind === 'lent' ? 'lent' : 'repaid'}`}
        detail={`V-${save.data.entryId} posted on ${name}'s loan account, ${other}.${issue ? (save.data.issueFixed === false ? ` ${save.data.warning ?? 'The issue is still open: fix it in the portal.'}` : ` Issue ${p.code ?? ''} is fixed.`) : ''}`}
        action={issue ? 'Back to money issues' : 'Back to owner loans'}
        onAction={() => (issue ? router.navigate('/money/issues') : router.navigate('/money/loans'))}
      />
    );
  }

  if (!d.lenders.length) {
    return <T v="sm" muted>No owner loan accounts are set up in Growtize yet. Add one in the portal first.</T>;
  }

  const switchKind = (k: LoanKind) => {
    setKind(k);
    if (k === 'repaid' && where === BILL) setWhere(assets[0]?.id ?? 0);
  };
  const whereItems = [...assets.map((a) => ({ key: a.id, label: a.name })), ...(kind === 'lent' && bills.length ? [{ key: BILL, label: 'A bill they paid' }] : [])];

  return (
    <Stack gap={16}>
      <View style={{ marginHorizontal: -16, marginTop: -16 }}>
        <Tabs items={[{ key: 'lent', label: 'Money lent' }, { key: 'repaid', label: 'Repayment' }]} value={kind} onChange={switchKind} />
      </View>
      <ChoiceChips
        label={kind === 'lent' ? 'Who lent it' : 'Paid back to'}
        items={d.lenders.map((l) => ({ key: l.accountId, label: l.person || l.account }))}
        value={lenderId}
        onChange={setLender}
        help={kind === 'repaid' && person ? `The business owes ${name} ${rs(person.owed)}` : undefined}
      />
      <AmountField value={amount} onChange={setAmount} help={amount ? (amountHelp ?? lowWarning) : undefined} helpTone={amountHelp ? 'bad' : lowWarning ? 'warn' : undefined} />
      <ChoiceChips
        label={kind === 'lent' ? 'Where the money went' : 'Paid back from'}
        items={whereItems}
        value={where}
        onChange={setWhere}
        help={where === BILL ? 'Recorded against the expense they paid, so the bill is in the books too.' : balance !== null ? `That account has ${rs(balance)}` : undefined}
      />
      {where === BILL ? <ChoiceChips label="Which expense" items={bills.map((b) => ({ key: b.id, label: b.name }))} value={bill || null} onChange={setBill} /> : null}
      <DayField day={day} />
      <Field label="Note" value={note} onChangeText={setNote} placeholder={kind === 'lent' ? 'e.g. My deposit from the personal account' : 'e.g. Part repayment'} maxLength={300} />
      {issue ? <T v="xs" b tone="ok">{`Saving this fixes issue ${p.code ?? ''}.`}</T> : null}
      <ErrorNote error={save.error} />
      <Button title="Confirm with fingerprint" icon="fingerprint" full busy={save.isPending} disabled={!ready} onPress={() => save.mutate()} />
      <FootNote>{`Posted at once as a voucher on ${name}'s loan account. A mistake is reversed in the portal.`}</FootNote>
    </Stack>
  );
}
