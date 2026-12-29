import { ArtistProfile, LanguageId, Track } from '../data/tracks';
import {
  CustomLanguageEntry,
  getTrackLanguageId,
} from '../data/multiLanguageCatalog';
import { canUseSameOriginApi } from '../utils/capacitorRuntime';
import { sanitizeImageUrl } from '../utils/artworkFallback';
import {
  ImportedTrackItem,
  resolveImportedTracksAgainstCatalog,
} from '../utils/playlistTransfer';
import {
  SpotifyPlaylistSummary,
  SpotifyResult,
  SpotifySafeTrackItem,
  SpotifyTopArtist,
  SpotifyUserProfile,
  fetchSpotifyMe,
  fetchSpotifyMyPlaylists,
  fetchSpotifyPlaylistItemsPaginated,
  fetchSpotifyTopArtists,
  fetchSpotifyTopTracks,
  readStoredSpotifySession,
} from './spotifyAuth';
import {
  ensureLibraryMigratedToIdb,
  loadKvMeta,
  saveKvMeta,
} from '../utils/libraryDb';

export const SPOTIFY_SYNC_STORAGE_KEY = 'kafal_spotify_sync_v1';
const SPOTIFY_SYNC_KV_KEY = 'spotify_sync_state';
const MAX_CACHED_PUBLIC_PLAYLISTS = 50;
const MAX_SYNCED_PLAYLISTS_DETAIL = 20;

export interface SpotifySyncedTrackRecord {
  id: string;
  title: string;
  artist: string;
  album?: string;
  durationSeconds: number;
  thumbnailUrl?: string;
  releaseYear?: string;
}

export interface SpotifySyncedPlaylist {
  id: string; // e.g., `sp-pl-${spotifyId}`
  spotifyId: string;
  name: string;
  description: string;
  coverUrl?: string;
  ownerName?: string;
  trackCount: number;
  importedAt: number;
  sourceKind: 'oauth' | 'public-link';
  tracks: SpotifySyncedTrackRecord[];
}

export interface SpotifySyncState {
  user: SpotifyUserProfile | null;
  lastSyncedAt: number | null;
  playlists: SpotifySyncedPlaylist[];
  topArtists: SpotifyTopArtist[];
  topTracks: SpotifySyncedTrackRecord[];
  syncedLanguageHints: LanguageId[];
  publicPlaylistCache: Record<string, SpotifySyncedPlaylist>;
}

const EMPTY_SYNC_STATE: SpotifySyncState = {
  user: null,
  lastSyncedAt: null,
  playlists: [],
  topArtists: [],
  topTracks: [],
  syncedLanguageHints: [],
  publicPlaylistCache: {},
};

function sanitizeTrackRecord(
  raw: Partial<SpotifySafeTrackItem | SpotifySyncedTrackRecord>
): SpotifySyncedTrackRecord | null {
  const title = typeof raw.title === 'string' ? raw.title.trim() : '';
  if (!title) return null;
  const artist =
    typeof raw.artist === 'string' && raw.artist.trim()
      ? raw.artist.trim()
      : 'Spotify Artist';
  return {
    id:
      typeof raw.id === 'string' && raw.id
        ? raw.id
        : `sp-${title.toLowerCase().slice(0, 24)}-${artist.toLowerCase().slice(0, 16)}`,
    title,
    artist,
    album: typeof raw.album === 'string' ? raw.album.trim() : undefined,
    durationSeconds:
      typeof raw.durationSeconds === 'number' && raw.durationSeconds > 10
        ? Math.round(raw.durationSeconds)
        : 210,
    thumbnailUrl: sanitizeImageUrl(raw.thumbnailUrl),
    releaseYear:
      typeof raw.releaseYear === 'string' ? raw.releaseYear : undefined,
  };
}

let syncStateMemoryCache: SpotifySyncState | null = null;
let syncStateHydrationPromise: Promise<SpotifySyncState> | null = null;

