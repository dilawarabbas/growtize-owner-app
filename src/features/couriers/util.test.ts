import { payoutParcels } from './util';
import type { CourierPaymentOrder } from '@/api/couriers';

const o = (orderId: number, tracking: string | null, total: string, courierPaid: string | null): CourierPaymentOrder => ({ orderId, orderNo: null, tracking, total, courierPaid, inBooks: false, blocked: null });

describe('a courier payment by parcel (growtize-node expected-payments.ts: courierPaid is the whole parcel)', () => {
  it('compares a shared parcel once, not each order against the parcel’s amount', () => {
    const p = payoutParcels([o(1, 'SN1', '3000.00', '4750.00'), o(2, 'SN1', '2000.00', '4750.00')]);
    expect(p).toEqual([{ key: 't:SN1', orderIds: [1, 2], total: 500000, courierPaid: 475000, diff: -25000 }]);
  });

  it('keeps single parcels, orders with no tracking and no amount apart', () => {
    const p = payoutParcels([o(1, 'SN1', '1000.00', '1000.00'), o(2, null, '500.00', '450.00'), o(3, 'SN3', '800.00', null)]);
    expect(p.map((x) => [x.key, x.diff])).toEqual([['t:SN1', 0], ['o:2', -5000], ['t:SN3', null]]);
  });
});
