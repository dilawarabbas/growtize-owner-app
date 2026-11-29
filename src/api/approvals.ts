import type { QueryClient } from '@tanstack/react-query';
import { ApiError, api } from './client';
import { rs, rsShort, toNumber, count } from '@/lib/format';
import type { Tone } from '@/ui/theme';
import {
  demoApprovals,
  demoApprove,
  demoApplyBatch,
  demoDiscardBatch,
  demoInbox,
  demoPriceBatch,
  demoReject,
  demoRepairApprove,
  demoRepairReject,
  demoStockRepairs,
} from './demo/approvals';

/* ------------------------------------------------------------------ */
/* GET /owner/inbox?kind=&offset= (new, PULSE-CONTRACT.md §2)          */
/* ------------------------------------------------------------------ */

export type InboxSource = 'approval' | 'price_batch' | 'stock_repair';

/**
 * The card's kind. Approval requests map their action (order_discount → discount, phone_order, refund, points,
 * courier_writeoff → writeoff); a price batch is "price" and a stock repair "stock".
 */
export type InboxKind = 'refund' | 'discount' | 'phone_order' | 'points' | 'writeoff' | 'price' | 'stock';

/** One card, the same shape for every source (§2). */
export type InboxItem = {
  source: InboxSource;
  /** the id on its own route: the approval request, the price batch or the stock repair proposal */
  id: number;
  /** sent back when acting on it (409 VERSION_CONFLICT when it moved on) */
  version: number;
  kind: InboxKind;
  store: string;
  storeId: number;
  title: string;
  /**
   * Decimal text. Rupees for refunds, discounts and write-offs; points for points; a price batch's margin change a
   * month at the last 30 days' sales; a stock repair's value change (signed). null when there is no figure.
   */
  amount: string | null;
  reason: string;
  askedBy: string;
  askedAt: string;
  /** acting on it asks for a fresh fingerprint (the client asks when Growtize answers FINGERPRINT_NEEDED) */
  needsFingerprint: boolean;
};

/** Oldest asked first, 50 a page. */
export type Inbox = {
  rows: InboxItem[];
  /** cards waiting for this filter */
  total: number;
};

export const INBOX_PAGE = 50;

export type InboxFilter = 'all' | 'refund' | 'discount' | 'price' | 'stock' | 'points';

export const getInbox = (kind: InboxFilter, offset = 0) =>
  api.get<Inbox>('/owner/inbox', { query: { kind: kind === 'all' ? undefined : kind, offset: offset || undefined }, demo: ({ query }) => demoInbox(query.kind as InboxKind | undefined, Number(query.offset ?? 0)) });

/** One card from the inbox (a price batch's margin a month and reason are only on its card). null when not waiting. */
export async function getInboxCard(source: InboxSource, id: number, kind: InboxFilter): Promise<InboxItem | null> {
  const inbox = await getInbox(kind);
  return inbox.rows.find((r) => r.source === source && r.id === id) ?? null;
}

export const INBOX_LABEL: Record<InboxKind, string> = {
  refund: 'Refund',
  discount: 'Discount',
  phone_order: 'Phone order',
  points: 'Points',
  writeoff: 'Write-off',
  price: 'Price batch',
  stock: 'Stock repair',
};

export const INBOX_TONE: Record<InboxKind, Tone> = {
  refund: 'bad',
  discount: 'warn',
  phone_order: 'warn',
  points: 'ok',
  writeoff: 'bad',
  price: 'info',
  stock: 'muted',
};

/** "Rs 2,450", "Rs 800 off", "+Rs 38k/mo", "−Rs 6,820", "750 pts". */
export function inboxAmount(it: Pick<InboxItem, 'kind' | 'amount'>): string {
  if (it.amount === null) return '';
  if (it.kind === 'points') return `${count(Math.round(toNumber(it.amount)))} pts`;
  if (it.kind === 'discount' || it.kind === 'phone_order') return `${rs(it.amount)} off`;
  if (it.kind === 'price') {
    const n = toNumber(it.amount);
    return `${n >= 0 ? '+' : ''}${rsShort(n)}/mo`;
  }
  return rs(it.amount);
}

