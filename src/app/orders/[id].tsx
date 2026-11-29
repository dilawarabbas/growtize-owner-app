import { useState } from 'react';
import { Linking, Pressable, View } from 'react-native';
import { router, useLocalSearchParams } from 'expo-router';
import { useQuery } from '@tanstack/react-query';
import { getCourierEvents, getOrder, paymentLabel, stateLabel, stateTone, type OrderPage, type OrderState } from '@/api/orders';
import { date, dateTime, rs, toNumber } from '@/lib/format';
import { storeName } from '@/lib/stores';
import { AppBar, Card, Divider, ErrorState, KV, Loading, Pill, Row, Screen, Stack } from '@/ui/components';
import { Icon, type IconName } from '@/ui/Icon';
import { T } from '@/ui/Text';
import { colors, radius, TOUCH } from '@/ui/theme';

/** 28-11 14:10 */
const shortWhen = (iso: string) => {
  const s = dateTime(iso);
  return s === '–' ? s : `${s.slice(0, 5)} ${s.slice(11)}`;
};

const VERIFIED: OrderState[] = ['procurement', 'production', 'to_pack'];
const PACKED: OrderState[] = ['to_book', 'manual_booking'];

/** Placed → Verified → Packed → Shipped → how it ended; how far it got and whether it ended badly. */
function progress(o: OrderPage): { labels: string[]; reached: number; bad: boolean } {
  const s = o.state === 'on_hold' && o.heldFrom ? o.heldFrom : o.state;
  if (s === 'cancelled' || s === 'fake' || s === 'blacklisted') return { labels: ['Placed', stateLabel(s)], reached: 1, bad: true };
  const flow = ['Placed', 'Verified', 'Packed', 'Shipped'];
  if (s === 'completed' || s === 'completed_legacy') return { labels: [...flow, 'Delivered'], reached: 4, bad: false };
  if (s === 'closed_legacy') return { labels: [...flow, 'Closed'], reached: 4, bad: false };
  if (s === 'returned' || s === 'refund') return { labels: [...flow, 'Returned'], reached: 4, bad: true };
  if (s === 'lost') return { labels: [...flow, 'Lost'], reached: 4, bad: true };
  const reached = s === 'in_transit' ? 3 : PACKED.includes(s) ? 2 : VERIFIED.includes(s) ? 1 : 0;
  return { labels: [...flow, 'Delivered'], reached, bad: false };
}

/** WhatsApp wants the number in international form: 03xx… → 923xx… */
function waNumber(phone: string): string {
  const d = phone.replace(/\D/g, '');
  if (d.startsWith('92')) return d;
  if (d.startsWith('0')) return `92${d.slice(1)}`;
  return d;
}

function lineName(l: OrderPage['lines'][number]): string {
  const parts = [l.productName, l.form, l.packSize].filter((x): x is string => !!x);
  return parts.length ? parts.join(' · ') : (l.itemName ?? 'Item');
}

function dotColor(type: string, detail: string): string {
  const t = `${type} ${detail}`.toLowerCase();
  if (/refund|cancel|fake|lost|black/.test(t)) return colors.bad;
  if (/return|hold|not.?respond|refus/.test(t)) return colors.warn;
  return colors.accent;
}

export default function OrderDetailScreen() {
  const { id } = useLocalSearchParams<{ id: string }>();
  const oid = Number(id);
  const q = useQuery({ queryKey: ['order', oid], queryFn: () => getOrder(oid), enabled: Number.isFinite(oid) });
  const ev = useQuery({ queryKey: ['order', oid, 'courier-events'], queryFn: () => getCourierEvents(oid), enabled: Number.isFinite(oid) });
  const o = q.data;

  return (
    <Screen
      header={<AppBar title={o ? (o.orderNo ?? `Our #${o.id}`) : 'Order'} sub={o ? `${storeName(o.storeId)} · placed ${date(o.placedAt)} · ${o.source}` : undefined} />}
      refreshing={q.isRefetching}
      onRefresh={() => {
        void q.refetch();
        void ev.refetch();
      }}
    >
      {q.isPending ? <Loading /> : null}
      {q.isError ? <ErrorState error={q.error} onRetry={() => void q.refetch()} /> : null}
      {o ? <OrderBody o={o} events={ev.data ?? []} eventsFailed={ev.isError} /> : null}
    </Screen>
  );
}

