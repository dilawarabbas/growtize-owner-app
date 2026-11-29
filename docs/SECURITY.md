# Security

Growtize Pulse can approve refunds, apply prices and mark money received, so it is treated as the most powerful device in
the business (plan §7).

## Sessions

- Sign-in: `POST /auth/device/sign-in` (owner only). The answer's tokens are checked with zod before use.
- The **access token** (about 15 minutes) is kept in memory only. The **refresh token** is in `expo-secure-store`
  (Android Keystore-encrypted SharedPreferences), rotated on every refresh; Growtize ends the device session if an old
  one is reused.
- One refresh at a time (`src/api/client.ts`); a refresh that fails ends the session and shows "You were signed out".
- **Session length (owner decision, 29-11-2026: "once signed in, leave it")**: a phone session has no idle or absolute
  limit. It ends only on sign-out, a password change or reset, a role change or disable, ending it from Devices (app or
  portal), or refresh-token reuse. The fingerprint lock on opening and on money actions is what protects a lost phone.
- The app locks after 5 minutes in the background and opens only with the fingerprint (`src/auth/AuthProvider.tsx`).
- Android backup of the secure store is off (`configureAndroidBackup: false`), so tokens never leave the phone in a
  backup.
- The API address is fixed in the code (`src/config.ts`); release builds cannot be pointed elsewhere.

## Fingerprint before money moves (step-up)

Growtize answers `403 FINGERPRINT_NEEDED` to a money action unless this session proved a fingerprint in the last 15
minutes. The client then runs the step-up and retries once (`src/auth/biometrics.ts`):

1. `POST /auth/device/challenge` → a one-use challenge.
2. The fingerprint unlocks a **Keystore key that can only be used after user authentication** and signs the challenge.
3. `POST /auth/device/confirm` with the signature (base64; ES256 over the UTF-8 challenge text, DER as Android's
   `SHA256withECDSA` gives it; one try per challenge, a wrong one answers `403 FINGERPRINT_FAILED`); Growtize verifies it with the public key registered at set-up
   (`POST /auth/device/key`: the X.509 SubjectPublicKeyInfo in base64, once per session).

**Open item:** Expo's own modules show the fingerprint prompt (`expo-local-authentication`) but cannot sign with a
biometric-bound Keystore key. Step 2 needs a native module in the development build (BiometricPrompt with a
CryptoObject; for example `react-native-biometrics`'s `createKeys` / `createSignature`, or a small Expo module of our
own). Until it is added, `src/auth/signer.ts` refuses in live builds (money actions say "Fingerprint signing is not in
this build yet") and only demo builds go through. Choose and add it before the first live build.

## Notifications

- Push tokens are registered per device session (`POST /owner/push-tokens`) and removed when the session ends.
- Alert texts come from Growtize and carry no customer names or phones; the owner can also hide amounts on the lock
  screen.
- Firebase Cloud Messaging needs the project's `google-services.json` in the build (not committed; supply it through EAS
  secrets).