/** Refunds above this many rupees are reviewed on their own screen ("Money over Rs 2,000", the design). */
export const REVIEW_REFUND_OVER = 2000;

/**
 * Where a card that needs a closer look opens; null when it can be decided on the card. Price batches and stock repairs
 * always open; a refund over REVIEW_REFUND_OVER opens. (Growtize asks for the fingerprint on every approval decision,
 * so needsFingerprint alone would send every card to review.)
 */
export function reviewRoute(it: InboxItem): { pathname: '/approval/[id]' | '/price-batch/[id]' | '/stock-repair/[id]'; params: { id: string } } | null {
  if (it.source === 'price_batch') return { pathname: '/price-batch/[id]', params: { id: String(it.id) } };
  if (it.source === 'stock_repair') return { pathname: '/stock-repair/[id]', params: { id: String(it.id) } };
  if (it.kind === 'refund' && toNumber(it.amount) > REVIEW_REFUND_OVER) return { pathname: '/approval/[id]', params: { id: String(it.id) } };
  return null;
}

/* ------------------------------------------------------------------ */
/* Approval requests (existing: apps/api/src/approvals)                 */
/* ------------------------------------------------------------------ */

export type ApprovalAction = 'order_discount' | 'phone_order' | 'refund' | 'points' | 'courier_writeoff';
export type ApprovalStatus = 'pending' | 'approved' | 'rejected' | 'expired';

/** packages/db/src/approvals/service.ts ApprovalRow */
export type ApprovalRow = {
  id: number;
  action: ApprovalAction;
  label: string;
  summary: string;
  /** rupees as decimal text, or a whole number of points */
  amount: string;
  unit: 'rupees' | 'points';
  storeId: number;
  store: string;
  /** ref: "#PS-118204" for an order; for a customer, their name when the person may see it (never shown here) */
  entity: { type: 'order' | 'customer'; id: number; ref: string } | null;
  reason: string;
  requestedBy: string;
  requestedAt: string;
  status: ApprovalStatus;
  decidedBy: string | null;
  decidedAt: string | null;
  decisionNote: string | null;
  /** the order changed after the request: approving now expires it */
  changedSince: boolean;
  version: number;
};

export type ApprovalList = { rows: ApprovalRow[]; total: number; pending: number };

/** packages/db/src/approvals/service.ts ApprovalDecision */
export type ApprovalDecision = { id: number; status: ApprovalStatus; message: string; version: number; orderId?: number };

/** GET /approvals?status=&order=&customer=&offset= (100 a page, newest asked first; pending by default). */
export const getApprovals = (f: { status?: ApprovalStatus | 'all'; order?: number; customer?: number; offset?: number } = {}) =>
  api.get<ApprovalList>('/approvals', { query: f, demo: ({ query }) => demoApprovals(query.status as ApprovalStatus | 'all' | undefined) });

/**
 * One request. Growtize has no GET /approvals/:id, so it is looked up among the pending ones first, then among the
 * newest of every status. null when it is in neither (older than the first page).
 */
export async function getApproval(id: number): Promise<ApprovalRow | null> {
  const pending = await getApprovals();
  const hit = pending.rows.find((r) => r.id === id);
  if (hit) return hit;
  const all = await getApprovals({ status: 'all' });
  return all.rows.find((r) => r.id === id) ?? null;
}

/** POST /approvals/:id/approve { version, note? } (Owner; money asks for a fresh fingerprint, handled by the client). */
export const approveRequest = (id: number, version: number) =>
  api.post<ApprovalDecision>(`/approvals/${id}/approve`, { version }, { demo: () => demoApprove(id, version) });

/** POST /approvals/:id/reject { version, note } (note required, at most 400 characters). */
export const rejectRequest = (id: number, version: number, note: string) =>
  api.post<ApprovalDecision>(`/approvals/${id}/reject`, { version, note }, { demo: () => demoReject(id, version, note) });

export const ACTION_SHORT: Record<ApprovalAction, string> = {
  order_discount: 'Discount',
  phone_order: 'Phone order',
  refund: 'Refund',
  points: 'Points',
  courier_writeoff: 'Write-off',
};

