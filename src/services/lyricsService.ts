import { Track } from '../data/tracks';
import { parseTrackEntities } from '../utils/trackMetadataParser';

export interface SyncedLyricLine {
  timeSec: number;
  text: string;
}

export interface TrackLyricsPayload {
  trackId: string;
  trackName: string;
  artistName: string;
  source: 'lrclib-synced' | 'lrclib-plain' | 'bundled' | 'unavailable';
  syncedLines: SyncedLyricLine[];
  plainLines: string[];
  romanizedLines?: string[];
  meaningLines?: string[];
  hasCustomNotes?: boolean;
  customNotesUpdatedAt?: number;
  fetchedAt: number;
}

const LYRICS_CACHE_KEY = 'kafal_lyrics_cache_v1';
const LYRICS_CACHE_TTL_MS = 14 * 24 * 60 * 60 * 1000; // 14 days
const MAX_CACHED_LYRICS_ENTRIES = 80;

interface LrcLibRecord {
  id?: number;
  trackName?: string;
  artistName?: string;
  duration?: number;
  instrumental?: boolean;
  plainLyrics?: string | null;
  syncedLyrics?: string | null;
}

const NON_LATIN_SCRIPT_RE =
  /[\u0900-\u097F\u0980-\u09FF\u0A00-\u0A7F\u0A80-\u0AFF\u0B80-\u0BFF\u0C00-\u0C7F\u0C80-\u0CFF\u0D00-\u0D7F]/;

const DEVANAGARI_CONSONANTS: Record<string, string> = {
  क: 'k', ख: 'kh', ग: 'g', घ: 'gh', ङ: 'ng',
  च: 'ch', छ: 'chh', ज: 'j', झ: 'jh', ञ: 'ny',
  ट: 't', ठ: 'th', ड: 'd', ढ: 'dh', ण: 'n',
  त: 't', थ: 'th', द: 'd', ध: 'dh', न: 'n',
  प: 'p', फ: 'ph', ब: 'b', भ: 'bh', म: 'm',
  य: 'y', र: 'r', ल: 'l', व: 'v',
  श: 'sh', ष: 'sh', स: 's', ह: 'h',
  क़: 'q', ख़: 'kh', ग़: 'gh', ज़: 'z', ड़: 'r', ढ़: 'rh', फ़: 'f',
};

const DEVANAGARI_VOWELS: Record<string, string> = {
  अ: 'a', आ: 'aa', इ: 'i', ई: 'ee', उ: 'u', ऊ: 'oo',
  ऋ: 'ri', ए: 'e', ऐ: 'ai', ओ: 'o', औ: 'au',
};

const DEVANAGARI_MATRAS: Record<string, string> = {
  'ा': 'aa', 'ि': 'i', 'ी': 'ee', 'ु': 'u', 'ू': 'oo',
  'ृ': 'ri', 'े': 'e', 'ै': 'ai', 'ो': 'o', 'ौ': 'au',
  'ं': 'n', 'ँ': 'n', 'ः': 'h', '्': '', '़': '',
};

const GURMUKHI_CONSONANTS: Record<string, string> = {
  ਕ: 'k', ਖ: 'kh', ਗ: 'g', ਘ: 'gh', ਙ: 'ng',
  ਚ: 'ch', ਛ: 'chh', ਜ: 'j', ਝ: 'jh', ਞ: 'ny',
  ਟ: 't', ਠ: 'th', ਡ: 'd', ਢ: 'dh', ਣ: 'n',
  ਤ: 't', ਥ: 'th', ਦ: 'd', ਧ: 'dh', ਨ: 'n',
  ਪ: 'p', ਫ: 'ph', ਬ: 'b', ਭ: 'bh', ਮ: 'm',
  ਯ: 'y', ਰ: 'r', ਲ: 'l', ਵ: 'v', ੜ: 'r',
  ਸ: 's', ਹ: 'h', ਸ਼: 'sh', ਖ਼: 'kh', ਗ਼: 'gh', ਜ਼: 'z', ਫ਼: 'f', ਲ਼: 'l',
};

