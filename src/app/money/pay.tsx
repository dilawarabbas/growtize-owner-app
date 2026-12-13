import { useState } from 'react';
import { Pressable } from 'react-native';
import { router } from 'expo-router';
import { useMutation, useQuery, useQueryClient } from '@tanstack/react-query';
import { addPayChoice, choiceName, getCash, getPayForm, payTarget, recordPayment, type Cash, type PayCategory, type PayForm, type ReceiptFile, type UnpaidBill } from '@/api/money';
import { rs, toNumber } from '@/lib/format';
import { Field } from '@/features/couriers/ui';
import { pkDay, ymdToDmy } from '@/features/couriers/util';
import { ReceiptField } from '@/features/money/ReceiptField';
import { AmountField, ChoiceChips, DayField, DoneCard, ErrorNote, FootNote, rupees, useDay, useKey } from '@/features/money/ui';
import { AppBar, Button, Card, ErrorState, Loading, Row, Screen, Stack } from '@/ui/components';
import { T } from '@/ui/Text';
import { colors } from '@/ui/theme';

const SHARED = 0;
const FORM_KEY = ['money', 'pay'];

/**
 * I paid something (Growtize §8.11, owner 10-12-2026): What for? → Which one? when an item has several → paid from →
 * how much, when, for which store → an optional receipt and note. A Payment Voucher; an owner's is final at once.
 */
export default function PaySomethingScreen() {
  const form = useQuery({ queryKey: FORM_KEY, queryFn: getPayForm });
  const cash = useQuery({ queryKey: ['money', 'cash'], queryFn: () => getCash() });
  return (
    <Screen white header={<AppBar title="I paid something" sub="Bills, fuel, repairs, anything" />}>
      {form.isPending ? <Loading /> : null}
      {form.error ? <ErrorState error={form.error} onRetry={() => form.refetch()} /> : null}
      {form.data ? <Form d={form.data} cash={cash.data} /> : null}
    </Screen>
  );
}

