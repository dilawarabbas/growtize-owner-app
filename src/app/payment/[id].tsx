import { useState } from 'react';
import { ScrollView, View } from 'react-native';
import { router, useLocalSearchParams } from 'expo-router';
import * as Crypto from 'expo-crypto';
import { useMutation, useQuery, useQueryClient, type QueryClient } from '@tanstack/react-query';
import { getCourierPayment, markPaymentReceived, OVERDUE_DAYS, type CourierPaymentDetail, type CourierPaymentList, type MarkReceivedResult } from '@/api/couriers';
import { ApiError } from '@/api/client';
import { rs } from '@/lib/format';
import { Field } from '@/features/couriers/ui';
import { actionError, amountInput, daysBetween, decToPaisa, dmyToYmd, lateAfter, paisaToDec, paymentAmount, paymentLine, paymentPill, payoutParcels, pkDay, plural, rsPaisa, toPaisa, ymdToDmy } from '@/features/couriers/util';
import { AppBar, Button, Card, Chip, Divider, Empty, ErrorState, KV, ListRow, Loading, Pill, Row, Screen, Sheet, Stack } from '@/ui/components';
import { Icon } from '@/ui/Icon';
import { T } from '@/ui/Text';
import { colors } from '@/ui/theme';

const FIRST_ORDERS = 4;
/** the service keeps a note of up to 200 characters and a bank reference of up to 80 */
const NOTE_MAX = 200;
const REF_MAX = 80;

/** The list's overdueDays when it is loaded (the detail does not carry it), else the contract's 5. */
function overdueDaysOf(qc: QueryClient): number {
  for (const [, d] of qc.getQueriesData<CourierPaymentList>({ queryKey: ['courier-payments'] })) if (d?.overdueDays) return d.overdueDays;
  return OVERDUE_DAYS;
}

/**
 * A courier payment (contract §4: GET /owner/courier-payments/:id): what the courier says, against what the books
 * expect, its orders, and marking it received.
 */
export default function PaymentScreen() {
  const params = useLocalSearchParams<{ id: string; receive?: string }>();
  const id = Number(params.id);
  const qc = useQueryClient();
  const q = useQuery({ queryKey: ['courier-payment', id], queryFn: () => getCourierPayment(id), enabled: id > 0 });
  const [sheet, setSheet] = useState(false);
  const [askedOpen, setAskedOpen] = useState(params.receive === '1');
  const [allOrders, setAllOrders] = useState(false);

  // ?receive=1 (the list's "Mark as received") opens the sheet as soon as the payment is loaded (set during render,
  // once: askedOpen starts from the param and is cleared here)
  if (askedOpen && q.data) {
    if (q.data.status === 'expected') setSheet(true);
    setAskedOpen(false);
  }

  const d = q.data;
  const title = d ? `${d.courier} · ${d.label}` : 'Courier payment';
  const sub = d ? [d.issuedOn ? `Paid by ${d.courier} ${ymdToDmy(d.issuedOn)}` : null, plural(d.parcels, 'parcel')].filter(Boolean).join(' · ') : undefined;

  return (
    <Screen header={<AppBar title={title} sub={sub} />} onRefresh={() => q.refetch()}>
      {q.isPending && id > 0 ? <Loading /> : null}
      {q.isError ? <ErrorState error={q.error} onRetry={() => q.refetch()} /> : null}
      {!(id > 0) ? <Empty title="No such payment" icon="alert" /> : null}
      {d ? <Body d={d} overdueDays={overdueDaysOf(qc)} allOrders={allOrders} showAll={() => setAllOrders(true)} receive={() => setSheet(true)} /> : null}
      {d ? <ReceiveSheet p={d} visible={sheet} onClose={() => setSheet(false)} /> : null}
    </Screen>
  );
}

function Body({ d, overdueDays, allOrders, showAll, receive }: { d: CourierPaymentDetail; overdueDays: number; allOrders: boolean; showAll: () => void; receive: () => void }) {
  return (
    <>
      <Hero d={d} overdueDays={overdueDays} />
      <WorkedOut d={d} />
      <AgainstBooks d={d} />
      <Orders d={d} all={allOrders} showAll={showAll} />
      {d.status === 'expected' ? (
        <Stack gap={8}>
          <Button title="Mark as received" full onPress={receive} />
          <T v="xs" muted center>Do this once your bank’s SMS confirms the transfer.</T>
        </Stack>
      ) : null}
    </>
  );
}

