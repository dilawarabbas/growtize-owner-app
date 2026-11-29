import { useState } from 'react';
import { KeyboardAvoidingView, ScrollView, View } from 'react-native';
import { router, useLocalSearchParams } from 'expo-router';
import { useMutation, useQuery, useQueryClient } from '@tanstack/react-query';
import { getBankAccounts, getCourierPayment, markPaymentReceived, type CourierPayment, type CourierPaymentDetail } from '@/api/couriers';
import { ApiError } from '@/api/client';
import { date, dateTime, rs } from '@/lib/format';
import { Field } from '@/features/couriers/ui';
import { actionError, amountInput, daysBetween, decToPaisa, dmyToYmd, paisaToDec, paymentLine, paymentPill, pkDay, pkDayOf, plural, rsPaisa, toPaisa, ymdToDmy } from '@/features/couriers/util';
import { AppBar, Button, Card, Chip, Divider, Empty, ErrorState, KV, ListRow, Loading, Pill, Row, Screen, Sheet, Stack } from '@/ui/components';
import { Icon } from '@/ui/Icon';
import { T } from '@/ui/Text';
import { colors } from '@/ui/theme';

const FIRST_ORDERS = 4;

/** A courier payment (cheque): how the courier worked it out, the check against Growtize, its orders, and marking it received. */
export default function PaymentScreen() {
  const params = useLocalSearchParams<{ id: string; receive?: string }>();
  const id = Number(params.id);
  const q = useQuery({ queryKey: ['courier-payment', id], queryFn: () => getCourierPayment(id), enabled: id > 0 });
  const [sheet, setSheet] = useState(false);
  const [askedOpen, setAskedOpen] = useState(params.receive === '1');
  const [allOrders, setAllOrders] = useState(false);

  // ?receive=1 (the list's "Mark as received") opens the sheet as soon as the payment is loaded (set during render,
  // once: askedOpen starts from the param and is cleared here)
  if (askedOpen && q.data) {
    if (q.data.status !== 'received') setSheet(true);
    setAskedOpen(false);
  }

  const d = q.data;
  const title = d ? `${d.courier} · cheque ${d.chequeNo}` : 'Courier payment';
  const sub = d ? `Created ${dateTime(d.createdAt)} · from ${d.courier}'s cheque report` : undefined;

  return (
    <Screen header={<AppBar title={title} sub={sub} />} refreshing={q.isRefetching} onRefresh={() => q.refetch()}>
      {q.isPending && id > 0 ? <Loading /> : null}
      {q.isError ? <ErrorState error={q.error} onRetry={() => q.refetch()} /> : null}
      {!(id > 0) ? <Empty title="No such payment" icon="alert" /> : null}
      {d ? <Body d={d} allOrders={allOrders} showAll={() => setAllOrders(true)} receive={() => setSheet(true)} /> : null}
      {d ? <ReceiveSheet p={d} visible={sheet} onClose={() => setSheet(false)} /> : null}
    </Screen>
  );
}

