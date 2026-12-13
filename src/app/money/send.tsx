import { useState } from 'react';
import { router } from 'expo-router';
import { useMutation, useQuery, useQueryClient } from '@tanstack/react-query';
import { confirmSend, getBeneficiaries, getSendFee, getSendPayment, getSendPin, isSendCode, MEMO_MAX, PIN_LENGTH, pinProblem, payForTarget, sendMoney, setSendPin, type Beneficiaries, type PayFor, type SendPayment, type SendPin } from '@/api/money';
import { date, rs, time, toNumber } from '@/lib/format';
import { Field } from '@/features/couriers/ui';
import { PinPad } from '@/features/money/PinPad';
import { PayForPicker } from '@/features/money/PayFor';
import { AmountField, ChoiceChips, ErrorNote, FootNote, rupees, useKey } from '@/features/money/ui';
import { AppBar, Button, Card, ErrorState, KV, Loading, Screen, Sheet, Stack } from '@/ui/components';
import { T } from '@/ui/Text';

/**
 * Send money from the LogiPay wallet (§8.10): pick a beneficiary, see the wallet's fee, send with the fingerprint; the
 * wallet texts the owner a code, which confirms it. Growtize books the payment when the wallet pays it out.
 * Every payment also needs the owner's 6-digit transfer PIN (growtize-node #193): set it first; 5 wrong in a row lock
 * sending for 30 minutes.
 */
const PIN_KEY = ['money', 'send', 'pin'];

export default function SendMoneyScreen() {
  const q = useQuery({ queryKey: ['money', 'send', 'beneficiaries'], queryFn: getBeneficiaries });
  const pin = useQuery({ queryKey: PIN_KEY, queryFn: getSendPin });
  const [payment, setPayment] = useState<SendPayment | null>(null);
  const [changing, setChanging] = useState(false);
  const p = pin.data;
  return (
    <Screen white header={<AppBar title="Send money" sub="From the LogiPay wallet" />}>
      {q.isPending || pin.isPending ? <Loading /> : null}
      {pin.isError && !payment ? <ErrorState error={pin.error} onRetry={() => pin.refetch()} /> : null}
      {p && !payment && p.lockedUntil ? <Locked until={p.lockedUntil} /> : null}
      {p && !payment && !p.lockedUntil && (!p.set || changing) ? <SetPinForm pin={p} onDone={() => setChanging(false)} onCancel={p.set ? () => setChanging(false) : undefined} /> : null}
      {q.isError && p?.set && !p.lockedUntil && !changing ? (
        <Stack>
          <ErrorState error={q.error} onRetry={() => q.refetch()} />
          <FootNote>The wallet is connected with its PIN in the portal (Money › LogiPay wallet).</FootNote>
        </Stack>
      ) : null}
      {q.data && p?.set && !p.lockedUntil && !changing && !payment ? <SendForm d={q.data} pinState={p} onSent={setPayment} onChangePin={() => setChanging(true)} /> : null}
      {payment ? (payment.status === 'code_sent' ? <CodeStep payment={payment} onDone={setPayment} /> : <Result payment={payment} />) : null}
    </Screen>
  );
}

function Locked({ until }: { until: string }) {
  return (
    <Card kind="rose">
      <T v="h2" accessibilityRole="header">{`Sending money is locked until ${date(until)} ${time(until)}`}</T>
      <T v="sm" muted>After 5 wrong transfer PINs or passwords. Growtize has e-mailed you about it.</T>
    </Card>
  );
}

const triesText = (n: number) => `${n} ${n === 1 ? 'try' : 'tries'} left before sending is locked for 30 minutes.`;

/**
 * Set the PIN on the app's own keypad (no text field, so Android's password manager never sees it): new PIN, the same
 * again, then the proof: the Growtize password the first time; to change it, the current PIN or the password.
 */