function OrderBody({ o, events, eventsFailed }: { o: OrderPage; events: { status: string; at: string; trackingNo: string | null }[]; eventsFailed: boolean }) {
  const [allTimeline, setAllTimeline] = useState(false);
  const p = progress(o);
  const refundWaiting = o.refund.requested !== null && !o.refund.refunded;
  const phone = o.customer.phone;
  const timeline = [...o.timeline].sort((a, b) => b.at.localeCompare(a.at));
  const shownTimeline = allTimeline ? timeline : timeline.slice(0, 6);
  const last = events[0];
  const discount = toNumber(o.totals.discount);

  const open = (url: string) => {
    Linking.openURL(url).catch(() => undefined);
  };

  return (
    <>
      <Card>
        <Row between wrap>
          <Pill tone={stateTone(o.state)}>{o.state === 'on_hold' ? 'On hold' : stateLabel(o.state)}</Pill>
          {refundWaiting ? <Pill tone="warn">{`Refund asked · ${rs(o.refund.requested)}`}</Pill> : null}
        </Row>
        <View accessible accessibilityRole="image" accessibilityLabel={`${p.labels.slice(0, p.reached + 1).join(', ')}${p.reached + 1 < p.labels.length ? `; not yet ${p.labels.slice(p.reached + 1).join(', ')}` : ''}`} style={{ flexDirection: 'row', marginTop: 4 }}>
          {p.labels.map((label, i) => {
            const done = i <= p.reached;
            const end = i === p.reached && p.bad;
            const dot = end ? colors.bad : done ? colors.accent : colors.line2;
            return (
              <View key={label} style={{ flex: 1, alignItems: 'center', gap: 6 }}>
                <View style={{ flexDirection: 'row', alignItems: 'center', alignSelf: 'stretch' }}>
                  <View style={{ flex: 1, height: 2, backgroundColor: i === 0 ? 'transparent' : done ? colors.accent : colors.line }} />
                  <View style={{ width: 14, height: 14, borderRadius: 7, backgroundColor: dot }} />
                  <View style={{ flex: 1, height: 2, backgroundColor: i === p.labels.length - 1 ? 'transparent' : i < p.reached ? colors.accent : colors.line }} />
                </View>
                <T v="xs" b={end} color={end ? colors.bad : done ? colors.muted : colors.faint} center>{label}</T>
              </View>
            );
          })}
        </View>
      </Card>

      <Card>
        <T v="eyebrow">Customer</T>
        <Row between>
          <Stack gap={0} style={{ flex: 1 }}>
            <T v="body" b>{o.customer.id !== null ? `Customer C-${o.customer.id}` : 'Customer'}</T>
            {o.customer.city ? <T v="sm" muted>{o.customer.city}</T> : null}
          </Stack>
          {phone ? (
            <Row gap={8}>
              <RoundButton icon="phone" label="Call the customer" onPress={() => open(`tel:${phone.replace(/[^\d+]/g, '')}`)} />
              <RoundButton icon="whatsapp" label="WhatsApp the customer" onPress={() => open(`https://wa.me/${waNumber(phone)}`)} />
            </Row>
          ) : null}
        </Row>
        <T v="xs" muted>{"Names and phones show only to people who may see this store's orders."}</T>
      </Card>

      <Card>
        <T v="eyebrow">Items</T>
        {o.lines.map((l) => (
          <Row key={l.id} between gap={12}>
            <T v="sm" style={{ flex: 1 }}>{`${lineName(l)} × ${l.count}`}</T>
            <T v="sm" num>{rs(toNumber(l.unitPrice) * l.count)}</T>
          </Row>
        ))}
        <Divider />
        <KV k="Delivery" v={rs(o.totals.shipping)} />
        {discount ? <KV k="Discount" v={`−${rs(discount)}`} /> : null}
        <KV k="Total" v={rs(o.totals.total)} bold />
        <KV k="Payment" v={`${paymentLabel(o.paymentMethod)} · ${o.paid ? 'confirmed' : o.paymentMethod === 'cod' ? 'on delivery' : 'not confirmed yet'}`} />
      </Card>

      {o.booking.courierName || last ? (
        <Card>
          <T v="eyebrow">Courier</T>
          <Row between gap={12}>
            <T v="sm" style={{ flex: 1 }}>
              {o.booking.courierName ?? 'Courier'}
              {o.booking.trackingNo ?? last?.trackingNo ? <T v="sm" style={{ fontFamily: 'monospace' }}>{` · ${o.booking.trackingNo ?? last?.trackingNo}`}</T> : null}
            </T>
            <Pressable
              accessibilityRole="link"
              accessibilityLabel="Courier updates"
              onPress={() => router.push({ pathname: '/parcel/[id]', params: { id: String(o.id) } })}
              style={{ minHeight: TOUCH, minWidth: TOUCH, justifyContent: 'center', alignItems: 'flex-end' }}
            >
              <T v="sm" b color={colors.accent}>Updates</T>
            </Pressable>
          </Row>
          {last ? <KV k="Last update" v={`${last.status} · ${shortWhen(last.at)}`} /> : eventsFailed ? <T v="sm" muted>{"The courier's updates could not be loaded."}</T> : <T v="sm" muted>No update from the courier yet.</T>}
        </Card>
      ) : null}

      {timeline.length ? (
        <Card>
          <T v="eyebrow">Timeline</T>
          <Stack gap={8}>
            {shownTimeline.map((t, i) => (
              <Row key={`${t.at}-${i}`} top gap={10}>
                <View style={{ width: 8, height: 8, borderRadius: 4, marginTop: 6, backgroundColor: dotColor(t.type, t.detail) }} />
                <T v="sm" style={{ flex: 1 }}>{t.by && t.by !== 'import' ? `${t.detail} · ${t.by}` : t.detail}</T>
                <T v="xs" muted num>{shortWhen(t.at)}</T>
              </Row>
            ))}
          </Stack>
          {timeline.length > shownTimeline.length ? (
            <Pressable accessibilityRole="button" accessibilityLabel={`Show all ${timeline.length} timeline lines`} onPress={() => setAllTimeline(true)} style={{ minHeight: TOUCH, justifyContent: 'center', alignSelf: 'flex-start' }}>
              <T v="sm" b color={colors.accent}>{`Show all ${timeline.length}`}</T>
            </Pressable>
          ) : null}
        </Card>
      ) : null}

      <T v="xs" muted center>Read-only on the phone. To change an order, use the portal.</T>
    </>
  );
}

function RoundButton({ icon, label, onPress }: { icon: IconName; label: string; onPress: () => void }) {
  return (
    <Pressable
      accessibilityRole="button"
      accessibilityLabel={label}
      onPress={onPress}
      style={({ pressed }) => ({ width: TOUCH, height: TOUCH, borderRadius: radius.pill, borderWidth: 1, borderColor: colors.line2, backgroundColor: pressed ? colors.sunk : colors.surface, alignItems: 'center', justifyContent: 'center' })}
    >
      <Icon name={icon} size={20} />
    </Pressable>
  );
}
