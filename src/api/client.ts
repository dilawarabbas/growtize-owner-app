import { API_BASE, DEMO } from '@/config';
import { session } from '@/auth/session';

/** Growtize answers errors as problem+json: { type, title, status, code, detail?, fields? }. */
export class ApiError extends Error {
  constructor(
    public status: number,
    public code: string,
    message: string,
    public fields?: Record<string, unknown>,
  ) {
    super(message);
    this.name = 'ApiError';
  }
}

type Query = Record<string, string | number | boolean | null | undefined>;

export type RequestOptions<T> = {
  query?: Query;
  body?: unknown;
  /** The design's sample answer, used only in demo mode. */
  demo?: (ctx: { query: Query; body: unknown }) => T;
  /** false for the calls that create a session (sign-in, refresh). */
  auth?: boolean;
  /**
   * A 401 here is an answer about what was sent (a wrong current password), not an expired session:
   * no refresh, and the person stays signed in.
   */
  unauthorizedIsAnswer?: boolean;
  /**
   * Ask for the fingerprint before this call, every time, even while Growtize still trusts the session from an earlier
   * step-up (15 minutes): each Send money and each confirm of its code (owner, 10-12-2026). Cancelled = nothing is sent.
   */
  freshFingerprint?: boolean;
};

/**
 * Hooks the auth layer plugs in (kept here as functions so the client does not import the auth provider):
 * refresh the access token once, ask for the fingerprint (step-up), and say the session has ended.
 */
type Hooks = {
  refresh: () => Promise<boolean>;
  stepUp: () => Promise<void>;
  sessionEnded: (why: 'expired' | 'revoked') => void;
};
let hooks: Hooks = {
  refresh: async () => false,
  stepUp: async () => {
    throw new ApiError(403, 'FINGERPRINT_NEEDED', 'Confirm with your fingerprint first.');
  },
  sessionEnded: () => undefined,
};
export function setClientHooks(h: Hooks) {
  hooks = h;
}

let refreshing: Promise<boolean> | null = null;
/**
 * One refresh at a time: parallel calls that all got 401 wait for the same refresh. Growtize rotates the refresh token
 * on every use and ends the session when one is presented twice (contract change 22), so this is the app's only way to
 * a refresh (the auth layer's hook is never called from anywhere else).
 */
function refreshOnce(): Promise<boolean> {
  refreshing ??= hooks.refresh().finally(() => {
    refreshing = null;
  });
  return refreshing;
}

function qs(q?: Query): string {
  if (!q) return '';
  const p = Object.entries(q).filter(([, v]) => v !== undefined && v !== null && v !== '');
  return p.length ? '?' + p.map(([k, v]) => `${encodeURIComponent(k)}=${encodeURIComponent(String(v))}`).join('&') : '';
}

async function toError(res: Response): Promise<ApiError> {
  let body: { code?: string; title?: string; detail?: string; fields?: Record<string, unknown>; reference?: string } = {};
  try {
    body = (await res.json()) as typeof body;
  } catch {
    /* not JSON */
  }
  let message = body.detail ?? body.title ?? 'Something went wrong.';
  // a server fault carries the request id as `reference`: show it, so a screenshot can be found in Growtize's log
  if (body.reference) {
    message = body.title ?? 'Something went wrong.';
    if (!message.includes(body.reference)) message += ` (reference ${body.reference})`;
  }
  return new ApiError(res.status, body.code ?? `HTTP_${res.status}`, message, body.fields);
}

/** X-Request-Id for one call (Growtize keeps 8–64 of A–Z a–z 0–9 . _ -); for tracing only, not a secret. */
function requestId(): string {
  return 'p-' + Date.now().toString(36) + Math.random().toString(36).slice(2, 10);
}

const sleep = (ms: number) => new Promise((r) => setTimeout(r, ms));

export async function request<T>(method: 'GET' | 'POST' | 'PUT' | 'PATCH' | 'DELETE', path: string, opts: RequestOptions<T> = {}): Promise<T> {
  if (opts.freshFingerprint) await hooks.stepUp();
  if (DEMO) {
    if (!opts.demo) throw new ApiError(404, 'NOT_IN_DEMO', `No sample data for ${method} ${path}.`);
    await sleep(250);
    return opts.demo({ query: opts.query ?? {}, body: opts.body });
  }

  const url = API_BASE + path + qs(opts.query);
  /** the access token the last send carried */
  let sentWith: string | null = null;
  // one id per call: a retry after a refresh or the fingerprint keeps it, so the log shows them together
  const id = requestId();
  const send = async (): Promise<Response> => {
    const headers: Record<string, string> = { Accept: 'application/json', 'X-Request-Id': id };
    // multipart (a file with the call): fetch sets the boundary itself
    const form = typeof FormData !== 'undefined' && opts.body instanceof FormData;
    if (opts.body !== undefined && !form) headers['Content-Type'] = 'application/json';
    const token = opts.auth === false ? null : session.access();
    sentWith = token;
    if (token) headers.Authorization = `Bearer ${token}`;
    try {
      return await fetch(url, { method, headers, body: opts.body === undefined ? undefined : form ? (opts.body as FormData) : JSON.stringify(opts.body) });
    } catch {
      throw new ApiError(0, 'NETWORK', 'No connection.');
    }
  };

  if (opts.auth !== false && !session.access()) await refreshOnce();
  let res = await send();

  // Growtize's 401 codes (contract §4): TOKEN_EXPIRED → one refresh is enough; SIGN_IN_REQUIRED or
  // BEARER_NOT_ALLOWED → the password is needed again
  if (res.status === 401 && opts.auth !== false && !opts.unauthorizedIsAnswer) {
    const first = await toError(res.clone());
    if (first.code === 'TOKEN_EXPIRED') {
      // another call refreshed while this one was on its way: retry with the new token, no second refresh
      const now = session.access();
      if ((now !== null && now !== sentWith) || (await refreshOnce())) res = await send();
    }
    if (res.status === 401) {
      hooks.sessionEnded('expired');
      throw await toError(res);
    }
  }

  if (res.status === 403 && opts.auth !== false) {
    const err = await toError(res.clone());
    if (err.code === 'FINGERPRINT_NEEDED') {
      await hooks.stepUp();
      res = await send();
    } else if (err.code === 'SESSION_REVOKED') {
      hooks.sessionEnded('revoked');
    }
  }

  if (!res.ok) throw await toError(res);
  if (res.status === 204) return undefined as T;
  return (await res.json()) as T;
}

export const api = {
  get: <T>(path: string, o?: RequestOptions<T>) => request<T>('GET', path, o),
  post: <T>(path: string, body?: unknown, o?: RequestOptions<T>) => request<T>('POST', path, { ...o, body }),
  put: <T>(path: string, body?: unknown, o?: RequestOptions<T>) => request<T>('PUT', path, { ...o, body }),
  del: <T>(path: string, o?: RequestOptions<T>) => request<T>('DELETE', path, o),
};
