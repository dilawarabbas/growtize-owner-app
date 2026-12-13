import { ApiError, api } from './client';
import { ACTION_SHORT, INBOX_KINDS, INBOX_LABEL, actionKind, decideCard, decisionProblem, getApproval, getStockRepair, inboxAmount, inboxReason, inboxWaiting, noteProblem, rejectReasons, rejectStockRepair, reviewRoute, type InboxItem } from './approvals';

jest.mock('@/config', () => ({ API_BASE: 'https://portal.growtize.com/api/v2', DEMO: false }));
jest.mock('./client', () => {
  const actual = jest.requireActual('./client');
  return { ...actual, api: { get: jest.fn(), post: jest.fn(async () => ({ ok: true })), put: jest.fn(), del: jest.fn() } };
});

const get = api.get as jest.Mock;
const post = api.post as jest.Mock;

describe('approvals calls', () => {
  beforeEach(() => jest.clearAllMocks());

  it('reads one request and one stock repair directly (GET /approvals/:id, /stock-repair/:id)', async () => {
    get.mockResolvedValueOnce({ id: 7 }).mockResolvedValueOnce({ id: 12 });
    await expect(getApproval(7)).resolves.toEqual({ id: 7 });
    await expect(getStockRepair(12)).resolves.toEqual({ id: 12 });
    expect(get.mock.calls.map((c) => c[0])).toEqual(['/approvals/7', '/stock-repair/12']);
  });

  it('says not found (null) on 404 NOT_FOUND, but still fails for any other error', async () => {
    get.mockRejectedValueOnce(new ApiError(404, 'NOT_FOUND', 'There is no such request.'));
    await expect(getApproval(7)).resolves.toBeNull();
    get.mockRejectedValueOnce(new ApiError(404, 'HTTP_404', 'Cannot GET'));
    await expect(getStockRepair(12)).rejects.toMatchObject({ code: 'HTTP_404' });
  });

  it('rejects a stock repair with { version, note }, the note key always there (text or null)', async () => {
    await rejectStockRepair(12, 3, '  ');
    await rejectStockRepair(12, 3, 'Count it again.');
    expect(post.mock.calls.map((c) => c.slice(0, 2))).toEqual([
      ['/stock-repair/12/reject', { version: 3, note: null }],
      ['/stock-repair/12/reject', { version: 3, note: 'Count it again.' }],
    ]);
  });

  it('shows each kind’s amount as §2 defines it', () => {
    expect(inboxAmount({ kind: 'points', amount: '750', unit: 'points' })).toBe('750 pts');
    expect(inboxAmount({ kind: 'discount', amount: '800.00', unit: 'rupees' })).toMatch(/800 off$/);
    // null on a stock card: a repair to investigate, no figure yet (Growtize 13-12-2026); 0 is a real "no change"
    expect(inboxAmount({ kind: 'stock', amount: null, unit: 'rupees' })).toBe('value not set');
    expect(inboxAmount({ kind: 'stock', amount: '0.00', unit: 'rupees' })).toMatch(/Rs 0/);
    expect(inboxAmount({ kind: 'stock', amount: '-1200.00', unit: 'rupees' })).toMatch(/1,200/);
    expect(inboxAmount({ kind: 'stock', amount: '-6820.00', unit: 'rupees' })).toMatch(/^−Rs/);
    expect(inboxAmount({ kind: 'price', amount: '38000.00', unit: 'rupees' })).toMatch(/^\+Rs.*\/mo$/);
  });

  it('opens a price batch or stock repair card through its link', () => {
    const card = { source: 'stock_repair', id: 12, kind: 'stock', amount: '-1.00', unit: 'rupees', link: { screen: 'stock_repair', id: 12 } } as InboxItem;
    expect(reviewRoute(card)).toEqual({ pathname: '/stock-repair/[id]', params: { id: '12' } });
  });
});

describe('approval kinds', () => {
  it('files an exchange waiver under Discount, with its own label (contract §2)', () => {
    expect(actionKind('exchange_waiver')).toBe('discount');
    expect(actionKind('order_discount')).toBe('discount');
    expect(actionKind('courier_writeoff')).toBe('writeoff');
    expect(ACTION_SHORT.exchange_waiver).toBe('Exchange waiver');
  });
});

