import { ago, change, date, dateTime, hours, parseAmount, pct, rs, rsShort, toNumber } from './format';

describe('money', () => {
  it('reads Growtize decimal text', () => {
    expect(toNumber('1234.50')).toBe(1234.5);
    expect(toNumber('1,234')).toBe(1234);
    expect(toNumber(null)).toBe(0);
    expect(toNumber('abc')).toBe(0);
  });
  it('shows whole rupees with separators and a real minus sign', () => {
    expect(rs('486200.00')).toBe('Rs 486,200');
    expect(rs('-6820')).toBe('−Rs 6,820');
    expect(rs(0)).toBe('Rs 0');
  });
  it('shortens headline figures', () => {
    expect(rsShort('9840000.00')).toBe('Rs 9.84 m');
    expect(rsShort('412300')).toBe('Rs 412k');
    expect(rsShort('980')).toBe('Rs 980');
    expect(rsShort('-41200')).toBe('−Rs 41,200');
  });
  it('reads amounts typed from a bank SMS', () => {
    expect(parseAmount('Rs 486,200')).toBe(486200);
    expect(parseAmount('')).toBeNull();
  });
});

describe('dates are dd-mm-yyyy in Pakistan time', () => {
  it('turns a UTC evening into the next Pakistan day', () => {
    expect(date('2026-11-29T20:30:00Z')).toBe('30-11-2026');
    expect(dateTime('2026-11-29T10:40:00Z')).toBe('29-11-2026 15:40');
  });
  it('keeps text it cannot read, and a dash for nothing', () => {
    expect(date(null)).toBe('–');
  });
  it('says how long ago', () => {
    const now = new Date('2026-11-29T12:00:00Z');
    expect(ago('2026-11-29T11:08:00Z', now)).toBe('52 min ago');
    expect(ago('2026-11-29T09:00:00Z', now)).toBe('3 h ago');
    expect(ago('2026-11-28T10:00:00Z', now)).toBe('yesterday');
  });
});

describe('changes and percentages', () => {
  it('signs the change', () => {
    expect(change(412300, 368100)).toBe('+12%');
    expect(change(90, 100)).toBe('−10%');
    expect(change(5, 0)).toBe('–');
  });
  it('formats percentages', () => {
    expect(pct(86.24)).toBe('86.2%');
    expect(pct(null)).toBe('–');
  });
});

describe('hours', () => {
  it('shows whole hours without a decimal (Growtize sends whole hours)', () => {
    expect(hours(3)).toBe('3 h');
    expect(hours(0)).toBe('0 h');
  });
  it('keeps one decimal under 10 hours when there is one', () => {
    expect(hours(2.5)).toBe('2.5 h');
    expect(hours(12.4)).toBe('12 h');
  });
});
