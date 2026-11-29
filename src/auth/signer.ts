import * as LocalAuthentication from 'expo-local-authentication';
import ReactNativeBiometrics from 'react-native-biometrics';
import { DEMO } from '@/config';
import { ApiError } from '@/api/client';

/**
 * The fingerprint-bound signing key (step-up, plan §7; Growtize contract §1, change 8).
 *
 * react-native-biometrics (owner's choice, 29-11-2026) makes an RSA-2048 key pair in the Android Keystore with "user
 * authentication required", and signs only behind BiometricPrompt with a CryptoObject, so a signature proves a
 * fingerprint. Growtize's contract takes exactly this: publicKey = X.509 SubjectPublicKeyInfo in base64
 * (`getPublicKey().getEncoded()`), algorithm RS256 (SHA256withRSA, PKCS#1 v1.5), signature = base64 over the UTF-8 bytes
 * of the challenge. Fingerprint only (Class 3 "strong"); the device PIN does not count.
 */
export interface Signer {
  createKey(): Promise<{ publicKey: string; algorithm: 'ES256' | 'RS256' }>;
  /** Shows the fingerprint prompt and signs; null when the person cancels. */
  sign(challenge: string, reason: string): Promise<string | null>;
}

/** Android's Base64.DEFAULT wraps lines; Growtize expects one unbroken base64 string. */
const unwrap = (b64: string) => b64.replace(/\s+/g, '');

/** Created on first use, so the native module is only touched when a fingerprint is really needed. */
let instance: ReactNativeBiometrics | null = null;
const bio = () => (instance ??= new ReactNativeBiometrics({ allowDeviceCredentials: false }));

const keystoreSigner: Signer = {
  async createKey() {
    const { available } = await bio().isSensorAvailable();
    if (!available) throw new ApiError(0, 'NO_FINGERPRINT', 'Set up a fingerprint in Android settings first.');
    // a fresh key for each sign-in: Growtize takes one key per device session (409 KEY_ALREADY_SET)
    await bio().deleteKeys();
    const { publicKey } = await bio().createKeys();
    return { publicKey: unwrap(publicKey), algorithm: 'RS256' };
  },
  async sign(challenge, reason) {
    try {
      const r = await bio().createSignature({ promptMessage: reason, payload: challenge, cancelButtonText: 'Cancel' });
      if (r.success && r.signature) return unwrap(r.signature);
      return null; // "User cancellation"
    } catch (e) {
      const msg = String((e as { message?: string })?.message ?? e);
      // Android invalidates the key when fingerprints are added or removed; a new sign-in makes a new one
      if (/invalidated|KeyPermanentlyInvalidated|Key user not authenticated|not found/i.test(msg)) {
        throw new ApiError(0, 'KEY_INVALIDATED', 'The fingerprints on this phone changed. Sign out and sign in again to confirm money actions.');
      }
      if (/lockout|too many attempts/i.test(msg)) throw new ApiError(0, 'FINGERPRINT_LOCKOUT', 'Too many tries. Wait a moment, then try again.');
      throw new ApiError(0, 'FINGERPRINT_ERROR', msg);
    }
  },
};

/** Demo builds: a real fingerprint prompt, a fixed signature (Growtize is not called in demo mode). */
const demoSigner: Signer = {
  async createKey() {
    return { publicKey: 'demo-public-key', algorithm: 'RS256' };
  },
  async sign(challenge, reason) {
    const r = await LocalAuthentication.authenticateAsync({ promptMessage: reason, biometricsSecurityLevel: 'strong', disableDeviceFallback: true, cancelLabel: 'Cancel' });
    // an emulator without a fingerprint still lets the demo go on; a cancel does not
    const ok = r.success || r.error === 'not_available' || r.error === 'not_enrolled';
    return ok ? `demo-signature:${challenge}` : null;
  },
};

export const signer: Signer = DEMO ? demoSigner : keystoreSigner;
