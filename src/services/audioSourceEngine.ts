import { Track } from '../data/tracks';
import { CC0_STARTER_TRACKS } from '../data/cc0StarterCatalog';

export type TrackAudioSourceKind =
  | 'cc0-starter'
  | 'audius'
  | 'archive'
  | 'stream';

export interface ResolvedAudioSourceInfo {
  kind: TrackAudioSourceKind;
  engine: 'html5-audio' | 'youtube';
  streamUrl: string | null;
  badgeLabel: 'CC0 / Free' | 'Audius' | 'Archive' | 'Stream';
  isCopyrightFree: boolean;
  needsLazyArchiveResolve: boolean;
  archiveIdentifier?: string;
}

const AUDIUS_API_BASE = 'https://api.audius.co/v1';
const AUDIUS_APP_NAME = 'KafalFM';
const ARCHIVE_API_SEARCH = 'https://archive.org/advancedsearch.php';
const CC_CACHE_KEY = 'kafal_cc_audio_catalog_v2';
const ARCHIVE_MP3_MAP_KEY = 'kafal_archive_mp3_map_v2';
const CC_CACHE_TTL_MS = 6 * 60 * 60 * 1000; // 6 hours

interface CachedCopyrightFreePayload {
  fetchedAt: number;
  audiusTracks: Track[];
  archiveTracks: Track[];
}

function isSafeHttpsUrl(value?: string | null): boolean {
  if (!value || typeof value !== 'string') return false;
  return value.startsWith('https://') || value.startsWith('http://');
}

export function getTrackAudioSourceKind(
  track: Track | null | undefined
): TrackAudioSourceKind {
  if (!track) return 'stream';
  if (track.audioSource) return track.audioSource;
  const id = (track.id || '').toLowerCase();
  const url = (track.audioUrl || '').toLowerCase();
  const srcName = (track.sourceName || '').toLowerCase();

  if (id.startsWith('audius-') || url.includes('audius.co') || srcName.includes('audius')) {
    return 'audius';
  }
  if (
    id.startsWith('archive-') ||
    url.startsWith('archive://') ||
    (url.includes('archive.org/download/') && !id.startsWith('cc0-'))
  ) {
    return 'archive';
  }
  if (
    id.startsWith('cc0-') ||
    track.license === 'CC0' ||
    track.license === 'CC-BY' ||
    (track.license === 'CC-BY-NC' && Boolean(track.licenseUrl))
  ) {
    return 'cc0-starter';
  }
  return 'stream';
}

export function isCopyrightFreeTrack(track: Track | null | undefined): boolean {
  if (!track || !track.licenseUrl) return false;
  const kind = getTrackAudioSourceKind(track);
  return kind === 'cc0-starter' && ['CC0', 'CC-BY', 'CC-BY-NC'].includes(track.license || '');
}

export function getSourceBadgeLabel(
  track: Track | null | undefined
): ResolvedAudioSourceInfo['badgeLabel'] {
  const kind = getTrackAudioSourceKind(track);
  if (kind === 'audius') return 'Audius';
  if (kind === 'archive') return 'Archive';
  if (kind === 'cc0-starter' && isCopyrightFreeTrack(track)) return 'CC0 / Free';
  return 'Stream';
}

