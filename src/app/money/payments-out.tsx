import { useState } from 'react';
import { ScrollView, View } from 'react-native';
import { router } from 'expo-router';
import { useInfiniteQuery, useMutation, useQuery, useQueryClient } from '@tanstack/react-query';
import { bookPayout, getBeneficiaries, getPaymentsOut, MEMO_MAX, payForTarget, type PayFor, type Payout, type PayoutState } from '@/api/money';
import { date, rs, time, toNumber } from '@/lib/format';
import { Field } from '@/features/couriers/ui';
import { PayForPicker } from '@/features/money/PayFor';
import { ErrorNote, FootNote, useKey } from '@/features/money/ui';
import { AppBar, Button, Card, Empty, ErrorState, List, ListRow, Loading, Pill, Row, Screen, Sheet, Stack } from '@/ui/components';
import { T } from '@/ui/Text';
import type { Tone } from '@/ui/theme';

const STATE: Record<PayoutState, { text: string; tone: Tone }> = {
  booked: { text: 'Booked', tone: 'ok' },
  to_book: { text: 'Not linked yet', tone: 'warn' },
  not_booked: { text: 'Not booked', tone: 'bad' },
  on_its_way: { text: 'On its way', tone: 'info' },
  failed: { text: 'Failed', tone: 'bad' },
  before_start: { text: 'In the old books', tone: 'muted' },
};
const KIND = { self: 'To your own bank', growtize: 'Sent from Growtize', outside: 'Made in the wallet' } as const;

/** Every payment out of the LogiPay wallet (§8.10), newest first; one made in the wallet itself is booked here. */
export default function PaymentsOutScreen() {
  const q = useInfiniteQuery({
    queryKey: ['money', 'payments-out'],
    queryFn: ({ pageParam }) => getPaymentsOut(pageParam),
    initialPageParam: 1,
    getNextPageParam: (last) => (last.page * last.size < last.total ? last.page + 1 : undefined),
  });
  const [booking, setBooking] = useState<Payout | null>(null);
  const first = q.data?.pages[0];
  const rows = q.data?.pages.flatMap((p) => p.rows) ?? [];
  return (
    <Screen header={<AppBar title="Money out of the wallet" sub="LogiPay wallet payments" />} onRefresh={() => q.refetch()}>
      <Button title="Send money" icon="up" full onPress={() => router.push('/money/send')} />
      {q.isPending ? <Loading /> : null}
      {q.isError ? <ErrorState error={q.error} onRetry={() => q.refetch()} /> : null}
      {first?.toBook ? (
        <Card kind="amber" tight>
          <T v="sm" color="#3D2A05">{`${first.toBook} wallet ${first.toBook === 1 ? 'payment is' : 'payments are'} not linked yet to what ${first.toBook === 1 ? 'it' : 'they'} paid.`}</T>
        </Card>
      ) : null}
      {first && !rows.length ? <Empty title="No payments out yet" detail="Payments out of the wallet show here once the wallet's Statement has them." /> : null}
      {rows.length ? (
        <List>
          {rows.map((r, i) => (
            <PayoutRow key={r.txnId ?? `${r.transferId}-${r.at}`} r={r} first={i === 0} onBook={() => setBooking(r)} />
          ))}
        </List>
      ) : null}
      {q.hasNextPage ? <Button title="Show more" kind="secondary" busy={q.isFetchingNextPage} onPress={() => q.fetchNextPage()} /> : null}
      {first ? <FootNote>Growtize reads the wallet every 3 hours. A payment sent from Growtize books itself when the wallet pays it, once it is linked to what it paid.</FootNote> : null}
      {booking ? <BookSheet r={booking} onClose={() => setBooking(null)} /> : null}
    </Screen>
  );
}

