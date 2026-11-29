import { createContext, useCallback, useContext, useEffect, useMemo, useRef, useState, type ReactNode } from 'react';
import { AppState, Platform } from 'react-native';
import Constants from 'expo-constants';
import { useQueryClient } from '@tanstack/react-query';
import { LOCK_AFTER_MS } from '@/config';
import { ApiError, setClientHooks } from '@/api/client';
import * as authApi from '@/api/auth';
import { session } from './session';
import * as bio from './biometrics';
import { forgetPushToken, registerPushForNewSession } from '@/lib/push';

/**
 * Where the person is in signing in. The router follows this (src/app/_layout.tsx → AuthGate):
 * booting → splash · signedOut → password sign-in · newPassword → choose one · fingerprintSetup → turn it on ·
 * notifications → allow them · locked → fingerprint unlock · ready → the app · sessionEnded → signed out screen.
 */
export type AuthStatus = 'booting' | 'signedOut' | 'newPassword' | 'fingerprintSetup' | 'notifications' | 'locked' | 'ready' | 'sessionEnded';

type Ctx = {
  status: AuthStatus;
  me: authApi.Me | null;
  endedWhy: 'expired' | 'revoked' | 'signedOut' | null;
  signIn: (username: string, password: string) => Promise<void>;
  setNewPassword: (current: string, next: string) => Promise<void>;
  enableFingerprint: () => Promise<void>;
  notificationsDone: () => Promise<void>;
  unlock: () => Promise<boolean>;
  signOut: () => Promise<void>;
  goToSignIn: () => void;
};

const AuthContext = createContext<Ctx | null>(null);

export function useAuth(): Ctx {
  const c = useContext(AuthContext);
  if (!c) throw new Error('useAuth outside AuthProvider');
  return c;
}

/*
 * Tokens. Growtize rotates the refresh token on every use and ends the session when one is presented twice (change 22),
 * so the only refresh is refreshTokens, and the only caller is the API client (src/api/client.ts), which runs one at a
 * time and makes every other call wait for it. Nothing here refreshes by itself: unlock reads /auth/me through the client
 * like any screen. Sign-in, a new password and the session's end replace the tokens without a refresh; `epoch` counts
 * those, so a refresh still on its way with the old session's token cannot store its answer over the new tokens.
 */
let epoch = 0;

/** New tokens from a sign-in or a password change (not a refresh). */
async function storeSession(t: authApi.Tokens): Promise<void> {
  epoch += 1;
  session.setAccess(t.accessToken, t.accessExpiresAt);
  await session.setRefreshToken(t.refreshToken);
}

/**
 * The client's refresh hook: one refresh-token rotation. true when there is an access token to retry with; false when
 * Growtize refused (the person must sign in again). No connection is thrown, so the call fails as offline and the
 * session is kept.
 */
export async function refreshTokens(): Promise<boolean> {
  const started = epoch;
  const rt = await session.refreshToken();
  if (!rt) return false;
  try {
    const t = await authApi.refresh(rt);
    // the tokens were replaced meanwhile (sign-in, new password): keep those, this answer belongs to the old session
    if (started !== epoch) return session.access() !== null;
    session.setAccess(t.accessToken, t.accessExpiresAt);
    await session.setRefreshToken(t.refreshToken);
    return true;
  } catch (e) {
    if (started !== epoch) return session.access() !== null;
    if (e instanceof ApiError && e.code === 'NETWORK') throw e;
    return false;
  }
}

/**
 * Change the password from the phone. Growtize ends every session and answers new tokens for a new device session on
 * this phone (change 2); the push token went with the old session (change 25), so it is registered again.
 */
export async function changePasswordHere(current: string, next: string): Promise<void> {
  const t = await authApi.changePassword(current, next);
  await storeSession(t);
  await registerPushForNewSession();
}

/** The session ended or was signed out: forget the tokens and the sent push token (Growtize dropped it too). */
async function clearSession(): Promise<void> {
  epoch += 1;
  await Promise.all([session.clear(), forgetPushToken().catch(() => undefined)]);
}

