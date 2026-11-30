import { ApiError, api } from './client';
import { ACTION_SHORT, actionKind, getApproval, getStockRepair, inboxAmount, rejectStockRepair, reviewRoute, type InboxItem } from './approvals';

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