function Hero({ d, overdueDays }: { d: CourierPaymentDetail; overdueDays: number }) {
  const pill = paymentPill(d);
  const r = d.received;
  if (d.status === 'received') {
    return (
      <Card kind="mint">
        <Pill tone="ok">Received</Pill>
        <T v="kpiL">{rs(paymentAmount(d))}</T>
        <T v="sm" color={colors.fg2}>{paymentLine(d, overdueDays)}</T>
        {r?.note ? <T v="xs" muted>{`Note: ${r.note}`}</T> : null}
      </Card>
    );
  }
  if (d.status === 'disputed') {
    const diff = r?.amount && d.expected ? decToPaisa(r.amount) - decToPaisa(d.expected) : 0;
    return (
      <Card kind="rose">
        <Pill tone="bad">Disputed</Pill>
        <T v="kpiL">{r?.amount ? rs(r.amount) : '–'}</T>
        <T v="sm" color={colors.fg2}>
          {`Came in${r?.on ? ` ${ymdToDmy(r.on)}` : ''}${r?.bank ? ` into ${r.bank}` : ''}`}
          {d.expected ? `; the books expect ${rs(d.expected)}${diff ? ` (${rsPaisa(Math.abs(diff))} ${diff < 0 ? 'less' : 'more'})` : ''}.` : '.'}
        </T>
        {r?.note ? <T v="sm" color={colors.fg2}>{`Note: ${r.note}`}</T> : null}
        <T v="sm" b tone="bad">{`Nothing was posted. It waits for a decision in the portal: post ${d.courier}'s statement for the true amounts, then mark it received again.`}</T>
      </Card>
    );
  }
  const late = lateAfter(d, overdueDays);
  const amount = d.amount ?? d.expected;
  return (
    <Card kind={d.overdue ? 'rose' : 'amber'}>
      <Row between>
        <Pill tone={pill.tone}>{pill.label}</Pill>
        <T v="xs" color={d.overdue ? colors.bad : '#6E4300'}>{plural(d.orders.length, 'order')}</T>
      </Row>
      {amount ? <T v="kpiL">{rs(amount)}</T> : <T v="h2">{`${d.courier} gives no amount`}</T>}
      {d.overdue && d.issuedOn ? (
        <T v="sm" color="#3D2A05">{`Not marked received ${plural(daysBetween(d.issuedOn, pkDay(0)), 'day')} after ${d.courier} paid it (${ymdToDmy(d.issuedOn)}).`}</T>
      ) : late ? (
        <T v="sm" color="#3D2A05">{'Expected in your bank by '}<T v="sm" b color="#3D2A05">{ymdToDmy(late)}</T></T>
      ) : null}
    </Card>
  );
}

/** What the courier says: COD collected, what it kept (charges, GST) and what it paid; nothing when it does not say. */
function WorkedOut({ d }: { d: CourierPaymentDetail }) {
  if (d.collected === null && d.charges === null && d.gst === null && d.amount === null) {
    return (
      <Card>
        <T v="eyebrow">{`How ${d.courier} worked it out`}</T>
        <T v="sm" muted>{`${d.courier} does not say what it collected, kept or paid. What comes into the bank is taken as it is.`}</T>
      </Card>
    );
  }
  return (
    <Card>
      <T v="eyebrow">{`How ${d.courier} worked it out`}</T>
      {d.collected !== null ? <KV k={`COD collected · ${plural(d.parcels, 'parcel')}`} v={rs(d.collected)} /> : null}
      {d.charges !== null ? <KV k="Courier charges" v={`−${rs(d.charges)}`} /> : null}
      {d.gst !== null ? <KV k="GST" v={`−${rs(d.gst)}`} /> : null}
      <Divider />
      <KV k="Paid to you" v={d.amount === null ? 'Not given' : rs(d.amount)} bold />
    </Card>
  );
}

/**
 * The payment against the books (`expected`), and the parcels' differences added up (`courierPaid − total`, per parcel:
 * orders sharing a tracking number are one parcel). `total` is what the courier collects (the order less any part paid ahead).
 */