function Form({ d, cash }: { d: PayForm; cash: Cash | undefined }) {
  const qc = useQueryClient();
  const [catId, setCatId] = useState(0);
  const [picked, setPicked] = useState(0);
  const [refId, setRefId] = useState(0);
  const [from, setFrom] = useState<number>(d.payFrom.find((a) => /cash/i.test(a.name))?.id ?? d.payFrom[0]?.id ?? 0);
  const [amount, setAmount] = useState('');
  const day = useDay();
  const [store, setStore] = useState<number>(SHARED);
  const [note, setNote] = useState('');
  const [receipt, setReceipt] = useState<ReceiptFile | null>(null);
  const { key } = useKey();

  const cat = d.categories.find((c) => c.id === catId) ?? null;
  // meters: the chosen one's account; one account: it is the one; several: Which one?
  const target = cat ? payTarget(cat, picked, refId) : { accountId: 0, refId: null };
  const accountId = target.accountId;
  const ref = cat?.refs?.find((r) => r.id === target.refId) ?? null;
  const account = cat?.kind === 'other' ? d.otherAccounts.find((a) => a.id === accountId) : cat?.accounts.find((a) => a.id === accountId);
  // with meters the meter's account may not be among the category's accounts: name the meter then
  const toName = ref ? `${cat!.label} (${ref.label})` : account?.name;
  const fromName = d.payFrom.find((a) => a.id === from)?.name;
  const storeName = store === SHARED ? null : d.stores.find((s) => s.id === store)?.name;
  const recordsHere = cat?.kind === 'expense' || cat?.kind === 'other';

  const n = rupees(amount);
  const balance = cash?.rows.find((r) => r.accountId === from) ?? null;
  const amountProblem = n === null || n <= 0 ? 'Enter the amount.' : undefined;
  // Growtize accepts a payment above the book balance (the books may be behind): warn, do not block
  const lowWarning = n && balance && n > toNumber(balance.closing) ? `${balance.name} has only ${rs(balance.closing)} in the books; this takes it below zero.` : undefined;
  const ready = recordsHere && !!accountId && !!toName && !!fromName && !amountProblem && !day.error;

  const pickCat = (id: number) => {
    setCatId(id);
    setPicked(0);
    setRefId(0);
  };
  const pickRef = (id: number) => {
    setRefId(id);
    const usual = cat?.refs?.find((r) => r.id === id)?.usual;
    if (!amount && usual) setAmount(String(toNumber(usual)));
  };
  const pickChoice = (id: number) => {
    setPicked(id);
    const usual = cat?.accounts.find((a) => a.id === id)?.usual;
    if (!amount && usual) setAmount(String(toNumber(usual)));
  };

  const save = useMutation({
    mutationFn: () =>
      recordPayment(
        { categoryId: cat?.kind === 'other' ? null : catId, accountId, ...(target.refId ? { refId: target.refId } : {}), paidFromAccountId: from, storeId: store === SHARED ? null : store, amount: n!.toFixed(2), date: day.ymd!, note: note.trim(), key },
        receipt,
      ),
    onSuccess: () => {
      void qc.invalidateQueries({ queryKey: ['money'] });
      void qc.invalidateQueries({ queryKey: ['today'] });
    },
  });

  if (save.isSuccess) {
    const r = save.data;
    const detail = `V-${r.entryId} · ${toName ?? ''} · ${storeName ?? 'Shared'} · paid from ${fromName}.${receipt && !r.warning ? ' Receipt attached.' : ''}${r.warning ? ` ${r.warning}` : ''}${r.waiting ? ' It waits for an owner’s OK.' : ''}`;
    return <DoneCard title={`${rs(n)} ${r.waiting ? 'saved' : 'in the books'}`} detail={detail} action="Back to expenses" onAction={() => router.navigate('/money/expenses')} />;
  }

  return (
    <Stack gap={16}>
      <ChoiceChips label="1. What was it for?" items={d.categories.map((c) => ({ key: c.id, label: c.label }))} value={catId || null} onChange={pickCat} />
      {cat?.paysBills && d.unpaidBills?.length ? <UnpaidBills bills={d.unpaidBills} /> : null}
      {cat ? <WhichOne cat={cat} d={d} picked={accountId} onPick={pickChoice} refId={refId} onPickRef={pickRef} /> : null}

      {!cat || recordsHere ? (
        <>
          <ChoiceChips
            label="2. Paid from"
            items={d.payFrom.map((a) => ({ key: a.id, label: a.name }))}
            value={from || null}
            onChange={setFrom}
            help={balance ? `${balance.name} has ${rs(balance.closing)}` : undefined}
          />
          <Pressable accessibilityRole="link" hitSlop={8} onPress={() => router.push({ pathname: '/money/expense', params: { own: '1' } })}>
            <T v="sm" b color={colors.accent}>Paid from your own money (a loan to the business)?</T>
          </Pressable>
          <AmountField label="3. How much (Rs)" value={amount} onChange={setAmount} help={amount ? (amountProblem ?? lowWarning) : undefined} helpTone={amountProblem ? 'bad' : lowWarning ? 'warn' : undefined} />
          <DayField day={day} label="When" />
          <ChoiceChips label="For which store" items={[...d.stores.map((s) => ({ key: s.id, label: s.name })), { key: SHARED, label: 'All stores (shared)' }]} value={store} onChange={setStore} />
          <ReceiptField value={receipt} onChange={setReceipt} />
          <Field label="Note (optional)" value={note} onChangeText={setNote} placeholder="e.g. December bill" maxLength={300} autoComplete="off" />
          {ready ? (
            <Card tight kind="mint" label="What this will record">
              <T v="sm">
                {`${rs(n)} paid from ${fromName} for ${toName}${storeName ? ` (${storeName})` : ''}, ${day.ymd === pkDay(0) ? 'today' : ymdToDmy(day.ymd!)}. ${d.waitsForOwner ? 'It waits for Dilawar or Ghazala to OK it before it counts.' : 'You are an owner, so it is final as soon as you save.'}`}
              </T>
              <T v="xs" muted>{`For the accountant: Payment voucher. Debit ${account?.name ?? toName}, credit ${fromName}.`}</T>
            </Card>
          ) : null}
          <ErrorNote error={save.error} />
          <Button title="Save with fingerprint" icon="fingerprint" full busy={save.isPending} disabled={!ready} onPress={() => save.mutate()} />
          <FootNote>Posted in Growtize as a payment voucher, with the receipt when you add one.</FootNote>
        </>
      ) : null}
    </Stack>
  );
}

/** Purchasing with bills still open: they are paid on the website, so the bill is marked paid; here only a purchase with no bill. */
function UnpaidBills({ bills }: { bills: UnpaidBill[] }) {
  const left = bills.reduce((a, b) => a + toNumber(b.left), 0);
  return (
    <Card kind="amber" tight>
      <T v="sm" b color="#3D2A05">{`${bills.length === 1 ? '1 supplier bill is' : `${bills.length} supplier bills are`} still to pay · ${rs(left)}`}</T>
      {bills.slice(0, 5).map((b) => (
        <T key={b.id} v="xs" color="#3D2A05">{`${b.code} · ${b.supplier} · ${rs(b.left)} left`}</T>
      ))}
      {bills.length > 5 ? <T v="xs" color="#3D2A05">{`and ${bills.length - 5} more`}</T> : null}
      <T v="xs" color="#3D2A05">Paying one of these? Pay it in the portal (Purchasing › Bills) so the bill is marked paid. Record here only a purchase with no bill.</T>
    </Card>
  );
}