const GURMUKHI_VOWELS: Record<string, string> = {
  ਅ: 'a', ਆ: 'aa', ਇ: 'i', ਈ: 'ee', ਉ: 'u', ਊ: 'oo',
  ਏ: 'e', ਐ: 'ai', ਓ: 'o', ਔ: 'au', ੲ: 'i', ੳ: 'u',
};

const GURMUKHI_MATRAS: Record<string, string> = {
  'ਾ': 'aa', 'ਿ': 'i', 'ੀ': 'ee', 'ੁ': 'u', 'ੂ': 'oo',
  'ੇ': 'e', 'ੈ': 'ai', 'ੋ': 'o', 'ੌ': 'au',
  'ੰ': 'n', 'ਂ': 'n', '੍': '', '਼': '',
};

/**
 * Checks whether a string contains Devanagari, Gurmukhi, or other Indic non-Latin scripts.
 */
export function hasNonLatinScript(text?: string | null): boolean {
  if (!text) return false;
  return NON_LATIN_SCRIPT_RE.test(text);
}

/**
 * Lightweight client-side Roman phonetics transliterator for Devanagari and Gurmukhi lyrics.
 */
export function transliterateToRomanPhonetics(line: string): string {
  if (!line || !hasNonLatinScript(line)) return line;

  const isSpaceOrPunct = (ch: string | undefined) =>
    !ch || /[\s,.\-—•/()'"!?:;\[\]]/.test(ch);

  let out = '';
  for (let i = 0; i < line.length; i += 1) {
    const ch = line[i];
    const next = line[i + 1];

    // Nukta / composite characters (2-codepoint letters)
    const pair = next === '़' ? ch + next : '';
    if (pair && (DEVANAGARI_CONSONANTS[pair] || GURMUKHI_CONSONANTS[pair])) {
      const base = DEVANAGARI_CONSONANTS[pair] || GURMUKHI_CONSONANTS[pair];
      const afterPair = line[i + 2];
      const hasMatra =
        Boolean(afterPair) &&
        (afterPair in DEVANAGARI_MATRAS || afterPair in GURMUKHI_MATRAS);
      out += base;
      if (!hasMatra && !isSpaceOrPunct(afterPair)) {
        out += 'a';
      }
      i += 1;
      continue;
    }

    if (DEVANAGARI_VOWELS[ch]) {
      out += DEVANAGARI_VOWELS[ch];
      continue;
    }
    if (GURMUKHI_VOWELS[ch]) {
      out += GURMUKHI_VOWELS[ch];
      continue;
    }

    if (DEVANAGARI_CONSONANTS[ch]) {
      const base = DEVANAGARI_CONSONANTS[ch];
      const nextIsMatra = Boolean(next && next in DEVANAGARI_MATRAS);
      out += base;
      if (!nextIsMatra && !isSpaceOrPunct(next)) {
        out += 'a';
      }
      continue;
    }

    if (GURMUKHI_CONSONANTS[ch]) {
      const base = GURMUKHI_CONSONANTS[ch];
      // Gurmukhi Addak doubles the following consonant
      const nextIsMatra = Boolean(next && next in GURMUKHI_MATRAS);
      out += base;
      if (!nextIsMatra && !isSpaceOrPunct(next)) {
        out += 'a';
      }
      continue;
    }

    // Gurmukhi Addak ('ੱ') geminates next consonant
    if (ch === 'ੱ') {
      const nextCons = next ? GURMUKHI_CONSONANTS[next] : '';
      if (nextCons) {
        out += nextCons[0];
      }
      continue;
    }

    if (ch in DEVANAGARI_MATRAS) {
      out += DEVANAGARI_MATRAS[ch];
      continue;
    }
    if (ch in GURMUKHI_MATRAS) {
      out += GURMUKHI_MATRAS[ch];
      continue;
    }

    if (ch === '।' || ch === '॥') {
      out += '.';
      continue;
    }

    out += ch;
  }

  return out.replace(/\s+/g, ' ').trim();
}

export function generateRomanPhoneticsForLines(lines: string[]): string[] {
  if (!Array.isArray(lines) || lines.length === 0) return [];
  const containsNonLatin = lines.some((l) => hasNonLatinScript(l));
  if (!containsNonLatin) return [];
  return lines.map((line) => transliterateToRomanPhonetics(line));
}

function readLyricsCacheMap(): Record<string, TrackLyricsPayload> {
  if (typeof window === 'undefined') return {};
  try {
    const raw = localStorage.getItem(LYRICS_CACHE_KEY);
    if (!raw) return {};
    const parsed = JSON.parse(raw);
    return parsed && typeof parsed === 'object'
      ? (parsed as Record<string, TrackLyricsPayload>)
      : {};
  } catch {
    return {};
  }
}

function writeLyricsCacheEntry(
  cacheKey: string,
  payload: TrackLyricsPayload
): void {
  if (typeof window === 'undefined' || !cacheKey) return;
  try {
    const map = readLyricsCacheMap();
    map[cacheKey] = payload;
    const entries = Object.entries(map);
    if (entries.length > MAX_CACHED_LYRICS_ENTRIES) {
      // Never evict entries with user custom notes before plain fetched records
      entries.sort((a, b) => {
        const aCustom = a[1]?.hasCustomNotes ? 1 : 0;
        const bCustom = b[1]?.hasCustomNotes ? 1 : 0;
        if (aCustom !== bCustom) return aCustom - bCustom;
        return (a[1]?.fetchedAt || 0) - (b[1]?.fetchedAt || 0);
      });
      const trimmed: Record<string, TrackLyricsPayload> = {};
      for (const [k, v] of entries.slice(
        entries.length - MAX_CACHED_LYRICS_ENTRIES
      )) {
        trimmed[k] = v;
      }
      localStorage.setItem(LYRICS_CACHE_KEY, JSON.stringify(trimmed));
      return;
    }
    localStorage.setItem(LYRICS_CACHE_KEY, JSON.stringify(map));
  } catch {
    // ignore storage quota errors
  }
}

export function clearLyricsCache(): void {
  if (typeof window === 'undefined') return;
  try {
    localStorage.removeItem(LYRICS_CACHE_KEY);
  } catch {
    // ignore
  }
}

/**
 * Parses standard LRC `[mm:ss.xx] line` timestamps into seconds + text.
 */
export function parseLrcTimestamps(rawLrc?: string | null): SyncedLyricLine[] {
  if (!rawLrc || typeof rawLrc !== 'string') return [];
  const rows = rawLrc.split(/\r?\n/);
  const out: SyncedLyricLine[] = [];
  const tagRe = /\[(\d{1,3}):(\d{2})(?:[.:](\d{1,3}))?\]/g;

  for (const row of rows) {
    const timestamps: number[] = [];
    let match: RegExpExecArray | null;
    tagRe.lastIndex = 0;
    while ((match = tagRe.exec(row)) !== null) {
      const mins = Number(match[1]) || 0;
      const secs = Number(match[2]) || 0;
      const fracRaw = match[3] || '0';
      const frac =
        fracRaw.length === 3
          ? Number(fracRaw) / 1000
          : Number(fracRaw) / 100;
      timestamps.push(mins * 60 + secs + frac);
    }
    const cleanText = row.replace(/\[[^\]]+\]/g, '').trim();
    if (timestamps.length > 0 && cleanText) {
      for (const timeSec of timestamps) {
        out.push({ timeSec, text: cleanText });
      }
    }
  }

  out.sort((a, b) => a.timeSec - b.timeSec);
  return out;
}