function Body({ d, allOrders, showAll, receive }: { d: CourierPaymentDetail; allOrders: boolean; showAll: () => void; receive: () => void }) {
  const pill = paymentPill(d);
  const open = d.status !== 'received';
  const usual = Math.max(0, daysBetween(pkDayOf(d.createdAt), d.dueOn));
  const w = d.workedOut;
  const c = d.comparison;
  const diffs = c.paidMore.count + c.deductedMore.count;
  const lines = allOrders ? d.orderLines : d.orderLines.slice(0, FIRST_ORDERS);
  return (
    <>
      {open ? (
        <Card kind={pill.tone === 'bad' ? 'rose' : 'amber'}>
          <Row between>
            <Pill tone={pill.tone}>{pill.label}</Pill>
            <T v="xs" color="#6E4300">{`${d.courier} usually pays in ${plural(usual, 'day')}`}</T>
          </Row>
          <T v="kpiL">{rs(d.amount)}</T>
          <T v="sm" color="#3D2A05">{'Due in your bank by '}<T v="sm" b color="#3D2A05">{ymdToDmy(d.dueOn)}</T></T>
        </Card>
      ) : (
        <Card kind="mint">
          <Pill tone="ok">Received</Pill>
          <T v="kpiL">{rs(d.received?.amount ?? d.amount)}</T>
          <T v="sm" color={colors.fg2}>{paymentLine(d)}</T>
          {d.received?.smsRef ? <T v="xs" muted>{`SMS reference ${d.received.smsRef}`}</T> : null}
        </Card>
      )}

      <Card>
        <T v="eyebrow">{`How ${d.courier} worked it out`}</T>
        <KV k={`COD collected · ${plural(d.orders, 'order')}`} v={rs(w.collected)} />
        <KV k="Courier charges" v={`−${rs(w.charges)}`} />
        <KV k="Tax deducted" v={`−${rs(w.tax)}`} />
        <Divider />
        <KV k="Paid to you" v={rs(w.paid)} bold />
      </Card>

      <Card>
        <T v="eyebrow">Against Growtize</T>
        <KV k="Match the order amounts" v={plural(c.matching, 'order')} vTone="ok" />
        {c.paidMore.count ? <KV k="Paid more than the order" v={`${c.paidMore.count} · +${rs(c.paidMore.amount)}`} vTone="warn" /> : null}
        {c.deductedMore.count ? <KV k="Deducted more than usual" v={`${c.deductedMore.count} · −${rs(c.deductedMore.amount)}`} vTone="warn" /> : null}
        {diffs ? (
          <T v="xs" muted>{`The ${diffs === 1 ? 'difference goes' : `${diffs} differences go`} to Money › Courier exceptions in the portal.`}</T>
        ) : (
          <T v="xs" muted>Every order matches what Growtize expected.</T>
        )}
      </Card>

      <Card>
        <Row between>
          <T v="eyebrow">Orders in this payment</T>
          <T v="xs" muted>{String(d.orders)}</T>
        </Row>
        <View style={{ marginHorizontal: -16 }}>
          {lines.map((o, i) => {
            const diff = o.difference !== null ? decToPaisa(o.difference) : 0;
            const amount = `${rs(o.amount)}${diff ? ` · ${diff > 0 ? '+' : '−'}${rsPaisa(Math.abs(diff)).replace('Rs ', '')}` : ''}`;
            return (
              <ListRow
                key={o.orderId}
                first={i === 0}
                label={`Order ${o.orderNo}, delivered ${date(o.deliveredAt)}, ${amount}. Open the order`}
                onPress={() => router.push({ pathname: '/orders/[id]', params: { id: String(o.orderId) } })}
                title={<T v="sm" b num>{o.orderNo}</T>}
                right={
                  <Row gap={10}>
                    <T v="xs" muted>{o.deliveredAt ? `delivered ${date(o.deliveredAt).slice(0, 5)}` : ''}</T>
                    <T v="sm" b num tone={diff ? 'warn' : undefined}>{amount}</T>
                  </Row>
                }
              />
            );
          })}
        </View>
        {!allOrders && d.orderLines.length > FIRST_ORDERS ? <Button kind="text" title={`Show all ${d.orderLines.length}`} onPress={showAll} /> : null}
      </Card>

      {open ? (
        <Stack gap={8}>
          <Button title="Mark as received" full onPress={receive} />
          <T v="xs" muted center>Do this once your bank’s SMS confirms the transfer.</T>
        </Stack>
      ) : null}
    </>
  );
}

/* ---------------------------------------------------------------- the sheet */