function normalizeParsedSyncState(parsed: Partial<SpotifySyncState> | null): SpotifySyncState {
  if (!parsed || typeof parsed !== 'object') return { ...EMPTY_SYNC_STATE };
  return {
    user: parsed.user && typeof parsed.user === 'object' ? parsed.user : null,
    lastSyncedAt: typeof parsed.lastSyncedAt === 'number' ? parsed.lastSyncedAt : null,
    playlists: Array.isArray(parsed.playlists) ? parsed.playlists : [],
    topArtists: Array.isArray(parsed.topArtists) ? parsed.topArtists : [],
    topTracks: Array.isArray(parsed.topTracks) ? parsed.topTracks : [],
    syncedLanguageHints: Array.isArray(parsed.syncedLanguageHints)
      ? (parsed.syncedLanguageHints.filter(
          (l): l is LanguageId => typeof l === 'string' && Boolean(l.trim())
        ) as LanguageId[])
      : [],
    publicPlaylistCache:
      parsed.publicPlaylistCache && typeof parsed.publicPlaylistCache === 'object'
        ? parsed.publicPlaylistCache
        : {},
  };
}

function readLegacySyncFromLocalStorage(): SpotifySyncState {
  try {
    if (typeof localStorage === 'undefined') return { ...EMPTY_SYNC_STATE };
    const raw = localStorage.getItem(SPOTIFY_SYNC_STORAGE_KEY);
    if (!raw) return { ...EMPTY_SYNC_STATE };
    return normalizeParsedSyncState(JSON.parse(raw) as Partial<SpotifySyncState>);
  } catch {
    return { ...EMPTY_SYNC_STATE };
  }
}

export function hydrateSpotifySyncStateFromIdb(): Promise<SpotifySyncState> {
  if (syncStateHydrationPromise) return syncStateHydrationPromise;
  syncStateHydrationPromise = (async () => {
    await ensureLibraryMigratedToIdb();
    const stored = await loadKvMeta<Partial<SpotifySyncState>>(SPOTIFY_SYNC_KV_KEY);
    if (stored) {
      const normalized = normalizeParsedSyncState(stored);
      syncStateMemoryCache = normalized;
      return normalized;
    }
    const legacy = readLegacySyncFromLocalStorage();
    syncStateMemoryCache = legacy;
    return legacy;
  })();
  return syncStateHydrationPromise;
}

export function readSpotifySyncState(): SpotifySyncState {
  if (syncStateMemoryCache !== null) return syncStateMemoryCache;
  const legacy = readLegacySyncFromLocalStorage();
  syncStateMemoryCache = legacy;
  if (typeof indexedDB !== 'undefined' && !syncStateHydrationPromise) {
    void hydrateSpotifySyncStateFromIdb();
  }
  return legacy;
}

export function saveSpotifySyncState(state: SpotifySyncState): void {
  const cacheEntries = Object.entries(state.publicPlaylistCache || {});
  let nextCache = state.publicPlaylistCache || {};
  if (cacheEntries.length > MAX_CACHED_PUBLIC_PLAYLISTS) {
    const sorted = cacheEntries
      .sort((a, b) => (b[1]?.importedAt || 0) - (a[1]?.importedAt || 0))
      .slice(0, MAX_CACHED_PUBLIC_PLAYLISTS);
    nextCache = Object.fromEntries(sorted);
  }

  const compact: SpotifySyncState = {
    ...state,
    playlists: (state.playlists || []).slice(0, 50),
    topArtists: (state.topArtists || []).slice(0, 15),
    topTracks: (state.topTracks || []).slice(0, 20),
    publicPlaylistCache: nextCache,
  };

  syncStateMemoryCache = compact;
  void saveKvMeta(SPOTIFY_SYNC_KV_KEY, compact);
}

export function clearSpotifySyncState(): void {
  syncStateMemoryCache = { ...EMPTY_SYNC_STATE };
  void saveKvMeta(SPOTIFY_SYNC_KV_KEY, { ...EMPTY_SYNC_STATE });
  try {
    if (typeof localStorage !== 'undefined') {
      localStorage.removeItem(SPOTIFY_SYNC_STORAGE_KEY);
    }
  } catch {
    // ignore
  }
}

/**
 * Extracts a Spotify `playlistId` from any `open.spotify.com/playlist/{id}` URL,
 * `spotify:playlist:{id}` URI, or bare 22-character Spotify base62 ID.
 */