function splitPlainLyrics(rawPlain?: string | null): string[] {
  if (!rawPlain || typeof rawPlain !== 'string') return [];
  return rawPlain
    .split(/\r?\n/)
    .map((line) => line.trim())
    .filter((line) => line.length > 0);
}

function enrichPayloadWithAutoPhonetics(
  payload: TrackLyricsPayload
): TrackLyricsPayload {
  if (payload.romanizedLines && payload.romanizedLines.length > 0) {
    return payload;
  }
  const sourceLines =
    payload.plainLines.length > 0
      ? payload.plainLines
      : payload.syncedLines.map((l) => l.text);
  const autoPhonetics = generateRomanPhoneticsForLines(sourceLines);
  if (autoPhonetics.length === 0) return payload;
  return {
    ...payload,
    romanizedLines: autoPhonetics,
  };
}

function buildBundledLyricsPayload(track: Track): TrackLyricsPayload | null {
  const devanagari = (track.lyrics?.devanagari || []).filter((l) => l.trim());
  const romanized = (track.lyrics?.romanized || []).filter((l) => l.trim());
  const meaning = (track.lyrics?.meaning || []).filter((l) => l.trim());
  const primary = devanagari.length > 0 ? devanagari : romanized;
  if (primary.length === 0) return null;

  const parsed = parseTrackEntities(track);
  return enrichPayloadWithAutoPhonetics({
    trackId: track.id,
    trackName: parsed.cleanTitle || track.title,
    artistName: parsed.primaryArtist || track.artist,
    source: 'bundled',
    syncedLines: [],
    plainLines: primary,
    romanizedLines: devanagari.length > 0 && romanized.length > 0 ? romanized : undefined,
    meaningLines: meaning.length > 0 ? meaning : undefined,
    fetchedAt: Date.now(),
  });
}

