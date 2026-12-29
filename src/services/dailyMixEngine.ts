/**
 * Kafal FM — Zero-Cost Smart Playlist Discovery & Daily Mix Engine
 *
 * - Records lightweight listening signals in IndexedDB (recent plays, liked artists,
 *   completed plays, 15s skips, preferred languages).
 * - Generates fresh Daily Mixes using the 50% / 30% / 20% recipe:
 *   50% familiar favorites & top-artist tracks
 *   30% newer releases (current year / "latest official audio" keyless search + recent catalog)
 *   20% discovery tracks (related/other artists & mood keywords)
 * - Strips live/reaction/shorts/jukebox/duplicate uploads and prevents the same song
 *   from appearing in multiple Daily Mixes at once.
 * - Lazy metadata-first only: stores title, artist, thumbnail, and cached videoId (if known);
 *   never resolves audio streams upfront.
 */

import type { LanguageId, Track } from '../data/tracks';
import { getTrackLanguageId, getTrackLanguageLabel } from '../data/multiLanguageCatalog';
import { loadKvMeta, saveKvMeta } from '../utils/libraryDb';
import { normalizeTrackMatchText } from '../utils/trackMatchScorer';
import { parseTrackEntities } from '../utils/trackMetadataParser';
import { cacheResolvedVideoId, isValidYouTubeVideoId } from './youtubeFallback';

const SIGNALS_KV_KEY = 'daily_mix_signals_v1';
const DAILY_MIXES_KV_KEY = 'daily_mixes_cache_v1';
const MAX_RECENT_PLAYS = 80;
const MAX_TRACK_STATS = 600;
const SEARCH_TIMEOUT_MS = 4500;
const TARGET_MIX_SIZE = 16;

// Exact signal weights
const WEIGHT_LIKE = 4.0;
const WEIGHT_COMPLETE = 3.0;
const WEIGHT_PLAY_START = 1.0;
const WEIGHT_SKIP_15S = -4.5;

