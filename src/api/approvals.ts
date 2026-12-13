import type { QueryClient } from '@tanstack/react-query';
import { ApiError, api } from './client';
import { rs, rsShort, toNumber, count, dateTime } from '@/lib/format';
import type { Tone } from '@/ui/theme';
import {
  demoApproval,
  demoApprovals,
  demoApprove,
  demoCampaign,
  demoApplyBatch,
  demoDecide,
  demoDiscardBatch,
  demoInbox,
  demoPriceBatch,
  demoReject,
  demoRepairApprove,
  demoRepairReject,
  demoStockRepair,
  demoStockRepairs,
} from './demo/approvals';

/** Growtize's answer when the item does not exist (404 NOT_FOUND; LINE_NOT_FOUND from the catalogue services). */
export const isNotFound = (e: unknown) => e instanceof ApiError && e.status === 404 && (e.code === 'NOT_FOUND' || e.code === 'LINE_NOT_FOUND');

/** The answer, or null when Growtize says there is no such item (a route not live yet still fails: "Not in Growtize yet"). */
async function orNotFound<T>(p: Promise<T>): Promise<T | null> {
  try {
    return await p;
  } catch (e) {
    if (isNotFound(e)) return null;
    throw e;
  }
}

/* ------------------------------------------------------------------ */
/* GET /owner/inbox?kind=&offset= (contract §2, changes 12, 16, 24)     */
/* ------------------------------------------------------------------ */

export type InboxSource = 'approval' | 'price_batch' | 'stock_repair' | 'campaign';

/**
 * The card's kind. Approval requests map their action (order_discount → discount, phone_order, refund, points,
 * courier_writeoff → writeoff, exchange_waiver → discount); a price batch waiting for approval is "price", an open stock repair
 * "stock" and an e-mail campaign draft that could be approved now "campaign" (§9.2, growtize-node #238).
 */
export type InboxKind = 'refund' | 'discount' | 'phone_order' | 'points' | 'writeoff' | 'price' | 'stock' | 'campaign';
export const INBOX_KINDS: readonly InboxKind[] = ['refund', 'discount', 'phone_order', 'points', 'writeoff', 'price', 'stock', 'campaign'];

/** What a card opens: the order or customer an approval is about, or the price batch, stock repair or campaign itself. */
export type InboxLink = { screen: 'order' | 'customer' | 'price_batch' | 'stock_repair' | 'campaign'; id: number };

/** One card, the same shape for every source (§2). */
export type InboxItem = {
  source: InboxSource;
  /** the id on its own route: the approval request, the price batch or the stock repair proposal */
  id: number;
  /** sent back when acting on it (409 VERSION_CONFLICT when it moved on) */
  version: number;
  kind: InboxKind;
  /** null for a stock repair (stock is shared by every store) */
  storeId: number | null;
  store: string | null;
  title: string;
  /**
   * Decimal text, by kind: refund, discount, phone_order, writeoff the rupees asked; points the points (a whole number,
   * unit "points"); price the batch's margin change a month (Σ (new − old price) × units sold in the last 30 days,
   * signed); stock the repair's stock value change (signed), null for one to investigate (13-12-2026); campaign its
   * mailable audience (a whole number, unit "people").
   */
  amount: string | null;
  unit: 'rupees' | 'points' | 'people';
  reason: string | null;
  /** null for a stock repair (found by the stock check) */
  askedBy: string | null;
  askedAt: string;
  /** acting on it asks for a fresh fingerprint (the client asks when Growtize answers FINGERPRINT_NEEDED) */
  needsFingerprint: boolean;
  link: InboxLink | null;
};

/** Oldest asked first, 50 a page. Price batches are those among the latest 100 batches (as the portal lists them). */
export type Inbox = {
  rows: InboxItem[];
  /** the cards matching kind= */
  total: number;
  /** every kind's cards, whatever kind= is */
  counts: Record<InboxKind, number>;
  /** rupees asked for: approvals in rupees only (refunds, discounts, phone orders, write-offs), whatever kind= is (13-12-2026) */
  totalAmount: string;
  /** each kind of figure on its own: asked = totalAmount; a month's margin change of price batches; stock value change (signed) */
  amounts: { asked: string; marginChange: string; stockValue: string };
};