export const ACTION_TONE: Record<ApprovalAction, Tone> = { order_discount: 'warn', phone_order: 'warn', refund: 'bad', points: 'ok', courier_writeoff: 'bad' };

/** What the request is about, without a customer's name: "PS-118204" or "C-20931". */
export function approvalRef(r: Pick<ApprovalRow, 'entity'>): string {
  if (!r.entity) return '';
  return r.entity.type === 'order' ? r.entity.ref.replace(/^#/, '') : `C-${r.entity.id}`;
}

export function approvalAmount(r: Pick<ApprovalRow, 'amount' | 'unit' | 'action'>): string {
  if (r.unit === 'points') return `${count(Math.round(toNumber(r.amount)))} pts`;
  return r.action === 'order_discount' || r.action === 'phone_order' ? `${rs(r.amount)} off` : rs(r.amount);
}

/* ------------------------------------------------------------------ */
/* Price batches (existing: apps/api/src/catalog/pricing.controller.ts) */
/* ------------------------------------------------------------------ */

export type BatchStatus = 'draft' | 'pending' | 'applied' | 'undone' | 'discarded';

/** packages/db/src/catalog/pricing.ts BatchPage */
export type PriceBatch = {
  id: number;
  storeId: number;
  storeName: string;
  status: BatchStatus;
  summary: string;
  note: string | null;
  sizes: number;
  version: number;
  createdAt: string;
  createdBy: string;
  appliedAt: string | null;
  appliedBy: string | null;
  undoneAt: string | null;
  rule: { mode: 'percent' | 'amount' | 'markup' | 'below_cost'; value: number; rounding: number };
  totals: { raised: number; lowered: number; belowCostBefore: number; belowCostAfter: number; skipped: number; bundles: number };
  leftOut: Partial<Record<'unchanged' | 'no_cost' | 'not_below_cost' | 'too_low' | 'too_high', number>>;
  lines: {
    catalogItemId: number;
    name: string;
    sku: string | null;
    productId: number | null;
    oldPrice: string;
    newPrice: string;
    cost: string | null;
    /** markup on cost, percent (null without a cost) */
    markupBefore: number | null;
    markupAfter: number | null;
    outcome: string;
  }[];
  /** 200 lines a page */
  offset: number;
};

/** GET /catalog/pricing/:id?offset= */
export const getPriceBatch = (id: number) => api.get<PriceBatch>(`/catalog/pricing/${id}`, { demo: () => demoPriceBatch(id) });

/** POST /catalog/pricing/:id/apply { version } */
export const applyPriceBatch = (id: number, version: number) =>
  api.post<{ version: number; applied: number; skipped: number; bundles: number }>(`/catalog/pricing/${id}/apply`, { version }, { demo: () => demoApplyBatch(id, version) });

/** POST /catalog/pricing/:id/discard { version } (takes no note) */
export const discardPriceBatch = (id: number, version: number) =>
  api.post<{ version: number }>(`/catalog/pricing/${id}/discard`, { version }, { demo: () => demoDiscardBatch(id, version) });

/* ------------------------------------------------------------------ */
/* Stock repair (existing: apps/api/src/stock/stock-repair.controller)  */
/* ------------------------------------------------------------------ */

export type RepairKind = 'cost' | 'packing_cost' | 'units' | 'log_drift' | 'negative';
export type RepairState = 'open' | 'approved' | 'rejected' | 'reversed' | 'gone';

/** packages/db/src/stock/repair.ts RepairRow */
export type RepairRow = {
  id: number;
  kind: RepairKind;
  label: string;
  stockItemId: number;
  name: string;
  unit: 'g' | 'ml' | 'pc';
  action: 'set_qty' | 'set_cost' | 'investigate';
  /** quantities in base units, decimal text */
  currentQty: string;
  proposedQty: string | null;
  /** cost per base unit, rupees (4 places) */
  currentCost: string | null;
  proposedCost: string | null;
  /** the item's stock value now, rupees */
  valueBefore: string;
  /** what this fix alone moves it by, rupees; null for investigate */
  valueChange: string | null;
  evidence: Record<string, unknown>;
  state: RepairState;
  foundAt: string;
  decidedBy: string | null;
  decidedAt: string | null;
  note: string | null;
  version: number;
};

/** GET /stock-repair?state=&kind=&offset= (100 a page; open by default) */
export const getStockRepairs = (f: { state?: RepairState; kind?: RepairKind; offset?: number } = {}) =>
  api.get<{ rows: RepairRow[]; total: number }>('/stock-repair', { query: f, demo: ({ query }) => demoStockRepairs(query.state as RepairState | undefined) });

/** One proposal. Growtize has no GET /stock-repair/:id, so it is looked up among the open ones. */
export async function getStockRepair(id: number): Promise<RepairRow | null> {
  const open = await getStockRepairs();
  return open.rows.find((r) => r.id === id) ?? null;
}

/** POST /stock-repair/:id/approve { version } */
export const approveStockRepair = (id: number, version: number) =>
  api.post<{ adjustmentId: number | null }>(`/stock-repair/${id}/approve`, { version }, { demo: () => demoRepairApprove(id, version) });

/**
 * POST /stock-repair/:id/reject. The contract writes the body as { version }; the controller's strict schema
 * (apps/api/src/stock/stock-repair.controller.ts) requires { version, note } with note nullable, so note is always sent.
 */
export const rejectStockRepair = (id: number, version: number, note: string | null) =>
  api.post<{ ok: true }>(`/stock-repair/${id}/reject`, { version, note }, { demo: () => demoRepairReject(id, version) });

/* ------------------------------------------------------------------ */
/* After a decision                                                    */
/* ------------------------------------------------------------------ */

/** Everything that shows waiting work reloads after any approve or reject. */
export function invalidateAfterDecision(qc: QueryClient) {
  void qc.invalidateQueries({ queryKey: ['inbox'] });
  void qc.invalidateQueries({ queryKey: ['today'] });
  void qc.invalidateQueries({ queryKey: ['approvals'] });
}

/**
 * A failed decision in plain words, and whether the item should be reloaded (it changed or was decided elsewhere).
 * Nothing is retried by itself: money actions never are.
 */
export function decisionProblem(e: unknown): { text: string; reload: boolean } {
  const err = e instanceof ApiError ? e : null;
  if (err?.code === 'VERSION_CONFLICT') return { text: 'This changed after you opened it, so nothing was done. It has been reloaded: look at it again.', reload: true };
  if (err?.code === 'ACTION_NOT_ALLOWED') return { text: err.message, reload: true };
  if (err?.code === 'FINGERPRINT_FAILED') return { text: 'Fingerprint not confirmed, try again.', reload: false };
  if (err?.code === 'FINGERPRINT_NEEDED') return { text: 'Nothing was done: your fingerprint was not confirmed.', reload: false };
  if (err?.code === 'NETWORK') return { text: 'No connection. Check the list before trying again, in case it went through.', reload: true };
  if (err?.status === 403) return { text: err.message || 'Your role cannot do this.', reload: false };
  return { text: err?.message ?? 'Something went wrong. Nothing was done.', reload: true };
}

/** The reason chips on the reject sheet, by kind. */
export function rejectReasons(kind: InboxKind): string[] {
  switch (kind) {
    case 'refund':
      return ['Replace instead', 'Ask the courier first', 'Not enough proof', 'Too late to refund'];
    case 'discount':
    case 'phone_order':
      return ['Too much off', 'Use the website offer', 'Not a repeat customer', 'Ask me first'];
    case 'points':
      return ['Not a loyalty case', 'Too many points', 'Give a discount instead'];
    case 'writeoff':
      return ['Chase the courier first', 'Not enough proof', 'Ask me first'];
    case 'price':
      return ['Too big a change', 'Check the market first', 'Not now'];
    case 'stock':
      return ['Count it again', 'Look at the purchases first', 'Not enough proof'];
  }
}

/** The note a reason chip fills in. */
export function reasonNote(reason: string): string {
  if (reason === 'Replace instead') return 'Send a replacement instead of a refund.';
  return `${reason}.`;
}

export function actionKind(a: ApprovalAction): InboxKind {
  return a === 'order_discount' ? 'discount' : a === 'courier_writeoff' ? 'writeoff' : a;
}