const JUNK_TITLE_RE =
  /\b(shorts?|#shorts?|reaction|reacts?|live\s*(?:at|from|in|session|concert|performance|show)?|unplugged\s*live|karaoke|instrumental\s*only|status|whatsapp|ringtone|8d\s*audio|slowed|reverb|mashup|jukebox|full\s*album|non[- ]?stop|playlist|compilation|teaser|trailer|promo|behind\s*the\s*scenes|interview|podcast|cover\s*by|sped\s*up|nightcore|bass\s*boosted|lo[- ]?fi\s*flip|dj\s*remix)\b/i;

export interface SignalRecentPlay {
  trackId: string;
  signature: string;
  title: string;
  artist: string;
  language: string;
  timestamp: number;
  completed: boolean;
}

export interface SignalArtistStat {
  name: string;
  plays: number;
  completions: number;
  likes: number;
  skips15s: number;
  lastAt: number;
}

export interface SignalTrackStat {
  trackId: string;
  signature: string;
  title: string;
  artist: string;
  plays: number;
  completions: number;
  likes: number;
  skips15s: number;
  lastPlayedAt: number;
  lastSkippedAt: number;
}

export interface DailyMixListeningSignals {
  recentPlays: SignalRecentPlay[];
  artistStats: Record<string, SignalArtistStat>;
  trackStats: Record<string, SignalTrackStat>;
  languageCounts: Record<string, number>;
  updatedAt: number;
}

export interface GeneratedDailyMix {
  id: string;
  kind: 'daily-1' | 'daily-2' | 'new-releases' | 'chill-mood';
  title: string;
  subtitle: string;
  recipeLabel: string;
  coverUrl?: string;
  accentSeed: string;
  tracks: Track[];
  generatedAt: number;
}

export interface DailyMixBundle {
  dateKey: string;
  languageSignature: string;
  generatedAt: number;
  mixes: GeneratedDailyMix[];
  sourceNote: string;
}

const EMPTY_SIGNALS: DailyMixListeningSignals = {
  recentPlays: [],
  artistStats: {},
  trackStats: {},
  languageCounts: {},
  updatedAt: 0,
};

let signalsMemory: DailyMixListeningSignals = { ...EMPTY_SIGNALS };
let signalsHydrated = false;
let signalsSaveTimer: ReturnType<typeof globalThis.setTimeout> | null = null;
let cachedBundleMemory: DailyMixBundle | null = null;

function getTodayDateKey(): string {
  const now = new Date();
  const y = now.getFullYear();
  const m = String(now.getMonth() + 1).padStart(2, '0');
  const d = String(now.getDate()).padStart(2, '0');
  return `${y}-${m}-${d}`;
}

export function getMixTrackSignature(track: Pick<Track, 'title' | 'artist'>): string {
  const parsed = parseTrackEntities(track as Track);
  const titleNorm = normalizeTrackMatchText(parsed.cleanTitle || track.title || '');
  const artistNorm = normalizeTrackMatchText(
    (parsed.primaryArtist || track.artist || '').split(/[,/&]/)[0] || ''
  );
  return `${titleNorm}::${artistNorm}`;
}

function getPrimaryArtistKey(artist?: string): { key: string; name: string } {
  const cleanName = String(artist || '')
    .split(/[,/&]|\bfeat\.?\b|\bft\.?\b|\bx\b/i)[0]
    .replace(/\s+/g, ' ')
    .trim();
  return {
    key: normalizeTrackMatchText(cleanName),
    name: cleanName || 'Artist',
  };
}

function isCleanMusicTrack(track: Track | null | undefined): boolean {
  if (!track || !track.id || !track.title?.trim()) return false;
  if (JUNK_TITLE_RE.test(track.title)) return false;
  const dur = Number(track.durationSeconds || 0);
  if (dur > 0 && (dur < 55 || dur > 720)) return false;
  return true;
}

function scheduleSignalsPersist(): void {
  if (signalsSaveTimer) return;
  signalsSaveTimer = globalThis.setTimeout(() => {
    signalsSaveTimer = null;
    // Prune trackStats softly so IndexedDB payload stays tiny
    const entries = Object.entries(signalsMemory.trackStats);
    if (entries.length > MAX_TRACK_STATS) {
      entries.sort((a, b) => (b[1]?.lastPlayedAt || 0) - (a[1]?.lastPlayedAt || 0));
      signalsMemory.trackStats = Object.fromEntries(entries.slice(0, MAX_TRACK_STATS));
    }
    signalsMemory.updatedAt = Date.now();
    void saveKvMeta(SIGNALS_KV_KEY, signalsMemory);
  }, 600);
}

export async function hydrateDailyMixStateFromIdb(): Promise<{
  signals: DailyMixListeningSignals;
  bundle: DailyMixBundle | null;
}> {
  const [loadedSignals, loadedBundle] = await Promise.all([
    loadKvMeta<DailyMixListeningSignals>(SIGNALS_KV_KEY),
    loadKvMeta<DailyMixBundle>(DAILY_MIXES_KV_KEY),
  ]);
  if (loadedSignals && typeof loadedSignals === 'object') {
    signalsMemory = {
      recentPlays: Array.isArray(loadedSignals.recentPlays) ? loadedSignals.recentPlays : [],
      artistStats:
        loadedSignals.artistStats && typeof loadedSignals.artistStats === 'object'
          ? loadedSignals.artistStats
          : {},
      trackStats:
        loadedSignals.trackStats && typeof loadedSignals.trackStats === 'object'
          ? loadedSignals.trackStats
          : {},
      languageCounts:
        loadedSignals.languageCounts && typeof loadedSignals.languageCounts === 'object'
          ? loadedSignals.languageCounts
          : {},
      updatedAt: Number(loadedSignals.updatedAt) || 0,
    };
  }
  if (loadedBundle && Array.isArray(loadedBundle.mixes) && loadedBundle.mixes.length > 0) {
    cachedBundleMemory = loadedBundle;
  }
  signalsHydrated = true;
  return { signals: signalsMemory, bundle: cachedBundleMemory };
}

export function getDailyMixSignals(): DailyMixListeningSignals {
  if (!signalsHydrated) {
    void hydrateDailyMixStateFromIdb();
  }
  return signalsMemory;
}

export function getCachedDailyMixBundle(): DailyMixBundle | null {
  return cachedBundleMemory;
}

function ensureTrackStat(track: Track): SignalTrackStat {
  const sig = getMixTrackSignature(track) || track.id;
  const existing = signalsMemory.trackStats[sig];
  if (existing) return existing;
  const created: SignalTrackStat = {
    trackId: track.id,
    signature: sig,
    title: track.title,
    artist: track.artist || 'Artist',
    plays: 0,
    completions: 0,
    likes: 0,
    skips15s: 0,
    lastPlayedAt: 0,
    lastSkippedAt: 0,
  };
  signalsMemory.trackStats[sig] = created;
  return created;
}

function ensureArtistStat(artistRaw?: string): SignalArtistStat | null {
  const { key, name } = getPrimaryArtistKey(artistRaw);
  if (!key) return null;
  const existing = signalsMemory.artistStats[key];
  if (existing) return existing;
  const created: SignalArtistStat = {
    name,
    plays: 0,
    completions: 0,
    likes: 0,
    skips15s: 0,
    lastAt: 0,
  };
  signalsMemory.artistStats[key] = created;
  return created;
}

export function recordMixPlayStart(track: Track | null | undefined): void {
  if (!track || !track.id || !track.title) return;
  const now = Date.now();
  const sig = getMixTrackSignature(track) || track.id;
  const tStat = ensureTrackStat(track);
  tStat.plays += 1;
  tStat.lastPlayedAt = now;

  const aStat = ensureArtistStat(track.artist);
  if (aStat) {
    aStat.plays += 1;
    aStat.lastAt = now;
  }

  const lang = getTrackLanguageId(track) || track.language || 'hindi';
  signalsMemory.languageCounts[lang] = (signalsMemory.languageCounts[lang] || 0) + 1;

  signalsMemory.recentPlays = [
    {
      trackId: track.id,
      signature: sig,
      title: track.title,
      artist: track.artist || 'Artist',
      language: lang,
      timestamp: now,
      completed: false,
    },
    ...signalsMemory.recentPlays.filter((r) => r.signature !== sig),
  ].slice(0, MAX_RECENT_PLAYS);

  scheduleSignalsPersist();
}

export function recordMixCompleted(track: Track | null | undefined): void {
  if (!track || !track.id || !track.title) return;
  const now = Date.now();
  const sig = getMixTrackSignature(track) || track.id;
  const tStat = ensureTrackStat(track);
  tStat.completions += 1;
  tStat.lastPlayedAt = now;

  const aStat = ensureArtistStat(track.artist);
  if (aStat) {
    aStat.completions += 1;
    aStat.lastAt = now;
  }

  const recentHit = signalsMemory.recentPlays.find((r) => r.signature === sig);
  if (recentHit) recentHit.completed = true;

  scheduleSignalsPersist();
}

export function recordMixSkip15s(track: Track | null | undefined): void {
  if (!track || !track.id || !track.title) return;
  const now = Date.now();
  const tStat = ensureTrackStat(track);
  tStat.skips15s += 1;
  tStat.lastSkippedAt = now;

  const aStat = ensureArtistStat(track.artist);
  if (aStat) {
    aStat.skips15s += 1;
  }

  scheduleSignalsPersist();
}

export function recordMixLike(track: Track | null | undefined, isLiked: boolean): void {
  if (!track || !track.id || !track.title) return;
  const now = Date.now();
  const tStat = ensureTrackStat(track);
  tStat.likes = Math.max(0, tStat.likes + (isLiked ? 1 : -1));
  if (isLiked) tStat.lastPlayedAt = now;

  const aStat = ensureArtistStat(track.artist);
  if (aStat) {
    aStat.likes = Math.max(0, aStat.likes + (isLiked ? 1 : -1));
    if (isLiked) aStat.lastAt = now;
  }

  if (isLiked) {
    const lang = getTrackLanguageId(track) || track.language || 'hindi';
    signalsMemory.languageCounts[lang] = (signalsMemory.languageCounts[lang] || 0) + 2;
  }

  scheduleSignalsPersist();
}

function scoreTrackAffinity(
  track: Track,
  favoritesSet: Set<string>,
  playCounts: Record<string, number>,
  signals: DailyMixListeningSignals
): number {
  const sig = getMixTrackSignature(track);
  const tStat = signals.trackStats[sig];
  const { key: artistKey } = getPrimaryArtistKey(track.artist);
  const aStat = artistKey ? signals.artistStats[artistKey] : undefined;

  let score = 0;
  if (favoritesSet.has(track.id)) score += WEIGHT_LIKE * 1.5;
  score += (playCounts[track.id] || 0) * 0.85;

  if (tStat) {
    score += tStat.likes * WEIGHT_LIKE;
    score += tStat.completions * WEIGHT_COMPLETE;
    score += tStat.plays * WEIGHT_PLAY_START;
    score += tStat.skips15s * WEIGHT_SKIP_15S;
  }

  if (aStat) {
    const artistWeight =
      aStat.likes * 1.8 + aStat.completions * 1.4 + aStat.plays * 0.45 - aStat.skips15s * 0.9;
    score += Math.max(-4, Math.min(10, artistWeight));
  }

  const lang = getTrackLanguageId(track) || track.language || '';
  if (lang && signals.languageCounts[lang]) {
    score += Math.min(2.5, signals.languageCounts[lang] * 0.15);
  }

  return score;
}

function rankTopArtists(
  allTracks: Track[],
  favoritesSet: Set<string>,
  playCounts: Record<string, number>,
  signals: DailyMixListeningSignals
): Array<{ key: string; name: string; score: number }> {
  const map = new Map<string, { key: string; name: string; score: number }>();

  for (const [key, stat] of Object.entries(signals.artistStats)) {
    const sc =
      stat.likes * WEIGHT_LIKE +
      stat.completions * WEIGHT_COMPLETE +
      stat.plays * WEIGHT_PLAY_START +
      stat.skips15s * (WEIGHT_SKIP_15S * 0.4);
    if (sc > 0) {
      map.set(key, { key, name: stat.name, score: sc });
    }
  }

  // Seed from favorites & playCounts if user signals are still warming up
  for (const track of allTracks) {
    const isFav = favoritesSet.has(track.id);
    const plays = playCounts[track.id] || 0;
    if (!isFav && plays === 0) continue;
    const { key, name } = getPrimaryArtistKey(track.artist);
    if (!key) continue;
    const prev = map.get(key) || { key, name, score: 0 };
    prev.score += (isFav ? 3.5 : 0) + plays * 0.9;
    map.set(key, prev);
  }

  return Array.from(map.values())
    .sort((a, b) => b.score - a.score)
    .slice(0, 8);
}

interface YtSearchMetadataRow {
  videoId?: string;
  title?: string;
  channel?: string;
  durationSeconds?: number;
  thumbnail?: string;
}

/**
 * Fetches lightweight track metadata ONLY via keyless /api/yt-search.
 * Never resolves audio/video streams upfront.
 */
async function fetchMetadataOnlyYouTubeTracks(
  query: string,
  langLabel: string,
  langId: string,
  limit = 6
): Promise<Track[]> {
  if (typeof navigator !== 'undefined' && navigator.onLine === false) return [];
  const controller = new AbortController();
  const timer = globalThis.setTimeout(() => controller.abort(), SEARCH_TIMEOUT_MS);
  try {
    const res = await fetch(
      `/api/yt-search?q=${encodeURIComponent(query)}&limit=${Math.max(4, Math.min(12, limit))}`,
      { signal: controller.signal, headers: { Accept: 'application/json' } }
    );
    if (!res.ok) return [];
    const data = (await res.json()) as { results?: YtSearchMetadataRow[] };
    const rows = Array.isArray(data.results) ? data.results : [];
    const yearStr = String(new Date().getFullYear());
    const out: Track[] = [];

    for (const row of rows) {
      const videoId = String(row.videoId || '').trim();
      const rawTitle = String(row.title || '').trim();
      const rawChannel = String(row.channel || '')
        .replace(/\s*-\s*Topic$/i, '')
        .replace(/\s*VEVO$/i, '')
        .trim();
      if (!isValidYouTubeVideoId(videoId) || !rawTitle) continue;
      if (JUNK_TITLE_RE.test(rawTitle)) continue;

      const dur =
        typeof row.durationSeconds === 'number' && Number.isFinite(row.durationSeconds)
          ? Math.round(row.durationSeconds)
          : 210;
      if (dur < 60 || dur > 600) continue;

      const parsed = parseTrackEntities({
        title: rawTitle,
        artist: rawChannel || 'Independent Artist',
      } as Track);
      const cleanTitle = (parsed.cleanTitle || rawTitle).trim();
      const cleanArtist = (parsed.primaryArtist || rawChannel || 'Artist').trim();
      if (!cleanTitle) continue;

      const built: Track = {
        id: `dm-yt-${videoId}`,
        title: cleanTitle,
        devanagariTitle: cleanTitle,
        artist: cleanArtist,
        artistId: `dm-artist-${normalizeTrackMatchText(cleanArtist).replace(/\s+/g, '-') || 'artist'}`,
        albumId: `dm-alb-${videoId}`,
        albumTitle: 'Daily Mix Discovery',
        album: 'Daily Mix Discovery',
        releaseYear: yearStr,
        releaseYearNumber: Number(yearStr),
        valley: langLabel,
        era: 'Modern Indie',
        region: (langLabel || 'Hindi') as Track['region'],
        language: langId,
        languageId: langId,
        languageLabel: langLabel,
        folkForm: 'Discovery',
        instruments: ['Vocals'],
        youtubeId: videoId,
        thumbnailUrl:
          row.thumbnail || `https://i.ytimg.com/vi/${videoId}/hqdefault.jpg`,
        durationSeconds: dur,
        moods: ['Trending'],
        culturalNote: `Fresh discovery surfaced by Daily Mix (${query}).`,
        lyrics: { devanagari: [], romanized: [], meaning: [] },
        credits: {
          leadSingers: cleanArtist,
          coSingers: '',
          lyricist: cleanArtist,
          composer: cleanArtist,
          arranger: '',
          studio: '',
          label: rawChannel || '',
          director: '',
          cast: '',
        },
        behindTheScenes: {
          originAndInspiration: 'Surfaced via Daily Mix zero-cost discovery.',
          makingAndAnecdotes: 'Metadata only — audio resolves lazily when tapped.',
        },
        glossary: [],
        musicology: {
          folkFormDescription: 'Contemporary',
          bpm: 108,
          taal: '4/4',
          raagInfluence: 'Contemporary',
          instrumentRoles: [],
        },
        mediaAppearances: [],
        isCustom: true,
        isInternetDiscovered: true,
      };

      // Cache winning videoId right into IndexedDB so tapping plays immediately
      cacheResolvedVideoId(built, videoId);
      out.push(built);
    }

    return out;
  } catch {
    return [];
  } finally {
    globalThis.clearTimeout(timer);
  }
}

function deterministicShuffle<T>(items: T[], seedStr: string): T[] {
  let hash = 2166136261;
  for (let i = 0; i < seedStr.length; i += 1) {
    hash ^= seedStr.charCodeAt(i);
    hash = Math.imul(hash, 16777619);
  }
  const arr = [...items];
  for (let i = arr.length - 1; i > 0; i -= 1) {
    hash ^= hash << 13;
    hash ^= hash >>> 17;
    hash ^= hash << 5;
    const j = Math.abs(hash) % (i + 1);
    const tmp = arr[i];
    arr[i] = arr[j];
    arr[j] = tmp;
  }
  return arr;
}

function pickUniqueFromPool(
  pool: Track[],
  count: number,
  mixUsed: Set<string>,
  globalUsed: Set<string>
): Track[] {
  const picked: Track[] = [];
  for (const track of pool) {
    if (picked.length >= count) break;
    if (!isCleanMusicTrack(track)) continue;
    const sig = getMixTrackSignature(track);
    if (!sig || sig === '::') continue;
    if (mixUsed.has(sig) || globalUsed.has(sig)) continue;
    mixUsed.add(sig);
    globalUsed.add(sig);
    picked.push(track);
  }
  return picked;
}

export interface GenerateDailyMixOptions {
  allTracks: Track[];
  favorites: string[];
  playCounts: Record<string, number>;
  selectedLanguages: LanguageId[];
  forceRefresh?: boolean;
  includeOnlineDiscovery?: boolean;
}

/**
 * Generates (or loads cached today's) Daily Mixes following the 50% / 30% / 20% formula.
 * Never repeats the same song across multiple Daily Mixes at once.
 */
export async function getOrGenerateDailyMixes(
  options: GenerateDailyMixOptions
): Promise<DailyMixBundle> {
  if (!signalsHydrated) {
    await hydrateDailyMixStateFromIdb();
  }

  const todayKey = getTodayDateKey();
  const langSig = [...options.selectedLanguages].sort().join(',');

  if (
    !options.forceRefresh &&
    cachedBundleMemory &&
    cachedBundleMemory.dateKey === todayKey &&
    cachedBundleMemory.languageSignature === langSig &&
    cachedBundleMemory.mixes.length >= 3
  ) {
    return cachedBundleMemory;
  }

  const signals = signalsMemory;
  const favoritesSet = new Set(options.favorites);
  const currentYear = new Date().getFullYear();

  const cleanCatalog = options.allTracks.filter(isCleanMusicTrack);
  const topArtists = rankTopArtists(
    cleanCatalog,
    favoritesSet,
    options.playCounts,
    signals
  );

  // Determine preferred language label for fresh release queries
  const primaryLangId =
    options.selectedLanguages[0] ||
    Object.entries(signals.languageCounts).sort((a, b) => b[1] - a[1])[0]?.[0] ||
    'hindi';
  const secondaryLangId =
    options.selectedLanguages[1] ||
    Object.entries(signals.languageCounts).sort((a, b) => b[1] - a[1])[1]?.[0] ||
    primaryLangId;
  const primaryLangLabel =
    (cleanCatalog.find((t) => getTrackLanguageId(t) === primaryLangId) &&
      getTrackLanguageLabel(
        cleanCatalog.find((t) => getTrackLanguageId(t) === primaryLangId) as Track
      )) ||
    primaryLangId.charAt(0).toUpperCase() + primaryLangId.slice(1);
  const secondaryLangLabel =
    (cleanCatalog.find((t) => getTrackLanguageId(t) === secondaryLangId) &&
      getTrackLanguageLabel(
        cleanCatalog.find((t) => getTrackLanguageId(t) === secondaryLangId) as Track
      )) ||
    secondaryLangId.charAt(0).toUpperCase() + secondaryLangId.slice(1);

  // Optional zero-cost metadata-only discovery fetches for 30% newer & 20% discovery buckets
  const onlineNewReleases: Track[] = [];
  const onlineDiscoveryTracks: Track[] = [];
  if (options.includeOnlineDiscovery !== false) {
    const queries: Array<{ q: string; target: 'new' | 'disc'; langId: string; langLabel: string }> =
      [];

    if (topArtists[0]) {
      queries.push({
        q: `${topArtists[0].name} ${currentYear} latest official audio`,
        target: 'new',
        langId: primaryLangId,
        langLabel: primaryLangLabel,
      });
    } else {
      queries.push({
        q: `${primaryLangLabel} songs ${currentYear} latest official audio`,
        target: 'new',
        langId: primaryLangId,
        langLabel: primaryLangLabel,
      });
    }

    if (topArtists[1]) {
      queries.push({
        q: `${topArtists[1].name} new song ${currentYear} official audio`,
        target: 'new',
        langId: secondaryLangId,
        langLabel: secondaryLangLabel,
      });
    } else {
      queries.push({
        q: `${primaryLangLabel} chill indie official audio`,
        target: 'disc',
        langId: primaryLangId,
        langLabel: primaryLangLabel,
      });
    }

    queries.push({
      q: `${primaryLangLabel} acoustic chill late night official audio`,
      target: 'disc',
      langId: primaryLangId,
      langLabel: primaryLangLabel,
    });

    const settled = await Promise.allSettled(
      queries.map((item) =>
        fetchMetadataOnlyYouTubeTracks(item.q, item.langLabel, item.langId, 8)
      )
    );
    settled.forEach((res, idx) => {
      if (res.status !== 'fulfilled') return;
      if (queries[idx].target === 'new') {
        onlineNewReleases.push(...res.value);
      } else {
        onlineDiscoveryTracks.push(...res.value);
      }
    });
  }

  // Score entire local catalog with skip penalties & completion/like boosts
  const scoredLocal = cleanCatalog
    .map((track) => ({
      track,
      score: scoreTrackAffinity(track, favoritesSet, options.playCounts, signals),
      yearNum:
        Number(track.releaseYearNumber) ||
        Number(String(track.releaseYear || '').slice(0, 4)) ||
        2020,
      artistKey: getPrimaryArtistKey(track.artist).key,
      langId: getTrackLanguageId(track) || track.language || '',
      isChill:
        /chill|soul|lofi|acoustic|night|melanchol|calm|romantic|soft|sad/i.test(
          `${(track.moods || []).join(' ')} ${(track.discoveryMoods || []).join(' ')} ${track.subgenre || ''} ${track.folkForm || ''}`
        ),
    }))
    .filter((item) => {
      // Strictly suppress songs skipped 2+ times within 15s
      const tStat = signals.trackStats[getMixTrackSignature(item.track)];
      return !(tStat && tStat.skips15s >= 2 && tStat.likes === 0);
    });

  const favoritesAndFamiliarPool = scoredLocal
    .filter((item) => item.score > 0.5)
    .sort((a, b) => b.score - a.score)
    .map((item) => item.track);

  const recentLocalPool = scoredLocal
    .filter((item) => item.yearNum >= currentYear - 1)
    .sort((a, b) => b.yearNum - a.yearNum || b.score - a.score)
    .map((item) => item.track);

  const topArtistKeySet = new Set(topArtists.slice(0, 3).map((a) => a.key));
  const localDiscoveryPool = deterministicShuffle(
    scoredLocal
      .filter((item) => !topArtistKeySet.has(item.artistKey))
      .map((item) => item.track),
    `${todayKey}:disc:${options.forceRefresh ? Date.now() : 'daily'}`
  );

  const chillLocalPool = deterministicShuffle(
    scoredLocal.filter((item) => item.isChill).map((item) => item.track),
    `${todayKey}:chill:${options.forceRefresh ? Date.now() : 'daily'}`
  );

  const globalUsed = new Set<string>();
  const seedSuffix = options.forceRefresh ? String(Date.now()) : todayKey;

  const buildMixFromRecipe = (params: {
    id: string;
    kind: GeneratedDailyMix['kind'];
    title: string;
    subtitle: string;
    accentSeed: string;
    famPool: Track[];
    newPool: Track[];
    discPool: Track[];
    ratios?: [number, number, number];
  }): GeneratedDailyMix | null => {
    const mixUsed = new Set<string>();
    const [rFam, rNew, rDisc] = params.ratios || [0.5, 0.3, 0.2];
    const famCount = Math.round(TARGET_MIX_SIZE * rFam);
    const newCount = Math.round(TARGET_MIX_SIZE * rNew);
    const discCount = Math.max(2, TARGET_MIX_SIZE - famCount - newCount);

    const famPicks = pickUniqueFromPool(params.famPool, famCount, mixUsed, globalUsed);
    const newPicks = pickUniqueFromPool(params.newPool, newCount, mixUsed, globalUsed);
    const discPicks = pickUniqueFromPool(params.discPool, discCount, mixUsed, globalUsed);

    // Interleave slightly so favorites, fresh releases, and discoveries flow naturally
    const combined: Track[] = [];
    const maxLen = Math.max(famPicks.length, newPicks.length, discPicks.length);
    for (let i = 0; i < maxLen; i += 1) {
      if (famPicks[i]) combined.push(famPicks[i]);
      if (newPicks[i]) combined.push(newPicks[i]);
      if (discPicks[i]) combined.push(discPicks[i]);
    }

    // Top up cleanly if any bucket ran short
    if (combined.length < 10) {
      const topUp = pickUniqueFromPool(
        deterministicShuffle([...params.famPool, ...recentLocalPool, ...localDiscoveryPool], seedSuffix),
        TARGET_MIX_SIZE - combined.length,
        mixUsed,
        globalUsed
      );
      combined.push(...topUp);
    }

    if (combined.length < 3) return null;

    return {
      id: params.id,
      kind: params.kind,
      title: params.title,
      subtitle: params.subtitle,
      recipeLabel: `${Math.round(rFam * 100)}% favorites · ${Math.round(rNew * 100)}% new · ${Math.round(rDisc * 100)}% discovery`,
      coverUrl: combined.find((t) => t.thumbnailUrl)?.thumbnailUrl,
      accentSeed: params.accentSeed,
      tracks: combined.slice(0, TARGET_MIX_SIZE),
      generatedAt: Date.now(),
    };
  };

  const mixes: GeneratedDailyMix[] = [];

  // Daily Mix 1 — Top Artist & Primary Language
  const mix1 = buildMixFromRecipe({
    id: `daily-mix-1-${todayKey}`,
    kind: 'daily-1',
    title: 'Daily Mix 1',
    subtitle: topArtists[0]
      ? `${topArtists[0].name}${topArtists[1] ? `, ${topArtists[1].name}` : ''} & fresh drops`
      : `${primaryLangLabel} favorites & new picks`,
    accentSeed: '#FF3B5C',
    famPool: deterministicShuffle(
      favoritesAndFamiliarPool.length > 0 ? favoritesAndFamiliarPool : cleanCatalog,
      `m1:${seedSuffix}`
    ),
    newPool: deterministicShuffle([...onlineNewReleases, ...recentLocalPool], `m1n:${seedSuffix}`),
    discPool: deterministicShuffle([...onlineDiscoveryTracks, ...localDiscoveryPool], `m1d:${seedSuffix}`),
    ratios: [0.5, 0.3, 0.2],
  });
  if (mix1) mixes.push(mix1);

  // Daily Mix 2 — Deeper Rotation & Related Artists
  const mix2 = buildMixFromRecipe({
    id: `daily-mix-2-${todayKey}`,
    kind: 'daily-2',
    title: 'Daily Mix 2',
    subtitle: topArtists[2]
      ? `${topArtists[2].name}${topArtists[3] ? `, ${topArtists[3].name}` : ''} & more`
      : `Related ${secondaryLangLabel} sounds`,
    accentSeed: '#8B5CF6',
    famPool: deterministicShuffle(
      scoredLocal.filter((x) => !topArtistKeySet.has(x.artistKey) || x.score >= 2).map((x) => x.track),
      `m2:${seedSuffix}`
    ),
    newPool: deterministicShuffle([...recentLocalPool, ...onlineNewReleases], `m2n:${seedSuffix}`),
    discPool: deterministicShuffle([...localDiscoveryPool, ...onlineDiscoveryTracks], `m2d:${seedSuffix}`),
    ratios: [0.5, 0.3, 0.2],
  });
  if (mix2) mixes.push(mix2);

  // New Releases For You — Heavier fresh releases ratio
  const mixNew = buildMixFromRecipe({
    id: `daily-mix-new-${todayKey}`,
    kind: 'new-releases',
    title: 'New Releases For You',
    subtitle: `${currentYear} drops & latest official audio`,
    accentSeed: '#0EA5E9',
    famPool: deterministicShuffle(
      favoritesAndFamiliarPool.length > 0 ? favoritesAndFamiliarPool : recentLocalPool,
      `mnf:${seedSuffix}`
    ),
    newPool: [...onlineNewReleases, ...recentLocalPool],
    discPool: deterministicShuffle([...onlineDiscoveryTracks, ...localDiscoveryPool], `mnd:${seedSuffix}`),
    ratios: [0.3, 0.5, 0.2],
  });
  if (mixNew) mixes.push(mixNew);

  // Chill & Mood Mix
  const mixChill = buildMixFromRecipe({
    id: `daily-mix-chill-${todayKey}`,
    kind: 'chill-mood',
    title: 'Chill & Mood Mix',
    subtitle: 'Acoustic, late-night & soul picks',
    accentSeed: '#10B981',
    famPool: deterministicShuffle(
      chillLocalPool.length >= 6 ? chillLocalPool : cleanCatalog,
      `mc:${seedSuffix}`
    ),
    newPool: deterministicShuffle([...onlineDiscoveryTracks, ...recentLocalPool], `mcn:${seedSuffix}`),
    discPool: deterministicShuffle([...localDiscoveryPool, ...onlineDiscoveryTracks], `mcd:${seedSuffix}`),
    ratios: [0.5, 0.25, 0.25],
  });
  if (mixChill) mixes.push(mixChill);

  const bundle: DailyMixBundle = {
    dateKey: todayKey,
    languageSignature: langSig,
    generatedAt: Date.now(),
    mixes,
    sourceNote:
      onlineNewReleases.length + onlineDiscoveryTracks.length > 0
        ? 'Updated with fresh releases & your local listening stats'
        : 'Generated locally from your listening stats',
  };

  cachedBundleMemory = bundle;
  void saveKvMeta(DAILY_MIXES_KV_KEY, bundle);
  return bundle;
}
