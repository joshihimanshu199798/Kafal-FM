import { isCapacitorNative } from '../utils/capacitorRuntime';

export type SpotifyResult<T> =
  | {
      ok: true;
      data: T;
      userMessage?: undefined;
      status?: undefined;
      code?: undefined;
    }
  | {
      ok: false;
      data?: undefined;
      userMessage: string;
      status?: number;
      code?: string;
    };

export function forwardError<T>(err: {
  userMessage?: string;
  status?: number;
  code?: string;
}): SpotifyResult<T> {
  return {
    ok: false,
    userMessage: err.userMessage || 'Spotify request failed.',
    status: err.status,
    code: err.code,
  };
}

export interface SpotifyAuthSession {
  accessToken: string;
  refreshToken: string;
  expiresAt: number;
  tokenType: string;
  scope: string;
  clientId: string;
  connectedAt: number;
}

interface PendingPkceTransaction {
  state: string;
  codeVerifier: string;
  redirectUri: string;
  clientId: string;
  createdAt: number;
}

export interface SpotifyUserProfile {
  id: string;
  displayName: string;
  avatarUrl?: string;
  product?: string;
  country?: string;
}

export interface SpotifyPlaylistSummary {
  id: string;
  name: string;
  description: string;
  coverUrl?: string;
  ownerName: string;
  totalTracks: number;
  isPublic: boolean;
}

export interface SpotifySafeTrackItem {
  id: string;
  title: string;
  artist: string;
  artists: string[];
  album?: string;
  durationSeconds: number;
  thumbnailUrl?: string;
  releaseYear?: string;
  uri?: string;
}

export interface SpotifyTopArtist {
  id: string;
  name: string;
  genres: string[];
  imageUrl?: string;
  popularity?: number;
}

const SPOTIFY_AUTH_STORAGE_KEY = 'kafal_spotify_auth_v1';
const SPOTIFY_PKCE_STORAGE_KEY = 'kafal_spotify_pkce_state_v1';
const SPOTIFY_CLIENT_ID_OVERRIDE_KEY = 'kafal_spotify_client_id_override_v1';

const SPOTIFY_AUTHORIZE_URL = 'https://accounts.spotify.com/authorize';
const SPOTIFY_TOKEN_URL = 'https://accounts.spotify.com/api/token';
const SPOTIFY_API_BASE = 'https://api.spotify.com/v1';

const SPOTIFY_SCOPES = [
  'user-read-private',
  'playlist-read-private',
  'playlist-read-collaborative',
  'user-top-read',
].join(' ');

const PKCE_TTL_MS = 15 * 60 * 1000;
const REQUEST_TIMEOUT_MS = 10_000;
const MAX_RETRY_AFTER_WAIT_SEC = 5;

/**
 * Restricted / deprecated Spotify Personal-tier endpoints that MUST NEVER be called
 * (they return 403/400 on Personal-tier Developer apps).
 */