function SetPinForm({ pin, onDone, onCancel }: { pin: SendPin; onDone: () => void; onCancel?: () => void }) {
  const qc = useQueryClient();
  const [step, setStep] = useState<'new' | 'again' | 'proof'>('new');
  const [next, setNext] = useState('');
  const [again, setAgain] = useState('');
  const [mismatch, setMismatch] = useState(false);
  const [current, setCurrent] = useState('');
  const [password, setPassword] = useState('');
  const [usePassword, setUsePassword] = useState(!pin.set);
  const problem = next.length === PIN_LENGTH ? pinProblem(next) : null;
  const proof = usePassword ? password.length > 0 : current.length === PIN_LENGTH;
  const save = useMutation({
    mutationFn: () => setSendPin({ pin: next, ...(usePassword ? { password } : { currentPin: current }) }),
    onSuccess: (p) => {
      qc.setQueryData(PIN_KEY, p);
      onDone();
    },
    onError: () => {
      setCurrent('');
      setPassword('');
      void qc.invalidateQueries({ queryKey: PIN_KEY });
    },
  });
  const startAgain = () => {
    setNext('');
    setAgain('');
    setStep('new');
  };
  return (
    <Stack gap={16}>
      <Stack gap={4}>
        <T v="h2" accessibilityRole="header">{pin.set ? 'Change your transfer PIN' : 'Set your transfer PIN'}</T>
        <T v="sm" muted>Every payment from the wallet asks for these 6 digits as well as your fingerprint. The same PIN works on the web.</T>
      </Stack>
      {step === 'new' ? (
        <PinPad
          label="Choose a new 6-digit PIN"
          value={next}
          onChange={(v) => {
            setMismatch(false);
            setNext(v);
            if (v.length === PIN_LENGTH && !pinProblem(v)) setStep('again');
          }}
          help={problem ?? (mismatch ? 'The two PINs were not the same. Choose it again.' : undefined)}
          helpTone={problem || mismatch ? 'bad' : undefined}
        />
      ) : null}
      {step === 'again' ? (
        <PinPad
          label="The new PIN again"
          value={again}
          onChange={(v) => {
            setAgain(v);
            if (v.length < PIN_LENGTH) return;
            if (v === next) setStep('proof');
            else {
              setMismatch(true);
              startAgain();
            }
          }}
        />
      ) : null}
      {step === 'proof' ? (
        <Stack gap={16}>
          {usePassword ? (
            <Field label="Growtize password" value={password} onChangeText={setPassword} secureTextEntry autoComplete="off" importantForAutofill="no" autoCapitalize="none" />
          ) : (
            <PinPad label="Your current PIN" value={current} onChange={(v) => { if (save.error) save.reset(); setCurrent(v); }} />
          )}
          {pin.set ? <Button title={usePassword ? 'Use my current PIN instead' : 'Forgot it? Use my Growtize password'} kind="text" full onPress={() => { setUsePassword(!usePassword); setCurrent(''); setPassword(''); }} /> : null}
          {pin.triesLeft < 5 ? <T v="xs" tone="bad">{triesText(pin.triesLeft)}</T> : null}
          <ErrorNote error={save.error} />
          <Button title={pin.set ? 'Change PIN with fingerprint' : 'Set PIN with fingerprint'} icon="fingerprint" full busy={save.isPending} disabled={!proof} onPress={() => save.mutate()} />
          <Button title="Choose the PIN again" kind="text" full onPress={startAgain} />
        </Stack>
      ) : null}
      {onCancel ? <Button title="Keep the current PIN" kind="text" full onPress={onCancel} /> : null}
    </Stack>
  );
}

