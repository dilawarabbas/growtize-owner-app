/**
 * Formatting the way Growtize shows things: rupees, dd-mm-yyyy, Pakistan time.
 * Growtize sends money as decimal strings ("1234.00"); never do arithmetic on floats for money beyond display.
 */

const PK_TZ = 'Asia/Karachi';

export function toNumber(v: string | number | null | undefined): number {
  if (v === null || v === undefined || v === '') return 0;
  const n = typeof v === 'number' ? v : Number(String(v).replace(/,/g, ''));
  return Number.isFinite(n) ? n : 0;
}

/** Rs 1,234 (whole rupees; negative as −Rs 1,234). */
export function rs(v: string | number | null | undefined): string {
  const n = Math.round(toNumber(v));
  const s = 'Rs ' + Math.abs(n).toLocaleString('en-US');
  return n < 0 ? '−' + s : s;
}

/** Rs 9.84 m / Rs 412k / Rs 980 for headline figures. */
export function rsShort(v: string | number | null | undefined): string {
  const n = toNumber(v);
  const a = Math.abs(n);
  const sign = n < 0 ? '−' : '';
  if (a >= 1_000_000) return `${sign}Rs ${(a / 1_000_000).toFixed(2)} m`;
  if (a >= 100_000) return `${sign}Rs ${Math.round(a / 1000)}k`;
  return sign + 'Rs ' + Math.round(a).toLocaleString('en-US');
}

export function count(v: number | null | undefined): string {
  return (v ?? 0).toLocaleString('en-US');
}

export function pct(v: number | null | undefined, digits = 1): string {
  if (v === null || v === undefined || !Number.isFinite(v)) return '–';
  return `${v.toFixed(digits)}%`;
}

/** "+12%" / "−3%" for a change between two figures. */
export function change(now: number, before: number): string {
  if (!before) return '–';
  const c = ((now - before) / before) * 100;
  return `${c >= 0 ? '+' : '−'}${Math.abs(c).toFixed(0)}%`;
}

function parts(d: Date) {
  const f = new Intl.DateTimeFormat('en-GB', { timeZone: PK_TZ, day: '2-digit', month: '2-digit', year: 'numeric', hour: '2-digit', minute: '2-digit', hourCycle: 'h23', weekday: 'short' });
  const o: Record<string, string> = {};
  for (const p of f.formatToParts(d)) o[p.type] = p.value;
  return o;
}

/** 29-11-2026 */
export function date(iso: string | Date | null | undefined): string {
  if (!iso) return '–';
  const d = typeof iso === 'string' ? new Date(iso) : iso;
  if (Number.isNaN(d.getTime())) return typeof iso === 'string' ? iso : '–';
  const p = parts(d);
  return `${p.day}-${p.month}-${p.year}`;
}

/** 29-11-2026 15:40 */
export function dateTime(iso: string | Date | null | undefined): string {
  if (!iso) return '–';
  const d = typeof iso === 'string' ? new Date(iso) : iso;
  if (Number.isNaN(d.getTime())) return '–';
  const p = parts(d);
  return `${p.day}-${p.month}-${p.year} ${p.hour}:${p.minute}`;
}

/** 15:40 */
export function time(iso: string | Date | null | undefined): string {
  if (!iso) return '–';
  const d = typeof iso === 'string' ? new Date(iso) : iso;
  if (Number.isNaN(d.getTime())) return '–';
  const p = parts(d);
  return `${p.hour}:${p.minute}`;
}

/** Sun 29-11-2026 · 15:40 */
export function dayLine(d: Date = new Date()): string {
  const p = parts(d);
  return `${p.weekday} ${p.day}-${p.month}-${p.year} · ${p.hour}:${p.minute}`;
}

/** "3 h ago", "52 min ago", "2 days ago" */
export function ago(iso: string | null | undefined, now: Date = new Date()): string {
  if (!iso) return '';
  const ms = now.getTime() - new Date(iso).getTime();
  const min = Math.max(0, Math.round(ms / 60000));
  if (min < 1) return 'just now';
  if (min < 60) return `${min} min ago`;
  const h = Math.round(min / 60);
  if (h < 24) return `${h} h ago`;
  const days = Math.round(h / 24);
  return days === 1 ? 'yesterday' : `${days} days ago`;
}

export function hours(h: number | null | undefined): string {
  if (h === null || h === undefined) return '–';
  return `${h < 10 && !Number.isInteger(h) ? h.toFixed(1) : Math.round(h)} h`;
}

/** Digits only, for amounts typed by the owner ("486,200" → 486200). */
export function parseAmount(s: string): number | null {
  const digits = s.replace(/[^0-9]/g, '');
  return digits ? Number(digits) : null;
}