const BLOCKED_SPOTIFY_ENDPOINT_PATTERNS: RegExp[] = [
  /\/v1\/recommendations(?:[/?#]|$)/i,
  /\/v1\/audio-features(?:[/?#]|$)/i,
  /\/v1\/artists\/[^/]+\/related-artists(?:[/?#]|$)/i,
  /\/v1\/browse\/featured-playlists(?:[/?#]|$)/i,
];

let inFlightTokenRefresh: Promise<SpotifyResult<SpotifyAuthSession>> | null =
  null;

function safeLocalStorageGet(key: string): string | null {
  try {
    if (typeof localStorage === 'undefined') return null;
    return localStorage.getItem(key);
  } catch {
    return null;
  }
}

function safeLocalStorageSet(key: string, value: string): void {
  try {
    if (typeof localStorage === 'undefined') return;
    localStorage.setItem(key, value);
  } catch {
    // ignore storage quota errors
  }
}

function safeLocalStorageRemove(key: string): void {
  try {
    if (typeof localStorage === 'undefined') return;
    localStorage.removeItem(key);
  } catch {
    // ignore
  }
}

export function getSpotifyClientId(): string {
  const envClientId =
    typeof import.meta !== 'undefined' &&
    import.meta.env &&
    typeof import.meta.env.VITE_SPOTIFY_CLIENT_ID === 'string'
      ? import.meta.env.VITE_SPOTIFY_CLIENT_ID.trim()
      : '';
  if (envClientId) return envClientId;

  const override = safeLocalStorageGet(SPOTIFY_CLIENT_ID_OVERRIDE_KEY);
  return override ? override.trim() : '';
}

export function setSpotifyClientIdOverride(clientId: string): void {
  const clean = clientId.trim();
  if (!clean) {
    safeLocalStorageRemove(SPOTIFY_CLIENT_ID_OVERRIDE_KEY);
  } else {
    safeLocalStorageSet(SPOTIFY_CLIENT_ID_OVERRIDE_KEY, clean);
  }
}

/**
 * Environment-aware redirect URI:
 * - Native Capacitor (Android/iOS): `kafalfm://callback`
 * - Web: `http://127.0.0.1:5173/callback` (`localhost` is disallowed by Spotify)
 */
export function getSpotifyRedirectUri(): string {
  if (isCapacitorNative()) {
    return 'kafalfm://callback';
  }
  const envRedirect =
    typeof import.meta !== 'undefined' &&
    import.meta.env &&
    typeof import.meta.env.VITE_SPOTIFY_REDIRECT_URI === 'string'
      ? import.meta.env.VITE_SPOTIFY_REDIRECT_URI.trim()
      : '';
  if (envRedirect && !/\/\/localhost[:/]/i.test(envRedirect)) {
    return envRedirect;
  }
  if (typeof window !== 'undefined' && window.location && window.location.origin) {
    const origin = window.location.origin.replace(/\/+$/, '');
    if (!origin.includes('localhost')) {
      return `${origin}/callback`;
    }
  }
  return 'http://127.0.0.1:5173/callback';
}

export function readStoredSpotifySession(): SpotifyAuthSession | null {
  const raw = safeLocalStorageGet(SPOTIFY_AUTH_STORAGE_KEY);
  if (!raw) return null;
  try {
    const parsed = JSON.parse(raw) as Partial<SpotifyAuthSession>;
    if (!parsed || typeof parsed.accessToken !== 'string' || !parsed.accessToken) {
      return null;
    }
    return {
      accessToken: parsed.accessToken,
      refreshToken:
        typeof parsed.refreshToken === 'string' ? parsed.refreshToken : '',
      expiresAt:
        typeof parsed.expiresAt === 'number' ? parsed.expiresAt : Date.now(),
      tokenType:
        typeof parsed.tokenType === 'string' ? parsed.tokenType : 'Bearer',
      scope: typeof parsed.scope === 'string' ? parsed.scope : SPOTIFY_SCOPES,
      clientId:
        typeof parsed.clientId === 'string' && parsed.clientId
          ? parsed.clientId
          : getSpotifyClientId(),
      connectedAt:
        typeof parsed.connectedAt === 'number' ? parsed.connectedAt : Date.now(),
    };
  } catch {
    return null;
  }
}

export function clearSpotifySession(): void {
  safeLocalStorageRemove(SPOTIFY_AUTH_STORAGE_KEY);
  safeLocalStorageRemove(SPOTIFY_PKCE_STORAGE_KEY);
}

function saveSpotifySession(session: SpotifyAuthSession): void {
  safeLocalStorageSet(SPOTIFY_AUTH_STORAGE_KEY, JSON.stringify(session));
}

function generateRandomString(length: number): string {
  const charset =
    'ABCDEFGHIJKLMNOPQRSTUVWXYZabcdefghijklmnopqrstuvwxyz0123456789._~-';
  const values = new Uint8Array(length);
  crypto.getRandomValues(values);
  let out = '';
  for (let i = 0; i < values.length; i += 1) {
    out += charset[values[i] % charset.length];
  }
  return out;
}

function toBase64Url(buffer: ArrayBuffer): string {
  const bytes = new Uint8Array(buffer);
  let binary = '';
  for (let i = 0; i < bytes.byteLength; i += 1) {
    binary += String.fromCharCode(bytes[i]);
  }
  return btoa(binary)
    .replace(/\+/g, '-')
    .replace(/\//g, '_')
    .replace(/=+$/, '');
}

async function generateCodeChallengeS256(verifier: string): Promise<string> {
  const data = new TextEncoder().encode(verifier);
  const digest = await crypto.subtle.digest('SHA-256', data);
  return toBase64Url(digest);
}

export function sanitizeImage(raw: unknown): string | undefined {
  if (typeof raw !== 'string') return undefined;
  const trimmed = raw.trim();
  if (!/^https:\/\//i.test(trimmed)) return undefined;
  return trimmed;
}

export function extractSpotifyPlaylistId(rawInput: string): string | null {
  const input = String(rawInput || '').trim();
  if (!input) return null;

  // spotify:playlist:<id> or spotify:user:<user>:playlist:<id>
  const uriMatch = input.match(/^spotify:(?:user:[^:]+:)?playlist:([A-Za-z0-9]{10,40})$/i);
  if (uriMatch?.[1]) return uriMatch[1];

  // https://open.spotify.com/playlist/<id> or /intl-en/playlist/<id> or /embed/playlist/<id>
  const urlMatch = input.match(
    /(?:open\.spotify\.com|play\.spotify\.com)\/(?:intl-[a-z-]+\/)?(?:embed\/)?(?:user\/[^/]+\/)?playlist\/([A-Za-z0-9]{10,40})/i
  );
  if (urlMatch?.[1]) return urlMatch[1];

  return null;
}

function assertAndNormalizeSpotifyEndpoint(
  pathOrUrl: string
): SpotifyResult<string> {
  try {
    const fullUrl = pathOrUrl.startsWith('https://')
      ? new URL(pathOrUrl)
      : new URL(
          pathOrUrl.startsWith('/')
            ? `https://api.spotify.com/v1${pathOrUrl}`
            : `${SPOTIFY_API_BASE}/${pathOrUrl}`
        );

    if (fullUrl.hostname.toLowerCase() !== 'api.spotify.com') {
      return {
        ok: false,
        userMessage: 'Invalid Spotify API host.',
        code: 'INVALID_HOST',
      };
    }

    for (const blocked of BLOCKED_SPOTIFY_ENDPOINT_PATTERNS) {
      if (blocked.test(fullUrl.pathname)) {
        return {
          ok: false,
          userMessage:
            'Blocked restricted Spotify endpoint to keep Personal-tier sync safe.',
          code: 'BLOCKED_ENDPOINT',
        };
      }
    }

    // Clamp `/v1/search` limit strictly to <= 10 (exceeding 10 triggers HTTP 400)
    if (/\/v1\/search(?:[/?#]|$)/i.test(fullUrl.pathname)) {
      const rawLimit = Number(fullUrl.searchParams.get('limit') || '10');
      const clamped = Number.isFinite(rawLimit)
        ? Math.min(10, Math.max(1, Math.floor(rawLimit)))
        : 10;
      fullUrl.searchParams.set('limit', String(clamped));
    }

    return { ok: true, data: fullUrl.toString() };
  } catch {
    return {
      ok: false,
      userMessage: 'Malformed Spotify request URL.',
      code: 'MALFORMED_URL',
    };
  }
}

async function fetchWithTimeout(
  input: string,
  init: RequestInit = {},
  timeoutMs = REQUEST_TIMEOUT_MS
): Promise<Response> {
  const controller = new AbortController();
  const timer = globalThis.setTimeout(() => controller.abort(), timeoutMs);
  try {
    return await fetch(input, {
      ...init,
      signal: init.signal || controller.signal,
    });
  } finally {
    globalThis.clearTimeout(timer);
  }
}

function sleepMs(ms: number): Promise<void> {
  return new Promise((resolve) => globalThis.setTimeout(resolve, ms));
}

function parseRetryAfterSeconds(res: Response): number {
  const raw = res.headers.get('Retry-After');
  if (!raw) return 3;
  const numeric = Number(raw);
  if (Number.isFinite(numeric) && numeric >= 0) {
    return Math.ceil(numeric);
  }
  return 3;
}

/**
 * Initiates Capacitor-safe Spotify OAuth 2.0 PKCE flow.
 * Opens Spotify directly (never a container route) and returns the target URL + popup handle status.
 */
export async function startSpotifyPkceAuth(options?: {
  clientIdOverride?: string;
}): Promise<
  SpotifyResult<{
    authUrl: string;
    redirectUri: string;
    openedPopup: boolean;
  }>
> {
  try {
    if (options?.clientIdOverride?.trim()) {
      setSpotifyClientIdOverride(options.clientIdOverride.trim());
    }

    const clientId = getSpotifyClientId();
    if (!clientId) {
      return {
        ok: false,
        userMessage:
          'Spotify Client ID not configured yet. Add VITE_SPOTIFY_CLIENT_ID or enter your public Spotify Client ID below, or paste any public Spotify playlist link without signing in.',
        code: 'MISSING_CLIENT_ID',
      };
    }

    if (
      typeof crypto === 'undefined' ||
      typeof crypto.subtle === 'undefined' ||
      typeof crypto.getRandomValues !== 'function'
    ) {
      return {
        ok: false,
        userMessage:
          'Web Crypto PKCE is unavailable in this context. You can still import any public Spotify playlist link below.',
        code: 'CRYPTO_UNAVAILABLE',
      };
    }

    const redirectUri = getSpotifyRedirectUri();
    const codeVerifier = generateRandomString(64);
    const codeChallenge = await generateCodeChallengeS256(codeVerifier);
    const state = generateRandomString(32);

    const pending: PendingPkceTransaction = {
      state,
      codeVerifier,
      redirectUri,
      clientId,
      createdAt: Date.now(),
    };
    safeLocalStorageSet(SPOTIFY_PKCE_STORAGE_KEY, JSON.stringify(pending));

    const params = new URLSearchParams({
      client_id: clientId,
      response_type: 'code',
      redirect_uri: redirectUri,
      code_challenge_method: 'S256',
      code_challenge: codeChallenge,
      state,
      scope: SPOTIFY_SCOPES,
    });

    const authUrl = `${SPOTIFY_AUTHORIZE_URL}?${params.toString()}`;

    let openedPopup = false;
    if (typeof window !== 'undefined') {
      if (isCapacitorNative()) {
        const win = window.open(authUrl, '_blank');
        if (win) {
          openedPopup = true;
        } else {
          window.location.assign(authUrl);
          openedPopup = true;
        }
      } else {
        const popup = window.open(
          authUrl,
          'kafal_spotify_oauth',
          'width=520,height=720,menubar=no,toolbar=no'
        );
        openedPopup = Boolean(popup);
      }
    }

    return {
      ok: true,
      data: {
        authUrl,
        redirectUri,
        openedPopup,
      },
    };
  } catch {
    return {
      ok: false,
      userMessage:
        'Could not launch Spotify authorization. You can still paste any public Spotify playlist link directly.',
      code: 'AUTH_START_FAILED',
    };
  }
}

/**
 * Handles incoming OAuth callback URL (`kafalfm://callback?...` or `http://127.0.0.1:5173/callback?...`),
 * validates single-use `state`, and exchanges `code` via PKCE `code_verifier`.
 */
export async function handleSpotifyCallbackUrl(
  callbackUrlString: string
): Promise<SpotifyResult<SpotifyAuthSession>> {
  try {
    const parsedUrl = new URL(callbackUrlString);
    const oauthError = parsedUrl.searchParams.get('error');
    const code = parsedUrl.searchParams.get('code');
    const incomingState = parsedUrl.searchParams.get('state');

    if (oauthError) {
      safeLocalStorageRemove(SPOTIFY_PKCE_STORAGE_KEY);
      return {
        ok: false,
        userMessage:
          oauthError === 'access_denied'
            ? 'Spotify sign-in was cancelled.'
            : `Spotify sign-in error: ${oauthError}`,
        code: oauthError,
      };
    }

    if (!code || !incomingState) {
      return {
        ok: false,
        userMessage: 'Incomplete Spotify callback parameters.',
        code: 'MISSING_CALLBACK_PARAMS',
      };
    }

    const rawPending = safeLocalStorageGet(SPOTIFY_PKCE_STORAGE_KEY);
    // Always consume pending transaction immediately (single-use)
    safeLocalStorageRemove(SPOTIFY_PKCE_STORAGE_KEY);

    if (!rawPending) {
      return {
        ok: false,
        userMessage: 'Spotify login state expired. Please try connecting again.',
        code: 'MISSING_PKCE_STATE',
      };
    }

    let pending: PendingPkceTransaction;
    try {
      pending = JSON.parse(rawPending) as PendingPkceTransaction;
    } catch {
      return {
        ok: false,
        userMessage: 'Invalid Spotify verification state. Please try again.',
        code: 'INVALID_PKCE_STATE',
      };
    }

    if (
      pending.state !== incomingState ||
      Date.now() - pending.createdAt > PKCE_TTL_MS
    ) {
      return {
        ok: false,
        userMessage: 'Spotify security verification expired. Please reconnect.',
        code: 'STATE_MISMATCH',
      };
    }

    const body = new URLSearchParams({
      client_id: pending.clientId,
      grant_type: 'authorization_code',
      code,
      redirect_uri: pending.redirectUri,
      code_verifier: pending.codeVerifier,
    });

    const tokenRes = await fetchWithTimeout(SPOTIFY_TOKEN_URL, {
      method: 'POST',
      headers: {
        'Content-Type': 'application/x-www-form-urlencoded',
      },
      body: body.toString(),
    });

    let tokenJson: Record<string, unknown> = {};
    try {
      tokenJson = (await tokenRes.json()) as Record<string, unknown>;
    } catch {
      tokenJson = {};
    }

    if (!tokenRes.ok || typeof tokenJson.access_token !== 'string') {
      const desc =
        typeof tokenJson.error_description === 'string'
          ? tokenJson.error_description
          : 'Could not complete Spotify sign-in.';
      return {
        ok: false,
        userMessage: desc,
        status: tokenRes.status,
        code: 'TOKEN_EXCHANGE_FAILED',
      };
    }

    const expiresInSec =
      typeof tokenJson.expires_in === 'number' && tokenJson.expires_in > 0
        ? tokenJson.expires_in
        : 3600;

    const session: SpotifyAuthSession = {
      accessToken: tokenJson.access_token,
      refreshToken:
        typeof tokenJson.refresh_token === 'string'
          ? tokenJson.refresh_token
          : '',
      expiresAt: Date.now() + expiresInSec * 1000,
      tokenType:
        typeof tokenJson.token_type === 'string'
          ? tokenJson.token_type
          : 'Bearer',
      scope:
        typeof tokenJson.scope === 'string' ? tokenJson.scope : SPOTIFY_SCOPES,
      clientId: pending.clientId,
      connectedAt: Date.now(),
    };

    saveSpotifySession(session);
    return { ok: true, data: session };
  } catch {
    return {
      ok: false,
      userMessage:
        'Network error while completing Spotify sign-in. Check your connection and try again.',
      code: 'CALLBACK_ERROR',
    };
  }
}

/**
 * Refreshes an expired access token using `grant_type=refresh_token`.
 * Never throws uncaught exceptions.
 */
export async function refreshSpotifyAccessToken(): Promise<
  SpotifyResult<SpotifyAuthSession>
> {
  if (inFlightTokenRefresh) {
    return inFlightTokenRefresh;
  }

  inFlightTokenRefresh = (async (): Promise<SpotifyResult<SpotifyAuthSession>> => {
    try {
      const current = readStoredSpotifySession();
      if (!current || !current.refreshToken) {
        clearSpotifySession();
        return {
          ok: false,
          userMessage: 'Your Spotify session expired. Please reconnect Spotify.',
          code: 'NO_REFRESH_TOKEN',
        };
      }

      const clientId = current.clientId || getSpotifyClientId();
      if (!clientId) {
        clearSpotifySession();
        return {
          ok: false,
          userMessage: 'Spotify Client ID is missing. Please reconnect Spotify.',
          code: 'MISSING_CLIENT_ID',
        };
      }

      const body = new URLSearchParams({
        grant_type: 'refresh_token',
        refresh_token: current.refreshToken,
        client_id: clientId,
      });

      const res = await fetchWithTimeout(SPOTIFY_TOKEN_URL, {
        method: 'POST',
        headers: {
          'Content-Type': 'application/x-www-form-urlencoded',
        },
        body: body.toString(),
      });

      let json: Record<string, unknown> = {};
      try {
        json = (await res.json()) as Record<string, unknown>;
      } catch {
        json = {};
      }

      if (!res.ok || typeof json.access_token !== 'string') {
        if (res.status === 400 || res.status === 401) {
          clearSpotifySession();
        }
        return {
          ok: false,
          userMessage:
            'Your Spotify session could not be refreshed. Please reconnect Spotify.',
          status: res.status,
          code: 'REFRESH_FAILED',
        };
      }

      const expiresInSec =
        typeof json.expires_in === 'number' && json.expires_in > 0
          ? json.expires_in
          : 3600;

      const nextSession: SpotifyAuthSession = {
        ...current,
        accessToken: json.access_token,
        refreshToken:
          typeof json.refresh_token === 'string' && json.refresh_token
            ? json.refresh_token
            : current.refreshToken,
        expiresAt: Date.now() + expiresInSec * 1000,
        scope: typeof json.scope === 'string' ? json.scope : current.scope,
      };
      saveSpotifySession(nextSession);
      return { ok: true, data: nextSession };
    } catch {
      return {
        ok: false,
        userMessage:
          'Unable to reach Spotify while refreshing your session. Cached library data remains available.',
        code: 'REFRESH_NETWORK_ERROR',
      };
    } finally {
      inFlightTokenRefresh = null;
    }
  })();

  return inFlightTokenRefresh;
}

async function getValidAccessToken(): Promise<SpotifyResult<string>> {
  const session = readStoredSpotifySession();
  if (!session) {
    return {
      ok: false,
      userMessage: 'Connect Spotify first to access your personal library.',
      code: 'NOT_CONNECTED',
    };
  }

  // Proactively refresh within 60s of expiry
  if (session.expiresAt - 60_000 <= Date.now() && session.refreshToken) {
    const refreshed = await refreshSpotifyAccessToken();
    if (!refreshed.ok) {
      return forwardError(refreshed);
    }
    return { ok: true, data: refreshed.data.accessToken };
  }

  return { ok: true, data: session.accessToken };
}

/**
 * Hardened Spotify Web API fetch wrapper:
 * - Enforces blocked-endpoint protection + search `limit <= 10` clamping
 * - Auto-refreshes once on HTTP 401
 * - Respects HTTP 429 `Retry-After` gracefully
 * - Never throws uncaught exceptions
 */
export async function spotifyApiFetch<T = Record<string, unknown>>(
  pathOrUrl: string
): Promise<SpotifyResult<T>> {
  const normalized = assertAndNormalizeSpotifyEndpoint(pathOrUrl);
  if (!normalized.ok) {
    return forwardError(normalized);
  }

  let tokenRes = await getValidAccessToken();
  if (!tokenRes.ok) {
    return forwardError(tokenRes);
  }

  const performRequest = async (accessToken: string): Promise<Response> =>
    fetchWithTimeout(normalized.data, {
      method: 'GET',
      headers: {
        Authorization: `Bearer ${accessToken}`,
        Accept: 'application/json',
      },
    });

  try {
    let response = await performRequest(tokenRes.data);

    // Handle HTTP 401 by refreshing token once
    if (response.status === 401) {
      const refreshed = await refreshSpotifyAccessToken();
      if (!refreshed.ok) {
        return forwardError(refreshed);
      }
      tokenRes = { ok: true, data: refreshed.data.accessToken };
      response = await performRequest(tokenRes.data);
      if (response.status === 401) {
        clearSpotifySession();
        return {
          ok: false,
          userMessage: 'Your Spotify session expired. Please reconnect Spotify.',
          status: 401,
          code: 'UNAUTHORIZED',
        };
      }
    }

    // Handle HTTP 429 Retry-After gracefully
    if (response.status === 429) {
      const retrySec = parseRetryAfterSeconds(response);
      if (retrySec <= MAX_RETRY_AFTER_WAIT_SEC) {
        await sleepMs(retrySec * 1000);
        response = await performRequest(tokenRes.data);
      }
      if (response.status === 429) {
        const finalRetry = parseRetryAfterSeconds(response);
        return {
          ok: false,
          userMessage: `Spotify rate limit reached. Try syncing again in ${finalRetry}s.`,
          status: 429,
          code: 'RATE_LIMITED',
        };
      }
    }

    if (!response.ok) {
      let apiMsg = '';
      try {
        const errBody = (await response.json()) as {
          error?: { message?: string };
        };
        apiMsg = errBody?.error?.message || '';
      } catch {
        apiMsg = '';
      }

      if (response.status === 403) {
        return {
          ok: false,
          userMessage:
            apiMsg ||
            'Spotify denied access for this request. Confirm your Spotify account is added as a tester in your Developer Dashboard.',
          status: 403,
          code: 'FORBIDDEN',
        };
      }

      if (response.status === 400) {
        return {
          ok: false,
          userMessage: apiMsg || 'Spotify rejected the request parameters.',
          status: 400,
          code: 'BAD_REQUEST',
        };
      }

      return {
        ok: false,
        userMessage:
          apiMsg || `Spotify returned status ${response.status}. Try again later.`,
        status: response.status,
        code: 'API_ERROR',
      };
    }

    const parsed = (await response.json()) as T;
    return { ok: true, data: parsed };
  } catch {
    return {
      ok: false,
      userMessage:
        'Could not reach Spotify right now. Cached playlists and tracks stay available offline.',
      code: 'NETWORK_ERROR',
    };
  }
}

function parseSpotifyTrackObject(raw: unknown): SpotifySafeTrackItem | null {
  if (!raw || typeof raw !== 'object') return null;
  const obj = raw as Record<string, unknown>;
  // `/playlists/{id}/items` may wrap track under `.item` or `.track`
  const inner =
    obj.item && typeof obj.item === 'object'
      ? (obj.item as Record<string, unknown>)
      : obj.track && typeof obj.track === 'object'
        ? (obj.track as Record<string, unknown>)
        : obj;

  if (!inner || typeof inner.name !== 'string' || !inner.name.trim()) {
    return null;
  }

  // Skip podcast episodes or non-track items if marked explicitly
  if (typeof inner.type === 'string' && inner.type === 'episode') {
    return null;
  }

  const artistsRaw = Array.isArray(inner.artists) ? inner.artists : [];
  const artists = artistsRaw
    .map((a) =>
      a && typeof a === 'object' && typeof (a as { name?: string }).name === 'string'
        ? (a as { name: string }).name.trim()
        : ''
    )
    .filter(Boolean);

  const albumObj =
    inner.album && typeof inner.album === 'object'
      ? (inner.album as Record<string, unknown>)
      : null;

  const images = Array.isArray(albumObj?.images)
    ? (albumObj.images as Array<{ url?: string }>)
    : [];
  const thumbnailUrl = sanitizeImage(images[0]?.url);

  const durationMs =
    typeof inner.duration_ms === 'number' && inner.duration_ms > 0
      ? inner.duration_ms
      : 210_000;

  const releaseDate =
    typeof albumObj?.release_date === 'string' ? albumObj.release_date : '';

  return {
    id:
      typeof inner.id === 'string' && inner.id
        ? inner.id
        : `${inner.name}-${artists[0] || 'artist'}`,
    title: inner.name.trim(),
    artist: artists.join(', ') || 'Spotify Artist',
    artists: artists.length > 0 ? artists : ['Spotify Artist'],
    album: typeof albumObj?.name === 'string' ? albumObj.name.trim() : undefined,
    durationSeconds: Math.max(15, Math.round(durationMs / 1000)),
    thumbnailUrl,
    releaseYear: /^\d{4}/.test(releaseDate) ? releaseDate.slice(0, 4) : undefined,
    uri: typeof inner.uri === 'string' ? inner.uri : undefined,
  };
}

/**
 * Allowed Personal-tier endpoint: `GET https://api.spotify.com/v1/me`
 */
export async function fetchSpotifyMe(): Promise<
  SpotifyResult<SpotifyUserProfile>
> {
  const res = await spotifyApiFetch<Record<string, unknown>>('/me');
  if (!res.ok) return forwardError(res);

  const d = res.data;
  const images = Array.isArray(d.images) ? (d.images as Array<{ url?: string }>) : [];
  return {
    ok: true,
    data: {
      id: typeof d.id === 'string' ? d.id : 'spotify-user',
      displayName:
        typeof d.display_name === 'string' && d.display_name.trim()
          ? d.display_name.trim()
          : 'Spotify Listener',
      avatarUrl: sanitizeImage(images[0]?.url),
      product: typeof d.product === 'string' ? d.product : undefined,
      country: typeof d.country === 'string' ? d.country : undefined,
    },
  };
}

/**
 * Allowed Personal-tier endpoint: `GET https://api.spotify.com/v1/me/playlists?limit=20`
 */
export async function fetchSpotifyMyPlaylists(
  limit = 20
): Promise<SpotifyResult<SpotifyPlaylistSummary[]>> {
  const safeLimit = Math.min(20, Math.max(1, Math.floor(limit)));
  const res = await spotifyApiFetch<{ items?: unknown[] }>(
    `/me/playlists?limit=${safeLimit}`
  );
  if (!res.ok) return forwardError(res);

  const rawItems = Array.isArray(res.data.items) ? res.data.items : [];
  const playlists: SpotifyPlaylistSummary[] = rawItems
    .filter((item): item is Record<string, unknown> =>
      Boolean(item && typeof item === 'object')
    )
    .map((pl) => {
      const images = Array.isArray(pl.images)
        ? (pl.images as Array<{ url?: string }>)
        : [];
      const ownerObj =
        pl.owner && typeof pl.owner === 'object'
          ? (pl.owner as Record<string, unknown>)
          : null;
      const tracksMeta =
        pl.tracks && typeof pl.tracks === 'object'
          ? (pl.tracks as Record<string, unknown>)
          : pl.items && typeof pl.items === 'object'
            ? (pl.items as Record<string, unknown>)
            : null;

      return {
        id: String(pl.id || ''),
        name: String(pl.name || 'Spotify Playlist').trim(),
        description: String(pl.description || '').trim(),
        coverUrl: sanitizeImage(images[0]?.url),
        ownerName:
          typeof ownerObj?.display_name === 'string'
            ? ownerObj.display_name
            : 'Spotify',
        totalTracks:
          typeof tracksMeta?.total === 'number' ? tracksMeta.total : 0,
        isPublic: Boolean(pl.public),
      };
    })
    .filter((pl) => Boolean(pl.id));

  return { ok: true, data: playlists };
}

/**
 * Allowed Personal-tier endpoint: `GET https://api.spotify.com/v1/playlists/{playlist_id}/items?limit=50`
 */
export async function fetchSpotifyPlaylistItems(
  playlistId: string,
  limit = 50
): Promise<SpotifyResult<SpotifySafeTrackItem[]>> {
  const cleanId = playlistId.trim();
  if (!cleanId) {
    return {
      ok: false,
      userMessage: 'Invalid Spotify playlist ID.',
      code: 'INVALID_ID',
    };
  }
  const safeLimit = Math.min(50, Math.max(1, Math.floor(limit)));
  const res = await spotifyApiFetch<{ items?: unknown[] }>(
    `/playlists/${encodeURIComponent(cleanId)}/items?limit=${safeLimit}`
  );
  if (!res.ok) return forwardError(res);

  const rawItems = Array.isArray(res.data.items) ? res.data.items : [];
  const tracks = rawItems
    .map(parseSpotifyTrackObject)
    .filter((t): t is SpotifySafeTrackItem => Boolean(t));

  return { ok: true, data: tracks };
}

export interface SpotifyPlaylistBatchProgress {
  loaded: number;
  total: number;
  batchIndex: number;
  batchItems: SpotifySafeTrackItem[];
}

/**
 * Fetches all items of a Spotify playlist in safe batches of 25–50 songs with
 * retry/backoff on transient errors (429/5xx/network). Calls `onBatch` immediately
 * after each completed batch so callers can persist partial imports to IndexedDB.
 */
export async function fetchSpotifyPlaylistItemsPaginated(
  playlistId: string,
  options?: {
    batchSize?: number;
    maxTracks?: number;
    onBatch?: (progress: SpotifyPlaylistBatchProgress) => Promise<void> | void;
  }
): Promise<SpotifyResult<{ items: SpotifySafeTrackItem[]; total: number; partial?: boolean }>> {
  const cleanId = playlistId.trim();
  if (!cleanId) {
    return {
      ok: false,
      userMessage: 'Invalid Spotify playlist ID.',
      code: 'INVALID_ID',
    };
  }

  const batchSize = Math.min(50, Math.max(25, Math.floor(options?.batchSize ?? 50)));
  const maxTracks = Math.min(2000, Math.max(batchSize, Math.floor(options?.maxTracks ?? 1000)));
  const collected: SpotifySafeTrackItem[] = [];
  let offset = 0;
  let total = 0;
  let batchIndex = 0;
  let partial = false;

  while (offset < maxTracks) {
    let pageRes: SpotifyResult<{ items?: unknown[]; total?: number; next?: string | null }> | null =
      null;

    // Retry transient failures up to 2 extra times with gentle backoff
    for (let attempt = 0; attempt < 3; attempt += 1) {
      pageRes = await spotifyApiFetch<{ items?: unknown[]; total?: number; next?: string | null }>(
        `/playlists/${encodeURIComponent(cleanId)}/items?limit=${batchSize}&offset=${offset}`
      );
      if (pageRes.ok) break;
      const retryable =
        pageRes.status === 429 ||
        (typeof pageRes.status === 'number' && pageRes.status >= 500) ||
        pageRes.code === 'NETWORK_ERROR' ||
        pageRes.code === 'TIMEOUT';
      if (!retryable || attempt === 2) break;
      await sleepMs(600 * (attempt + 1));
    }

    if (!pageRes || !pageRes.ok) {
      if (collected.length > 0) {
        partial = true;
        break;
      }
      return forwardError(
        pageRes || {
          userMessage: 'Failed to load Spotify playlist tracks.',
          code: 'BATCH_FAILED',
        }
      );
    }

    const rawItems = Array.isArray(pageRes.data.items) ? pageRes.data.items : [];
    const batchItems = rawItems
      .map(parseSpotifyTrackObject)
      .filter((t): t is SpotifySafeTrackItem => Boolean(t));

    if (typeof pageRes.data.total === 'number' && Number.isFinite(pageRes.data.total)) {
      total = pageRes.data.total;
    }

    collected.push(...batchItems);
    const effectiveTotal = total > 0 ? Math.min(total, maxTracks) : collected.length;
    batchIndex += 1;

    if (options?.onBatch && batchItems.length > 0) {
      await options.onBatch({
        loaded: collected.length,
        total: effectiveTotal,
        batchIndex,
        batchItems,
      });
    }

    if (!pageRes.data.next || rawItems.length < batchSize) {
      break;
    }
    offset += rawItems.length;
  }

  return {
    ok: true,
    data: {
      items: collected,
      total: total || collected.length,
      partial,
    },
  };
}

/**
 * Allowed Personal-tier endpoint: `GET https://api.spotify.com/v1/me/top/artists?limit=10`
 */
export async function fetchSpotifyTopArtists(
  limit = 10
): Promise<SpotifyResult<SpotifyTopArtist[]>> {
  const safeLimit = Math.min(10, Math.max(1, Math.floor(limit)));
  const res = await spotifyApiFetch<{ items?: unknown[] }>(
    `/me/top/artists?limit=${safeLimit}`
  );
  if (!res.ok) return forwardError(res);

  const rawItems = Array.isArray(res.data.items) ? res.data.items : [];
  const artists: SpotifyTopArtist[] = rawItems
    .filter((a): a is Record<string, unknown> =>
      Boolean(a && typeof a === 'object' && typeof (a as { name?: string }).name === 'string')
    )
    .map((a) => {
      const images = Array.isArray(a.images)
        ? (a.images as Array<{ url?: string }>)
        : [];
      const genres = Array.isArray(a.genres)
        ? a.genres.filter((g): g is string => typeof g === 'string')
        : [];
      return {
        id: String(a.id || a.name),
        name: String(a.name).trim(),
        genres,
        imageUrl: sanitizeImage(images[0]?.url),
        popularity: typeof a.popularity === 'number' ? a.popularity : undefined,
      };
    });

  return { ok: true, data: artists };
}

/**
 * Allowed Personal-tier endpoint: `GET https://api.spotify.com/v1/me/top/tracks?limit=10`
 */
export async function fetchSpotifyTopTracks(
  limit = 10
): Promise<SpotifyResult<SpotifySafeTrackItem[]>> {
  const safeLimit = Math.min(10, Math.max(1, Math.floor(limit)));
  const res = await spotifyApiFetch<{ items?: unknown[] }>(
    `/me/top/tracks?limit=${safeLimit}`
  );
  if (!res.ok) return forwardError(res);

  const rawItems = Array.isArray(res.data.items) ? res.data.items : [];
  const tracks = rawItems
    .map(parseSpotifyTrackObject)
    .filter((t): t is SpotifySafeTrackItem => Boolean(t));

  return { ok: true, data: tracks };
}

/**
 * Clamped Spotify search endpoint: strictly clamps `limit <= 10` to prevent HTTP 400.
 */
export async function searchSpotifyTracks(
  query: string,
  limit = 10
): Promise<SpotifyResult<SpotifySafeTrackItem[]>> {
  const cleanQuery = query.trim();
  if (!cleanQuery) {
    return { ok: true, data: [] };
  }
  const safeLimit = Math.min(10, Math.max(1, Math.floor(limit)));
  const res = await spotifyApiFetch<{ tracks?: { items?: unknown[] } }>(
    `/search?q=${encodeURIComponent(cleanQuery)}&type=track&limit=${safeLimit}`
  );
  if (!res.ok) return forwardError(res);

  const rawItems = Array.isArray(res.data.tracks?.items)
    ? res.data.tracks.items
    : [];
  const tracks = rawItems
    .map(parseSpotifyTrackObject)
    .filter((t): t is SpotifySafeTrackItem => Boolean(t));

  return { ok: true, data: tracks };
}