function PayoutRow({ r, first, onBook }: { r: Payout; first: boolean; onBook: () => void }) {
  const s = STATE[r.state];
  const when = `${date(r.at)} ${time(r.at)}`;
  return (
    <View>
      <ListRow
        first={first}
        title={r.to}
        sub={
          <Stack gap={2}>
            <T v="xs" muted>{`${KIND[r.kind]} · ${when}`}</T>
            {r.detail ? <T v="xs" muted>{r.detail}</T> : null}
            {r.state === 'booked' && r.voucherId ? <T v="xs" tone="ok">{`V-${r.voucherId}${r.bookedTo ? ` · ${r.bookedTo}` : ''}`}</T> : null}
            {r.note ? <T v="xs" tone={r.state === 'not_booked' || r.state === 'failed' ? 'bad' : undefined} muted={r.state !== 'not_booked' && r.state !== 'failed'}>{r.note}</T> : null}
          </Stack>
        }
        right={
          <Stack gap={4} style={{ alignItems: 'flex-end' }}>
            <T v="sm" b num>{rs(r.amount)}</T>
            <Pill tone={s.tone}>{s.text}</Pill>
          </Stack>
        }
        label={`${r.to}, ${rs(r.amount)}, ${s.text}, ${when}`}
      />
      {/* Growtize books only a payment made in the wallet itself here; one sent from Growtize is refused (logipay.ts bookPayout) */}
      {r.state === 'to_book' && r.txnId && r.kind === 'outside' ? (
        <Row style={{ paddingHorizontal: 16, paddingBottom: 12, justifyContent: 'flex-end' }}>
          <Button title="Book it" kind="tonal" onPress={onBook} />
        </Row>
      ) : r.state === 'to_book' && r.kind === 'growtize' ? (
        <T v="xs" muted style={{ paddingHorizontal: 16, paddingBottom: 12 }}>Link it to what it paid in the portal (Money › LogiPay wallet).</T>
      ) : null}
    </View>
  );
}

function BookSheet({ r, onClose }: { r: Payout; onClose: () => void }) {
  const qc = useQueryClient();
  const accounts = useQuery({ queryKey: ['money', 'send', 'beneficiaries'], queryFn: getBeneficiaries });
  const [payFor, setPayFor] = useState<PayFor>({ kind: 'account', accountId: null });
  const target = payForTarget(payFor);
  const [memo, setMemo] = useState('');
  const { key } = useKey();
  const book = useMutation({
    mutationFn: () => bookPayout(r.txnId!, { ...target!, memo: memo.trim() || null, key }),
    onSuccess: () => {
      void qc.invalidateQueries({ queryKey: ['money'] });
      void qc.invalidateQueries({ queryKey: ['today'] });
    },
  });
  return (
    <Sheet visible onClose={onClose} label={`Book ${r.to}`}>
      <ScrollView keyboardShouldPersistTaps="handled" style={{ flexShrink: 1 }} contentContainerStyle={{ gap: 14, paddingBottom: 4 }}>
        {book.isSuccess ? (
          <Stack gap={12}>
            <T v="h2" center accessibilityRole="header">{`${rs(r.amount)} booked`}</T>
            <T v="sm" muted center>{`V-${book.data.voucherId} posted on ${date(r.at)}: the wallet paid ${r.to}.`}</T>
            <Button title="Done" full onPress={onClose} />
          </Stack>
        ) : (
          <>
            <Stack gap={4}>
              <T v="h2" accessibilityRole="header" style={{ fontSize: 20, lineHeight: 26 }}>{`Book ${rs(r.amount)} to ${r.to}`}</T>
              <T v="sm" muted>{`${date(r.at)} · ${r.detail}`}</T>
            </Stack>
            {accounts.isPending ? <Loading /> : null}
            {accounts.isError ? <ErrorState error={accounts.error} onRetry={() => accounts.refetch()} /> : null}
            {accounts.data ? <PayForPicker bookTo={accounts.data.bookTo} vendors={accounts.data.vendors} value={payFor} onChange={setPayFor} accountLabel="What it paid for" amount={toNumber(r.amount)} /> : null}
            <Field label="Note" value={memo} onChangeText={setMemo} placeholder="e.g. Bottles for December" maxLength={MEMO_MAX} />
            <ErrorNote error={book.error} />
            <Button title="Book with fingerprint" icon="fingerprint" full busy={book.isPending} disabled={target === null} onPress={() => book.mutate()} />
            <FootNote>{payFor.kind === 'vendor' ? 'Posts a payment voucher on the day the wallet paid it, against the vendor’s bills.' : 'Posts a payment voucher on the day the wallet paid it: that account, from the wallet.'}</FootNote>
          </>
        )}
      </ScrollView>
    </Sheet>
  );
}