export const INBOX_PAGE = 50;

export type InboxFilter = 'all' | InboxKind;

export const getInbox = (kind: InboxFilter, offset = 0) =>
  api.get<Inbox>('/owner/inbox', { query: { kind: kind === 'all' ? undefined : kind, offset: offset || undefined }, demo: ({ query }) => demoInbox(query.kind as InboxKind | undefined, Number(query.offset ?? 0)) });

/** Every card waiting, whatever the filter (the sum of the counts). */
export const inboxWaiting = (inbox: Pick<Inbox, 'counts'>) => INBOX_KINDS.reduce((n, k) => n + (inbox.counts[k] ?? 0), 0);

/**
 * One card from the inbox (a price batch's margin a month is only on its card), looked for page by page in its kind.
 * null when it is not waiting.
 */
export async function getInboxCard(source: InboxSource, id: number, kind: InboxKind): Promise<InboxItem | null> {
  for (let offset = 0; ; offset += INBOX_PAGE) {
    const page = await getInbox(kind, offset);
    const hit = page.rows.find((r) => r.source === source && r.id === id);
    if (hit) return hit;
    if (!page.rows.length || offset + page.rows.length >= page.total) return null;
  }
}

export const INBOX_LABEL: Record<InboxKind, string> = {
  refund: 'Refund',
  discount: 'Discount',
  phone_order: 'Phone order',
  points: 'Points',
  writeoff: 'Write-off',
  price: 'Price batch',
  stock: 'Stock repair',
  campaign: 'Campaign',
};

export const INBOX_TONE: Record<InboxKind, Tone> = {
  refund: 'bad',
  discount: 'warn',
  phone_order: 'warn',
  points: 'ok',
  writeoff: 'bad',
  price: 'info',
  stock: 'muted',
  campaign: 'info',
};

const signed = (n: number, text: string) => (n > 0 ? `+${text}` : n < 0 ? `−${text}` : text);

/** "Rs 2,450", "Rs 800 off", "+Rs 38k/mo", "−Rs 6,820", "750 pts", "1,240 people". */
export function inboxAmount(it: Pick<InboxItem, 'kind' | 'amount' | 'unit'>): string {
  const n = toNumber(it.amount);
  if (it.unit === 'points') return `${count(Math.round(n))} pts`;
  if (it.unit === 'people') return `${count(Math.round(n))} people`;
  if (it.kind === 'discount' || it.kind === 'phone_order') return `${rs(it.amount)} off`;
  if (it.kind === 'price') return `${signed(n, rsShort(Math.abs(n)))}/mo`;
  // null: a repair to investigate, nothing to put a figure on yet (Growtize 13-12-2026)
  if (it.kind === 'stock') return it.amount === null ? 'value not set' : signed(n, rs(Math.abs(n)));
  return rs(it.amount);
}

/** The card's reason as shown: a campaign's "Goes on <ISO time>" in Pakistan time ("Goes on 14-12-2026 09:00"). */
export function inboxReason(it: Pick<InboxItem, 'kind' | 'reason'>): string | null {
  const m = it.kind === 'campaign' && it.reason ? /^Goes on (\S+)$/.exec(it.reason) : null;
  return m ? `Goes on ${dateTime(m[1])}` : it.reason;
}

/** Refunds above this many rupees are reviewed on their own screen ("Money over Rs 2,000", the design). */
export const REVIEW_REFUND_OVER = 2000;

type ReviewRoute = { pathname: '/approval/[id]' | '/price-batch/[id]' | '/stock-repair/[id]'; params: { id: string } };

/**
 * Where a card that needs a closer look opens; null when it can be decided on the card. Price batches and stock repairs
 * always open (their card's link); a refund over REVIEW_REFUND_OVER opens. (Growtize asks for the fingerprint on every
 * approval decision, so needsFingerprint alone would send every card to review.)
 */
