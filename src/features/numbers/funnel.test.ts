import { lostShare } from './Operations';
import type { FunnelStep } from '@/api/numbers';

const step = (orders: number, drops: [string, number][]): FunnelStep =>
  ({ key: 'shipped', name: 'Shipped', orders, amount: '0', ofPlaced: null, dropped: { orders: 0, amount: '0' }, drops: drops.map(([cause, n]) => ({ key: `3:${cause}`, cause, name: cause, orders: n, amount: '0' })) }) as FunnelStep;

describe('lostShare', () => {
  it('counts only real losses, not orders still with the courier or money not paid out yet', () => {
    // 100 shipped: 30 still with the courier, 5 came back, 2 lost
    expect(lostShare(step(100, [['with_courier', 30], ['returned', 5], ['lost', 2]]))).toBeCloseTo(0.07);
  });
  it('treats open, on hold and unpaid as in progress', () => {
    expect(lostShare(step(50, [['open', 10], ['on_hold', 5], ['unpaid', 20]]))).toBe(0);
  });
  it('is 0 with no orders', () => {
    expect(lostShare(step(0, []))).toBe(0);
  });
});
