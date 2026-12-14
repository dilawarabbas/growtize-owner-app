import { earnedNote } from './Profit';
import type { RealisedSummary } from '@/api/numbers';

const base = (over: Partial<RealisedSummary> = {}): RealisedSummary =>
  ({
    total: { orders: 120 },
    left: { missingCost: 0, notFinished: 0 },
    coverage: { returnNotReceived: 0 },
    shipmentCost: '0.00',
    shipmentCostSet: true,
    ...over,
  }) as unknown as RealisedSummary;

describe('earnedNote', () => {
  it('names wallet charges, payment fees and points among what is taken off', () => {
    expect(earnedNote(base())).toContain('payment fees and points');
  });
  it('says how many orders are left out for a missing cost', () => {
    expect(earnedNote(base({ left: { missingCost: 3, notFinished: 0 } }))).toContain('3 left out: a product has no cost');
  });
  it('says how many are still on the way', () => {
    expect(earnedNote(base({ left: { missingCost: 0, notFinished: 7 } }))).toContain('7 still on the way are not counted');
  });
  it('warns when no shipment cost is set', () => {
    expect(earnedNote(base({ shipmentCostSet: false }))).toContain('No shipment cost is set');
    expect(earnedNote(base())).not.toContain('No shipment cost');
  });
  it('says the figure is before marketing', () => {
    expect(earnedNote(base())).toMatch(/^Before marketing\./);
  });
  it('says parcels not received back yet count as a loss', () => {
    expect(earnedNote(base({ coverage: { returnNotReceived: 4 } } as Partial<RealisedSummary>))).toContain(
      '4 came back but are not received yet: their goods count as a loss until they are',
    );
    expect(earnedNote(base())).not.toContain('not received');
  });
});