export function extractSpotifyPlaylistId(rawInput: string): string | null {
  const clean = (rawInput || '').trim();
  if (!clean) return null;

  const urlMatch = clean.match(
    /open\.spotify\.com\/(?:intl-[a-z-]+\/)?playlist\/([A-Za-z0-9]+)/i
  );
  if (urlMatch?.[1]) {
    return urlMatch[1];
  }

  const uriMatch = clean.match(/^spotify:playlist:([A-Za-z0-9]+)$/i);
  if (uriMatch?.[1]) {
    return uriMatch[1];
  }

  if (/^[A-Za-z0-9]{22}$/.test(clean)) {
    return clean;
  }

  return null;
}

/**
 * Syncs connected Spotify profile, user playlists (`limit=20`), playlist items (`limit=50`),
 * top artists (`limit=10`), and top tracks (`limit=10`) with graceful error handling.
 */
export async function syncConnectedSpotifyAccount(): Promise<
  SpotifyResult<{
    state: SpotifySyncState;
    warnings: string[];
  }>
> {
  const warnings: string[] = [];
  const existing = readSpotifySyncState();

  try {
    const [meRes, playlistsRes, topArtistsRes, topTracksRes] =
      await Promise.all([
        fetchSpotifyMe(),
        fetchSpotifyMyPlaylists(20),
        fetchSpotifyTopArtists(10),
        fetchSpotifyTopTracks(10),
      ]);

    if (!meRes.ok && !playlistsRes.ok && !topArtistsRes.ok && !topTracksRes.ok) {
      return {
        ok: false,
        userMessage: meRes.userMessage,
        status: meRes.status,
        code: meRes.code,
      };
    }

    const user = meRes.ok ? meRes.data : existing.user;
    if (!meRes.ok) warnings.push(meRes.userMessage);

    const topArtists = topArtistsRes.ok
      ? topArtistsRes.data
      : existing.topArtists;
    if (!topArtistsRes.ok) warnings.push(topArtistsRes.userMessage);

    const topTracks: SpotifySyncedTrackRecord[] = topTracksRes.ok
      ? topTracksRes.data
          .map(sanitizeTrackRecord)
          .filter((t): t is SpotifySyncedTrackRecord => Boolean(t))
      : existing.topTracks;
    if (!topTracksRes.ok) warnings.push(topTracksRes.userMessage);

    const syncedPlaylists: SpotifySyncedPlaylist[] = [];
    const playlistSummaries: SpotifyPlaylistSummary[] = playlistsRes.ok
      ? playlistsRes.data
      : [];
    if (!playlistsRes.ok) warnings.push(playlistsRes.userMessage);

    const now = Date.now();
    const targetPlaylists = playlistSummaries.slice(0, MAX_SYNCED_PLAYLISTS_DETAIL);

    // Fetch playlist items sequentially in safe batches of 50 with retry to avoid 429 bursts
    for (let i = 0; i < targetPlaylists.length; i += 2) {
      const batch = targetPlaylists.slice(i, i + 2);
      const itemResults = await Promise.all(
        batch.map((pl) =>
          fetchSpotifyPlaylistItemsPaginated(pl.id, { batchSize: 50, maxTracks: 500 })
        )
      );

      batch.forEach((pl, idx) => {
        const itemsRes = itemResults[idx];
        const cachedMatch = existing.publicPlaylistCache[pl.id];
        if (itemsRes.ok) {
          const tracks = itemsRes.data.items
            .map((t) =>
              sanitizeTrackRecord({
                ...t,
                thumbnailUrl: t.thumbnailUrl || pl.coverUrl,
              })
            )
            .filter((t): t is SpotifySyncedTrackRecord => Boolean(t));

          syncedPlaylists.push({
            id: `sp-pl-${pl.id}`,
            spotifyId: pl.id,
            name: pl.name,
            description:
              pl.description ||
              `Synced from Spotify (${pl.ownerName}) · ${tracks.length} tracks`,
            coverUrl: pl.coverUrl || tracks[0]?.thumbnailUrl,
            ownerName: pl.ownerName,
            trackCount: tracks.length || pl.totalTracks,
            importedAt: now,
            sourceKind: 'oauth',
            tracks,
          });
        } else if (cachedMatch) {
          syncedPlaylists.push(cachedMatch);
          warnings.push(`Used cached tracks for "${pl.name}".`);
        }
      });
    }

    // Merge newly synced playlists with any prior manually imported public-link playlists
    const mergedById = new Map<string, SpotifySyncedPlaylist>();
    for (const pl of syncedPlaylists) {
      mergedById.set(pl.spotifyId, pl);
    }
    for (const prevPl of existing.playlists) {
      if (!mergedById.has(prevPl.spotifyId) && prevPl.sourceKind === 'public-link') {
        mergedById.set(prevPl.spotifyId, prevPl);
      }
    }

    const nextCache = { ...existing.publicPlaylistCache };
    for (const pl of syncedPlaylists) {
      if (pl.tracks.length > 0) {
        nextCache[pl.spotifyId] = pl;
      }
    }

    const nextState: SpotifySyncState = {
      user,
      lastSyncedAt: now,
      playlists: Array.from(mergedById.values()),
      topArtists,
      topTracks,
      syncedLanguageHints: existing.syncedLanguageHints,
      publicPlaylistCache: nextCache,
    };

    saveSpotifySyncState(nextState);
    return {
      ok: true,
      data: {
        state: nextState,
        warnings,
      },
    };
  } catch {
    return {
      ok: false,
      userMessage:
        'Spotify sync ran into an unexpected network error. Your existing local library is untouched.',
      code: 'SYNC_FAILED',
    };
  }
}