export function resolvePlayableAudioSource(
  track: Track | null | undefined
): ResolvedAudioSourceInfo {
  const kind = getTrackAudioSourceKind(track);
  const badgeLabel = getSourceBadgeLabel(track);
  const isCopyrightFree = isCopyrightFreeTrack(track);

  if (!track) {
    return {
      kind: 'stream',
      engine: 'youtube',
      streamUrl: null,
      badgeLabel: 'Stream',
      isCopyrightFree: false,
      needsLazyArchiveResolve: false,
    };
  }

  if (track.audioUrl && track.audioUrl.startsWith('archive://')) {
    const archiveIdentifier = track.audioUrl.replace(/^archive:\/\//i, '').trim();
    const cachedUrl = readArchiveMp3Cache()[archiveIdentifier] || null;
    return {
      kind: 'archive',
      engine: 'html5-audio',
      streamUrl: cachedUrl,
      badgeLabel: 'Archive',
      isCopyrightFree: true,
      needsLazyArchiveResolve: !cachedUrl && Boolean(archiveIdentifier),
      archiveIdentifier,
    };
  }

  if (
    track.audioUrl &&
    (isSafeHttpsUrl(track.audioUrl) ||
      track.audioUrl.startsWith('blob:') ||
      track.audioUrl.startsWith('data:audio/'))
  ) {
    return {
      kind,
      engine: 'html5-audio',
      streamUrl: track.audioUrl,
      badgeLabel,
      isCopyrightFree,
      needsLazyArchiveResolve: false,
    };
  }

  return {
    kind: 'stream',
    engine: 'youtube',
    streamUrl: null,
    badgeLabel: 'Stream',
    isCopyrightFree: false,
    needsLazyArchiveResolve: false,
  };
}

const inMemoryArchiveUrlMap = new Map<string, string>();
let legacyArchivePurged = false;

function purgeLegacyArchiveUrlCacheOnce(): void {
  if (legacyArchivePurged || typeof window === 'undefined') return;
  legacyArchivePurged = true;
  try {
    localStorage.removeItem(ARCHIVE_MP3_MAP_KEY);
  } catch {
    // ignore
  }
}

function readArchiveMp3Cache(): Record<string, string> {
  purgeLegacyArchiveUrlCacheOnce();
  const out: Record<string, string> = {};
  inMemoryArchiveUrlMap.forEach((url, id) => {
    out[id] = url;
  });
  return out;
}

function writeArchiveMp3CacheEntry(identifier: string, url: string): void {
  if (!identifier || !url) return;
  purgeLegacyArchiveUrlCacheOnce();
  inMemoryArchiveUrlMap.set(identifier, url);
  if (inMemoryArchiveUrlMap.size > 80) {
    const oldestKey = inMemoryArchiveUrlMap.keys().next().value;
    if (oldestKey) inMemoryArchiveUrlMap.delete(oldestKey);
  }
}

/**
 * Resolves a direct HTTPS MP3 URL for an Internet Archive audio item via its public metadata API.
 */
export async function resolveArchiveDirectMp3Url(
  identifier: string
): Promise<string | null> {
  const cleanId = (identifier || '').trim();
  if (!cleanId) return null;

  const cached = readArchiveMp3Cache()[cleanId];
  if (cached && isSafeHttpsUrl(cached)) {
    return cached;
  }

  const controller = new AbortController();
  const timeout = window.setTimeout(() => controller.abort(), 5500);
  try {
    const resp = await fetch(
      `https://archive.org/metadata/${encodeURIComponent(cleanId)}/files`,
      { signal: controller.signal }
    );
    if (!resp.ok) return null;
    const json = (await resp.json()) as {
      result?: Array<{ name?: string; format?: string; length?: string }>;
    };
    const files = Array.isArray(json?.result) ? json.result : [];
    const mp3File =
      files.find(
        (f) =>
          typeof f.name === 'string' &&
          /\.mp3$/i.test(f.name) &&
          !/sample|preview|64kb/i.test(f.name)
      ) ||
      files.find((f) => typeof f.name === 'string' && /\.mp3$/i.test(f.name));

    if (!mp3File?.name) return null;
    const encodedPath = mp3File.name
      .split('/')
      .map((seg) => encodeURIComponent(seg))
      .join('/');
    const directUrl = `https://archive.org/download/${encodeURIComponent(cleanId)}/${encodedPath}`;
    writeArchiveMp3CacheEntry(cleanId, directUrl);
    return directUrl;
  } catch {
    return null;
  } finally {
    window.clearTimeout(timeout);
  }
}

interface AudiusApiTrack {
  id?: string;
  title?: string;
  duration?: number;
  genre?: string;
  mood?: string;
  permalink?: string;
  release_date?: string;
  artwork?: {
    '150x150'?: string;
    '480x480'?: string;
    '1000x1000'?: string;
  };
  user?: {
    id?: string;
    name?: string;
    handle?: string;
  };
}

function mapAudiusTrackToKafalTrack(item: AudiusApiTrack): Track | null {
  const id = (item?.id || '').trim();
  const title = (item?.title || '').trim();
  const artistName = (item?.user?.name || item?.user?.handle || '').trim();
  if (!id || !title || !artistName) return null;

  const durationSeconds =
    typeof item.duration === 'number' && item.duration >= 35 && item.duration <= 600
      ? Math.round(item.duration)
      : 0;
  if (durationSeconds === 0) return null;

  const artCandidate =
    item.artwork?.['480x480'] ||
    item.artwork?.['150x150'] ||
    item.artwork?.['1000x1000'] ||
    '';
  const thumbnailUrl = isSafeHttpsUrl(artCandidate) ? artCandidate : undefined;

  const yearMatch = (item.release_date || '').match(/\b(20\d{2})\b/);
  const releaseYear = yearMatch ? yearMatch[1] : '2026';
  const genre = (item.genre || 'Independent').trim();

  return {
    id: `audius-${id}`,
    title,
    devanagariTitle: title,
    artist: artistName,
    artistId: `audius-artist-${(item.user?.id || artistName).toLowerCase().replace(/[^a-z0-9]+/g, '-')}`,
    albumId: `audius-single-${id}`,
    albumTitle: `${genre} · Audius`,
    releaseYear,
    releaseDateTag: 'Audius Direct MP3',
    isLatestRelease: Number(releaseYear) >= 2025,
    valley: 'Audius Open Network',
    era: 'Modern Indie',
    region: 'English',
    language: 'English',
    languageId: 'english',
    languageGroup: 'other',
    languageLabel: genre,
    dialect: genre,
    folkForm: genre,
    instruments: ['Independent Release'],
    youtubeId: '',
    audioUrl: `${AUDIUS_API_BASE}/tracks/${encodeURIComponent(id)}/stream?app_name=${AUDIUS_APP_NAME}`,
    audioSource: 'audius',
    license: 'Unknown',
    allowOffline: false,
    sourceName: 'Audius',
    sourceUrl: item.permalink
      ? `https://audius.co${item.permalink.startsWith('/') ? '' : '/'}${item.permalink}`
      : 'https://audius.co',
    thumbnailUrl,
    durationSeconds,
    moods: ['roadtrip'],
    culturalNote: `Independent direct-MP3 stream via Audius (${genre}).`,
    lyrics: { devanagari: [], romanized: [], meaning: [] },
    credits: {
      leadSingers: artistName,
      coSingers: '',
      lyricist: '',
      composer: artistName,
      arranger: '',
      studio: 'Audius',
      label: 'Audius Independent',
      director: '',
      cast: '',
    },
    behindTheScenes: {
      originAndInspiration: `Published independently by ${artistName} on Audius.`,
      makingAndAnecdotes: 'Streams directly over native HTML5 audio with lock-screen MediaSession support.',
    },
    glossary: [],
    musicology: {
      folkFormDescription: genre,
      bpm: 100,
      taal: '4/4',
      raagInfluence: genre,
      instrumentRoles: [],
    },
    mediaAppearances: [],
    isInternetDiscovered: true,
  };
}

/**
 * Fetches trending or searched independent tracks from the public no-API-key Audius API.
 */
export async function fetchAudiusTracks(query?: string, limit = 14): Promise<Track[]> {
  const controller = new AbortController();
  const timeout = window.setTimeout(() => controller.abort(), 5500);
  try {
    const endpoint = query?.trim()
      ? `${AUDIUS_API_BASE}/tracks/search?query=${encodeURIComponent(query.trim())}&app_name=${AUDIUS_APP_NAME}&limit=${limit}`
      : `${AUDIUS_API_BASE}/tracks/trending?app_name=${AUDIUS_APP_NAME}&limit=${limit}`;

    const resp = await fetch(endpoint, { signal: controller.signal });
    if (!resp.ok) return [];
    const payload = (await resp.json()) as { data?: AudiusApiTrack[] };
    const rawList = Array.isArray(payload?.data) ? payload.data : [];
    const tracks: Track[] = [];
    const seen = new Set<string>();
    for (const item of rawList) {
      const mapped = mapAudiusTrackToKafalTrack(item);
      if (!mapped || seen.has(mapped.id)) continue;
      seen.add(mapped.id);
      tracks.push(mapped);
    }
    return tracks;
  } catch {
    return [];
  } finally {
    window.clearTimeout(timeout);
  }
}

interface ArchiveSearchDoc {
  identifier?: string;
  title?: string | string[];
  creator?: string | string[];
  year?: string | number;
  subject?: string | string[];
}

function toCleanArchiveText(val?: string | string[] | number): string {
  if (Array.isArray(val)) return String(val[0] || '').trim();
  if (val === undefined || val === null) return '';
  return String(val).trim();
}

/**
 * Fetches free Creative Commons / Public Domain music releases from Internet Archive Audio.
 */
export async function fetchInternetArchiveMusic(
  query?: string,
  limit = 10
): Promise<Track[]> {
  const controller = new AbortController();
  const timeout = window.setTimeout(() => controller.abort(), 5500);
  try {
    const cleanQ = (query || '').trim().replace(/[^\w\s-]/g, ' ');
    const queryFilter = cleanQ
      ? `(mediatype:audio) AND (collection:(opensource_audio OR netlabels)) AND format:("VBR MP3") AND (${cleanQ})`
      : `(mediatype:audio) AND (collection:(netlabels OR opensource_audio)) AND format:("VBR MP3") AND subject:(ambient OR acoustic OR instrumental OR lofi OR chill OR folk) AND -title:(podcast OR audiobook OR speech OR lecture OR sermon)`;

    const params = new URLSearchParams({
      q: queryFilter,
      rows: String(limit),
      output: 'json',
    });
    params.append('fl[]', 'identifier');
    params.append('fl[]', 'title');
    params.append('fl[]', 'creator');
    params.append('fl[]', 'year');
    params.append('fl[]', 'subject');
    params.append('sort[]', 'downloads desc');

    const resp = await fetch(`${ARCHIVE_API_SEARCH}?${params.toString()}`, {
      signal: controller.signal,
    });
    if (!resp.ok) return [];
    const json = (await resp.json()) as {
      response?: { docs?: ArchiveSearchDoc[] };
    };
    const docs = Array.isArray(json?.response?.docs) ? json.response.docs : [];
    const mp3Cache = readArchiveMp3Cache();
    const out: Track[] = [];
    const seen = new Set<string>();

    for (const doc of docs) {
      const identifier = toCleanArchiveText(doc.identifier);
      const title = toCleanArchiveText(doc.title);
      const artist = toCleanArchiveText(doc.creator) || 'Open Archive Artist';
      if (!identifier || !title || seen.has(identifier)) continue;
      if (/podcast|audiobook|lecture|sermon|episode|interview/i.test(title)) {
        continue;
      }
      seen.add(identifier);

      const yearRaw = toCleanArchiveText(doc.year);
      const yearMatch = yearRaw.match(/\b(19\d{2}|20\d{2})\b/);
      const releaseYear = yearMatch ? yearMatch[1] : '2024';
      const subjectLabel = toCleanArchiveText(doc.subject) || 'Creative Commons';
      const cachedMp3 = mp3Cache[identifier];

      out.push({
        id: `archive-${identifier}`,
        title,
        devanagariTitle: title,
        artist,
        artistId: `archive-artist-${artist.toLowerCase().replace(/[^a-z0-9]+/g, '-')}`,
        albumId: `archive-album-${identifier}`,
        albumTitle: 'Internet Archive Audio',
        releaseYear,
        releaseDateTag: 'Archive CC MP3',
        valley: 'Public Domain Archive',
        era: 'Modern Indie',
        region: 'English',
        language: 'English',
        languageId: 'english',
        languageGroup: 'other',
        languageLabel: 'Archive CC',
        dialect: subjectLabel.slice(0, 24),
        folkForm: subjectLabel.slice(0, 24),
        instruments: ['Creative Commons'],
        youtubeId: '',
        audioUrl: cachedMp3 || `archive://${identifier}`,
        audioSource: 'archive',
        license: 'Unknown',
        allowOffline: false,
        sourceName: 'Internet Archive',
        sourceUrl: `https://archive.org/details/${encodeURIComponent(identifier)}`,
        thumbnailUrl: `https://archive.org/services/img/${encodeURIComponent(identifier)}`,
        durationSeconds: 210,
        moods: ['khuded'],
        culturalNote: `Creative Commons / Public Domain direct MP3 hosted on Internet Archive.`,
        lyrics: { devanagari: [], romanized: [], meaning: [] },
        credits: {
          leadSingers: artist,
          coSingers: '',
          lyricist: '',
          composer: artist,
          arranger: '',
          studio: 'Internet Archive',
          label: 'Open Commons',
          director: '',
          cast: '',
        },
        behindTheScenes: {
          originAndInspiration: `Archived under open Creative Commons audio on archive.org.`,
          makingAndAnecdotes: 'Direct MP3 streaming with zero API keys.',
        },
        glossary: [],
        musicology: {
          folkFormDescription: 'Creative Commons Audio',
          bpm: 90,
          taal: '4/4',
          raagInfluence: 'Open Commons',
          instrumentRoles: [],
        },
        mediaAppearances: [],
        isInternetDiscovered: true,
      });
    }

    return out;
  } catch {
    return [];
  } finally {
    window.clearTimeout(timeout);
  }
}

export function readCachedCopyrightFreeCatalog(): {
  tracks: Track[];
  fetchedAt: number | null;
  isFresh: boolean;
} {
  if (typeof window === 'undefined') {
    return { tracks: CC0_STARTER_TRACKS, fetchedAt: null, isFresh: false };
  }
  try {
    const raw = localStorage.getItem(CC_CACHE_KEY);
    if (!raw) {
      return { tracks: CC0_STARTER_TRACKS, fetchedAt: null, isFresh: false };
    }
    const parsed = JSON.parse(raw) as CachedCopyrightFreePayload;
    const audius = Array.isArray(parsed?.audiusTracks) ? parsed.audiusTracks : [];
    const archive = Array.isArray(parsed?.archiveTracks) ? parsed.archiveTracks : [];
    const fetchedAt = typeof parsed?.fetchedAt === 'number' ? parsed.fetchedAt : null;
    const isFresh = Boolean(fetchedAt && Date.now() - fetchedAt < CC_CACHE_TTL_MS);

    const seen = new Set<string>();
    const combined: Track[] = [];
    for (const t of [...CC0_STARTER_TRACKS, ...audius, ...archive]) {
      if (!t?.id || seen.has(t.id)) continue;
      seen.add(t.id);
      combined.push(t);
    }
    return { tracks: combined, fetchedAt, isFresh };
  } catch {
    return { tracks: CC0_STARTER_TRACKS, fetchedAt: null, isFresh: false };
  }
}

/**
 * Stale-while-revalidate refresh for Audius + Internet Archive copyright-free direct MP3 tracks.
 */
export async function refreshCopyrightFreeCatalog(
  force = false
): Promise<Track[]> {
  const cached = readCachedCopyrightFreeCatalog();
  if (!force && cached.isFresh && cached.tracks.length > CC0_STARTER_TRACKS.length) {
    return cached.tracks;
  }

  const [audiusResult, archiveResult] = await Promise.allSettled([
    fetchAudiusTracks(undefined, 12),
    fetchInternetArchiveMusic(undefined, 8),
  ]);

  const audiusTracks =
    audiusResult.status === 'fulfilled' ? audiusResult.value : [];
  const archiveTracks =
    archiveResult.status === 'fulfilled' ? archiveResult.value : [];

  if (audiusTracks.length > 0 || archiveTracks.length > 0) {
    try {
      const stripExpiringStreamUrl = (track: Track): Track => {
        const url = String(track.audioUrl || '').trim();
        if (url && /^https?:\/\//i.test(url)) {
          return { ...track, audioUrl: undefined };
        }
        return track;
      };
      const payload: CachedCopyrightFreePayload = {
        fetchedAt: Date.now(),
        audiusTracks: audiusTracks.slice(0, 14).map(stripExpiringStreamUrl),
        archiveTracks: archiveTracks.slice(0, 10).map(stripExpiringStreamUrl),
      };
      localStorage.setItem(CC_CACHE_KEY, JSON.stringify(payload));
    } catch {
      // ignore storage quota errors
    }
  }

  const seen = new Set<string>();
  const combined: Track[] = [];
  for (const t of [...CC0_STARTER_TRACKS, ...audiusTracks, ...archiveTracks]) {
    if (!t?.id || seen.has(t.id)) continue;
    seen.add(t.id);
    combined.push(t);
  }
  return combined;
}

export async function searchCopyrightFreeCatalog(query: string): Promise<Track[]> {
  const q = query.trim().toLowerCase();
  if (!q) return readCachedCopyrightFreeCatalog().tracks;

  const localMatches = CC0_STARTER_TRACKS.filter(
    (t) =>
      t.title.toLowerCase().includes(q) ||
      t.artist.toLowerCase().includes(q) ||
      t.folkForm.toLowerCase().includes(q)
  );

  const [audiusRes, archiveRes] = await Promise.allSettled([
    fetchAudiusTracks(q, 8),
    fetchInternetArchiveMusic(q, 6),
  ]);

  const audius = audiusRes.status === 'fulfilled' ? audiusRes.value : [];
  const archive = archiveRes.status === 'fulfilled' ? archiveRes.value : [];

  const seen = new Set<string>();
  const out: Track[] = [];
  for (const t of [...localMatches, ...audius, ...archive]) {
    if (!t?.id || seen.has(t.id)) continue;
    seen.add(t.id);
    out.push(t);
  }
  return out;
}
