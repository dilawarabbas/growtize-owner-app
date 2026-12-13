/**
 * The Numbers tab's periods, as Growtize takes them: Pakistan days `YYYY-MM-DD`, both ends included. Each period has the
 * one before it for "vs" figures: the same days of the month before ("vs Oct to date"), the 7 days before, and so on.
 */

export type PeriodKey = 'today' | '7d' | 'month' | 'last_month' | 'year';

export const PERIOD_CHIP: Record<PeriodKey, string> = {
  today: 'Today',
  '7d': '7 days',
  month: 'This month',
  last_month: 'Last month',
  year: 'This year',
};

export type Period = {
  key: PeriodKey;
  from: string;
  to: string;
  prevFrom: string;
  prevTo: string;
  /** for the app bar: "November 2026", "Last 7 days" */
  label: string;
  /** chart legend names: "Nov" against "Oct" */
  nowName: string;
  prevName: string;
  /** "vs Oct to date" */
  vs: string;
  /** days in the period */
  days: number;
};

const DAY_MS = 86_400_000;
const MONTHS = ['January', 'February', 'March', 'April', 'May', 'June', 'July', 'August', 'September', 'October', 'November', 'December'];

/** Today in Pakistan (UTC+5, no daylight saving). */
export function pkToday(now: number = Date.now()): string {
  return new Date(now + 5 * 3600_000).toISOString().slice(0, 10);
}

export function addDays(day: string, n: number): string {
  return new Date(Date.parse(`${day}T00:00:00Z`) + n * DAY_MS).toISOString().slice(0, 10);
}

/** whole days from a to b, both included */
export function daysBetween(a: string, b: string): number {
  return Math.round((Date.parse(`${b}T00:00:00Z`) - Date.parse(`${a}T00:00:00Z`)) / DAY_MS) + 1;
}

/** The days of a period, oldest first. */
export function daysOf(from: string, to: string): string[] {
  const n = Math.max(0, Math.min(400, daysBetween(from, to)));
  return Array.from({ length: n }, (_, i) => addDays(from, i));
}

const lastDay = (y: number, m0: number) => new Date(Date.UTC(y, m0 + 1, 0)).getUTCDate();
const ymd = (y: number, m0: number, d: number) => new Date(Date.UTC(y, m0, d)).toISOString().slice(0, 10);
const monthName = (m0: number) => MONTHS[((m0 % 12) + 12) % 12]!;

export function periodOf(key: PeriodKey, today: string = pkToday()): Period {
  const y = Number(today.slice(0, 4));
  const m0 = Number(today.slice(5, 7)) - 1;
  const d = Number(today.slice(8, 10));
  const base = { key, days: 0 };
  let p: Omit<Period, 'days'>;
  switch (key) {
    case 'today':
      p = { ...base, from: today, to: today, prevFrom: addDays(today, -7), prevTo: addDays(today, -7), label: 'today', nowName: 'Today', prevName: 'last week, whole day', vs: 'vs same day last week' };
      break;
    case '7d':
      p = { ...base, from: addDays(today, -6), to: today, prevFrom: addDays(today, -13), prevTo: addDays(today, -7), label: 'last 7 days', nowName: 'Last 7 days', prevName: '7 days before', vs: 'vs the 7 days before' };
      break;
    case 'last_month': {
      const py = m0 === 0 ? y - 1 : y;
      const pm = (m0 + 11) % 12;
      const ppy = pm === 0 ? py - 1 : py;
      const ppm = (pm + 11) % 12;
      p = {
        ...base,
        from: ymd(py, pm, 1),
        to: ymd(py, pm, lastDay(py, pm)),
        prevFrom: ymd(ppy, ppm, 1),
        prevTo: ymd(ppy, ppm, lastDay(ppy, ppm)),
        label: `${monthName(pm)} ${py}`,
        nowName: monthName(pm).slice(0, 3),
        prevName: monthName(ppm).slice(0, 3),
        vs: `vs ${monthName(ppm).slice(0, 3)}`,
      };
      break;
    }
    case 'year':
      p = {
        ...base,
        from: ymd(y, 0, 1),
        to: today,
        prevFrom: ymd(y - 1, 0, 1),
        prevTo: ymd(y - 1, m0, Math.min(d, lastDay(y - 1, m0))),
        label: String(y),
        nowName: String(y),
        prevName: String(y - 1),
        vs: `vs ${y - 1} to date`,
      };
      break;
    case 'month':
    default: {
      const py = m0 === 0 ? y - 1 : y;
      const pm = (m0 + 11) % 12;
      p = {
        ...base,
        key: 'month',
        from: ymd(y, m0, 1),
        to: today,
        prevFrom: ymd(py, pm, 1),
        prevTo: ymd(py, pm, Math.min(d, lastDay(py, pm))),
        label: `${monthName(m0)} ${y}`,
        nowName: monthName(m0).slice(0, 3),
        prevName: monthName(pm).slice(0, 3),
        vs: `vs ${monthName(pm).slice(0, 3)} to date`,
      };
    }
  }
  return { ...p, days: daysBetween(p.from, p.to) };
}

/** "29-11" from "2026-11-29" */
export const dm = (day: string) => `${day.slice(8, 10)}-${day.slice(5, 7)}`;
/** "29-11-2026" from "2026-11-29" */
export const dmy = (day: string) => `${day.slice(8, 10)}-${day.slice(5, 7)}-${day.slice(0, 4)}`;