async function fetchPublicSpotifyViaOEmbed(
  playlistId: string
): Promise<{ title?: string; thumbnailUrl?: string } | null> {
  try {
    const controller = new AbortController();
    const timer = globalThis.setTimeout(() => controller.abort(), 5000);
    try {
      const target = `https://open.spotify.com/playlist/${encodeURIComponent(playlistId)}`;
      const res = await fetch(
        `https://open.spotify.com/oembed?url=${encodeURIComponent(target)}`,
        { signal: controller.signal }
      );
      if (!res.ok) return null;
      const json = (await res.json()) as {
        title?: string;
        thumbnail_url?: string;
      };
      return {
        title: typeof json.title === 'string' ? json.title.trim() : undefined,
        thumbnailUrl: sanitizeImageUrl(json.thumbnail_url),
      };
    } finally {
      globalThis.clearTimeout(timer);
    }
  } catch {
    return null;
  }
}

/**
 * Zero-Config Public Spotify Playlist URL Importer (works even without login).
 * Extracts `playlistId`, fetches tracks/artists/cover art, caches in `localStorage`,
 * and gracefully falls back to cached `localStorage` data if offline or rate-limited.
 */
export async function importPublicSpotifyPlaylistByUrl(
  rawUrlOrId: string
): Promise<
  SpotifyResult<{
    playlist: SpotifySyncedPlaylist;
    fromCache: boolean;
    notice?: string;
  }>