function SendForm({ d, pinState, onSent, onChangePin }: { d: Beneficiaries; pinState: SendPin; onSent: (p: SendPayment) => void; onChangePin: () => void }) {
  const qc = useQueryClient();
  const payable = d.rows.filter((r) => r.payable);
  const blocked = d.rows.filter((r) => !r.payable);
  const [to, setTo] = useState<number | null>(payable[0]?.id ?? null);
  const [amount, setAmount] = useState('');
  const [payFor, setPayFor] = useState<PayFor>({ kind: 'account', accountId: null });
  const [memo, setMemo] = useState('');
  const [pin, setPin] = useState('');
  const { key } = useKey();

  const who = payable.find((r) => r.id === to);
  const n = rupees(amount);
  const amountText = n !== null && n > 0 ? n.toFixed(2) : null;
  const fee = useQuery({
    queryKey: ['money', 'send', 'fee', to, amountText],
    queryFn: () => getSendFee(to!, amountText!),
    enabled: to !== null && amountText !== null,
  });
  const total = fee.data?.total ? toNumber(fee.data.total) : n;
  const balance = d.balance === null ? null : toNumber(d.balance);
  const amountHelp =
    n === null || n <= 0
      ? 'Enter the amount.'
      : balance !== null && total !== null && total > balance
        ? `The wallet can pay only ${rs(balance)}.`
        : balance !== null
          ? `The wallet can pay ${rs(balance)}.`
          : undefined;
  const short = balance !== null && total !== null && total > balance;
  const needsAccount = !!who && !who.own;
  const [asking, setAsking] = useState(false);
  const target = payForTarget(payFor);
  const ready = !!who && amountText !== null && !short && (!needsAccount || target !== null);
  const paysName = !target ? '' : 'accountId' in target ? (d.bookTo.find((a) => a.id === target.accountId)?.name ?? '') : `${d.vendors.find((v) => v.id === target.supplierId)?.name ?? ''}’s ${target.billIds ? (target.billIds.length === 1 ? 'bill' : `${target.billIds.length} bills`) : 'oldest bills'}`;

  const send = useMutation({
    mutationFn: () => sendMoney({ beneficiaryId: who!.id, amount: amountText!, accountId: null, ...(needsAccount ? target : {}), memo: memo.trim(), pin, key }),
    onSuccess: (p) => {
      setPin('');
      onSent(p);
    },
    // a refused start frees the key: the PIN is typed again (never kept) and the same key goes on; a lock shows itself
    onError: () => {
      setPin('');
      void qc.invalidateQueries({ queryKey: PIN_KEY });
    },
  });

  if (!payable.length) {
    return (
      <Stack>
        <T v="sm" muted>No beneficiary can be paid from the wallet yet. Add and confirm one in the LogiPay wallet first.</T>
        {blocked.map((b) => (
          <T key={b.id} v="xs" muted>{`${b.title}: ${b.why ?? 'cannot be paid yet.'}`}</T>
        ))}
      </Stack>
    );
  }

  return (
    <Stack gap={16}>
      <ChoiceChips
        label="Pay to"
        items={payable.map((r) => ({ key: r.id, label: r.title }))}
        value={to}
        onChange={(id) => {
          setTo(id);
        }}
        help={who ? `${who.bank} ${who.account}${who.own ? ' · your own account' : ''}` : undefined}
      />
      {blocked.length ? (
        <Stack gap={4}>
          {blocked.map((b) => (
            <T key={b.id} v="xs" muted>{`${b.title} cannot be paid yet: ${b.why ?? 'the wallet does not allow it.'}`}</T>
          ))}
        </Stack>
      ) : null}
      <AmountField value={amount} onChange={setAmount} help={amount ? amountHelp : balance !== null ? `The wallet can pay ${rs(balance)}.` : undefined} helpTone={amount && (n === null || n <= 0 || short) ? 'bad' : undefined} />
      {amountText !== null && fee.data ? (
        <Card tight>
          <KV k="Wallet fee" v={fee.data.fee === null ? '–' : rs(fee.data.fee)} />
          <KV k="Leaves the wallet" v={fee.data.total === null ? '–' : rs(fee.data.total)} />
        </Card>
      ) : null}
      {needsAccount ? (
        <PayForPicker bookTo={d.bookTo} vendors={d.vendors} value={payFor} onChange={setPayFor} accountLabel="Book it to" amount={n} />
      ) : who ? (
        <T v="xs" muted>To your own bank: booked from the wallet Statement as a transfer to yourself.</T>
      ) : null}
      <Field label="Note" value={memo} onChangeText={setMemo} placeholder="e.g. December spices" maxLength={MEMO_MAX} autoComplete="off" />
      <Button title={n && n > 0 ? `Send ${rs(n)}` : 'Send'} full disabled={!ready} onPress={() => setAsking(true)} />
      {asking && who && amountText !== null ? (
        <Sheet
          visible
          label="Enter your transfer PIN"
          onClose={() => {
            if (send.isPending) return;
            setPin('');
            send.reset();
            setAsking(false);
          }}
        >
          <Stack gap={14}>
            <Stack gap={2}>
              <T v="eyebrow">Sending</T>
              <T v="kpi">{rs(fee.data?.total ?? amountText)}</T>
              <T v="sm">{`to ${who.title}`}</T>
              <T v="xs" muted>{`${who.bank} ${who.account}${fee.data?.fee != null ? ` · wallet fee ${rs(fee.data.fee)}` : ''}${needsAccount ? ` · pays ${paysName}` : ''}`}</T>
            </Stack>
            <PinPad
              label="Your transfer PIN"
              value={pin}
              disabled={send.isPending}
              // the "not right" message stays until the next send (which clears it): taking it away on the first
              // digit shrank the sheet and moved the keys under the thumb
              onChange={setPin}
              help={pinState.triesLeft < 5 ? triesText(pinState.triesLeft) : undefined}
              helpTone={pinState.triesLeft < 5 ? 'bad' : undefined}
            />
            <ErrorNote error={send.error} />
            <Button title={`Send ${rs(n!)} with fingerprint`} icon="fingerprint" full busy={send.isPending} disabled={pin.length !== PIN_LENGTH} onPress={() => send.mutate()} />
          </Stack>
        </Sheet>
      ) : null}
      <FootNote>The wallet then texts a code to your phone; nothing leaves the wallet until you type it here.</FootNote>
      <Button title="Change your transfer PIN" kind="text" full onPress={onChangePin} />
    </Stack>
  );
}