function buildNormalizedTrackQuery(track: Track): {
  trackName: string;
  artistName: string;
  durationSec: number;
  cacheKey: string;
} {
  const parsed = parseTrackEntities(track);
  const trackName = (parsed.cleanTitle || track.title || '')
    .replace(/\s*\([^)]*\)\s*/g, ' ')
    .replace(/\s*\[[^\]]*\]\s*/g, ' ')
    .replace(/\s+/g, ' ')
    .trim();
  const artistName = (parsed.primaryArtist || track.artist || '').trim();
  const durationSec =
    typeof track.durationSeconds === 'number' && track.durationSeconds > 15
      ? Math.round(track.durationSeconds)
      : 0;
  const cacheKey = `${track.id}::${trackName.toLowerCase()}::${artistName.toLowerCase()}`;
  return { trackName, artistName, durationSec, cacheKey };
}

async function fetchJsonWithTimeout<T>(
  url: string,
  timeoutMs = 5500
): Promise<T | null> {
  const controller = new AbortController();
  const timer = window.setTimeout(() => controller.abort(), timeoutMs);
  try {
    const resp = await fetch(url, {
      signal: controller.signal,
      headers: { Accept: 'application/json' },
    });
    if (!resp.ok) return null;
    return (await resp.json()) as T;
  } catch {
    return null;
  } finally {
    window.clearTimeout(timer);
  }
}

function convertLrcLibRecord(
  record: LrcLibRecord | null | undefined,
  track: Track,
  trackName: string,
  artistName: string
): TrackLyricsPayload | null {
  if (!record || record.instrumental) return null;
  const syncedLines = parseLrcTimestamps(record.syncedLyrics);
  const plainFromSynced = syncedLines.map((l) => l.text);
  const plainLines = splitPlainLyrics(record.plainLyrics);
  const resolvedPlain =
    plainLines.length > 0 ? plainLines : plainFromSynced;

  if (syncedLines.length === 0 && resolvedPlain.length === 0) {
    return null;
  }

  return enrichPayloadWithAutoPhonetics({
    trackId: track.id,
    trackName,
    artistName,
    source: syncedLines.length > 0 ? 'lrclib-synced' : 'lrclib-plain',
    syncedLines,
    plainLines: resolvedPlain,
    fetchedAt: Date.now(),
  });
}

