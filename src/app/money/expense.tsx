import { useState } from 'react';
import { Image, Pressable, View } from 'react-native';
import * as ImagePicker from 'expo-image-picker';
import { router } from 'expo-router';
import { useMutation, useQuery, useQueryClient } from '@tanstack/react-query';
import { getCash, getExpenses, recordExpense, type Cash, type Expenses, type ReceiptFile } from '@/api/money';
import { toReceipt } from '@/features/money/logic';
import { STORES } from '@/lib/stores';
import { rs, toNumber } from '@/lib/format';
import { Field } from '@/features/couriers/ui';
import { pkDay } from '@/features/couriers/util';
import { AmountField, ChoiceChips, DayField, DoneCard, ErrorNote, FootNote, rupees, useDay, useKey } from '@/features/money/ui';
import { AppBar, Button, ErrorState, Loading, Row, Screen, Stack } from '@/ui/components';
import { T } from '@/ui/Text';
import { colors } from '@/ui/theme';

const SHARED = 0;
/** "Paid from" keys: an account id, or a lender's own money (their loan account id, negated). */
const own = (lenderAccountId: number) => -lenderAccountId;

/** Record an expense: what for, paid from an account or a person's own money (their loan), for which store. */
export default function RecordExpenseScreen() {
  const month = pkDay(0).slice(0, 7);
  const lists = useQuery({ queryKey: ['money', 'expenses', month, null], queryFn: () => getExpenses(month, null) });
  const cash = useQuery({ queryKey: ['money', 'cash'], queryFn: () => getCash() });
  return (
    <Screen white header={<AppBar title="Record an expense" sub="Money going out" />}>
      {lists.isPending ? <Loading /> : null}
      {lists.error ? <ErrorState error={lists.error} onRetry={() => lists.refetch()} /> : null}
      {lists.data ? <Form d={lists.data} cash={cash.data} /> : null}
    </Screen>
  );
}

function Form({ d, cash }: { d: Expenses; cash: Cash | undefined }) {
  const qc = useQueryClient();
  const [amount, setAmount] = useState('');
  /** No head picked at first: the first one Growtize lists ("Products sold (at cost)") is never a sensible default. */
  const [head, setHead] = useState<number>(0);
  const [from, setFrom] = useState<number>(d.payFrom.find((a) => /cash/i.test(a.name))?.id ?? d.payFrom[0]?.id ?? 0);
  const [store, setStore] = useState<number>(STORES[0].id);
  const day = useDay();
  const [note, setNote] = useState('');
  const { key } = useKey();
  const [receipt, setReceipt] = useState<ReceiptFile | null>(null);

  const n = rupees(amount);
  const lender = from < 0 ? d.lenders.find((l) => own(l.accountId) === from) : undefined;
  const balance = from > 0 ? (cash?.rows.find((r) => r.accountId === from) ?? null) : null;
  const amountProblem = n === null || n <= 0 ? 'Enter the amount.' : balance && n > toNumber(balance.closing) ? `${balance.name} has only ${rs(balance.closing)}.` : undefined;
  const noteLen = note.trim().replace(/\s+/g, ' ').length;
  const noteProblem = noteLen < 3 ? 'Say what it was for (at least 3 letters).' : undefined;
  const ready = !amountProblem && !noteProblem && !day.error && from !== 0 && head > 0;

  const save = useMutation({
    mutationFn: () =>
      recordExpense({
        amount: n!.toFixed(2),
        headId: head,
        paidFromAccountId: from > 0 ? from : null,
        ownerLenderAccountId: lender ? lender.accountId : null,
        storeId: store === SHARED ? null : store,
        date: day.ymd!,
        note: note.trim(),
        key,
      }, receipt),
    onSuccess: () => {
      void qc.invalidateQueries({ queryKey: ['money'] });
      void qc.invalidateQueries({ queryKey: ['today'] });
    },
  });

  if (save.isSuccess) {
    const headName = d.heads.find((h) => h.id === head)?.name ?? '';
    const storeName = store === SHARED ? 'Shared' : (STORES.find((s) => s.id === store)?.name ?? '');
    const who = lender ? `${lender.person}'s own money` : (d.payFrom.find((a) => a.id === from)?.name ?? '');
    return <DoneCard title={`${rs(n)} recorded`} detail={`V-${save.data.entryId} · ${headName} · ${storeName} · paid from ${who}.${save.data.documentId ? ' Receipt attached.' : ''}${save.data.warning ? ` ${save.data.warning}` : ''}`} action="Back to expenses" onAction={() => router.navigate('/money/expenses')} />;
  }

  const fromItems = [...d.payFrom.map((a) => ({ key: a.id, label: a.name })), ...d.lenders.map((l) => ({ key: own(l.accountId), label: `${l.person}'s own money (loan)` }))];
  return (
    <Stack gap={16}>
      <AmountField value={amount} onChange={setAmount} help={amount ? amountProblem : undefined} helpTone={amountProblem ? 'bad' : undefined} />
      <ChoiceChips label="What for" items={d.heads.map((h) => ({ key: h.id, label: h.name }))} value={head || null} onChange={setHead} />
      <ChoiceChips
        label="Paid from"
        items={fromItems}
        value={from}
        onChange={setFrom}
        help={lender ? `Recorded as money ${lender.person} lent the business, paid straight to this expense. It shows in Owner loans.` : balance ? `${balance.name} has ${rs(balance.closing)}` : undefined}
      />
      <ChoiceChips label="For which store" items={[...STORES.map((s) => ({ key: s.id as number, label: s.name })), { key: SHARED, label: 'Shared' }]} value={store} onChange={setStore} />
      <DayField day={day} />
      <Field label="What it was for" value={note} onChangeText={setNote} placeholder="e.g. Electricity, November" maxLength={300} help={note ? noteProblem : undefined} helpTone={noteProblem ? 'bad' : undefined} />
      <ReceiptField value={receipt} onChange={setReceipt} />
      <ErrorNote error={save.error} />
      <Button title="Save with fingerprint" icon="fingerprint" full busy={save.isPending} disabled={!ready} onPress={() => save.mutate()} />
      <FootNote>Posted in Growtize as a payment voucher, with the receipt when you add one.</FootNote>
    </Stack>
  );
}