> {
  try {
    const playlistId = extractSpotifyPlaylistId(rawUrlOrId);
    if (!playlistId) {
      return {
        ok: false,
        userMessage:
          'Paste a valid public Spotify link (e.g. https://open.spotify.com/playlist/...).',
        code: 'INVALID_SPOTIFY_URL',
      };
    }

    const syncState = readSpotifySyncState();
    const cachedPlaylist =
      syncState.publicPlaylistCache[playlistId] ||
      syncState.playlists.find((p) => p.spotifyId === playlistId) ||
      null;

    const persistSyncedPlaylist = (playlist: SpotifySyncedPlaylist) => {
      const prev = readSpotifySyncState();
      const filtered = prev.playlists.filter(
        (p) => p.spotifyId !== playlist.spotifyId
      );
      const next: SpotifySyncState = {
        ...prev,
        playlists: [playlist, ...filtered],
        publicPlaylistCache: {
          ...prev.publicPlaylistCache,
          [playlist.spotifyId]: playlist,
        },
      };
      saveSpotifySyncState(next);
    };

    const isOffline =
      typeof navigator !== 'undefined' && navigator.onLine === false;
    if (isOffline) {
      if (cachedPlaylist && cachedPlaylist.tracks.length > 0) {
        return {
          ok: true,
          data: {
            playlist: cachedPlaylist,
            fromCache: true,
            notice:
              'You appear to be offline — loaded your previously cached Spotify playlist.',
          },
        };
      }
      return {
        ok: false,
        userMessage:
          'You are offline and this playlist has not been cached yet.',
        code: 'OFFLINE',
      };
    }

    // Path A: When user has connected Spotify PKCE, fetch in safe batches of 50 with retry + oEmbed metadata
    const activeSession = readStoredSpotifySession();
    if (activeSession) {
      const [itemsRes, oembedMeta] = await Promise.all([
        fetchSpotifyPlaylistItemsPaginated(playlistId, { batchSize: 50, maxTracks: 1000 }),
        fetchPublicSpotifyViaOEmbed(playlistId),
      ]);

      if (itemsRes.ok && itemsRes.data.items.length > 0) {
        const coverUrl =
          oembedMeta?.thumbnailUrl || itemsRes.data.items[0]?.thumbnailUrl;
        const tracks = itemsRes.data.items
          .map((t) =>
            sanitizeTrackRecord({
              ...t,
              thumbnailUrl: t.thumbnailUrl || coverUrl,
            })
          )
          .filter((t): t is SpotifySyncedTrackRecord => Boolean(t));

        const imported: SpotifySyncedPlaylist = {
          id: `sp-pl-${playlistId}`,
          spotifyId: playlistId,
          name: oembedMeta?.title || 'Spotify Playlist',
          description: `Imported from Spotify · ${tracks.length} tracks`,
          coverUrl,
          trackCount: tracks.length,
          importedAt: Date.now(),
          sourceKind: 'public-link',
          tracks,
        };
        persistSyncedPlaylist(imported);
        return {
          ok: true,
          data: { playlist: imported, fromCache: false },
        };
      }

      if (!itemsRes.ok && itemsRes.status === 429 && cachedPlaylist) {
        return {
          ok: true,
          data: {
            playlist: cachedPlaylist,
            fromCache: true,
            notice:
              'Spotify rate limit reached — loaded your cached playlist from localStorage.',
          },
        };
      }
    }

    // Path B: Zero-Config Public Link Import via Kafal FM same-origin backend parser (on Web)
    const canonicalUrl = `https://open.spotify.com/playlist/${playlistId}`;
    if (canUseSameOriginApi()) {
      const controller = new AbortController();
      const timer = globalThis.setTimeout(() => controller.abort(), 9500);
      try {
        const res = await fetch('/api/import-playlist-url', {
          method: 'POST',
          headers: { 'Content-Type': 'application/json' },
          body: JSON.stringify({ url: canonicalUrl }),
          signal: controller.signal,
        });

        let payload: {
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
          }>;
        } = {};
        try {
          payload = (await res.json()) as typeof payload;
        } catch {
          payload = {};
        }

        if (res.ok && payload.ok && Array.isArray(payload.tracks) && payload.tracks.length > 0) {
          const coverUrl = sanitizeImageUrl(payload.coverUrl);
          const tracks = payload.tracks
            .map((t, idx) =>
              sanitizeTrackRecord({
                id: `sp-pub-${playlistId}-${idx}`,
                title: t.title,
                artist: t.artist,
                album: t.album,
                durationSeconds: t.durationSeconds || 210,
                thumbnailUrl: sanitizeImageUrl(t.thumbnailUrl) || coverUrl,
              })
            )
            .filter((t): t is SpotifySyncedTrackRecord => Boolean(t));

          if (tracks.length > 0) {
            const imported: SpotifySyncedPlaylist = {
              id: `sp-pl-${playlistId}`,
              spotifyId: playlistId,
              name: payload.name || 'Spotify Public Playlist',
              description:
                payload.description ||
                `Imported from Spotify public link · ${tracks.length} tracks`,
              coverUrl: coverUrl || tracks[0]?.thumbnailUrl,
              trackCount: tracks.length,
              importedAt: Date.now(),
              sourceKind: 'public-link',
              tracks,
            };
            persistSyncedPlaylist(imported);
            return {
              ok: true,
              data: { playlist: imported, fromCache: false },
            };
          }
        }

        if ((res.status === 429 || res.status >= 500) && cachedPlaylist) {
          return {
            ok: true,
            data: {
              playlist: cachedPlaylist,
              fromCache: true,
              notice:
                'Spotify public endpoint was busy — restored cached playlist.',
            },
          };
        }

        if (!res.ok) {
          return {
            ok: false,
            userMessage:
              payload.error ||
              'Could not load that Spotify playlist. Confirm it is set to Public (not Private or Made-for-You).',
            status: res.status,
            code: 'PUBLIC_IMPORT_FAILED',
          };
        }
      } catch {
        if (cachedPlaylist) {
          return {
            ok: true,
            data: {
              playlist: cachedPlaylist,
              fromCache: true,
              notice:
                'Network timeout while contacting Spotify — loaded cached playlist.',
            },
          };
        }
      } finally {
        globalThis.clearTimeout(timer);
      }
    }

    // Path C: Capacitor APK direct fallback via embed HTML or cached snapshot
    try {
      const embedRes = await fetch(
        `https://open.spotify.com/embed/playlist/${encodeURIComponent(playlistId)}`
      );
      if (embedRes.ok) {
        const html = await embedRes.text();
        const match = html.match(
          /<script[^>]*id="__NEXT_DATA__"[^>]*>([\s\S]*?)<\/script>/
        );
        if (match?.[1]) {
          const nextData = JSON.parse(match[1]) as {
            props?: {
              pageProps?: {
                state?: {
                  data?: {
                    entity?: {
                      name?: string;
                      title?: string;
                      subtitle?: string;
                      visualIdentity?: { image?: Array<{ url?: string }> };
                      coverArt?: { sources?: Array<{ url?: string }> };
                      trackList?: Array<{
                        title?: string;
                        subtitle?: string;
                        duration?: number;
                        uri?: string;
                      }>;
                    };
                  };
                };
              };
            };
          };
          const entity = nextData?.props?.pageProps?.state?.data?.entity;
          const coverUrl = sanitizeImageUrl(
            entity?.visualIdentity?.image?.[0]?.url ||
              entity?.coverArt?.sources?.[0]?.url
          );
          const rawList = Array.isArray(entity?.trackList)
            ? entity.trackList
            : [];
          const tracks = rawList
            .map((t, idx) =>
              sanitizeTrackRecord({
                id: `sp-pub-${playlistId}-${idx}`,
                title: t.title || '',
                artist: t.subtitle || 'Spotify Artist',
                durationSeconds:
                  typeof t.duration === 'number' && t.duration > 0
                    ? Math.round(t.duration / 1000)
                    : 210,
                thumbnailUrl: coverUrl,
              })
            )
            .filter((t): t is SpotifySyncedTrackRecord => Boolean(t));

          if (tracks.length > 0) {
            const imported: SpotifySyncedPlaylist = {
              id: `sp-pl-${playlistId}`,
              spotifyId: playlistId,
              name: String(entity?.name || entity?.title || 'Spotify Playlist'),
              description: `Imported from Spotify · ${tracks.length} tracks`,
              coverUrl,
              trackCount: tracks.length,
              importedAt: Date.now(),
              sourceKind: 'public-link',
              tracks,
            };
            persistSyncedPlaylist(imported);
            return {
              ok: true,
              data: { playlist: imported, fromCache: false },
            };
          }
        }
      }
    } catch {
      // ignore WebView CORS blocks and check cache below
    }

    if (cachedPlaylist && cachedPlaylist.tracks.length > 0) {
      return {
        ok: true,
        data: {
          playlist: cachedPlaylist,
          fromCache: true,
          notice:
            'Loaded your previously cached Spotify playlist from localStorage.',
        },
      };
    }

    return {
      ok: false,
      userMessage:
        'Could not read that Spotify playlist without login. Make sure it is Public, connect Spotify above, or use CSV/text import.',
      code: 'PUBLIC_PLAYLIST_UNAVAILABLE',
    };
  } catch {
    return {
      ok: false,
      userMessage:
        'Unable to import that Spotify playlist link right now.',
      code: 'UNEXPECTED_ERROR',
    };
  }
}