function AgainstBooks({ d }: { d: CourierPaymentDetail }) {
  let matching = 0;
  let noAmount = 0;
  const more = { n: 0, p: 0 };
  const less = { n: 0, p: 0 };
  for (const g of payoutParcels(d.orders)) {
    if (g.diff === null) {
      noAmount++;
      continue;
    }
    const diff = g.diff;
    if (diff > 0) {
      more.n++;
      more.p += diff;
    } else if (diff < 0) {
      less.n++;
      less.p -= diff;
    } else matching++;
  }
  const blocked = d.orders.filter((o) => o.blocked).length;
  const gap = d.expected !== null && d.amount !== null ? decToPaisa(d.amount) - decToPaisa(d.expected) : 0;
  return (
    <Card>
      <T v="eyebrow">Against the books</T>
      <KV k="The books expect" v={d.expected === null ? 'Not known' : rs(d.expected)} bold />
      {gap ? <KV k={`${d.courier} says it paid`} v={`${rs(d.amount)} (${gap > 0 ? '+' : '−'}${rsPaisa(Math.abs(gap)).replace('Rs ', '')})`} vTone="warn" /> : null}
      {d.inBooks ? <KV k={`Already in the books${d.postedInto ? ` (${d.postedInto.name})` : ''}`} v={plural(d.inBooks, 'order')} /> : null}
      {matching ? <KV k="Paid what it collected" v={plural(matching, 'parcel')} vTone="ok" /> : null}
      {less.n ? <KV k="Paid less than it collected (charges, GST)" v={`${plural(less.n, 'parcel')} · −${rsPaisa(less.p)}`} /> : null}
      {more.n ? <KV k="Paid more than it collected" v={`${plural(more.n, 'parcel')} · +${rsPaisa(more.p)}`} vTone="warn" /> : null}
      {noAmount ? <KV k="No amount per parcel" v={plural(noAmount, 'parcel')} /> : null}
      {blocked ? <KV k="Cannot be posted from here" v={plural(blocked, 'order')} vTone="warn" /> : null}
      {d.expected === null ? (
        <T v="xs" muted>{`${d.courier} does not say what it paid, so the amount that comes in is posted as it is.`}</T>
      ) : (
        <T v="xs" muted>A different amount marks the payment Disputed and posts nothing, to be settled in the portal.</T>
      )}
    </Card>
  );
}

function Orders({ d, all, showAll }: { d: CourierPaymentDetail; all: boolean; showAll: () => void }) {
  const lines = all ? d.orders : d.orders.slice(0, FIRST_ORDERS);
  // a parcel's difference shows once, on its first order (Growtize repeats the parcel's amount on each of its orders)
  const diffOn = new Map(payoutParcels(d.orders).map((g) => [g.orderIds[0]!, g]));
  return (
    <Card>
      <Row between>
        <T v="eyebrow">Orders in this payment</T>
        <T v="xs" muted>{String(d.orders.length)}</T>
      </Row>
      <View style={{ marginHorizontal: -16 }}>
        {lines.map((o, i) => {
          const g = diffOn.get(o.orderId);
          const diff = g?.diff ?? 0;
          const shared = g && g.orderIds.length > 1 ? ` (parcel of ${g.orderIds.length})` : '';
          const amount = `${rs(o.total)}${diff ? ` · ${diff > 0 ? '+' : '−'}${rsPaisa(Math.abs(diff)).replace('Rs ', '')}${shared}` : ''}`;
          const no = o.orderNo ?? `#${o.orderId}`;
          const sub = [o.tracking, o.inBooks ? 'in the books' : null].filter(Boolean).join(' · ');
          return (
            <ListRow
              key={o.orderId}
              first={i === 0}
              label={`Order ${no}, ${amount}${o.inBooks ? ', already in the books' : ''}${o.blocked ? `. ${o.blocked}` : ''}. Open the order`}
              onPress={() => router.push({ pathname: '/orders/[id]', params: { id: String(o.orderId) } })}
              title={<T v="sm" b num>{no}</T>}
              sub={
                <>
                  {sub ? <T v="xs" muted num numberOfLines={1}>{sub}</T> : null}
                  {o.blocked ? <T v="xs" tone="warn" b>{o.blocked}</T> : null}
                </>
              }
              right={<T v="sm" b num tone={diff > 0 ? 'warn' : undefined}>{amount}</T>}
            />
          );
        })}
      </View>
      {!all && d.orders.length > FIRST_ORDERS ? <Button kind="text" title={`Show all ${d.orders.length}`} onPress={showAll} /> : null}
    </Card>
  );
}

/* ---------------------------------------------------------------- the sheet */