/** A new sign-in: a new device session (any earlier one on this phone ended, and its push token with it). */
export async function signInHere(username: string, password: string, device: { id: string; name: string; model: string }): Promise<authApi.SignInResult> {
  const r = await authApi.signIn(username, password, device);
  await storeSession(r);
  await forgetPushToken().catch(() => undefined);
  return r;
}

async function nextStep(mustChangePassword: boolean): Promise<AuthStatus> {
  if (mustChangePassword) return 'newPassword';
  if (!(await session.fingerprintEnrolled())) return 'fingerprintSetup';
  if (!(await session.notificationsAsked())) return 'notifications';
  return 'ready';
}

export function AuthProvider({ children }: { children: ReactNode }) {
  const [status, setStatus] = useState<AuthStatus>('booting');
  const [me, setMe] = useState<authApi.Me | null>(null);
  const [endedWhy, setEndedWhy] = useState<Ctx['endedWhy']>(null);
  const qc = useQueryClient();
  const backgroundAt = useRef<number | null>(null);

  const endSession = useCallback(
    async (why: 'expired' | 'revoked' | 'signedOut') => {
      // Growtize drops the push token with the session, so the next sign-in sends it again
      await clearSession();
      qc.clear();
      setMe(null);
      setEndedWhy(why);
      setStatus(why === 'signedOut' ? 'signedOut' : 'sessionEnded');
    },
    [qc],
  );

  // the API client asks these when a token expires, Growtize wants a fingerprint, or the session ended
  useEffect(() => {
    setClientHooks({
      refresh: refreshTokens,
      stepUp: () => bio.stepUp(),
      sessionEnded: (why) => void endSession(why),
    });
  }, [endSession]);

  // first launch of this run: a stored session means "locked" (fingerprint to open); none means sign in
  useEffect(() => {
    (async () => {
      const rt = await session.refreshToken();
      const enrolled = await session.fingerprintEnrolled();
      setStatus(rt && enrolled ? 'locked' : 'signedOut');
    })().catch(() => setStatus('signedOut'));
  }, []);

  // lock again after LOCK_AFTER_MS in the background
  useEffect(() => {
    const sub = AppState.addEventListener('change', (s) => {
      if (s === 'background') backgroundAt.current = Date.now();
      if (s === 'active' && backgroundAt.current && Date.now() - backgroundAt.current > LOCK_AFTER_MS) {
        setStatus((cur) => (cur === 'ready' ? 'locked' : cur));
      }
      if (s === 'active') backgroundAt.current = null;
    });
    return () => sub.remove();
  }, []);

  const value = useMemo<Ctx>(
    () => ({
      status,
      me,
      endedWhy,
      async signIn(username, password) {
        const device = {
          id: await session.deviceId(),
          name: `${Constants.deviceName ?? 'Android phone'} · Growtize Pulse`,
          model: `${Platform.OS} ${String(Platform.Version)}`,
        };
        const r = await signInHere(username.trim(), password, device);
        setMe(r.me);
        setEndedWhy(null);
        setStatus(await nextStep(r.mustChangePassword));
      },
      async setNewPassword(current, next) {
        await changePasswordHere(current, next);
        setMe((m) => (m ? { ...m, mustChangePassword: false } : m));
        setStatus(await nextStep(false));
      },
      async enableFingerprint() {
        await bio.enrol();
        await session.setFingerprintEnrolled(true);
        setStatus(await nextStep(false));
      },
      async notificationsDone() {
        await session.setNotificationsAsked();
        setStatus('ready');
      },
      async unlock() {
        if (!(await bio.unlock())) return false;
        try {
          // through the client like any call: if it needs a refresh it joins the one already running, if any
          const m = await authApi.me();
          setMe(m);
          setStatus(await nextStep(m.mustChangePassword));
        } catch (e) {
          if ((e as { code?: string }).code === 'NETWORK') setStatus('ready'); // offline: open with what is cached
          else throw e;
        }
        return true;
      },
      async signOut() {
        try {
          await authApi.signOut();
        } catch {
          /* signed out locally either way */
        }
        await endSession('signedOut');
      },
      goToSignIn() {
        setStatus('signedOut');
      },
    }),
    [status, me, endedWhy, endSession],
  );

  return <AuthContext.Provider value={value}>{children}</AuthContext.Provider>;
}