/**
 * Converts a SpotifySyncedPlaylist into Kafal FM catalog-matched or custom Track records
 * (using title+artist for free HTML5 audio resolution—never relying on `preview_url`).
 */
export function convertSpotifyPlaylistToKafalTracks(params: {
  playlist: SpotifySyncedPlaylist;
  catalogTracks: Track[];
  selectedLanguages: LanguageId[];
}): {
  resolvedTrackIds: string[];
  resolvedTracks: Track[];
  newCustomTracks: Track[];
  catalogMatchCount: number;
} {
  const items: ImportedTrackItem[] = params.playlist.tracks.map((t) => ({
    title: t.title,
    artist: t.artist,
    album: t.album || params.playlist.name,
    durationSeconds: t.durationSeconds,
    thumbnailUrl: sanitizeImageUrl(t.thumbnailUrl) || params.playlist.coverUrl,
    releaseYear: t.releaseYear,
    // Intentionally omit `previewUrl` so playback always resolves full tracks via Kafal HTML5 audio resolver
  }));

  const resolved = resolveImportedTracksAgainstCatalog({
    items,
    catalogTracks: params.catalogTracks,
    selectedLanguages: params.selectedLanguages,
    sourceApp: 'spotify',
    playlistName: params.playlist.name,
  });

  return {
    resolvedTrackIds: resolved.resolvedTrackIds,
    resolvedTracks: resolved.resolvedTracks,
    newCustomTracks: resolved.newCustomTracks,
    catalogMatchCount: resolved.catalogMatchCount,
  };
}