function ReceiveSheet({ p, visible, onClose }: { p: CourierPaymentDetail; visible: boolean; onClose: () => void }) {
  const qc = useQueryClient();
  const start = p.expected ?? p.amount;
  const [amount, setAmount] = useState(() => (start ? amountInput(start) : ''));
  // when some orders are already in the books, the money must go into the account they went into
  const [bank, setBank] = useState<number | null>(() => p.postedInto?.id ?? p.banks[0]?.id ?? null);
  const [day, setDay] = useState(() => ymdToDmy(pkDay(0)));
  const [ref, setRef] = useState('');
  const [note, setNote] = useState('');
  const [done, setDone] = useState<MarkReceivedResult | null>(null);

  const paisa = toPaisa(amount);
  const expected = p.expected === null ? null : decToPaisa(p.expected);
  const diff = paisa === null || expected === null ? null : paisa - expected;
  const differs = !!diff;
  const noteOk = note.trim().length >= 3;
  const ymd = dmyToYmd(day);
  const line = p.bankLines[0] ?? null;

  const mark = useMutation({
    mutationFn: () =>
      markPaymentReceived(p.id, {
        amount: paisaToDec(paisa!),
        bankAccountId: bank!,
        receivedOn: ymd!,
        ...(ref.trim() ? { bankRef: ref.trim() } : {}),
        ...(differs ? { note: note.trim() } : {}),
        version: p.version,
        // one per tap: the client's retry after the fingerprint sends the same body, so it gets the first answer
        key: Crypto.randomUUID(),
      }),
    onSuccess: (r) => {
      setDone(r);
      const { result: _result, ...payment } = r;
      qc.setQueryData(['courier-payment', p.id], payment);
      qc.invalidateQueries({ queryKey: ['courier-payments'] });
      qc.invalidateQueries({ queryKey: ['today'] });
    },
  });

  const future = ymd !== null && ymd > pkDay(0);
  const dayError = !day.trim() ? 'Enter the day the money arrived.' : ymd === null ? 'Write it as dd-mm-yyyy, e.g. 29-11-2026.' : future ? 'That day has not come yet.' : undefined;
  const amountHelp =
    paisa === null || paisa === 0
      ? 'Enter the amount exactly as the SMS shows it.'
      : expected === null
        ? `${p.courier} gives no amount: what you enter is posted as it is.`
        : diff === 0
          ? 'Matches what the books expect.'
          : `${rsPaisa(Math.abs(diff!))} ${diff! < 0 ? 'less' : 'more'} than the books expect. It will be marked Disputed and nothing posted.`;
  const ready = paisa !== null && paisa > 0 && bank !== null && !dayError && (!differs || noteOk) && !mark.isPending;

  const useLine = () => {
    if (!line) return;
    setAmount(amountInput(line.amount));
    if (!p.postedInto || p.postedInto.id === line.accountId) setBank(line.accountId);
    setDay(ymdToDmy(line.date));
    if (line.reference) setRef(line.reference.slice(0, REF_MAX));
  };

  const close = () => {
    onClose();
    if (done) router.navigate({ pathname: '/(tabs)/couriers', params: { tab: 'payments' } });
  };

  const err = mark.error;
  const errText = err instanceof ApiError && err.code === 'VERSION_CONFLICT' ? 'This payment changed meanwhile. Close this, pull down to refresh, and try again.' : err ? actionError(err) : null;

  return (
    <Sheet visible={visible} onClose={close} label="Mark payment received">
      {/* the sheet lifts itself above the keyboard and caps its height; the form scrolls inside it */}
        <ScrollView keyboardShouldPersistTaps="handled" style={{ maxHeight: 600, flexShrink: 1 }} contentContainerStyle={{ gap: 14, paddingBottom: 4 }}>
          {done ? (
            <Done p={p} r={done} onClose={close} />
          ) : (
            <>
              <Stack gap={4}>
                <T v="h2" accessibilityRole="header" style={{ fontSize: 20, lineHeight: 26 }}>Mark payment received</T>
                <T v="sm" muted>{`Copy the amount from your bank's SMS.${p.expected ? ` The books expect ${rs(p.expected)}.` : ''}`}</T>
              </Stack>
              {line ? (
                <Card tight kind="mint">
                  <T v="sm" color={colors.onAccentSoft}>
                    {'A bank statement line of this amount: '}
                    <T v="sm" b color={colors.onAccentSoft}>{`${line.account} · ${ymdToDmy(line.date)} · ${rs(line.amount)}`}</T>
                    {line.reference ? ` · ref ${line.reference}` : ''}
                  </T>
                  <Button kind="text" title="Use it" onPress={useLine} />
                </Card>
              ) : null}
              <Field
                label="Amount in the bank SMS (Rs)"
                value={amount}
                onChangeText={setAmount}
                keyboardType="decimal-pad"
                inputMode="decimal"
                selectTextOnFocus
                help={amountHelp}
                helpTone={paisa === null || paisa === 0 ? 'bad' : expected === null ? undefined : diff === 0 ? 'ok' : 'warn'}
                accessibilityHint={amountHelp}
              />
              {differs ? (
                <Field
                  label="Why is it different? (needed)"
                  value={note}
                  onChangeText={setNote}
                  placeholder="e.g. Sonic deducted a damaged parcel"
                  maxLength={NOTE_MAX}
                  multiline
                  help={noteOk ? 'Kept with the payment for the decision in the portal.' : 'Write at least 3 characters.'}
                  helpTone={noteOk ? undefined : 'bad'}
                />
              ) : null}
              <Stack gap={6}>
                <T v="sm" b color={colors.fg2}>Into</T>
                {!p.banks.length ? <T v="sm" tone="bad">No account is set up for courier money (Settings › Accounting set-up in the portal).</T> : null}
                <View style={{ flexDirection: 'row', flexWrap: 'wrap', gap: 8, paddingVertical: 8 }} accessibilityRole="radiogroup" accessibilityLabel="Into">
                  {p.banks
                    .filter((b) => !p.postedInto || b.id === p.postedInto.id)
                    .map((b) => (
                      <Chip key={b.id} label={b.name} on={bank === b.id} onPress={() => setBank(b.id)} />
                    ))}
                </View>
                {p.postedInto ? <T v="xs" muted>{`Some of its orders are already in the books in ${p.postedInto.name}, so the money goes there too.`}</T> : null}
              </Stack>
              <Row gap={10} top>
                <Field style={{ flex: 1 }} label="Received on" value={day} onChangeText={setDay} placeholder="dd-mm-yyyy" keyboardType="numbers-and-punctuation" maxLength={10} help={dayError} helpTone={dayError ? 'bad' : undefined} />
                <Field style={{ flex: 1.2 }} label="SMS reference (optional)" value={ref} onChangeText={setRef} placeholder="e.g. FT26334…" autoCapitalize="characters" autoCorrect={false} maxLength={REF_MAX} />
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
    </Sheet>
  );
}

/** What Mark received did: posted (received) or Disputed (nothing posted). */
function Done({ p, r, onClose }: { p: CourierPaymentDetail; r: MarkReceivedResult; onClose: () => void }) {
  const disputed = r.result.status === 'disputed';
  const got = r.received?.amount ?? null;
  return (
    <Stack gap={14}>
      <View style={{ alignItems: 'center', gap: 10, paddingVertical: 8 }}>
        <View style={{ width: 72, height: 72, borderRadius: 36, backgroundColor: disputed ? colors.warnSoft : colors.okSoft, alignItems: 'center', justifyContent: 'center' }}>
          <Icon name={disputed ? 'alert' : 'check'} size={36} color={disputed ? colors.warn : colors.ok} strokeWidth={2.4} />
        </View>
        {disputed ? (
          <>
            <T v="h2" center accessibilityRole="header" style={{ fontSize: 20, lineHeight: 26 }}>Disputed: nothing posted</T>
            <T v="sm" muted center>{`${got ? rs(got) : 'The amount'} came in${p.expected ? `; the books expect ${rs(p.expected)}` : ''}. It waits for a decision in the portal: post ${p.courier}'s statement there, then mark it received again.`}</T>
          </>
        ) : (
          <>
            <T v="h2" center accessibilityRole="header" style={{ fontSize: 20, lineHeight: 26 }}>{`${got ? rs(got) : 'Payment'} received`}</T>
            <T v="sm" muted center>
              {r.result.posted ? `Booked in Money › Courier remittances: COD on ${plural(r.result.posted, 'order')} is now paid.` : 'Nothing new to book.'}
              {r.result.confirmed ? ` ${plural(r.result.confirmed, 'order')} already in the books confirmed.` : ''}
            </T>
          </>
        )}
      </View>
      <Button title="Back to payments" full onPress={onClose} />
    </Stack>
  );
}
