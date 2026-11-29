import { createContext, useCallback, useContext, useEffect, useMemo, useRef, useState, type ReactNode } from 'react';
import { AppState, Platform } from 'react-native';
import Constants from 'expo-constants';
import { useQueryClient } from '@tanstack/react-query';
import { LOCK_AFTER_MS } from '@/config';
import { setClientHooks } from '@/api/client';
import * as authApi from '@/api/auth';
import { session } from './session';
import * as bio from './biometrics';
import { forgetPushToken } from '@/lib/push';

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
      await Promise.all([session.clear(), forgetPushToken().catch(() => undefined)]);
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
      refresh: async () => {
        const rt = await session.refreshToken();
        if (!rt) return false;
        try {
          const t = await authApi.refresh(rt);
          session.setAccess(t.accessToken, t.accessExpiresAt);
          await session.setRefreshToken(t.refreshToken);
          return true;
        } catch {
          return false;
        }
      },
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
        const r = await authApi.signIn(username.trim(), password, device);
        session.setAccess(r.accessToken, r.accessExpiresAt);
        await session.setRefreshToken(r.refreshToken);
        setMe(r.me);
        setEndedWhy(null);
        setStatus(await nextStep(r.mustChangePassword));
      },
      async setNewPassword(current, next) {
        const t = await authApi.changePassword(current, next);
        session.setAccess(t.accessToken, t.accessExpiresAt);
        await session.setRefreshToken(t.refreshToken);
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
