import { useState, type ReactNode } from 'react';
import { router } from 'expo-router';
import { keepPreviousData, useQuery } from '@tanstack/react-query';
import { getCourierPayments, OVERDUE_DAYS, PAYMENT_LIST_MAX, type CourierPayment, type PaymentFilter } from '@/api/couriers';
import { rs } from '@/lib/format';
import { Button, Card, Chip, Empty, ErrorState, Grid, Loading, Pill, Row, Screen } from '@/ui/components';
import { T } from '@/ui/Text';
import { colors } from '@/ui/theme';
import { paymentAmount, paymentLine, paymentPill, plural, ymdToDmy } from './util';

const FILTERS: { key: PaymentFilter; label: string }[] = [
  { key: 'open', label: 'To confirm' },
  { key: 'received', label: 'Received' },
  { key: 'disputed', label: 'Disputed' },
  { key: 'all', label: 'All' },
];

const EMPTY: Record<PaymentFilter, { title: string; detail?: string }> = {
  open: { title: 'Nothing to confirm', detail: 'Every payment the couriers said they made has been marked as received.' },
  expected: { title: 'Nothing expected' },
  received: { title: 'Nothing received yet' },
  disputed: { title: 'Nothing disputed', detail: 'A payment becomes disputed when the amount that came in is not what the books expect.' },
  all: { title: 'No payments yet' },
};

/**
 * Courier payments (contract §4): GET /owner/courier-payments, the newest 200 of a status by the courier's day, with no
 * paging. "To confirm" is the route's default `open` (expected and disputed).
 */
export function Payments({ header }: { header: (sub: string) => ReactNode }) {
  const [filter, setFilter] = useState<PaymentFilter>('open');
  const q = useQuery({ queryKey: ['courier-payments', filter], queryFn: () => getCourierPayments(filter), placeholderData: keepPreviousData });
  const d = q.data;
  const sum = d?.summary;
  const overdueDays = d?.overdueDays ?? OVERDUE_DAYS;
  const open = sum ? sum.expected + sum.disputed : 0;
  // the expected total adds only the payments where the courier said an amount; say how many gave none (from the list shown)
  const noAmount = filter === 'open' || filter === 'expected' ? (d?.rows ?? []).filter((r) => r.status === 'expected' && r.amount === null).length : 0;

  return (
    <Screen header={header('What the couriers say they paid you')} onRefresh={() => q.refetch()}>
      {sum ? (
        <Grid cols={2}>
          <Card tight kind="amber">
            <T v="xs" color="#6E4300">Expected</T>
            <T v="kpi" numberOfLines={1} adjustsFontSizeToFit>{rs(sum.amount)}</T>
            <T v="xs" color="#6E4300">{sum.expected ? `from ${plural(sum.expected, 'payment')}${noAmount ? `, ${noAmount} with no amount given` : ''}` : 'No payment expected'}</T>
          </Card>
          <Card tight kind={sum.overdue || sum.disputed ? 'rose' : 'plain'}>
            <T v="xs" muted>Late or disputed</T>
            <T v="kpi" tone={sum.overdue || sum.disputed ? 'bad' : undefined}>{String(sum.overdue + sum.disputed)}</T>
            <T v="xs" muted numberOfLines={2}>
              {sum.overdue || sum.disputed
                ? [sum.overdue ? `${sum.overdue} late` : null, sum.disputed ? `${sum.disputed} disputed` : null].filter(Boolean).join(' · ')
                : sum.oldest
                  ? `oldest from ${ymdToDmy(sum.oldest)}`
                  : 'all on time'}
            </T>
          </Card>
        </Grid>
      ) : null}

      <Row gap={8} wrap>
        {FILTERS.map((f) => (
          <Chip
            key={f.key}
            label={f.key === 'open' && open ? `${f.label} ${open}` : f.key === 'disputed' && sum?.disputed ? `${f.label} ${sum.disputed}` : f.label}
            on={filter === f.key}
            onPress={() => setFilter(f.key)}
          />
        ))}
      </Row>

      {q.isPending ? <Loading /> : null}
      {q.isError && !d ? <ErrorState error={q.error} onRetry={() => q.refetch()} /> : null}
      {d && !d.rows.length ? <Empty title={EMPTY[filter].title} detail={EMPTY[filter].detail} /> : null}
      {d?.rows.map((p) => <PaymentCard key={p.id} p={p} overdueDays={overdueDays} />)}
      {d && d.rows.length >= PAYMENT_LIST_MAX ? <T v="xs" muted center>{`The newest ${PAYMENT_LIST_MAX} by the courier's day. Older ones are in the portal.`}</T> : null}

      <Card tight kind="mint">
        <T v="sm" color={colors.onAccentSoft}>
          {`A payment appears here as soon as the courier says it paid. It is late ${plural(overdueDays, 'day')} after the courier's day. When your bank's SMS confirms the money, tap `}
          <T v="sm" b color={colors.onAccentSoft}>Mark as received</T>
          {'.'}
        </T>
      </Card>
    </Screen>
  );
}

function PaymentCard({ p, overdueDays }: { p: CourierPayment; overdueDays: number }) {
  const pill = paymentPill(p);
  const line = paymentLine(p, overdueDays);
  const amount = paymentAmount(p);
  const details = () => router.push({ pathname: '/payment/[id]', params: { id: String(p.id) } });
  const body = (
    <>
      <Row between>
        <Row gap={8} style={{ flexShrink: 1 }}>
          <T v="body" b>{p.courier}</T>
          <T v="xs" muted num numberOfLines={1}>{p.label}</T>
        </Row>
        <Pill tone={pill.tone}>{pill.label}</Pill>
      </Row>
      <Row between style={{ alignItems: 'flex-end' }}>
        {amount ? <T v="kpi">{rs(amount)}</T> : <T v="body" muted>{`${p.courier} gives no amount`}</T>}
        <T v="xs" muted>{plural(p.orders, 'order')}</T>
      </Row>
      <T v="sm" muted tone={p.status === 'disputed' ? 'bad' : undefined}>{line}</T>
    </>
  );
  const label = `${p.courier} ${p.label}, ${amount ? rs(amount) : 'no amount given'}, ${plural(p.orders, 'order')}, ${pill.label}. ${line}`;
  if (p.status !== 'expected') {
    return (
      <Card onPress={details} label={`${label}. Details`} style={p.status === 'disputed' ? { borderColor: colors.badLine } : undefined}>
        {body}
      </Card>
    );
  }
  return (
    <Card style={{ borderColor: p.overdue ? colors.badLine : colors.warnLine }}>
      {body}
      <Row gap={8}>
        <Button kind="secondary" title="Details" flex={1} onPress={details} />
        <Button title="Mark as received" flex={1.5} onPress={() => router.push({ pathname: '/payment/[id]', params: { id: String(p.id), receive: '1' } })} />
      </Row>
    </Card>
  );
}
