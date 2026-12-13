import { stateLabel, type OrderPage, type OrderState } from '@/api/orders';

const VERIFIED: OrderState[] = ['procurement', 'production', 'to_pack'];
const PACKED: OrderState[] = ['to_book', 'manual_booking'];

/**
 * Placed → Verified → Packed → Shipped → how it ended; how far it got and whether it ended badly. Whether the courier
 * brought it back is `flags.returnedByCourier` (a refund or a closed order can be either); `returnReceived` says it is back in.
 */
export function progress(o: Pick<OrderPage, 'state' | 'heldFrom' | 'flags'>): { labels: string[]; reached: number; bad: boolean } {
  const s = o.state === 'on_hold' && o.heldFrom ? o.heldFrom : o.state;
  if (s === 'cancelled' || s === 'fake' || s === 'blacklisted') return { labels: ['Placed', stateLabel(s)], reached: 1, bad: true };
  const flow = ['Placed', 'Verified', 'Packed', 'Shipped'];
  const ended = s === 'completed' || s === 'completed_legacy' || s === 'closed_legacy' || s === 'returned' || s === 'refund';
  if (ended && o.flags.returnedByCourier) return { labels: [...flow, o.flags.returnReceived ? 'Came back' : 'Coming back'], reached: 4, bad: true };
  if (s === 'completed' || s === 'completed_legacy') return { labels: [...flow, 'Delivered'], reached: 4, bad: false };
  if (s === 'closed_legacy') return { labels: [...flow, 'Closed'], reached: 4, bad: false };
  if (s === 'refund') return { labels: [...flow, 'Delivered, refunded'], reached: 4, bad: true };
  if (s === 'returned') return { labels: [...flow, 'Returned'], reached: 4, bad: true };
  if (s === 'lost') return { labels: [...flow, 'Lost'], reached: 4, bad: true };
  const reached = s === 'in_transit' ? 3 : PACKED.includes(s) ? 2 : VERIFIED.includes(s) ? 1 : 0;
  return { labels: [...flow, 'Delivered'], reached, bad: false };
}
