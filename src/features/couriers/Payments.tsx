import { useState, type ReactNode } from 'react';
import { router } from 'expo-router';
import { keepPreviousData, useQuery } from '@tanstack/react-query';
import { getCourierPayments, type CourierPayment, type PaymentFilter } from '@/api/couriers';
import { rs } from '@/lib/format';
import { Button, Card, Chip, Empty, ErrorState, Grid, Loading, Pill, Row, Screen } from '@/ui/components';
import { T } from '@/ui/Text';
import { colors } from '@/ui/theme';
import { paymentLine, paymentPill, plural } from './util';

const monthNow = () => new Intl.DateTimeFormat('en-GB', { month: 'long', timeZone: 'Asia/Karachi' }).format(new Date());
const rsM = (v: string) => {
  const n = Number(v);
  return n >= 1_000_000 ? `Rs ${(n / 1_000_000).toFixed(2)} m` : rs(v);
};

export function Payments({ header }: { header: (sub: string) => ReactNode }) {
  const [filter, setFilter] = useState<PaymentFilter>('expected');
  const q = useQuery({ queryKey: ['courier-payments', filter], queryFn: () => getCourierPayments(filter), placeholderData: keepPreviousData });
  const d = q.data;
  const tot = d?.totals;

  return (
    <Screen header={header("Payments from the couriers' cheque reports")} refreshing={q.isRefetching} onRefresh={() => q.refetch()}>
      {tot ? (
        <Grid cols={2}>
          <Card tight kind="amber">
            <T v="xs" color="#6E4300">Expected</T>
            <T v="kpi" numberOfLines={1} adjustsFontSizeToFit>{rs(tot.expected)}</T>
            <T v="xs" color="#6E4300">{tot.expectedCount ? `${plural(tot.expectedCount, 'payment')} to confirm` : 'Nothing to confirm'}</T>
          </Card>
          <Card tight>
            <T v="xs" muted>{`Received in ${monthNow()}`}</T>
            <T v="kpi" numberOfLines={1} adjustsFontSizeToFit>{rsM(tot.receivedThisMonth)}</T>
            <T v="xs" muted>{plural(tot.receivedCount, 'payment')}</T>
          </Card>
        </Grid>
      ) : null}

      <Row gap={8} wrap>
        <Chip label={tot?.expectedCount ? `Expected ${tot.expectedCount}` : 'Expected'} on={filter === 'expected'} onPress={() => setFilter('expected')} />
        <Chip label="Received" on={filter === 'received'} onPress={() => setFilter('received')} />
        <Chip label="All" on={filter === 'all'} onPress={() => setFilter('all')} />
      </Row>

      {q.isPending ? <Loading /> : null}
      {q.isError && !d ? <ErrorState error={q.error} onRetry={() => q.refetch()} /> : null}
      {d && !d.items.length ? (
        <Empty
          title={filter === 'expected' ? 'Nothing expected' : filter === 'received' ? 'Nothing received yet' : 'No payments yet'}
          detail={filter === 'expected' ? 'Every payment the couriers created has been marked as received.' : undefined}
        />
      ) : null}
      {d?.items.map((p) => <PaymentCard key={p.id} p={p} />)}

      <Card tight kind="mint">
        <T v="sm" color={colors.onAccentSoft}>
          {'A payment appears here as soon as the courier creates the cheque. When your bank’s SMS confirms the money, tap '}
          <T v="sm" b color={colors.onAccentSoft}>Mark as received</T>
          {'.'}
        </T>
      </Card>
    </Screen>
  );
}

function PaymentCard({ p }: { p: CourierPayment }) {
  const pill = paymentPill(p);
  const open = p.status !== 'received';
  const details = () => router.push({ pathname: '/payment/[id]', params: { id: String(p.id) } });
  const body = (
    <>
      <Row between>
        <Row gap={8} style={{ flexShrink: 1 }}>
          <T v="body" b>{p.courier}</T>
          <T v="xs" muted numberOfLines={1}>{'cheque '}<T v="xs" muted num>{p.chequeNo}</T></T>
        </Row>
        <Pill tone={pill.tone}>{pill.label}</Pill>
      </Row>
      <Row between style={{ alignItems: 'flex-end' }}>
        <T v="kpi">{rs(p.amount)}</T>
        <T v="xs" muted>{plural(p.orders, 'order')}</T>
      </Row>
      <T v="sm" muted>{paymentLine(p)}</T>
    </>
  );
  if (!open) {
    return (
      <Card onPress={details} label={`${p.courier} cheque ${p.chequeNo}, ${rs(p.amount)}, ${pill.label}. ${paymentLine(p)}. Details`}>
        {body}
      </Card>
    );
  }
  return (
    <Card style={{ borderColor: colors.warnLine }}>
      {body}
      <Row gap={8}>
        <Button kind="secondary" title="Details" flex={1} onPress={details} />
        <Button title="Mark as received" flex={1.5} onPress={() => router.push({ pathname: '/payment/[id]', params: { id: String(p.id), receive: '1' } })} />
      </Row>
    </Card>
  );
}
