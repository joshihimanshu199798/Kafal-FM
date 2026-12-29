import { Track } from '../data/tracks';
import { canUseSameOriginApi } from '../utils/capacitorRuntime';
import {
  extractSpotifyPlaylistId,
  fetchSpotifyPlaylistItemsPaginated,
  readStoredSpotifySession,
} from './spotifyAuth';
import {
  STORE_IMPORTED_PLAYLISTS,
  ensureLibraryMigratedToIdb,
  idbDeleteKeys,
  idbGetAll,
  idbPutMany,
} from '../utils/libraryDb';

export const IMPORTED_PLAYLISTS_STORAGE_KEY = 'kafal_imported_playlists_v1';

export interface ImportedPlaylistTrack {
  id: string;
  title: string;
  artist: string;
  album?: string;
  durationSeconds: number;
  thumbnailUrl?: string;
  spotifyUri?: string;
  youtubeId?: string;
}

export interface SpotifyImportProgress {
  loaded: number;
  total: number;
  batchIndex: number;
  stage: 'connecting' | 'fetching' | 'saving' | 'done';
  message: string;
}

export interface ImportedPlaylistRecord {
  id: string;
  spotifyId: string;
  title: string;
  description?: string;
  coverUrl: string;
  source: 'spotify';
  sourceUrl: string;
  ownerName?: string;
  tracks: ImportedPlaylistTrack[];
  importedAt: number;
  updatedAt: number;
}

export type SpotifyImportResult<T> =
  | {
      ok: true;
      data: T;
      fromCache?: boolean;
      notice?: string;
      userMessage?: undefined;
      code?: undefined;
    }
  | {
      ok: false;
      data?: undefined;
      fromCache?: undefined;
      notice?: undefined;
      userMessage: string;
      code?: string;
    };

function sanitizeHttpsUrl(raw: unknown): string {
  if (typeof raw !== 'string') return '';
  const trimmed = raw.trim();
  if (!trimmed) return '';
  try {
    const parsed = new URL(trimmed);
    if (parsed.protocol === 'https:' || parsed.protocol === 'http:') {
      if (
        parsed.protocol === 'http:' &&
        parsed.hostname !== 'localhost' &&
        parsed.hostname !== '127.0.0.1'
      ) {
        parsed.protocol = 'https:';
      }
      return parsed.toString();
    }
  } catch {
    // ignore invalid URL
  }
  return '';
}

