import * as LocalAuthentication from 'expo-local-authentication';
import { DEMO } from '@/config';
import { ApiError } from '@/api/client';

/**
 * The fingerprint-bound signing key (step-up, plan §7).
 *
 * Needed: a key pair created in the Android Keystore with "user authentication required", so it can sign only right
 * after a fingerprint (BiometricPrompt with a CryptoObject). Expo's own modules do not expose this, so it needs a native
 * module in the development build. Until that is chosen and added (see docs/SECURITY.md), live builds refuse money
 * actions rather than pretend; demo builds sign with a fixed value after a real fingerprint prompt.
 */
export interface Signer {
  createKey(): Promise<{ publicKey: string; algorithm: 'ES256' | 'RS256' }>;
  /** Shows the fingerprint prompt and signs; null when the person cancels. */
  sign(challenge: string, reason: string): Promise<string | null>;
}

const demoSigner: Signer = {
  async createKey() {
    return { publicKey: 'demo-public-key', algorithm: 'ES256' };
  },
  async sign(challenge, reason) {
    const r = await LocalAuthentication.authenticateAsync({ promptMessage: reason, biometricsSecurityLevel: 'strong', disableDeviceFallback: true, cancelLabel: 'Cancel' });
    // an emulator without a fingerprint still lets the demo go on; a cancel does not
    const ok = r.success || r.error === 'not_available' || r.error === 'not_enrolled';
    return ok ? `demo-signature:${challenge}` : null;
  },
};

const missingSigner: Signer = {
  async createKey() {
    throw new ApiError(0, 'SIGNER_MISSING', 'Fingerprint signing is not in this build yet.');
  },
  async sign() {
    throw new ApiError(0, 'SIGNER_MISSING', 'Fingerprint signing is not in this build yet.');
  },
};

export const signer: Signer = DEMO ? demoSigner : missingSigner;