function ReceiveSheet({ p, visible, onClose }: { p: CourierPaymentDetail; visible: boolean; onClose: () => void }) {
  const qc = useQueryClient();
  const banks = useQuery({ queryKey: ['bank-accounts'], queryFn: getBankAccounts, staleTime: 3600_000, enabled: visible });
  const [amount, setAmount] = useState(() => amountInput(p.amount));
  const [bank, setBank] = useState<number | null>(null);
  const [day, setDay] = useState(() => ymdToDmy(pkDay(0)));
  const [ref, setRef] = useState('');
  const [done, setDone] = useState<CourierPayment | null>(null);

  // the first bank account is picked once the list loads (set during render; a picked account is never cleared)
  if (bank === null && banks.data?.[0]) setBank(banks.data[0].id);

  const paisa = toPaisa(amount);
  const expected = decToPaisa(p.amount);
  const diff = paisa === null ? null : paisa - expected;
  const ymd = dmyToYmd(day);

  const mark = useMutation({
    mutationFn: () =>
      markPaymentReceived(p.id, {
        amount: paisaToDec(paisa!),
        bankAccountId: bank!,
        receivedOn: ymd!,
        ...(ref.trim() ? { smsRef: ref.trim() } : {}),
        version: p.version,
      }),
    onSuccess: (r) => {
      setDone(r);
      qc.invalidateQueries({ queryKey: ['courier-payments'] });
      qc.invalidateQueries({ queryKey: ['courier-payment', p.id] });
      qc.invalidateQueries({ queryKey: ['today'] });
    },
  });

  const future = ymd !== null && ymd > pkDay(0);
  const dayError = !day.trim() ? 'Enter the day the money arrived.' : ymd === null ? 'Write it as dd-mm-yyyy, e.g. 29-11-2026.' : future ? 'That day has not come yet.' : undefined;
  const amountHelp = paisa === null || paisa === 0 ? 'Enter the amount exactly as the SMS shows it.' : diff === 0 ? 'Matches the cheque exactly.' : `Differs from the cheque by ${rsPaisa(Math.abs(diff!))}. It will go to Courier exceptions.`;
  const ready = paisa !== null && paisa > 0 && bank !== null && !dayError && !mark.isPending;

  const close = () => {
    onClose();
    if (done) router.navigate({ pathname: '/(tabs)/couriers', params: { tab: 'payments' } });
  };

  const err = mark.error;
  const errText = err instanceof ApiError && err.status === 409 ? 'This payment changed meanwhile. Close this, pull down to refresh, and try again.' : err ? actionError(err) : null;

  return (
    <Sheet visible={visible} onClose={close} label="Mark payment received">
      <KeyboardAvoidingView behavior="padding">
        <ScrollView keyboardShouldPersistTaps="handled" style={{ maxHeight: 560 }} contentContainerStyle={{ gap: 14, paddingBottom: 4 }}>
          {done ? (
            <Stack gap={14}>
              <View style={{ alignItems: 'center', gap: 10, paddingVertical: 8 }}>
                <View style={{ width: 72, height: 72, borderRadius: 36, backgroundColor: colors.okSoft, alignItems: 'center', justifyContent: 'center' }}>
                  <Icon name="check" size={36} color={colors.ok} strokeWidth={2.4} />
                </View>
                <T v="h2" center accessibilityRole="header" style={{ fontSize: 20, lineHeight: 26 }}>{`${rs(done.received?.amount ?? paisaToDec(paisa ?? expected))} received`}</T>
                <T v="sm" muted center>{`Booked in Money › Courier remittances. COD on the ${plural(p.orders, 'order')} is now paid.`}</T>
                {diff ? <T v="sm" tone="warn" b center>{`The difference of ${rsPaisa(Math.abs(diff))} went to Courier exceptions.`}</T> : null}
              </View>
              <Button title="Back to payments" full onPress={close} />
            </Stack>
          ) : (
            <>
              <Stack gap={4}>
                <T v="h2" accessibilityRole="header" style={{ fontSize: 20, lineHeight: 26 }}>Mark payment received</T>
                <T v="sm" muted>{`Copy the amount from your bank's SMS. Expected ${rs(p.amount)}.`}</T>
              </Stack>
              <Field
                label="Amount in the bank SMS (Rs)"
                value={amount}
                onChangeText={setAmount}
                keyboardType="decimal-pad"
                inputMode="decimal"
                selectTextOnFocus
                help={amountHelp}
                helpTone={paisa === null || paisa === 0 ? 'bad' : diff === 0 ? 'ok' : 'warn'}
                accessibilityHint={amountHelp}
              />
              <Stack gap={6}>
                <T v="sm" b color={colors.fg2}>Into</T>
                {banks.isPending ? <Loading label="Loading bank accounts" /> : null}
                {banks.isError ? <ErrorState error={banks.error} onRetry={() => banks.refetch()} /> : null}
                <View style={{ flexDirection: 'row', flexWrap: 'wrap', gap: 8, paddingVertical: 8 }} accessibilityRole="radiogroup" accessibilityLabel="Into">
                  {banks.data?.map((b) => (
                    <Chip key={b.id} label={b.name} on={bank === b.id} onPress={() => setBank(b.id)} />
                  ))}
                </View>
              </Stack>
              <Row gap={10} top>
                <Field style={{ flex: 1 }} label="Received on" value={day} onChangeText={setDay} placeholder="dd-mm-yyyy" keyboardType="numbers-and-punctuation" maxLength={10} help={dayError} helpTone={dayError ? 'bad' : undefined} />
                <Field style={{ flex: 1.2 }} label="SMS reference (optional)" value={ref} onChangeText={setRef} placeholder="e.g. FT26334…" autoCapitalize="characters" autoCorrect={false} maxLength={60} />
              </Row>
              {errText ? (
                <Card tight kind="rose">
                  <T v="sm" tone="bad">{errText}</T>
                </Card>
              ) : null}
              <Button title="Confirm with fingerprint" icon="fingerprint" full busy={mark.isPending} disabled={!ready} onPress={() => mark.mutate()} />
            </>
          )}
        </ScrollView>
      </KeyboardAvoidingView>
    </Sheet>
  );
}