export function reviewRoute(it: InboxItem): ReviewRoute | null {
  if (it.source === 'price_batch') return { pathname: '/price-batch/[id]', params: { id: String(it.link?.screen === 'price_batch' ? it.link.id : it.id) } };
  if (it.source === 'stock_repair') return { pathname: '/stock-repair/[id]', params: { id: String(it.link?.screen === 'stock_repair' ? it.link.id : it.id) } };
  if (it.kind === 'refund' && toNumber(it.amount) > REVIEW_REFUND_OVER) return { pathname: '/approval/[id]', params: { id: String(it.id) } };
  return null;
}

/** The order an approval card is about (its link), or null (a customer, or no link): customers open only in the portal. */
export const inboxOrderId = (it: Pick<InboxItem, 'link'>): number | null => (it.link?.screen === 'order' ? it.link.id : null);

/* ------------------------------------------------------------------ */
/* Approval requests (existing: apps/api/src/approvals)                 */
/* ------------------------------------------------------------------ */

/** exchange_waiver: an exchange's price difference let off (contract §2: shown in the inbox as "discount") */
export type ApprovalAction = 'order_discount' | 'phone_order' | 'refund' | 'points' | 'courier_writeoff' | 'exchange_waiver';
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

/**
 * An e-mail campaign as the portal shows it (packages/db/src/marketing/campaigns.ts CampaignView; §9.2): the fields the
 * approve sheet reads. `problems`: what stops it being approved now (empty: it can be scheduled).
 */
export type CampaignView = {
  id: number;
  code: string;
  name: string;
  status: string;
  subject: string | null;
  preheader: string | null;
  templateName: string | null;
  audienceName: string | null;
  audienceCount: { total: number | null; mailable: number | null; countedAt: string | null };
  planDay: string | null;
  scheduledAt: string | null;
  problems: string[];
  version: number;
};

/** GET /marketing/:store/campaigns/:id (bearer, §9.2): `store` is the card's storeId. */
export const getCampaign = (storeId: number, id: number) =>
  api.get<CampaignView>(`/marketing/${storeId}/campaigns/${id}`, { demo: () => demoCampaign(id) });

/** GET /approvals?status=&order=&customer=&offset= (100 a page, newest asked first; pending by default). */
export const getApprovals = (f: { status?: ApprovalStatus | 'all'; order?: number; customer?: number; offset?: number } = {}) =>
  api.get<ApprovalList>('/approvals', { query: f, demo: ({ query }) => demoApprovals(query.status as ApprovalStatus | 'all' | undefined) });

/** GET /approvals/:id (Owner): one request, any status. null when Growtize has no such request (404 NOT_FOUND). */
export const getApproval = (id: number) =>
  orNotFound(api.get<ApprovalRow>(`/approvals/${id}`, { demo: () => demoApproval(id) }));

/** POST /approvals/:id/approve { version, note? } (Owner; money asks for a fresh fingerprint, handled by the client). */
export const approveRequest = (id: number, version: number) =>
  api.post<ApprovalDecision>(`/approvals/${id}/approve`, { version }, { demo: () => demoApprove(id, version) });

/** POST /approvals/:id/reject { version, note } (note required, 3–300 characters: NOTE_MIN, NOTE_MAX). */
export const rejectRequest = (id: number, version: number, note: string) =>
  api.post<ApprovalDecision>(`/approvals/${id}/reject`, { version, note }, { demo: () => demoReject(id, version, note) });

export const ACTION_SHORT: Record<ApprovalAction, string> = {
  order_discount: 'Discount',
  phone_order: 'Phone order',
  refund: 'Refund',
  points: 'Points',
  courier_writeoff: 'Write-off',
  exchange_waiver: 'Exchange waiver',
};

export const ACTION_TONE: Record<ApprovalAction, Tone> = { order_discount: 'warn', phone_order: 'warn', refund: 'bad', points: 'ok', courier_writeoff: 'bad', exchange_waiver: 'warn' };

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

/** GET /catalog/pricing/:id?offset=. null when Growtize has no such batch. */
export const getPriceBatch = (id: number) => orNotFound(api.get<PriceBatch>(`/catalog/pricing/${id}`, { demo: () => demoPriceBatch(id) }));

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

/** GET /stock-repair/:id (Owner): one proposal, any state. null when Growtize has no such proposal (404 NOT_FOUND). */
export const getStockRepair = (id: number) =>
  orNotFound(api.get<RepairRow>(`/stock-repair/${id}`, { demo: () => demoStockRepair(id) }));

