import { comingIn } from './Cash';
import type { CashForecast, CashLine } from '@/api/numbers';

const line = (kind: CashLine['kind'], amount: string, direction: 'in' | 'out' = 'in', orders: number | null = 2): CashLine => ({ kind, direction, day: '2026-12-13', lateSince: null, what: kind, amount, fullAmount: amount, orders, expected: false, sureness: 'likely', why: '', link: {} });
const day = (i: number, lines: CashLine[]) => ({ day: `2026-12-${String(13 + i).padStart(2, '0')}`, in: '0', out: '0', balance: '0', short: false, lines });

describe('Numbers › Cash, coming in (the forecast’s own lines)', () => {
  it('adds courier payments, COD owed and parcels with the courier once, over the same 7 days as Going out', () => {
    const daily = [day(0, [line('courier_payment', '100.00'), line('cod_owed', '200.00'), line('bill', '999.00', 'out')]), ...[1, 2, 3, 4, 5].map((i) => day(i, [])), day(6, [line('in_transit', '50.00')]), day(7, [line('cod_owed', '700.00')])];
    const c = comingIn({ daily } as unknown as CashForecast);
    expect(c.groups.map((g) => [g.kind, g.amount])).toEqual([['courier_payment', 100], ['cod_owed', 200], ['in_transit', 50]]);
    expect(c.total).toBe(350);
  });

  it('puts other money in (recurring, vouchers) on its own line', () => {
    const c = comingIn({ daily: [day(0, [line('recurring', '30.00', 'in', null)])] } as unknown as CashForecast);
    expect(c).toMatchObject({ groups: [], other: 30, total: 30 });
  });
});