function decodeHtmlEntities(value: string): string {
  return String(value || '')
    .replace(/&amp;/g, '&')
    .replace(/&quot;/g, '"')
    .replace(/&#39;|&#039;|&apos;/g, "'")
    .replace(/&lt;/g, '<')
    .replace(/&gt;/g, '>')
    .replace(/\u00a0/g, ' ')
    .replace(/\s+/g, ' ')
    .trim();
}

function sanitizeTrack(
  raw: Partial<ImportedPlaylistTrack>,
  playlistId: string,
  index: number,
  fallbackCover?: string
): ImportedPlaylistTrack | null {
  const title = decodeHtmlEntities(String(raw.title || ''));
  if (!title) return null;
  const artist = decodeHtmlEntities(String(raw.artist || '')) || 'Unknown Artist';
  const durationSeconds =
    typeof raw.durationSeconds === 'number' &&
    Number.isFinite(raw.durationSeconds) &&
    raw.durationSeconds > 15 &&
    raw.durationSeconds < 3600
      ? Math.round(raw.durationSeconds)
      : 210;

  return {
    id:
      typeof raw.id === 'string' && raw.id.trim()
        ? raw.id.trim()
        : `sp-imp-${playlistId}-${index}`,
    title,
    artist,
    album: raw.album ? decodeHtmlEntities(String(raw.album)) : undefined,
    durationSeconds,
    thumbnailUrl: sanitizeHttpsUrl(raw.thumbnailUrl) || fallbackCover || undefined,
    spotifyUri: typeof raw.spotifyUri === 'string' ? raw.spotifyUri.trim() : undefined,
    youtubeId: typeof raw.youtubeId === 'string' && raw.youtubeId.trim() ? raw.youtubeId.trim() : undefined,
  };
}

function deduplicateImportedTracks(
  tracks: ImportedPlaylistTrack[]
): ImportedPlaylistTrack[] {
  const seen = new Set<string>();
  const clean: ImportedPlaylistTrack[] = [];
  for (const t of tracks) {
    // Prefer exact spotifyUri when present so distinct versions/remixes are never dropped
    const key = t.spotifyUri
      ? `uri:${t.spotifyUri}`
      : `ta:${t.title.toLowerCase()}::${t.artist.toLowerCase()}`;
    if (seen.has(key)) continue;
    seen.add(key);
    clean.push(t);
  }
  return clean;
}

function sanitizePlaylistList(rawList: unknown[]): ImportedPlaylistRecord[] {
  const valid: ImportedPlaylistRecord[] = [];
  for (const item of rawList) {
    if (!item || typeof item !== 'object') continue;
    const rec = item as Partial<ImportedPlaylistRecord>;
    const id = typeof rec.id === 'string' && rec.id.trim() ? rec.id.trim() : '';
    const spotifyId =
      typeof rec.spotifyId === 'string' && rec.spotifyId.trim()
        ? rec.spotifyId.trim()
        : id.replace(/^sp-(?:pl|imp)-/, '');
    const title = decodeHtmlEntities(String(rec.title || ''));
    const coverUrl = sanitizeHttpsUrl(rec.coverUrl);
    const rawTracks = Array.isArray(rec.tracks) ? rec.tracks : [];
    const tracks = deduplicateImportedTracks(
      rawTracks
        .map((t, idx) => sanitizeTrack(t, spotifyId || id, idx, coverUrl))
        .filter((t): t is ImportedPlaylistTrack => Boolean(t))
    );

    // Never retain empty 0-track playlists
    if (!id || !title || tracks.length === 0) continue;

    valid.push({
      id,
      spotifyId: spotifyId || id,
      title,
      description:
        typeof rec.description === 'string' && rec.description.trim()
          ? decodeHtmlEntities(rec.description)
          : `Imported from Spotify · ${tracks.length} tracks`,
      coverUrl: coverUrl || tracks[0]?.thumbnailUrl || '',
      source: 'spotify',
      sourceUrl:
        sanitizeHttpsUrl(rec.sourceUrl) ||
        (spotifyId ? `https://open.spotify.com/playlist/${spotifyId}` : ''),
      ownerName:
        typeof rec.ownerName === 'string' && rec.ownerName.trim()
          ? decodeHtmlEntities(rec.ownerName)
          : undefined,
      tracks,
      importedAt:
        typeof rec.importedAt === 'number' && Number.isFinite(rec.importedAt)
          ? rec.importedAt
          : Date.now(),
      updatedAt:
        typeof rec.updatedAt === 'number' && Number.isFinite(rec.updatedAt)
          ? rec.updatedAt
          : Date.now(),
    });
  }
  return valid.sort((a, b) => (b.updatedAt || b.importedAt || 0) - (a.updatedAt || a.importedAt || 0));
}

let importedMemoryCache: ImportedPlaylistRecord[] | null = null;
let importedHydrationPromise: Promise<ImportedPlaylistRecord[]> | null = null;

function readLegacyImportedFromLocalStorage(): ImportedPlaylistRecord[] {
  if (typeof window === 'undefined') return [];
  try {
    const raw = window.localStorage.getItem(IMPORTED_PLAYLISTS_STORAGE_KEY);
    if (!raw) return [];
    const parsed = JSON.parse(raw);
    if (!Array.isArray(parsed)) return [];
    return sanitizePlaylistList(parsed);
  } catch {
    return [];
  }
}

/**
 * Hydrates imported Spotify playlists from IndexedDB (migrating legacy localStorage if present).
 */
export function hydrateImportedPlaylistsFromIdb(): Promise<ImportedPlaylistRecord[]> {
  if (importedHydrationPromise) return importedHydrationPromise;
  importedHydrationPromise = (async () => {
    await ensureLibraryMigratedToIdb();
    const idbRows = await idbGetAll<ImportedPlaylistRecord>(STORE_IMPORTED_PLAYLISTS);
    if (idbRows.length > 0) {
      const cleaned = sanitizePlaylistList(idbRows);
      importedMemoryCache = cleaned;
      return cleaned;
    }
    const legacy = readLegacyImportedFromLocalStorage();
    importedMemoryCache = legacy;
    if (legacy.length > 0) {
      void idbPutMany(STORE_IMPORTED_PLAYLISTS, legacy);
    }
    return legacy;
  })();
  return importedHydrationPromise;
}

/**
 * Reads imported Spotify playlists synchronously from the in-memory mirror
 * (seeded from legacy localStorage before IndexedDB hydration completes).
 */
export function loadImportedPlaylists(): ImportedPlaylistRecord[] {
  if (importedMemoryCache !== null) return importedMemoryCache;
  const legacy = readLegacyImportedFromLocalStorage();
  importedMemoryCache = legacy;
  if (typeof indexedDB !== 'undefined' && !importedHydrationPromise) {
    void hydrateImportedPlaylistsFromIdb();
  }
  return legacy;
}

export function saveImportedPlaylists(
  playlists: ImportedPlaylistRecord[]
): ImportedPlaylistRecord[] {
  // Strictly refuse to persist any 0-track playlist
  const clean = playlists.filter(
    (pl) => pl && typeof pl.id === 'string' && Array.isArray(pl.tracks) && pl.tracks.length > 0
  );
  const prev = importedMemoryCache || [];
  const nextIds = new Set(clean.map((p) => p.id));
  const deletedIds = prev.map((p) => p.id).filter((id) => !nextIds.has(id));
  importedMemoryCache = clean;
  if (deletedIds.length > 0) {
    void idbDeleteKeys(STORE_IMPORTED_PLAYLISTS, deletedIds);
  }
  void idbPutMany(STORE_IMPORTED_PLAYLISTS, clean, { chunkSize: 30 });
  return clean;
}

export function upsertImportedPlaylist(
  incoming: ImportedPlaylistRecord
): ImportedPlaylistRecord[] {
  if (!incoming || !Array.isArray(incoming.tracks) || incoming.tracks.length === 0) {
    return loadImportedPlaylists();
  }
  const existing = loadImportedPlaylists();
  const filtered = existing.filter(
    (pl) => pl.id !== incoming.id && pl.spotifyId !== incoming.spotifyId
  );
  const next = [incoming, ...filtered];
  importedMemoryCache = next;
  // Write only the updated record asynchronously to IndexedDB (never blocks UI thread)
  void idbPutMany(STORE_IMPORTED_PLAYLISTS, [incoming]);
  return next;
}

export async function upsertImportedPlaylistAsync(
  incoming: ImportedPlaylistRecord
): Promise<ImportedPlaylistRecord[]> {
  if (!incoming || !Array.isArray(incoming.tracks) || incoming.tracks.length === 0) {
    return loadImportedPlaylists();
  }
  const existing = loadImportedPlaylists();
  const filtered = existing.filter(
    (pl) => pl.id !== incoming.id && pl.spotifyId !== incoming.spotifyId
  );
  const next = [incoming, ...filtered];
  importedMemoryCache = next;
  await idbPutMany(STORE_IMPORTED_PLAYLISTS, [incoming]);
  return next;
}

export function deleteImportedPlaylist(playlistId: string): ImportedPlaylistRecord[] {
  const existing = loadImportedPlaylists();
  const removed = existing.filter(
    (pl) => pl.id === playlistId || pl.spotifyId === playlistId
  );
  const next = existing.filter(
    (pl) => pl.id !== playlistId && pl.spotifyId !== playlistId
  );
  importedMemoryCache = next;
  if (removed.length > 0) {
    void idbDeleteKeys(
      STORE_IMPORTED_PLAYLISTS,
      removed.map((pl) => pl.id)
    );
  }
  return next;
}

async function fetchWithTimeout(
  url: string,
  init: RequestInit = {},
  timeoutMs = 8000
): Promise<Response> {
  const controller = new AbortController();
  const timer = globalThis.setTimeout(() => controller.abort(), timeoutMs);
  try {
    return await fetch(url, { ...init, signal: controller.signal });
  } finally {
    globalThis.clearTimeout(timer);
  }
}

/**
 * Fetches official playlist title & crisp square cover art via Spotify oEmbed.
 */
export async function fetchSpotifyOEmbedMeta(
  playlistId: string
): Promise<{ title?: string; coverUrl?: string } | null> {
  try {
    const targetUrl = `https://open.spotify.com/playlist/${encodeURIComponent(playlistId)}`;
    const res = await fetchWithTimeout(
      `https://open.spotify.com/oembed?url=${encodeURIComponent(targetUrl)}`,
      {},
      5500
    );
    if (!res.ok) return null;
    const json = (await res.json()) as {
      title?: string;
      thumbnail_url?: string;
    };
    const title = typeof json.title === 'string' ? decodeHtmlEntities(json.title) : undefined;
    const coverUrl = sanitizeHttpsUrl(json.thumbnail_url) || undefined;
    return { title, coverUrl };
  } catch {
    return null;
  }
}

interface ParsedEmbedPayload {
  title?: string;
  ownerName?: string;
  coverUrl?: string;
  tracks: ImportedPlaylistTrack[];
}

/**
 * Extracts title, square artwork, and tracklist from Spotify's public embed HTML
 * (`__NEXT_DATA__` or embedded `resource` script payloads).
 */
export function parseSpotifyEmbedHtml(
  html: string,
  playlistId: string,
  fallbackCover?: string
): ParsedEmbedPayload | null {
  if (!html || html.length < 200) return null;

  const tryExtractFromEntity = (
    entity: Record<string, unknown> | null | undefined
  ): ParsedEmbedPayload | null => {
    if (!entity || typeof entity !== 'object') return null;

    const visualImages = (
      entity.visualIdentity as { image?: Array<{ url?: string }> } | undefined
    )?.image;
    const coverArtSources = (
      entity.coverArt as { sources?: Array<{ url?: string }> } | undefined
    )?.sources;
    const imagesArr = entity.images as Array<{ url?: string }> | undefined;

    const coverUrl =
      sanitizeHttpsUrl(visualImages?.[0]?.url) ||
      sanitizeHttpsUrl(coverArtSources?.[0]?.url) ||
      sanitizeHttpsUrl(imagesArr?.[0]?.url) ||
      fallbackCover ||
      '';

    const rawList = Array.isArray(entity.trackList)
      ? (entity.trackList as Array<{
          title?: string;
          name?: string;
          subtitle?: string;
          artists?: Array<{ name?: string }>;
          duration?: number;
          duration_ms?: number;
          uri?: string;
        }>)
      : [];

    const tracks = deduplicateImportedTracks(
      rawList
        .map((t, idx) => {
          const artistFromArr = Array.isArray(t.artists)
            ? t.artists
                .map((a) => a?.name)
                .filter(Boolean)
                .join(', ')
            : '';
          const durationMs =
            typeof t.duration === 'number'
              ? t.duration
              : typeof t.duration_ms === 'number'
                ? t.duration_ms
                : 0;
          return sanitizeTrack(
            {
              id: `sp-imp-${playlistId}-${idx}`,
              title: t.title || t.name || '',
              artist: t.subtitle || artistFromArr || 'Spotify Artist',
              durationSeconds:
                durationMs > 1000 ? Math.round(durationMs / 1000) : 210,
              thumbnailUrl: coverUrl || undefined,
              spotifyUri: typeof t.uri === 'string' ? t.uri : undefined,
            },
            playlistId,
            idx,
            coverUrl
          );
        })
        .filter((t): t is ImportedPlaylistTrack => Boolean(t))
    );

    if (tracks.length === 0) return null;

    return {
      title: decodeHtmlEntities(String(entity.name || entity.title || '')),
      ownerName: decodeHtmlEntities(String(entity.subtitle || '')) || undefined,
      coverUrl: coverUrl || undefined,
      tracks,
    };
  };

  // Strategy 1: __NEXT_DATA__ script tag
  const nextDataMatch = html.match(
    /<script[^>]*id=["']__NEXT_DATA__["'][^>]*>([\s\S]*?)<\/script>/i
  );
  if (nextDataMatch?.[1]) {
    try {
      const nextData = JSON.parse(nextDataMatch[1]) as {
        props?: {
          pageProps?: {
            state?: {
              data?: {
                entity?: Record<string, unknown>;
              };
            };
          };
        };
      };
      const parsed = tryExtractFromEntity(
        nextData?.props?.pageProps?.state?.data?.entity
      );
      if (parsed && parsed.tracks.length > 0) return parsed;
    } catch {
      // Fall through to secondary parsers
    }
  }

  // Strategy 2: Spotify initial-state / resource script tag
  const stateMatch = html.match(
    /<script[^>]*id=["']initial-state["'][^>]*>([\s\S]*?)<\/script>/i
  );
  if (stateMatch?.[1]) {
    try {
      const decoded = atob(stateMatch[1].trim());
      const stateJson = JSON.parse(decoded) as {
        data?: { entity?: Record<string, unknown> };
      };
      const parsed = tryExtractFromEntity(stateJson?.data?.entity);
      if (parsed && parsed.tracks.length > 0) return parsed;
    } catch {
      // ignore
    }
  }

  // Strategy 3: Inline JSON trackList scan
  const trackListMatch = html.match(/"trackList"\s*:\s*(\[[\s\S]*?\])\s*,\s*"/);
  if (trackListMatch?.[1]) {
    try {
      const arr = JSON.parse(trackListMatch[1]) as Array<{
        title?: string;
        subtitle?: string;
        duration?: number;
        uri?: string;
      }>;
      if (Array.isArray(arr) && arr.length > 0) {
        const tracks = deduplicateImportedTracks(
          arr
            .map((t, idx) =>
              sanitizeTrack(
                {
                  id: `sp-imp-${playlistId}-${idx}`,
                  title: t.title || '',
                  artist: t.subtitle || 'Spotify Artist',
                  durationSeconds:
                    typeof t.duration === 'number' && t.duration > 1000
                      ? Math.round(t.duration / 1000)
                      : 210,
                  thumbnailUrl: fallbackCover,
                  spotifyUri: t.uri,
                },
                playlistId,
                idx,
                fallbackCover
              )
            )
            .filter((t): t is ImportedPlaylistTrack => Boolean(t))
        );
        if (tracks.length > 0) {
          return { coverUrl: fallbackCover, tracks };
        }
      }
    } catch {
      // ignore
    }
  }

  return null;
}

/**
 * Fetches and imports a public Spotify playlist by URL or `spotify:playlist:{id}` URI.
 * Uses Spotify oEmbed for clean title & cover art plus a CORS-safe multi-tier fallback chain
 * (PKCE API if connected -> same-origin `/api/import-playlist-url` -> direct embed -> public CORS proxies -> cache).
 * Strictly validates that tracks were extracted (never saves a 0-track playlist).
 */
export async function fetchAndImportSpotifyPlaylist(
  rawUrlOrUri: string,
  options: {
    bypassCache?: boolean;
    batchSize?: number;
    onProgress?: (progress: SpotifyImportProgress) => void;
    onPartialPlaylist?: (partial: ImportedPlaylistRecord) => void;
  } = {}
): Promise<SpotifyImportResult<ImportedPlaylistRecord>> {
  try {
    const playlistId = extractSpotifyPlaylistId(rawUrlOrUri);
    if (!playlistId) {
      return {
        ok: false,
        code: 'INVALID_URL',
        userMessage:
          'Paste a valid public Spotify playlist link (https://open.spotify.com/playlist/... or spotify:playlist:...).',
      };
    }

    const canonicalUrl = `https://open.spotify.com/playlist/${playlistId}`;
    const existingList = loadImportedPlaylists();
    const cachedMatch =
      existingList.find((p) => p.spotifyId === playlistId) || null;

    if (typeof navigator !== 'undefined' && navigator.onLine === false) {
      if (cachedMatch && cachedMatch.tracks.length > 0) {
        return {
          ok: true,
          data: cachedMatch,
          fromCache: true,
          notice: 'Offline — loaded your saved Spotify playlist from device storage.',
        };
      }
      return {
        ok: false,
        code: 'OFFLINE',
        userMessage:
          'You appear to be offline and this Spotify playlist has not been imported yet.',
      };
    }

    // Always kick off Spotify oEmbed in parallel for crisp square cover art & title
    const oembedPromise = fetchSpotifyOEmbedMeta(playlistId);

    const finalizeAndSave = async (candidate: {
      title?: string;
      ownerName?: string;
      description?: string;
      coverUrl?: string;
      tracks: ImportedPlaylistTrack[];
    }): Promise<SpotifyImportResult<ImportedPlaylistRecord>> => {
      const oembed = await oembedPromise;
      const bestCover =
        sanitizeHttpsUrl(oembed?.coverUrl) ||
        sanitizeHttpsUrl(candidate.coverUrl) ||
        sanitizeHttpsUrl(candidate.tracks[0]?.thumbnailUrl) ||
        '';
      const bestTitle =
        decodeHtmlEntities(oembed?.title || candidate.title || '') ||
        'Spotify Playlist';

      const cleanTracks = deduplicateImportedTracks(
        candidate.tracks
          .map((t, idx) => sanitizeTrack(t, playlistId, idx, bestCover))
          .filter((t): t is ImportedPlaylistTrack => Boolean(t))
      );

      if (cleanTracks.length === 0) {
        return {
          ok: false,
          code: 'EMPTY_PLAYLIST',
          userMessage:
            'No playable tracks could be extracted from this Spotify playlist. Make sure it is set to Public (not Private or Made-for-You).',
        };
      }

      const now = Date.now();
      const record: ImportedPlaylistRecord = {
        id: `sp-pl-${playlistId}`,
        spotifyId: playlistId,
        title: bestTitle,
        description:
          candidate.description ||
          (candidate.ownerName
            ? `Imported from Spotify (${candidate.ownerName}) · ${cleanTracks.length} tracks`
            : `Imported from Spotify · ${cleanTracks.length} tracks`),
        coverUrl: bestCover,
        source: 'spotify',
        sourceUrl: canonicalUrl,
        ownerName: candidate.ownerName,
        tracks: cleanTracks,
        importedAt: cachedMatch?.importedAt || now,
        updatedAt: now,
      };

      upsertImportedPlaylist(record);
      return { ok: true, data: record, fromCache: false };
    };

    // Tier 1: Authenticated Personal-tier Spotify API with safe batch pagination (25–50 songs/batch)
    // Persists every completed batch immediately to IndexedDB so partial imports are never lost.
    const activeSession = readStoredSpotifySession();
    if (activeSession) {
      options.onProgress?.({
        loaded: 0,
        total: 0,
        batchIndex: 0,
        stage: 'connecting',
        message: 'Connecting to Spotify playlist...',
      });
      const accumulatedTracks: ImportedPlaylistTrack[] = [];
      const oembedEarly = await oembedPromise.catch(() => null);
      const batchSize = Math.min(50, Math.max(25, options.batchSize ?? 50));

      const itemsRes = await fetchSpotifyPlaylistItemsPaginated(playlistId, {
        batchSize,
        onBatch: async ({ loaded, total, batchIndex, batchItems }) => {
          const offsetBase = accumulatedTracks.length;
          const mappedBatch = batchItems
            .map((t, idx) =>
              sanitizeTrack(
                {
                  id: t.id || `sp-imp-${playlistId}-${offsetBase + idx}`,
                  title: t.title,
                  artist: t.artist,
                  album: t.album,
                  durationSeconds: t.durationSeconds || 210,
                  thumbnailUrl: t.thumbnailUrl,
                  spotifyUri: t.uri,
                },
                playlistId,
                offsetBase + idx,
                oembedEarly?.coverUrl
              )
            )
            .filter((t): t is ImportedPlaylistTrack => Boolean(t));

          if (mappedBatch.length > 0) {
            accumulatedTracks.push(...mappedBatch);
            const deduped = deduplicateImportedTracks(accumulatedTracks);
            const now = Date.now();
            const partialRecord: ImportedPlaylistRecord = {
              id: `sp-pl-${playlistId}`,
              spotifyId: playlistId,
              title: decodeHtmlEntities(oembedEarly?.title || '') || 'Spotify Playlist',
              description: `Imported from Spotify · ${deduped.length} tracks`,
              coverUrl:
                sanitizeHttpsUrl(oembedEarly?.coverUrl) ||
                sanitizeHttpsUrl(deduped[0]?.thumbnailUrl) ||
                '',
              source: 'spotify',
              sourceUrl: canonicalUrl,
              tracks: deduped,
              importedAt: cachedMatch?.importedAt || now,
              updatedAt: now,
            };
            await upsertImportedPlaylistAsync(partialRecord);
            options.onPartialPlaylist?.(partialRecord);
            options.onProgress?.({
              loaded,
              total,
              batchIndex,
              stage: 'saving',
              message: `Saved batch ${batchIndex} (${deduped.length}${total > 0 ? `/${total}` : ''} tracks)...`,
            });
          }
        },
      });

      if (itemsRes.ok && accumulatedTracks.length > 0) {
        const finalized = await finalizeAndSave({
          title: oembedEarly?.title,
          coverUrl: oembedEarly?.coverUrl,
          tracks: accumulatedTracks,
        });
        if (finalized.ok) {
          options.onProgress?.({
            loaded: finalized.data.tracks.length,
            total: finalized.data.tracks.length,
            batchIndex: 1,
            stage: 'done',
            message: itemsRes.data.partial
              ? `Saved ${finalized.data.tracks.length} tracks (partial import — retry to fetch more).`
              : `Imported ${finalized.data.tracks.length} tracks.`,
          });
          if (itemsRes.data.partial) {
            return {
              ...finalized,
              notice: `Imported ${finalized.data.tracks.length} tracks before Spotify rate-limited the connection. Saved safely to device.`,
            };
          }
        }
        return finalized;
      }
    }

    // Tier 2: Same-origin Express proxy (`/api/import-playlist-url`) with 1 automatic retry
    if (canUseSameOriginApi()) {
      for (let attempt = 0; attempt < 2; attempt += 1) {
        try {
          options.onProgress?.({
            loaded: 0,
            total: 0,
            batchIndex: attempt,
            stage: 'fetching',
            message: attempt === 0 ? 'Reading playlist tracklist...' : 'Retrying playlist fetch...',
          });
          const res = await fetchWithTimeout(
            '/api/import-playlist-url',
            {
              method: 'POST',
              headers: { 'Content-Type': 'application/json' },
              body: JSON.stringify({ url: canonicalUrl }),
            },
            9500
          );
        const payload = (await res.json().catch(() => ({}))) as {
          ok?: boolean;
          error?: string;
          name?: string;
          description?: string;
          coverUrl?: string;
          tracks?: Array<{
            title: string;
            artist: string;
            album?: string;
            durationSeconds?: number;
            thumbnailUrl?: string;
            sourceTrackUri?: string;
          }>;
        };

        if (
          res.ok &&
          payload.ok &&
          Array.isArray(payload.tracks) &&
          payload.tracks.length > 0
        ) {
          const mapped = payload.tracks
            .map((t, idx) =>
              sanitizeTrack(
                {
                  id: `sp-imp-${playlistId}-${idx}`,
                  title: t.title,
                  artist: t.artist,
                  album: t.album,
                  durationSeconds: t.durationSeconds || 210,
                  thumbnailUrl: t.thumbnailUrl,
                  spotifyUri: t.sourceTrackUri,
                },
                playlistId,
                idx,
                payload.coverUrl
              )
            )
            .filter((t): t is ImportedPlaylistTrack => Boolean(t));

          if (mapped.length > 0) {
            return await finalizeAndSave({
              title: payload.name,
              description: payload.description,
              coverUrl: payload.coverUrl,
              tracks: mapped,
            });
          }
        }
        break;
        } catch {
          if (attempt === 0) {
            await new Promise((r) => globalThis.setTimeout(r, 450));
          }
        }
      }
    }

    // Tier 3 & 4: CORS-safe public embed fallback chain (works in Capacitor Android WebView & static hosts)
    const oembedResolved = await oembedPromise;
    const embedUrl = `https://open.spotify.com/embed/playlist/${encodeURIComponent(playlistId)}`;
    const embedTargets = [
      embedUrl,
      `https://api.allorigins.win/raw?url=${encodeURIComponent(embedUrl)}`,
      `https://corsproxy.io/?${encodeURIComponent(embedUrl)}`,
    ];

    for (const target of embedTargets) {
      try {
        const res = await fetchWithTimeout(target, {}, 7500);
        if (!res.ok) continue;
        const html = await res.text();
        const parsed = parseSpotifyEmbedHtml(
          html,
          playlistId,
          oembedResolved?.coverUrl
        );
        if (parsed && parsed.tracks.length > 0) {
          return await finalizeAndSave({
            title: parsed.title || oembedResolved?.title,
            ownerName: parsed.ownerName,
            coverUrl: parsed.coverUrl || oembedResolved?.coverUrl,
            tracks: parsed.tracks,
          });
        }
      } catch {
        // Try next fallback target
      }
    }

    // Tier 5: Restore cached snapshot if available (unless explicitly refreshing with no cache)
    if (!options.bypassCache && cachedMatch && cachedMatch.tracks.length > 0) {
      return {
        ok: true,
        data: cachedMatch,
        fromCache: true,
        notice:
          'Spotify embed was temporarily rate-limited — loaded your cached playlist copy.',
      };
    }

    return {
      ok: false,
      code: 'UNREACHABLE_OR_PRIVATE',
      userMessage:
        'Could not extract tracks from that Spotify playlist. Confirm the playlist is Public (not Private or Personalized Daily Mix), or paste tracks via CSV/Text import.',
    };
  } catch {
    return {
      ok: false,
      code: 'IMPORT_EXCEPTION',
      userMessage:
        'Spotify import encountered a temporary network issue. Please try again in a moment.',
    };
  }
}

/**
 * Converts an imported Spotify playlist track into a playable Kafal FM `Track`.
 * Leaves `youtubeId` empty and `audioUrl` undefined so Kafal FM's HTML5 `<audio>`
 * stream resolver (`resolvePlayableAudioStream`) immediately resolves full audio
 * by `title + artist`.
 */
export function importedSpotifyTrackToKafalTrack(
  item: ImportedPlaylistTrack,
  playlist: Pick<ImportedPlaylistRecord, 'id' | 'title' | 'coverUrl'>,
  index: number
): Track {
  const cleanTitle = decodeHtmlEntities(item.title);
  const cleanArtist = decodeHtmlEntities(item.artist || 'Spotify Artist');
  const cover = sanitizeHttpsUrl(item.thumbnailUrl) || sanitizeHttpsUrl(playlist.coverUrl);

  return {
    id: item.id || `${playlist.id}-track-${index}`,
    title: cleanTitle,
    devanagariTitle: cleanTitle,
    artist: cleanArtist,
    artistId: `spotify-artist-${cleanArtist
      .toLowerCase()
      .replace(/[^a-z0-9]+/g, '-')
      .replace(/^-|-$/g, '') || 'unknown'}`,
    albumId: playlist.id,
    albumTitle: item.album || playlist.title,
    album: item.album || playlist.title,
    releaseYear: '2026',
    releaseYearNumber: 2026,
    releaseDateTag: 'Spotify Import',
    valley: 'Imported from Spotify',
    era: 'Modern Indie',
    region: 'Garhwali',
    language: 'English',
    languageGroup: 'other',
    languageId: 'english',
    languageLabel: 'Spotify Import',
    folkForm: 'Imported Track',
    instruments: ['Vocals'],
    youtubeId: item.youtubeId || '',
    youtubeSearchQuery: `${cleanTitle} ${cleanArtist} official audio`,
    thumbnailUrl: cover || undefined,
    durationSeconds:
      item.durationSeconds && item.durationSeconds > 15 ? item.durationSeconds : 210,
    moods: ['roadtrip'],
    culturalNote: `Imported from Spotify playlist "${playlist.title}".`,
    lyrics: {
      devanagari: [cleanTitle],
      romanized: [cleanTitle],
      meaning: [`${cleanTitle} by ${cleanArtist} — imported from Spotify.`],
    },
    credits: {
      leadSingers: cleanArtist,
      coSingers: '',
      lyricist: cleanArtist,
      composer: cleanArtist,
      arranger: 'Spotify Import',
      studio: 'Spotify',
      label: playlist.title,
      director: cleanArtist,
      cast: cleanArtist,
    },
    behindTheScenes: {
      originAndInspiration: `Imported from Spotify playlist "${playlist.title}".`,
      makingAndAnecdotes: 'Audio streams automatically through Kafal FM HTML5 resolver.',
    },
    glossary: [],
    musicology: {
      folkFormDescription: 'Imported Spotify playlist track.',
      bpm: 112,
      taal: '4/4',
      raagInfluence: 'Contemporary',
      instrumentRoles: [],
    },
    mediaAppearances: [],
    isCustom: true,
    addedAt: Date.now(),
  };
}

export function importedPlaylistToKafalTracks(
  playlist: ImportedPlaylistRecord
): Track[] {
  return playlist.tracks.map((item, idx) =>
    importedSpotifyTrackToKafalTrack(item, playlist, idx)
  );
}