/** POST /stock-repair/:id/approve { version } */
export const approveStockRepair = (id: number, version: number) =>
  api.post<{ adjustmentId: number | null }>(`/stock-repair/${id}/approve`, { version }, { demo: () => demoRepairApprove(id, version) });

/** POST /stock-repair/:id/reject { version, note }: note is text or null, and the key is always sent (change 18). */
export const rejectStockRepair = (id: number, version: number, note: string | null) =>
  api.post<{ ok: true }>(`/stock-repair/${id}/reject`, { version, note: note?.trim() ? note.trim() : null }, { demo: ({ body }) => demoRepairReject(id, version, (body as { note: string | null }).note) });

/* ------------------------------------------------------------------ */
/* POST /owner/inbox/decide (§9.1): any card, by its source            */
/* ------------------------------------------------------------------ */

export type DecideAnswer = { done: { source: InboxSource; id: number }[]; failed: { source: InboxSource; id: number; reason: string }[] };

/** Approve or reject up to 50 cards; each is decided on its own (F; reject needs a note for approval requests). */
export const decideInbox = (decision: 'approve' | 'reject', items: Pick<InboxItem, 'source' | 'id' | 'version'>[], note?: string) =>
  api.post<DecideAnswer>(
    '/owner/inbox/decide',
    { decision, ...(note?.trim() ? { note: note.trim() } : {}), items: items.map(({ source, id, version }) => ({ source, id, version })) },
    { demo: () => demoDecide(decision, items) },
  );

/**
 * Decide one card on its own route; a campaign (which has none) through decide, where a card that failed becomes an
 * ACTION_NOT_ALLOWED with Growtize's reason. Never falls through to the approvals route for another source.
 */
export async function decideCard(it: InboxItem, decision: 'approve' | 'reject', note = ''): Promise<ApprovalDecision | null> {
  switch (it.source) {
    case 'approval':
      return decision === 'approve' ? approveRequest(it.id, it.version) : rejectRequest(it.id, it.version, note);
    case 'price_batch':
      if (decision === 'approve') await applyPriceBatch(it.id, it.version);
      else await discardPriceBatch(it.id, it.version);
      return null;
    case 'stock_repair':
      if (decision === 'approve') await approveStockRepair(it.id, it.version);
      else await rejectStockRepair(it.id, it.version, note || null);
      return null;
    case 'campaign': {
      const a = await decideInbox(decision, [it]);
      const failed = a.failed.find((f) => f.source === it.source && f.id === it.id);
      if (failed || !a.done.some((d) => d.source === it.source && d.id === it.id)) throw new ApiError(409, 'ACTION_NOT_ALLOWED', failed?.reason ?? 'It could not be done: open it in the portal to see why.');
      return null;
    }
  }
}

/** The owner's note on a decision (domain approvals.ts): 3–300 characters when required, at most 300 otherwise. */
export const NOTE_MIN = 3;
export const NOTE_MAX = 300;
export function noteProblem(note: string, need: 'required' | 'optional' | 'none'): string | null {
  const t = note.trim().replace(/\s+/g, ' ');
  if (need === 'required' && t.length < NOTE_MIN) return `Say why in a few words (at least ${NOTE_MIN} characters).`;
  if (t.length > NOTE_MAX) return `The note is ${t.length} characters; the most is ${NOTE_MAX}.`;
  return null;
}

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
  if (err?.code === 'TEXT_TOO_LONG' || err?.status === 422) return { text: err.message || 'Check the note and try again.', reload: false };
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
    case 'campaign':
      return ['Not now', 'Change the e-mail first', 'Wrong audience'];
  }
}

/** The note a reason chip fills in. */
export function reasonNote(reason: string): string {
  if (reason === 'Replace instead') return 'Send a replacement instead of a refund.';
  return `${reason}.`;
}

export function actionKind(a: ApprovalAction): InboxKind {
  return a === 'order_discount' || a === 'exchange_waiver' ? 'discount' : a === 'courier_writeoff' ? 'writeoff' : a;
}
