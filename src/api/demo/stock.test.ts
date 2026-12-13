import { demoCountSheet, demoSaveCount } from './stock';

describe('demo stock count (follows contract §10)', () => {
  it('filters the sheet by name and packaging', () => {
    expect(demoCountSheet({ q: 'honey', packaging: null, offset: 0 }).rows.map((r) => r.name)).toEqual(['Honey 500 g', 'Honey, raw (bulk)']);
    expect(demoCountSheet({ q: '', packaging: true, offset: 0 }).rows.every((r) => r.packaging)).toBe(true);
  });
  it('posts a difference, skips the same, refuses below reserved, and answers a repeat key the same', () => {
    const sheet = demoCountSheet({ q: '', packaging: null, offset: 0 }).rows;
    const amla = sheet.find((r) => r.name.startsWith('Amla'))!;
    const kalonji = sheet.find((r) => r.name === 'Kalonji Oil 100 ml')!;
    const honey = sheet.find((r) => r.name === 'Honey 500 g')!;
    const body = {
      items: [
        { stockItemId: amla.stockItemId, counted: '80', version: amla.version, onHand: amla.onHand },
        { stockItemId: honey.stockItemId, counted: '132', version: honey.version, onHand: honey.onHand },
        { stockItemId: kalonji.stockItemId, counted: '10', version: kalonji.version, onHand: kalonji.onHand },
      ],
      note: null,
      key: 'demo-key-0001',
    };
    const out = demoSaveCount(body);
    expect(out.map((o) => [o.ok, o.changed])).toEqual([[true, true], [true, false], [false, false]]);
    expect(out[2]!.error).toMatch(/reserved/);
    expect(demoSaveCount(body)).toEqual(out);
    expect(() => demoSaveCount({ ...body, note: 'other' })).toThrow(/already used/);
    // the old sheet row is now out of date for Amla: refused alone
    expect(demoSaveCount({ ...body, items: [body.items[0]!], key: 'demo-key-0002' })[0]!.error).toMatch(/changed a moment ago/);
  });
});
