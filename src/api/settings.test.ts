import { api } from './client';
import { getAlerts, markAlertsRead, parseMobile, putAlertRules, putNotificationSettings, showMobile, type NotificationSettings } from './settings';

jest.mock('@/config', () => ({ API_BASE: 'https://portal.growtize.com/api/v2', DEMO: false }));
jest.mock('./client', () => ({ api: { get: jest.fn(async () => ({})), post: jest.fn(async () => ({})), put: jest.fn(async () => ({})), del: jest.fn(async () => undefined) } }));

const put = api.put as jest.Mock;
const get = api.get as jest.Mock;

describe('alerts and notification settings calls', () => {
  beforeEach(() => jest.clearAllMocks());

  it('never sends the read-only pushServer and emailTo back (Growtize’s PUT schema is strict)', async () => {
    const s: NotificationSettings = {
      push: true,
      whatsapp: true,
      email: true,
      quietFrom: '23:00',
      quietTo: '08:00',
      redBreaksThrough: true,
      briefAt: null,
      hideAmountsOnLockScreen: false,
      whatsappNumber: '3001234567',
      version: 4,
      pushServer: 'off',
      emailTo: ['owner@example.com'],
    };
    await putNotificationSettings(s);
    const [path, body] = put.mock.calls[0];
    expect(path).toBe('/owner/notification-settings');
    expect(body).toEqual({ push: true, whatsapp: true, email: true, quietFrom: '23:00', quietTo: '08:00', redBreaksThrough: true, briefAt: null, hideAmountsOnLockScreen: false, whatsappNumber: '3001234567', version: 4 });
  });

  it('reads and writes the owner’s WhatsApp number as 03xx-xxxxxxx, sent as Growtize keeps it', () => {
    expect(showMobile('3001234567')).toBe('0300-1234567');
    expect(showMobile(null)).toBe('');
    expect(parseMobile('0300-1234567')).toBe('3001234567');
    expect(parseMobile('+92 300 1234567')).toBe('3001234567');
    expect(parseMobile('')).toBeNull();
    expect(parseMobile('042-1234567')).toBeUndefined();
    expect(parseMobile('0300-123')).toBeUndefined();
  });

  it('pages alerts by id with a limit of 1 to 100', async () => {
    await getAlerts('money', 41, 500);
    expect(get.mock.calls[0][0]).toBe('/owner/alerts');
    expect(get.mock.calls[0][1].query).toEqual({ kind: 'money', before: 41, limit: 100 });
  });

  it('marks read by ids or up to an alert id', async () => {
    await markAlertsRead({ upTo: 41 });
    expect((api.post as jest.Mock).mock.calls[0].slice(0, 2)).toEqual(['/owner/alerts/read', { upTo: 41 }]);
  });

  it('sends only the rules that change, with the version', async () => {
    await putAlertRules([{ key: 'sales_below_normal', on: true, time: '17:00' }], 3);
    expect(put.mock.calls[0].slice(0, 2)).toEqual(['/owner/alert-rules', { rules: [{ key: 'sales_below_normal', on: true, time: '17:00' }], version: 3 }]);
  });
});