/** Which one? (several accounts), the usual amount (one), Dues / Advances (paid elsewhere), or any expense (Something else). */
function WhichOne({ cat, d, picked, onPick, refId, onPickRef }: { cat: PayCategory; d: PayForm; picked: number; onPick: (id: number) => void; refId: number; onPickRef: (id: number) => void }) {
  const [find, setFind] = useState('');
  if (cat.kind === 'supplier_bill')
    return <GoElsewhere text="A supplier bill is paid in the portal (Purchasing › Bills), so the payment is set against the right bill. Dues lists the unpaid ones." title="Open Dues" onPress={() => router.push('/money/dues')} />;
  if (cat.kind === 'salary')
    return <GoElsewhere text="An advance is paid from Advances and counts against the person’s salary. The month’s salaries are paid in the portal (Money › Salaries)." title="Open Advances" onPress={() => router.push('/money/advances')} />;
  if (cat.kind === 'other') {
    const q = find.trim().toLowerCase();
    const list = d.otherAccounts.filter((a) => !q || a.name.toLowerCase().includes(q));
    return (
      <Stack gap={8}>
        <Field label="Which expense?" value={find} onChangeText={setFind} placeholder="Search, e.g. rent" autoComplete="off" />
        <ChoiceChips label="Matching expenses" items={list.map((a) => ({ key: a.id, label: a.name }))} value={picked || null} onChange={onPick} help={list.length ? undefined : 'Nothing matches. Add the account in Growtize › Chart of accounts.'} />
      </Stack>
    );
  }
  const noun = cat.noun ?? 'one';
  const refs = cat.refs ?? [];
  if (refs.length) {
    const chosen = refs.find((r) => r.id === refId);
    return (
      <ChoiceChips
        label={`Which ${noun}?`}
        items={refs.map((r) => ({ key: r.id, label: r.usual ? `${r.label} · usually ${rs(r.usual)}` : r.label }))}
        value={refId || null}
        onChange={onPickRef}
        help={chosen?.description ?? undefined}
      />
    );
  }
  if (cat.accounts.length === 0)
    return (
      <Stack gap={8}>
        <T v="sm" muted>{`${cat.label} has no account yet.`}</T>
        <AddChoice cat={cat} onAdded={onPick} />
      </Stack>
    );
  if (cat.accounts.length === 1) {
    const { usual, description } = cat.accounts[0]!;
    return (
      <Stack gap={6}>
        {description || usual ? <T v="xs" muted>{[description, usual ? `Usually ${rs(usual)}.` : null].filter(Boolean).join(' ')}</T> : null}
        <AddChoice cat={cat} onAdded={onPick} />
      </Stack>
    );
  }
  return (
    <Stack gap={8}>
      <ChoiceChips
        label={`Which ${noun}?`}
        items={cat.accounts.map((a) => ({ key: a.id, label: a.usual ? `${choiceName(a.name)} · usually ${rs(a.usual)}` : choiceName(a.name) }))}
        value={picked || null}
        onChange={onPick}
        help={cat.accounts.find((a) => a.id === picked)?.description ?? undefined}
      />
      <AddChoice cat={cat} onAdded={onPick} />
    </Stack>
  );
}

function GoElsewhere({ text, title, onPress }: { text: string; title: string; onPress: () => void }) {
  return (
    <Card tight kind="amber">
      <T v="sm">{text}</T>
      <Row>
        <Button title={title} kind="secondary" onPress={onPress} />
      </Row>
    </Card>
  );
}

/** + Add another: a new account beside the item's first one ("Internet – Nayatel"), picked once it is made. */
function AddChoice({ cat, onAdded }: { cat: PayCategory; onAdded: (id: number) => void }) {
  const qc = useQueryClient();
  const [open, setOpen] = useState(false);
  const [name, setName] = useState('');
  const noun = cat.noun ?? 'one';
  const add = useMutation({
    mutationFn: () => addPayChoice(cat.id, name.trim()),
    onSuccess: async (a) => {
      await qc.invalidateQueries({ queryKey: FORM_KEY });
      setOpen(false);
      setName('');
      onAdded(a.id);
    },
  });
  if (!open)
    return (
      <Pressable accessibilityRole="button" hitSlop={8} onPress={() => setOpen(true)}>
        <T v="sm" b color={colors.accent}>{`+ Add another ${noun}`}</T>
      </Pressable>
    );
  return (
    <Card tight>
      <Field label={`New ${noun}’s name`} value={name} onChangeText={setName} placeholder="e.g. Nayatel" maxLength={80} autoComplete="off" autoFocus />
      <ErrorNote error={add.error} />
      <Row gap={10}>
        <Button title="Add" busy={add.isPending} disabled={name.trim().length < 2} onPress={() => add.mutate()} />
        <Button
          title="Cancel"
          kind="secondary"
          onPress={() => {
            setOpen(false);
            add.reset();
          }}
        />
      </Row>
    </Card>
  );
}