describe('campaigns in the inbox (contract §9.2, growtize-node #238)', () => {
  beforeEach(() => jest.clearAllMocks());
  const campaign = { source: 'campaign', id: 7, version: 3, kind: 'campaign', storeId: 2, store: 'Aansa', title: 'Winter honey', amount: '1240', unit: 'people', reason: 'Goes on 2026-12-14T04:00:00.000Z', askedBy: 'ayesha', askedAt: '2026-12-13T05:00:00.000Z', needsFingerprint: true, link: { screen: 'campaign', id: 7 } } as InboxItem;

  it('has a label, reject reasons and a count for a campaign', () => {
    expect(INBOX_KINDS).toContain('campaign');
    expect(INBOX_LABEL.campaign).toBe('Campaign');
    expect(rejectReasons('campaign').length).toBeGreaterThan(0);
    expect(inboxWaiting({ counts: { refund: 1, discount: 0, phone_order: 0, points: 0, writeoff: 0, price: 0, stock: 0, campaign: 2 } })).toBe(3);
  });

  it('shows the audience as people, not rupees', () => {
    expect(inboxAmount(campaign)).toBe('1,240 people');
  });

  it('shows when it goes in Pakistan time, not raw UTC', () => {
    expect(inboxReason(campaign)).toBe('Goes on 14-12-2026 09:00');
    expect(inboxReason({ ...campaign, reason: 'Goes at the next send slot' })).toBe('Goes at the next send slot');
  });

  it('approves and rejects a campaign through POST /owner/inbox/decide, never the approvals route', async () => {
    post.mockResolvedValueOnce({ done: [{ source: 'campaign', id: 7 }], failed: [] });
    await decideCard(campaign, 'approve');
    post.mockResolvedValueOnce({ done: [{ source: 'campaign', id: 7 }], failed: [] });
    await decideCard(campaign, 'reject', '');
    expect(post.mock.calls.map((c) => c.slice(0, 2))).toEqual([
      ['/owner/inbox/decide', { decision: 'approve', items: [{ source: 'campaign', id: 7, version: 3 }] }],
      ['/owner/inbox/decide', { decision: 'reject', items: [{ source: 'campaign', id: 7, version: 3 }] }],
    ]);
  });

  it('turns a card that failed into an error with Growtize’s reason', async () => {
    post.mockResolvedValueOnce({ done: [], failed: [{ source: 'campaign', id: 7, reason: 'It was already cancelled.' }] });
    await expect(decideCard(campaign, 'approve')).rejects.toMatchObject({ code: 'ACTION_NOT_ALLOWED', message: 'It was already cancelled.' });
  });

  it('decides the other cards on their own routes, as before', async () => {
    await decideCard({ ...campaign, source: 'approval', kind: 'refund', unit: 'rupees', id: 101, version: 1 }, 'approve');
    await decideCard({ ...campaign, source: 'stock_repair', kind: 'stock', unit: 'rupees', id: 12, version: 2 }, 'reject', '');
    expect(post.mock.calls.map((c) => c[0])).toEqual(['/approvals/101/approve', '/stock-repair/12/reject']);
  });
});

describe('reject notes (domain approvals.ts: 3–300 characters)', () => {
  it('needs 3 to 300 characters for a request, at most 300 when optional', () => {
    expect(noteProblem('ok', 'required')).toMatch(/3/);
    expect(noteProblem('Too much off.', 'required')).toBeNull();
    expect(noteProblem('x'.repeat(301), 'required')).toMatch(/300/);
    expect(noteProblem('', 'optional')).toBeNull();
    expect(noteProblem('x'.repeat(301), 'optional')).toMatch(/300/);
  });

  it('keeps the sheet open when Growtize refuses the note itself', () => {
    expect(decisionProblem(new ApiError(422, 'TEXT_TOO_LONG', 'The note is 320 characters; the most is 300.')).reload).toBe(false);
  });
});
