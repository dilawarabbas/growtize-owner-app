import * as LocalAuthentication from 'expo-local-authentication';
import { DEMO } from '@/config';
import { ApiError } from '@/api/client';
import * as authApi from '@/api/auth';
import { signer } from './signer';

/** Android only: fingerprint (Class 3 "strong" biometrics), no device-PIN fallback for the owner. */
const OPTIONS = { biometricsSecurityLevel: 'strong', disableDeviceFallback: true, cancelLabel: 'Cancel' } as const;

export async function fingerprintAvailable(): Promise<{ ok: boolean; why?: 'no_hardware' | 'not_enrolled' }> {
  if (DEMO) return { ok: true };
  if (!(await LocalAuthentication.hasHardwareAsync())) return { ok: false, why: 'no_hardware' };
  if (!(await LocalAuthentication.isEnrolledAsync())) return { ok: false, why: 'not_enrolled' };
  return { ok: true };
}

/** Opens the app. Returns false when the person cancels. */
export async function unlock(): Promise<boolean> {
  if (DEMO) return true;
  const r = await LocalAuthentication.authenticateAsync({ ...OPTIONS, promptMessage: 'Unlock Growtize Pulse', promptSubtitle: 'Touch the fingerprint sensor' });
  return r.success;
}

/** After sign-in: make the fingerprint-bound key and give Growtize its public half. */
export async function enrol(): Promise<void> {
  const { publicKey, algorithm } = await signer.createKey();
  await authApi.registerKey(publicKey, algorithm);
}

/**
 * Before money moves: Growtize sends a challenge, the fingerprint unlocks the Keystore key that signs it, Growtize checks
 * the signature and trusts this session for 15 minutes. The server decides; the app only proves the fingerprint.
 */
export async function stepUp(reason = 'Confirm with your fingerprint'): Promise<void> {
  const { challenge } = await authApi.challenge();
  const signature = await signer.sign(challenge, reason);
  if (!signature) throw new ApiError(403, 'FINGERPRINT_CANCELLED', 'Cancelled.');
  await authApi.confirm(challenge, signature);
}