/**
 * Computes matched Kafal FM artist IDs and language hints from Spotify top artists & tracks
 * so Kafal FM's Explore shelves, Artists tab, and Taste DNA adapt automatically.
 */
export function deriveSpotifyPreferenceUpdates(params: {
  syncState: SpotifySyncState;
  resolvedTracks: Track[];
  allArtists: ArtistProfile[];
  currentSelectedArtists: string[];
  currentSelectedLanguages: LanguageId[];
  customLanguages?: CustomLanguageEntry[];
}): {
  mergedArtistIds: string[];
  addedArtistNames: string[];
  detectedLanguageIds: LanguageId[];
} {
  const normalizeArtist = (s: string) =>
    s
      .toLowerCase()
      .replace(/[^a-z0-9\u0900-\u097f]+/g, ' ')
      .trim();

  const spotifyArtistNames = new Set<string>();
  for (const a of params.syncState.topArtists) {
    if (a.name) spotifyArtistNames.add(normalizeArtist(a.name));
  }
  for (const tr of params.resolvedTracks) {
    const primary = normalizeArtist(tr.artist.split(',')[0] || tr.artist);
    if (primary) spotifyArtistNames.add(primary);
  }

  const nextArtistSet = new Set(params.currentSelectedArtists);
  const addedArtistNames: string[] = [];

  for (const artist of params.allArtists) {
    const norm = normalizeArtist(artist.name);
    const matched = Array.from(spotifyArtistNames).some(
      (sp) => sp && (norm === sp || norm.includes(sp) || sp.includes(norm))
    );
    if (matched && !nextArtistSet.has(artist.id)) {
      nextArtistSet.add(artist.id);
      addedArtistNames.push(artist.name);
    }
  }

  const langCounts = new Map<string, number>();
  for (const tr of params.resolvedTracks) {
    const langId = getTrackLanguageId(tr);
    if (langId) {
      langCounts.set(langId, (langCounts.get(langId) || 0) + 1);
    }
  }

  const detectedLanguageIds = Array.from(langCounts.entries())
    .filter(([, count]) => count >= 2)
    .sort((a, b) => b[1] - a[1])
    .map(([lang]) => lang as LanguageId);

  return {
    mergedArtistIds: Array.from(nextArtistSet),
    addedArtistNames,
    detectedLanguageIds,
  };
}
