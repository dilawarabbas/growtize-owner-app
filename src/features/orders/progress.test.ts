import { progress } from './progress';
import type { OrderPage } from '@/api/orders';

const o = (state: OrderPage['state'], returnedByCourier = false, returnReceived = false) => ({ state, heldFrom: null, flags: { sold: true, returnedByCourier, returnReceived, historyBeforeImport: false, replacementOf: null } });
const end = (x: ReturnType<typeof o>) => progress(x).labels.at(-1);

describe('how an order ended (flags.returnedByCourier, flags.returnReceived)', () => {
  it('a delivered order refunded is not a return', () => expect(end(o('refund'))).toBe('Delivered, refunded'));
  it('a courier return reads as came back, even when closed with the refund paid', () => {
    expect(end(o('completed', true, true))).toBe('Came back');
    expect(end(o('refund', true, true))).toBe('Came back');
  });
  it('a courier return not received yet is not done', () => expect(end(o('returned', true, false))).toBe('Coming back'));
  it('delivered stays delivered', () => expect(progress(o('completed'))).toEqual({ labels: ['Placed', 'Verified', 'Packed', 'Shipped', 'Delivered'], reached: 4, bad: false }));
});
