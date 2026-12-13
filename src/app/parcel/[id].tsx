import { useState } from 'react';
import { View } from 'react-native';
import { router, useLocalSearchParams } from 'expo-router';
import { useMutation, useQuery, useQueryClient } from '@tanstack/react-query';
import {
  checkTrackingNow,
  getCodAgeing,
  getCourierEvents,
  getOrderBrief,
  getOrderCourierPayment,
  getParcels,
  type CourierEvent,
  type OrderBrief,
  type OrderCourierPayment,
  type Parcel,
  type ParcelStatus,
} from '@/api/couriers';
import { date, rs, toNumber } from '@/lib/format';
import { storeName } from '@/lib/stores';
import { blankPhones, plural, statusInfo, when } from '@/features/couriers/util';
import { AppBar, Button, Card, Empty, ErrorState, Grid, Loading, Pill, Row, Screen, Stack } from '@/ui/components';
import { T } from '@/ui/Text';
import { colors, type Tone } from '@/ui/theme';

/** One parcel (the id is the order id): where it is, what the courier said, and its COD payout. */
export default function ParcelScreen() {
  const { id: raw } = useLocalSearchParams<{ id: string }>();
  const id = Number(raw);
  const qc = useQueryClient();

  const order = useQuery({ queryKey: ['order-brief', id], queryFn: () => getOrderBrief(id), enabled: id > 0 });
  const events = useQuery({ queryKey: ['courier-events', id], queryFn: () => getCourierEvents(id), enabled: id > 0 });
  const payment = useQuery({ queryKey: ['order-courier-payment', id], queryFn: () => getOrderCourierPayment(id), enabled: id > 0 });
  const tracking = order.data?.booking.trackingNo ?? '';
  // the parcel's status line, as the Parcels list works it out (last 30 days' parcels, found by tracking number)
  const row = useQuery({
    queryKey: ['parcels', 'one', id, tracking],
    queryFn: () => getParcels({ days: 30, status: null, courier: null, city: null, store: null, codUnpaid: false, q: tracking }, 0),
    enabled: !!tracking,
    select: (page) => page.rows.find((p) => p.orderId === id) ?? null,
  });
  const notPaid = order.data?.paymentMethod === 'cod' && !order.data.paid;
  const ageing = useQuery({ queryKey: ['cod-ageing', order.data?.storeId ?? null], queryFn: () => getCodAgeing(order.data?.storeId ?? null), enabled: notPaid, staleTime: 3600_000 });

  const ask = useMutation({
    mutationFn: checkTrackingNow,
    onSuccess: () => {
      qc.invalidateQueries({ queryKey: ['courier-events', id] });
      qc.invalidateQueries({ queryKey: ['parcels'] });
    },
  });

  const o = order.data;
  const p = row.data ?? null;
  const courier = p?.courier ?? o?.booking.courierName ?? 'the courier';
  const title = o ? (o.booking.trackingNo ?? o.orderNo ?? `Order ${id}`) : 'Parcel';
  const sub = o ? [courier === 'the courier' ? null : courier, o.orderNo, p?.storeName ?? storeName(o.storeId)].filter(Boolean).join(' · ') : undefined;
  const accountId = p?.courierAccountId ?? o?.booking.courierAccountId ?? null;
  const usualDays = accountId ? (ageing.data?.rows.find((r) => r.courierAccountId === accountId)?.forecast.medianDays ?? null) : null;

  return (
    <Screen
      header={<AppBar title={title} sub={sub} />}
      onRefresh={() => Promise.all([order.refetch(), events.refetch(), payment.refetch(), row.refetch()])}
    >
      {order.isPending ? <Loading /> : null}
      {order.isError ? <ErrorState error={order.error} onRetry={() => order.refetch()} /> : null}
      {o ? (
        <>
          <StatusCard o={o} p={p} latest={events.data?.[0] ?? null} payment={payment.data ?? null} usualDays={usualDays} />

          <Card>
            <T v="eyebrow">Courier updates</T>
            {events.isPending ? <Loading /> : null}
            {events.isError ? <ErrorState error={events.error} onRetry={() => events.refetch()} /> : null}
            {events.data && !events.data.length ? <T v="sm" muted>The courier has not reported anything on this parcel yet.</T> : null}
            {events.data?.length ? <Timeline events={events.data} current={o.booking.trackingNo} /> : null}
            <T v="xs" muted>Phone numbers in courier updates are hidden.</T>
          </Card>

          {ask.isSuccess ? (
            <Card tight kind="mint">
              <T v="sm" color={colors.onAccentSoft}>{ask.data.changed ? 'The couriers sent new updates. They show above.' : 'Asked the couriers. Nothing new on this parcel yet.'}</T>
            </Card>
          ) : null}
          {ask.isError ? (
            <Card tight kind="rose">
              <T v="sm" tone="bad">{(ask.error as Error).message || 'Could not ask the courier. Try again in a minute.'}</T>
            </Card>
          ) : null}

          <Row gap={8}>
            <Button kind="secondary" title={`Ask ${courier} now`} flex={1} busy={ask.isPending} disabled={!o.booking.trackingNo} onPress={() => ask.mutate()} />
            <Button kind="tonal" title="Open the order" flex={1} onPress={() => router.push({ pathname: '/orders/[id]', params: { id: String(id) } })} />
          </Row>
        </>
      ) : null}
      {!(id > 0) ? <Empty title="No such parcel" icon="alert" /> : null}
    </Screen>
  );
}

