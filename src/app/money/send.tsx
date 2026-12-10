import { useState } from 'react';
import { router } from 'expo-router';
import { useMutation, useQuery, useQueryClient } from '@tanstack/react-query';
import { confirmSend, getBeneficiaries, getSendFee, getSendPayment, isSendCode, MEMO_MAX, sendMoney, type Beneficiaries, type SendPayment } from '@/api/money';
import { rs, toNumber } from '@/lib/format';
import { Field } from '@/features/couriers/ui';
import { AmountField, ChoiceChips, ErrorNote, FootNote, rupees, useKey } from '@/features/money/ui';
import { AppBar, Button, Card, ErrorState, KV, Loading, Screen, Stack } from '@/ui/components';
import { T } from '@/ui/Text';

/**
 * Send money from the LogiPay wallet (§8.10): pick a beneficiary, see the wallet's fee, send with the fingerprint; the
 * wallet texts the owner a code, which confirms it. Growtize books the payment when the wallet pays it out.
 */
export default function SendMoneyScreen() {
  const q = useQuery({ queryKey: ['money', 'send', 'beneficiaries'], queryFn: getBeneficiaries });
  const [payment, setPayment] = useState<SendPayment | null>(null);
  return (
    <Screen white header={<AppBar title="Send money" sub="From the LogiPay wallet" />}>
      {q.isPending ? <Loading /> : null}
      {q.isError ? (
        <Stack>
          <ErrorState error={q.error} onRetry={() => q.refetch()} />
          <FootNote>The wallet is connected with its PIN in the portal (Money › LogiPay wallet).</FootNote>
        </Stack>
      ) : null}
      {q.data && !payment ? <SendForm d={q.data} onSent={setPayment} /> : null}
      {payment ? (payment.status === 'code_sent' ? <CodeStep payment={payment} onDone={setPayment} /> : <Result payment={payment} />) : null}
    </Screen>
  );
}

function SendForm({ d, onSent }: { d: Beneficiaries; onSent: (p: SendPayment) => void }) {
  const payable = d.rows.filter((r) => r.payable);
  const blocked = d.rows.filter((r) => !r.payable);
  const [to, setTo] = useState<number | null>(payable[0]?.id ?? null);
  const [amount, setAmount] = useState('');
  const [bookTo, setBookTo] = useState<number | null>(null);
  const [memo, setMemo] = useState('');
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
  const ready = !!who && amountText !== null && !short && (!needsAccount || bookTo !== null);

  const send = useMutation({
    mutationFn: () => sendMoney({ beneficiaryId: who!.id, amount: amountText!, accountId: needsAccount ? bookTo : null, memo: memo.trim(), key }),
    onSuccess: onSent,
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
          setBookTo(null);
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
        <ChoiceChips label="Book it to" items={d.bookTo.map((a) => ({ key: a.id, label: a.name }))} value={bookTo} onChange={setBookTo} help={bookTo === null ? 'The account this payment is for, e.g. the supplier it pays.' : undefined} />
      ) : who ? (
        <T v="xs" muted>To your own bank: booked from the wallet Statement as a transfer to yourself.</T>
      ) : null}
      <Field label="Note" value={memo} onChangeText={setMemo} placeholder="e.g. December spices" maxLength={MEMO_MAX} />
      <ErrorNote error={send.error} />
      <Button title={n && n > 0 ? `Send ${rs(n)} with fingerprint` : 'Send with fingerprint'} icon="fingerprint" full busy={send.isPending} disabled={!ready} onPress={() => send.mutate()} />
      <FootNote>The wallet then texts a code to your phone; nothing leaves the wallet until you type it here.</FootNote>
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