function CodeStep({ payment, onDone }: { payment: SendPayment; onDone: (p: SendPayment) => void }) {
  const [code, setCode] = useState('');
  const confirm = useMutation({
    mutationFn: () => confirmSend(payment.id, code.trim()),
    onSuccess: (p) => {
      setCode('');
      onDone(p);
    },
    // a wrong code leaves the payment waiting for the code: clear it so it is typed again, never kept
    onError: () => setCode(''),
  });
  return (
    <Stack gap={16}>
      <Card tight>
        <T v="eyebrow">Sending</T>
        <T v="kpi">{rs(payment.amount)}</T>
        <T v="sm">{`to ${payment.title}`}</T>
        <T v="xs" muted>{`${payment.bank} ${payment.account}${payment.fee !== null ? ` · wallet fee ${rs(payment.fee)}` : ''}${payment.accountName ? ` · booked to ${payment.accountName}` : ''}`}</T>
      </Card>
      <Field
        label="Code from the wallet's text"
        value={code}
        onChangeText={(t: string) => {
          if (confirm.error) confirm.reset();
          setCode(t.replace(/\D/g, ''));
        }}
        placeholder="4 to 8 digits"
        keyboardType="number-pad"
        inputMode="numeric"
        maxLength={8}
        autoComplete="sms-otp"
        textContentType="oneTimeCode"
      />
      <ErrorNote error={confirm.error} />
      <Button title="Confirm with fingerprint" icon="fingerprint" full busy={confirm.isPending} disabled={!isSendCode(code)} onPress={() => confirm.mutate()} />
      <FootNote>Nothing has left the wallet yet. If the text does not come, go back: this payment is not sent without its code.</FootNote>
    </Stack>
  );
}

const RESULT: Record<Exclude<SendPayment['status'], 'code_sent'>, { title: string; detail: (p: SendPayment) => string }> = {
  sent: { title: 'Sent', detail: (p) => `The wallet took it. Paid out when the wallet pays it; Growtize books it${p.accountName ? ` to ${p.accountName}` : ''} then.` },
  under_review: { title: 'Waiting for approval', detail: () => 'The wallet holds it for a second approval. Nothing has left the wallet yet.' },
  paid: { title: 'Paid', detail: (p) => `Paid out${p.voucherId ? ` and booked as V-${p.voucherId}` : ''}.` },
  failed: { title: 'Not sent', detail: (p) => p.error ?? 'The wallet did not pay it. Nothing left the wallet; start a new payment.' },
};

function Result({ payment }: { payment: SendPayment }) {
  const qc = useQueryClient();
  // Growtize reads the wallet every 3 hours: read the payment again when asked (there is no push for it)
  const now = useQuery({ queryKey: ['money', 'send', 'payment', payment.id], queryFn: () => getSendPayment(payment.id), initialData: payment });
  const p = now.data;
  const r = p.status === 'code_sent' ? RESULT.sent : RESULT[p.status];
  const bad = p.status === 'failed';
  return (
    <Stack gap={16}>
      <Card kind={bad ? 'rose' : p.status === 'under_review' ? 'amber' : 'mint'} style={{ alignItems: 'center', paddingVertical: 24, gap: 6 }}>
        <T v="h2" center accessibilityRole="header">{`${rs(p.amount)} · ${r.title}`}</T>
        <T v="sm" center>{`to ${p.title}`}</T>
        <T v="sm" muted center>{r.detail(p)}</T>
        {p.walletReference ? <T v="xs" muted center>{`Wallet reference ${p.walletReference}${p.walletStatus ? ` · ${p.walletStatus}` : ''}`}</T> : null}
      </Card>
      <Button title="Check again" kind="secondary" full busy={now.isFetching} onPress={() => now.refetch()} />
      <Button
        title="Money out of the wallet"
        full
        onPress={() => {
          void qc.invalidateQueries({ queryKey: ['money'] });
          router.replace('/money/payments-out');
        }}
      />
    </Stack>
  );
}
