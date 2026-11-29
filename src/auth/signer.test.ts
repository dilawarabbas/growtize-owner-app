import { signer } from './signer';

jest.mock('@/config', () => ({ DEMO: false }));

const mockBio = {
  isSensorAvailable: jest.fn(),
  deleteKeys: jest.fn(),
  createKeys: jest.fn(),
  createSignature: jest.fn(),
};
jest.mock('react-native-biometrics', () => ({
  __esModule: true,
  default: jest.fn().mockImplementation(() => mockBio),
}));

describe('the Keystore signer (react-native-biometrics)', () => {
  beforeEach(() => Object.values(mockBio).forEach((f) => f.mockReset()));

  it('makes a fresh RS256 key and sends its public key as one unbroken base64 string', async () => {
    mockBio.isSensorAvailable.mockResolvedValue({ available: true, biometryType: 'Biometrics' });
    mockBio.deleteKeys.mockResolvedValue({ keysDeleted: true });
    mockBio.createKeys.mockResolvedValue({ publicKey: 'MIIBIjAN\nBgkqhkiG\n9w0BAQEF\n' });
    await expect(signer.createKey()).resolves.toEqual({ publicKey: 'MIIBIjANBgkqhkiG9w0BAQEF', algorithm: 'RS256' });
    // the old key goes first, so Growtize never sees two keys for one session
    expect(mockBio.deleteKeys.mock.invocationCallOrder[0]).toBeLessThan(mockBio.createKeys.mock.invocationCallOrder[0]!);
  });

  it('refuses when the phone has no fingerprint', async () => {
    mockBio.isSensorAvailable.mockResolvedValue({ available: false });
    await expect(signer.createKey()).rejects.toMatchObject({ code: 'NO_FINGERPRINT' });
    expect(mockBio.createKeys).not.toHaveBeenCalled();
  });

  it('signs the challenge text behind the fingerprint prompt', async () => {
    mockBio.createSignature.mockResolvedValue({ success: true, signature: 'c2ln\nbmVk\n' });
    await expect(signer.sign('gzc_abc', 'Confirm refund')).resolves.toBe('c2lnbmVk');
    expect(mockBio.createSignature).toHaveBeenCalledWith({ promptMessage: 'Confirm refund', payload: 'gzc_abc', cancelButtonText: 'Cancel' });
  });

  it('answers null when the person cancels', async () => {
    mockBio.createSignature.mockResolvedValue({ success: false, error: 'User cancellation' });
    await expect(signer.sign('gzc_abc', 'Confirm')).resolves.toBeNull();
  });

  it('asks for a new sign-in when the fingerprints on the phone changed', async () => {
    mockBio.createSignature.mockRejectedValue(new Error('Key permanently invalidated'));
    await expect(signer.sign('gzc_abc', 'Confirm')).rejects.toMatchObject({ code: 'KEY_INVALIDATED' });
  });
});