function mergeCustomNotesIntoPayload(
  incoming: TrackLyricsPayload,
  existing: TrackLyricsPayload | undefined,
  bundled: TrackLyricsPayload | null
): TrackLyricsPayload {
  const withBundled =
    bundled && incoming.syncedLines.length > 0
      ? {
          ...incoming,
          romanizedLines:
            incoming.romanizedLines && incoming.romanizedLines.length > 0
              ? incoming.romanizedLines
              : bundled.romanizedLines,
          meaningLines: bundled.meaningLines,
        }
      : incoming;

  if (!existing?.hasCustomNotes) {
    return enrichPayloadWithAutoPhonetics(withBundled);
  }

  return enrichPayloadWithAutoPhonetics({
    ...withBundled,
    romanizedLines:
      existing.romanizedLines && existing.romanizedLines.length > 0
        ? existing.romanizedLines
        : withBundled.romanizedLines,
    meaningLines:
      existing.meaningLines && existing.meaningLines.length > 0
        ? existing.meaningLines
        : withBundled.meaningLines,
    hasCustomNotes: true,
    customNotesUpdatedAt: existing.customNotesUpdatedAt || Date.now(),
  });
}

export function getCachedTrackLyrics(track: Track): TrackLyricsPayload | null {
  const { cacheKey } = buildNormalizedTrackQuery(track);
  const map = readLyricsCacheMap();
  const hit = map[cacheKey];
  if (
    hit &&
    (hit.hasCustomNotes || Date.now() - (hit.fetchedAt || 0) < LYRICS_CACHE_TTL_MS)
  ) {
    return enrichPayloadWithAutoPhonetics(hit);
  }
  return buildBundledLyricsPayload(track);
}

/**
 * Allows the user to save or edit custom Phonetics or Meaning/Translation notes
 * per track inside `kafal_lyrics_cache_v1`.
 */
export function saveCustomTrackLyricsNote(
  track: Track,
  updates: {
    romanizedLines?: string[];
    meaningLines?: string[];
  }
): TrackLyricsPayload {
  const { trackName, artistName, cacheKey } = buildNormalizedTrackQuery(track);
  const existing = getCachedTrackLyrics(track);

  const cleanRomanized = updates.romanizedLines
    ?.map((l) => l.trim())
    .filter((l) => l.length > 0);
  const cleanMeaning = updates.meaningLines
    ?.map((l) => l.trim())
    .filter((l) => l.length > 0);

  const nextPayload: TrackLyricsPayload = {
    trackId: track.id,
    trackName: existing?.trackName || trackName,
    artistName: existing?.artistName || artistName,
    source: existing?.source || 'unavailable',
    syncedLines: existing?.syncedLines || [],
    plainLines: existing?.plainLines || [],
    romanizedLines:
      updates.romanizedLines !== undefined
        ? cleanRomanized
        : existing?.romanizedLines,
    meaningLines:
      updates.meaningLines !== undefined ? cleanMeaning : existing?.meaningLines,
    hasCustomNotes: Boolean(
      (cleanRomanized && cleanRomanized.length > 0) ||
        (cleanMeaning && cleanMeaning.length > 0)
    ),
    customNotesUpdatedAt: Date.now(),
    fetchedAt: existing?.fetchedAt || Date.now(),
  };

  writeLyricsCacheEntry(cacheKey, nextPayload);
  return nextPayload;
}

/**
 * Fetches synced & static lyrics from the free, keyless LRCLIB API
 * (`/api/get` -> `/api/search?track_name=...` -> `/api/search?q=...`) with
 * localStorage caching, automatic Roman phonetics for non-Latin scripts, and
 * preservation of user-edited Phonetics & Meaning notes.
 */