/** The status when the parcel is not in the last 30 days' list: from the order's own state. */
function statusFromOrder(o: OrderBrief): ParcelStatus {
  if (o.state === 'completed' || o.state === 'refund') return 'delivered';
  if (o.state === 'returned') return 'returned';
  if (o.state === 'lost') return 'lost';
  if (o.state === 'in_transit') return 'in_transit';
  return 'unknown';
}

function headline(s: ParcelStatus, city: string | null, days: number | null): string {
  const inCity = city ? ` in ${city}` : '';
  switch (s) {
    case 'out_for_delivery':
      return `With the rider${inCity}`;
    case 'in_transit':
      return city ? `On the way to ${city}` : 'On the way';
    case 'coming_back':
      return 'Coming back to us';
    case 'no_news':
      return days ? `No news for ${plural(days, 'day')}` : 'No news from the courier';
    case 'delivered':
      return `Delivered${inCity}`;
    case 'returned':
      return 'Returned to us';
    case 'lost':
      return 'Lost by the courier';
    default:
      return 'No final word from the courier';
  }
}

function payout(o: OrderBrief, s: ParcelStatus, pay: OrderCourierPayment | null, usualDays: number | null): { text: string; tone?: Tone } {
  if (o.paymentMethod !== 'cod') return { text: 'Prepaid · nothing to collect' };
  if (o.paid) return { text: 'Received in Growtize', tone: 'ok' };
  if (s === 'returned' || s === 'lost' || s === 'coming_back') return { text: 'Nothing to collect: not delivered' };
  if (s !== 'delivered') return { text: 'Owed once delivered' };
  const v = pay?.payment;
  if (v?.status === 'paid') return { text: `The courier paid it out${v.paidAt ? ` ${date(v.paidAt)}` : ''}`, tone: 'ok' };
  if (v?.status === 'deducted') return { text: 'Kept by the courier as charges', tone: 'warn' };
  return { text: `Not paid yet${usualDays !== null ? ` · usual ${plural(usualDays, 'day')} after delivery` : ''}`, tone: 'warn' };
}

function StatusCard({ o, p, latest, payment, usualDays }: { o: OrderBrief; p: Parcel | null; latest: CourierEvent | null; payment: OrderCourierPayment | null; usualDays: number | null }) {
  const status = p?.status ?? statusFromOrder(o);
  const st = statusInfo(status);
  const lastAt = latest?.at ?? p?.lastEvent?.at ?? null;
  // the clock is read once, when the card first shows (not on every render)
  const [now] = useState(() => Date.now());
  const silent = lastAt ? Math.floor((now - new Date(lastAt).getTime()) / 86_400_000) : null;
  const pay = payout(o, status, payment, usualDays);
  // what the courier collects: the total less anything paid ahead (as Growtize's parcel cod.amount)
  const cod = p ? (p.cod ? rs(p.cod.amount) : 'Prepaid') : o.paymentMethod === 'cod' ? rs(toNumber(o.totals.total) - toNumber(o.paidAhead)) : 'Prepaid';
  return (
    <Card>
      <Pill tone={st.tone}>{st.label}</Pill>
      <T v="h2" style={{ fontSize: 20, lineHeight: 26 }}>{headline(status, p?.city ?? o.customer.city, silent)}</T>
      <T v="sm" muted>{lastAt ? `${when(lastAt)} · the courier's latest update` : 'No update from the courier yet'}</T>
      <Grid cols={3}>
        <MiniTile label="Sent" value={p ? date(p.dispatchedAt) : '–'} />
        <MiniTile label="With courier" value={p ? plural(p.daysWithCourier, 'day') : '–'} />
        <MiniTile label="COD" value={cod} />
      </Grid>
      <Row between gap={12}>
        <T v="sm" muted>COD payout</T>
        <T v="sm" b={!!pay.tone} tone={pay.tone} muted={!pay.tone} style={{ flexShrink: 1, textAlign: 'right' }}>{pay.text}</T>
      </Row>
    </Card>
  );
}

function MiniTile({ label, value }: { label: string; value: string }) {
  return (
    <View style={{ backgroundColor: colors.surface2, borderRadius: 12, paddingVertical: 10, paddingHorizontal: 12, gap: 2 }}>
      <T v="xs" muted>{label}</T>
      <T v="sm" b num numberOfLines={1} adjustsFontSizeToFit>{value}</T>
    </View>
  );
}

function Timeline({ events, current }: { events: CourierEvent[]; current: string | null }) {
  const key = (v: string | null) => (v ?? '').replace(/\s+/g, '').toUpperCase();
  return (
    <Stack gap={0}>
      {events.map((e, i) => {
        const first = i === 0;
        const lastOne = i === events.length - 1;
        const older = current && e.trackingNo && key(e.trackingNo) !== key(current);
        const meta = [when(e.at), e.source === 'legacy' ? 'old system' : null, older ? `earlier booking ${e.trackingNo}` : null].filter(Boolean).join(' · ');
        return (
          <View key={`${e.at}-${i}`} style={{ flexDirection: 'row', gap: 12 }} accessible accessibilityLabel={`${blankPhones(e.status)}, ${meta}`}>
            <View style={{ width: 14, alignItems: 'center' }}>
              <View style={{ width: 12, height: 12, borderRadius: 6, marginTop: 4, backgroundColor: first ? colors.info : colors.viz.unknown }} />
              <View style={{ width: 2, flex: 1, minHeight: 30, backgroundColor: lastOne ? 'transparent' : colors.line }} />
            </View>
            <View style={{ flex: 1, gap: 1, paddingBottom: 14 }}>
              <T v="sm" b={first} color={first ? colors.fg : colors.fg2}>{blankPhones(e.status)}</T>
              <T v="xs" muted>{meta}</T>
            </View>
          </View>
        );
      })}
    </Stack>
  );
}