/** Optional receipt: take a photo or pick one; the expense is saved without one too. */
function ReceiptField({ value, onChange }: { value: ReceiptFile | null; onChange: (r: ReceiptFile | null) => void }) {
  const [problem, setProblem] = useState<string | null>(null);
  const pick = async (camera: boolean) => {
    setProblem(null);
    if (camera) {
      // the picker declares the camera permission, so Android asks for it before opening the camera
      const p = await ImagePicker.requestCameraPermissionsAsync();
      if (!p.granted) {
        setProblem('The camera is not allowed for Growtize Pulse. Allow it in the phone’s settings, or choose a photo.');
        return;
      }
    }
    const opts: ImagePicker.ImagePickerOptions = { mediaTypes: ['images'], quality: 0.6, allowsEditing: false };
    const res = camera ? await ImagePicker.launchCameraAsync(opts) : await ImagePicker.launchImageLibraryAsync(opts);
    const a = res.canceled ? undefined : res.assets[0];
    if (!a) return;
    const r = toReceipt(a);
    if (typeof r === 'string') setProblem(r);
    else onChange(r);
  };
  return (
    <Stack gap={8}>
      <T v="sm" b color={colors.fg2}>Receipt (optional)</T>
      {value ? (
        <Row gap={12}>
          <Image source={{ uri: value.uri }} style={{ width: 72, height: 72, borderRadius: 12, backgroundColor: colors.sunk }} accessibilityLabel="The receipt photo" />
          <Stack gap={6} style={{ flex: 1 }}>
            <T v="xs" muted>Attached. It is sent with the expense.</T>
            <Pressable accessibilityRole="button" onPress={() => onChange(null)} hitSlop={8}>
              <T v="sm" b tone="bad">Remove the photo</T>
            </Pressable>
          </Stack>
        </Row>
      ) : (
        <Row gap={10}>
          <View style={{ flex: 1 }}>
            <Button title="Take a photo" icon="camera" kind="secondary" full onPress={() => void pick(true)} />
          </View>
          <View style={{ flex: 1 }}>
            <Button title="Choose a photo" kind="secondary" full onPress={() => void pick(false)} />
          </View>
        </Row>
      )}
      {problem ? <T v="xs" b tone="bad">{problem}</T> : null}
    </Stack>
  );
}