export async function fetchTrackLyrics(
  track: Track,
  options?: { forceRefresh?: boolean }
): Promise<TrackLyricsPayload> {
  const { trackName, artistName, durationSec, cacheKey } =
    buildNormalizedTrackQuery(track);

  const existingMap = readLyricsCacheMap();
  const existingCached = existingMap[cacheKey];

  if (!options?.forceRefresh && existingCached) {
    const isFresh =
      Date.now() - (existingCached.fetchedAt || 0) < LYRICS_CACHE_TTL_MS;
    if (isFresh && existingCached.source !== 'unavailable') {
      return enrichPayloadWithAutoPhonetics(existingCached);
    }
    if (isFresh && existingCached.source === 'unavailable') {
      return existingCached;
    }
  }

  const bundled = buildBundledLyricsPayload(track);

  if (trackName) {
    try {
      // 1. Exact LRCLIB /api/get when track + artist are known
      if (artistName) {
        const getParams = new URLSearchParams({
          track_name: trackName,
          artist_name: artistName,
        });
        if (durationSec > 0) {
          getParams.set('duration', String(durationSec));
        }

        const exactRecord = await fetchJsonWithTimeout<LrcLibRecord>(
          `https://lrclib.net/api/get?${getParams.toString()}`
        );
        const exactConverted = convertLrcLibRecord(
          exactRecord,
          track,
          trackName,
          artistName
        );
        if (exactConverted) {
          const merged = mergeCustomNotesIntoPayload(
            exactConverted,
            existingCached,
            bundled
          );
          writeLyricsCacheEntry(cacheKey, merged);
          return merged;
        }
      }

      // 2. Structured LRCLIB /api/search?track_name=...&artist_name=...
      if (artistName) {
        const structuredParams = new URLSearchParams({
          track_name: trackName,
          artist_name: artistName,
        });
        const structuredResults = await fetchJsonWithTimeout<LrcLibRecord[]>(
          `https://lrclib.net/api/search?${structuredParams.toString()}`
        );
        const list = Array.isArray(structuredResults) ? structuredResults : [];
        const bestMatch =
          list.find((r) => Boolean(r.syncedLyrics && !r.instrumental)) ||
          list.find((r) => Boolean(r.plainLyrics && !r.instrumental)) ||
          null;

        const structuredConverted = convertLrcLibRecord(
          bestMatch,
          track,
          trackName,
          artistName
        );
        if (structuredConverted) {
          const merged = mergeCustomNotesIntoPayload(
            structuredConverted,
            existingCached,
            bundled
          );
          writeLyricsCacheEntry(cacheKey, merged);
          return merged;
        }
      }

      // 3. Broad LRCLIB /api/search?q=... fallback
      const qValue = [trackName, artistName].filter(Boolean).join(' ').trim();
      if (qValue) {
        const qParams = new URLSearchParams({ q: qValue });
        const qResults = await fetchJsonWithTimeout<LrcLibRecord[]>(
          `https://lrclib.net/api/search?${qParams.toString()}`
        );
        const qList = Array.isArray(qResults) ? qResults : [];
        const bestQ =
          qList.find((r) => Boolean(r.syncedLyrics && !r.instrumental)) ||
          qList.find((r) => Boolean(r.plainLyrics && !r.instrumental)) ||
          null;
        const qConverted = convertLrcLibRecord(
          bestQ,
          track,
          trackName,
          artistName
        );
        if (qConverted) {
          const merged = mergeCustomNotesIntoPayload(
            qConverted,
            existingCached,
            bundled
          );
          writeLyricsCacheEntry(cacheKey, merged);
          return merged;
        }
      }
    } catch {
      // Defensive catch so lyrics errors never propagate
    }
  }

  if (bundled) {
    return mergeCustomNotesIntoPayload(bundled, existingCached, null);
  }

  const unavailable: TrackLyricsPayload = mergeCustomNotesIntoPayload(
    {
      trackId: track.id,
      trackName,
      artistName,
      source: 'unavailable',
      syncedLines: [],
      plainLines: [],
      fetchedAt: Date.now(),
    },
    existingCached,
    null
  );
  writeLyricsCacheEntry(cacheKey, unavailable);
  return unavailable;
}

export function findActiveSyncedLineIndex(
  lines: SyncedLyricLine[],
  currentTimeSec: number
): number {
  if (!lines || lines.length === 0) return -1;
  const t = currentTimeSec + 0.18;
  let active = -1;
  for (let i = 0; i < lines.length; i += 1) {
    if (lines[i].timeSec <= t) {
      active = i;
    } else {
      break;
    }
  }
  return active;
}
