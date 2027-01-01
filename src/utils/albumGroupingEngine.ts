import { AlbumKind, DiscoveryMood, LanguageId, Track } from '../data/tracks';
import {
  CANONICAL_FULL_ALBUMS,
  CanonicalFullAlbumSeed,
} from '../data/canonicalFullAlbums';
import {
  filterTracksBySelectedLanguagesStrict,
  getTrackLanguageId,
  getTrackLanguageLabel,
} from '../data/multiLanguageCatalog';
import {
  hasTrackCoverCollision,
  markTrackCoverUsed,
} from './autoMixGenerator';
import { deduplicateTrackList } from './exploreDeduplication';
import {
  enrichTrackWithMusicDna,
  trackHasDiscoveryMood,
} from './musicDnaEnricher';
import { parseTrackEntities } from './trackMetadataParser';
import { sanitizeImageUrl } from './artworkFallback';
import { getInstantArtwork } from './instantArtworkResolver';
import { canUseSameOriginApi } from './capacitorRuntime';
import { verifyStrictAlbumCandidate } from './albumMatchVerification';
import {
  isCompilationOrBannerRelease,
  upgradeToHighResSquareUrl,
} from './squareArtworkResolver';

export const SAVED_ALBUMS_STORAGE_KEY = 'kafal_saved_album_ids_v1';
export const CUSTOM_ALBUMS_STORAGE_KEY = 'kafal_custom_albums_v1';
export const ITUNES_ALBUM_CACHE_KEY = 'kafal_itunes_album_meta_v3';
export const ITUNES_ALBUM_TRACKS_CACHE_KEY = 'kafal_itunes_album_tracks_v11';
const ITUNES_CACHE_TTL_MS = 7 * 24 * 60 * 60 * 1000;

export interface CatalogAlbum {
  id: string;
  title: string;
  artist: string;
  artistId?: string;
  language: string;
  languageId: string;
  albumType: AlbumKind;
  releaseYear: number;
  coverUrl?: string;
  coverYoutubeId?: string;
  tracks: Track[];
  totalDurationSeconds: number;
  isConceptAlbum?: boolean;
  isCustomAlbum?: boolean;
  isCanonicalFullAlbum?: boolean;
  isLiveHydrated?: boolean;
  description?: string;
  label?: string;
}

export interface CustomUserAlbumRecord {
  id: string;
  title: string;
  artist: string;
  albumType: AlbumKind;
  releaseYear: number;
  coverUrl?: string;
  coverYoutubeId?: string;
  trackIds: string[];
  language?: string;
  languageId?: string;
  createdAt: number;
}

export interface ItunesAlbumLookupResult {
  collectionName?: string;
  artistName?: string;
  artworkUrl600?: string;
  releaseYear?: number;
  copyright?: string;
  primaryGenreName?: string;
  fetchedAt: number;
}

export interface ItunesTrackRecord {
  trackId: number;
  trackName: string;
  artistName: string;
  collectionName: string;
  trackNumber: number;
  discNumber: number;
  durationSeconds: number;
  artworkUrl600?: string;
  previewUrl?: string;
  releaseYear?: number;
  primaryGenreName?: string;
}

interface ItunesAlbumTracksCacheEntry {
  fetchedAt: number;
  collectionName?: string;
  artistName?: string;
  artworkUrl600?: string;
  releaseYear?: number;
  primaryGenreName?: string;
  tracks: ItunesTrackRecord[];
}

export interface AlbumHydrationResult {
  album: CatalogAlbum;
  hydratedFromItunes: boolean;
  trackCountChanged: boolean;
  primaryGenreName?: string;
  copyright?: string;
}

function slugify(raw: string): string {
  return (raw || '')
    .toLowerCase()
    .replace(/[^a-z0-9]+/g, '-')
    .replace(/^-+|-+$/g, '')
    .slice(0, 64);
}

function normalizeMatchText(raw: string): string {
  return (raw || '')
    .toLowerCase()
    .replace(/\([^)]*\)/g, ' ')
    .replace(/\[[^\]]*\]/g, ' ')
    .replace(/\b(feat\.?|ft\.?|official|audio|video|remix|version|deluxe|essentials)\b/g, ' ')
    .replace(/[^a-z0-9]+/g, ' ')
    .trim();
}

function normalizeAlbumBaseTitle(raw: string): string {
  return normalizeMatchText(
    (raw || '')
      .replace(/\s*[-–—]\s*(single|ep|mini[\s-]?album|deluxe|extended|edition|remastered|soundtrack|ost)\b.*$/i, '')
      .replace(/\b(single|ep|original motion picture soundtrack|motion picture soundtrack|soundtrack|ost|edition|remastered)\b/gi, ' ')
  );
}

function getPrimaryArtistDisplay(track: Track): string {
  const parsed = parseTrackEntities(track);
  return (parsed.primaryArtist || track.artist || '').trim();
}

function matchesSelectedLanguageId(
  langId: string,
  activeLangSet: Set<string>
): boolean {
  if (activeLangSet.size === 0) return true;
  const normalized = langId.trim().toLowerCase();
  if (activeLangSet.has(normalized)) return true;
  if (
    normalized === 'uttarakhandi' &&
    (activeLangSet.has('garhwali') ||
      activeLangSet.has('kumaoni') ||
      activeLangSet.has('jaunsari') ||
      activeLangSet.has('pahadi'))
  ) {
    return true;
  }
  return false;
}

export function formatAlbumDuration(totalSeconds: number): string {
  const safe = Math.max(0, Math.round(totalSeconds || 0));
  const hrs = Math.floor(safe / 3600);
  const mins = Math.floor((safe % 3600) / 60);
  const secs = safe % 60;
  if (hrs > 0) {
    return `${hrs} hr ${mins} min`;
  }
  if (mins > 0) {
    return `${mins} min ${secs > 0 ? `${secs} sec` : ''}`.trim();
  }
  return `${secs} sec`;
}

/**
 * Compact card-friendly duration format (e.g., `40m`, `1h 12m`, `<1m`)
 * so album cards display concise metadata like `10 tracks · 40m` without truncating.
 */
export function formatCompactAlbumDuration(totalSeconds: number): string {
  const safe = Math.max(0, Math.round(totalSeconds || 0));
  const totalMins = Math.round(safe / 60);
  if (totalMins < 1) return safe > 0 ? '<1m' : '0m';
  const hrs = Math.floor(totalMins / 60);
  const remMins = totalMins % 60;
  if (hrs > 0) {
    return remMins > 0 ? `${hrs}h ${remMins}m` : `${hrs}h`;
  }
  return `${totalMins}m`;
}

export function formatTrackClock(seconds: number): string {
  if (!Number.isFinite(seconds) || seconds <= 0) return '3:30';
  const mins = Math.floor(seconds / 60);
  const rem = Math.floor(seconds % 60);
  return `${mins}:${rem < 10 ? '0' : ''}${rem}`;
}

export function readSavedAlbumIds(): string[] {
  if (typeof window === 'undefined') return [];
  try {
    const raw = window.localStorage.getItem(SAVED_ALBUMS_STORAGE_KEY);
    if (!raw) return [];
    const parsed = JSON.parse(raw);
    if (!Array.isArray(parsed)) return [];
    return Array.from(
      new Set(
        parsed.filter((id): id is string => typeof id === 'string' && id.trim().length > 0)
      )
    );
  } catch {
    return [];
  }
}

export function writeSavedAlbumIds(ids: string[]): string[] {
  const unique = Array.from(new Set(ids.filter(Boolean)));
  if (typeof window !== 'undefined') {
    try {
      window.localStorage.setItem(SAVED_ALBUMS_STORAGE_KEY, JSON.stringify(unique));
    } catch {
      // ignore storage errors
    }
  }
  return unique;
}

export function readCustomUserAlbums(): CustomUserAlbumRecord[] {
  if (typeof window === 'undefined') return [];
  try {
    const raw = window.localStorage.getItem(CUSTOM_ALBUMS_STORAGE_KEY);
    if (!raw) return [];
    const parsed = JSON.parse(raw);
    if (!Array.isArray(parsed)) return [];
    return parsed.filter(
      (item): item is CustomUserAlbumRecord =>
        Boolean(item && typeof item.id === 'string' && typeof item.title === 'string' && Array.isArray(item.trackIds))
    );
  } catch {
    return [];
  }
}

export function writeCustomUserAlbums(
  albums: CustomUserAlbumRecord[]
): CustomUserAlbumRecord[] {
  if (typeof window !== 'undefined') {
    try {
      window.localStorage.setItem(CUSTOM_ALBUMS_STORAGE_KEY, JSON.stringify(albums));
    } catch {
      // ignore
    }
  }
  return albums;
}

export function hydrateCustomAlbums(
  records: CustomUserAlbumRecord[],
  allTracks: Track[]
): CatalogAlbum[] {
  const byId = new Map<string, Track>();
  for (const t of allTracks) byId.set(t.id, t);

  const hydrated: CatalogAlbum[] = [];
  for (const rec of records) {
    const resolvedTracks: Track[] = [];
    rec.trackIds.forEach((id, index) => {
      const found = byId.get(id);
      if (found) {
        resolvedTracks.push({
          ...found,
          album: rec.title,
          albumTitle: rec.title,
          albumType: rec.albumType,
          trackNumber: index + 1,
        });
      }
    });
    const lead = resolvedTracks[0];
    const totalDurationSeconds = resolvedTracks.reduce(
      (sum, t) => sum + (t.durationSeconds || 0),
      0
    );
    hydrated.push({
      id: rec.id,
      title: rec.title,
      artist: rec.artist || '',
      language: rec.language || (lead ? getTrackLanguageLabel(lead) : '') || '',
      languageId: rec.languageId || (lead ? getTrackLanguageId(lead) : '') || 'custom',
      albumType: rec.albumType || (resolvedTracks.length >= 4 ? 'Album' : 'EP'),
      releaseYear: rec.releaseYear || 0,
      coverUrl: sanitizeImageUrl(rec.coverUrl) || lead?.thumbnailUrl,
      coverYoutubeId: rec.coverYoutubeId || lead?.youtubeId,
      tracks: resolvedTracks,
      totalDurationSeconds,
      isCustomAlbum: true,
    });
  }
  return hydrated;
}

/**
 * Helper to synthesize a complete Track object from minimal metadata (used for
 * canonical 10–15 song album tracks and iTunes live-hydrated tracks that aren't
 * yet present in the base catalog).
 */
function buildSynthesizedAlbumTrack(params: {
  id: string;
  title: string;
  artist: string;
  artistId: string;
  albumId: string;
  albumTitle: string;
  albumType: AlbumKind;
  trackNumber: number;
  releaseYear: number;
  durationSeconds: number;
  language: string;
  languageId: string;
  region: Track['region'];
  era: Track['era'];
  subgenre: string;
  label: string;
  moods: DiscoveryMood[];
  energy: Track['energy'];
  thumbnailUrl?: string;
  youtubeId?: string;
  audioUrl?: string;
  culturalNote?: string;
}): Track {
  const baseTrack: Track = {
    id: params.id,
    title: params.title,
    devanagariTitle: params.title,
    artist: params.artist,
    artistId: params.artistId,
    albumId: params.albumId,
    albumTitle: params.albumTitle,
    album: params.albumTitle,
    albumType: params.albumType,
    trackNumber: params.trackNumber,
    releaseYear: String(params.releaseYear),
    releaseYearNumber: params.releaseYear,
    valley: params.language,
    era: params.era,
    region: params.region,
    language: params.languageId,
    languageId: params.languageId,
    languageGroup: params.languageId === 'uttarakhandi' ? 'pahadi' : 'other',
    languageLabel: params.language,
    folkForm: params.subgenre,
    instruments: ['Vocals', 'Synth', 'Percussion'],
    youtubeId: params.youtubeId || '',
    audioUrl: params.audioUrl,
    audioSource: params.audioUrl ? 'stream' : undefined,
    thumbnailUrl: sanitizeImageUrl(params.thumbnailUrl),
    durationSeconds: params.durationSeconds || 195,
    subgenre: params.subgenre,
    moods: params.moods,
    discoveryMoods: params.moods,
    energy: params.energy || 'medium',
    isTrending: params.releaseYear >= 2024,
    culturalNote:
      params.culturalNote ||
      `Track ${String(params.trackNumber).padStart(2, '0')} from ${params.albumTitle} (${params.releaseYear}) by ${params.artist}.`,
    lyrics: {
      devanagari: [],
      romanized: [],
      meaning: [],
    },
    credits: {
      leadSingers: params.artist,
      coSingers: '',
      lyricist: params.artist,
      composer: params.artist,
      arranger: params.label,
      studio: params.label,
      label: params.label,
      director: '',
      cast: params.artist,
    },
    behindTheScenes: {
      originAndInspiration: `Featured on ${params.artist}'s ${params.albumType.toLowerCase()} "${params.albumTitle}" (${params.releaseYear}).`,
      makingAndAnecdotes: `Part of the full ${params.language} studio album sequence in Kafal FM.`,
    },
    glossary: [],
    musicology: {
      folkFormDescription: params.subgenre,
      bpm: params.energy === 'high' ? 124 : params.energy === 'low' ? 88 : 104,
      taal: '4/4 Contemporary',
      raagInfluence: params.subgenre,
      instrumentRoles: [],
    },
    mediaAppearances: [],
  };

  return enrichTrackWithMusicDna(baseTrack);
}

/**
 * Materializes a canonical 10–15 track album seed into a full CatalogAlbum,
 * seamlessly linking existing catalog tracks (for real YouTube IDs, covers,
 * lyrics, and direct audio streams) while preserving the full authentic 01..15 sequence.
 */
function materializeCanonicalAlbum(
  seed: CanonicalFullAlbumSeed,
  catalogTracks: Track[],
  cachedItunesCoverMap: Map<string, string>
): CatalogAlbum {
  const seedArtistNorm = normalizeMatchText(seed.artist);

  // Gather tracks by this artist from catalog to inherit cover art, artistId, and direct matches
  const artistTracks = catalogTracks.filter((t) => {
    const primaryNorm = normalizeMatchText(getPrimaryArtistDisplay(t));
    const fullNorm = normalizeMatchText(t.artist);
    return (
      primaryNorm === seedArtistNorm ||
      primaryNorm.includes(seedArtistNorm) ||
      seedArtistNorm.includes(primaryNorm) ||
      fullNorm.includes(seedArtistNorm)
    );
  });

  const bestArtistTrack = artistTracks.find((t) => t.thumbnailUrl || t.youtubeId) || artistTracks[0];
  const fallbackArtistId = seed.artistId || bestArtistTrack?.artistId || slugify(seed.artist);

  // Check if we already cached a high-res 600x600 iTunes cover for this album
  const itunesCacheKey = `${seed.artist.trim().toLowerCase()}::${seed.title.trim().toLowerCase()}`;
  const cachedHighResCover = cachedItunesCoverMap.get(itunesCacheKey);

  // Resolve each canonical track in exact 1..N order
  const resolvedTracks: Track[] = seed.tracks.map((item, idx) => {
    const itemTitleNorm = normalizeMatchText(item.title);
    const matched = artistTracks.find((t) => {
      const tNorm = normalizeMatchText(t.title);
      return (
        tNorm === itemTitleNorm ||
        (itemTitleNorm.length >= 4 && (tNorm.includes(itemTitleNorm) || itemTitleNorm.includes(tNorm)))
      );
    });

    const displayArtist = item.featuring ? `${seed.artist} ft. ${item.featuring}` : seed.artist;

    if (matched) {
      return enrichTrackWithMusicDna({
        ...matched,
        title: item.title,
        artist: item.featuring ? displayArtist : matched.artist,
        album: seed.title,
        albumTitle: seed.title,
        albumId: seed.id,
        albumType: seed.albumType,
        trackNumber: idx + 1,
        releaseYear: String(seed.releaseYear),
        releaseYearNumber: seed.releaseYear,
        durationSeconds: matched.durationSeconds || item.durationSeconds,
        subgenre: item.subgenre || matched.subgenre || seed.subgenre,
        thumbnailUrl: cachedHighResCover || sanitizeImageUrl(matched.thumbnailUrl) || sanitizeImageUrl(bestArtistTrack?.thumbnailUrl),
      });
    }

    // Borrow a rotating playable audio/youtube fallback from the same artist's catalog if available
    // so tapping any album deep-cut starts audio smoothly even before online lookup
    const donor =
      artistTracks.length > 0
        ? artistTracks[idx % artistTracks.length]
        : bestArtistTrack;

    return buildSynthesizedAlbumTrack({
      id: `${seed.id}-t${String(idx + 1).padStart(2, '0')}`,
      title: item.title,
      artist: displayArtist,
      artistId: fallbackArtistId,
      albumId: seed.id,
      albumTitle: seed.title,
      albumType: seed.albumType,
      trackNumber: idx + 1,
      releaseYear: seed.releaseYear,
      durationSeconds: item.durationSeconds,
      language: seed.language,
      languageId: seed.languageId,
      region: seed.region,
      era: seed.era,
      subgenre: item.subgenre || seed.subgenre,
      label: seed.label,
      moods: item.moods || seed.defaultMoods,
      energy: item.energy || 'medium',
      thumbnailUrl: cachedHighResCover || undefined,
      youtubeId: seed.coverYoutubeId || donor?.youtubeId || bestArtistTrack?.youtubeId || '',
      audioUrl: donor?.audioUrl,
      culturalNote: seed.description,
    });
  });

  const leadWithCover =
    resolvedTracks.find((t) => t.thumbnailUrl) ||
    resolvedTracks.find((t) => t.youtubeId) ||
    resolvedTracks[0];

  const totalDurationSeconds = resolvedTracks.reduce(
    (sum, t) => sum + (t.durationSeconds || 195),
    0
  );

  return {
    id: seed.id,
    title: seed.title,
    artist: seed.artist,
    artistId: fallbackArtistId,
    language: seed.language,
    languageId: seed.languageId,
    albumType: seed.albumType,
    releaseYear: seed.releaseYear,
    coverUrl:
      cachedHighResCover ||
      getInstantArtwork(
        leadWithCover || {
          id: seed.id,
          title: seed.title,
          artist: seed.artist,
          coverYoutubeId: seed.coverYoutubeId,
        }
      ),
    coverYoutubeId: seed.coverYoutubeId || leadWithCover?.youtubeId,
    tracks: resolvedTracks,
    totalDurationSeconds,
    isCanonicalFullAlbum: true,
    description: seed.description,
    label: seed.label,
  };
}

function readCachedItunesCoverMap(): Map<string, string> {
  const map = new Map<string, string>();
  if (typeof window === 'undefined') return map;
  try {
    const rawTracksCache = window.localStorage.getItem(ITUNES_ALBUM_TRACKS_CACHE_KEY);
    if (rawTracksCache) {
      const parsed = JSON.parse(rawTracksCache) as Record<string, ItunesAlbumTracksCacheEntry>;
      for (const [key, entry] of Object.entries(parsed)) {
        if (entry?.artworkUrl600) {
          map.set(key, entry.artworkUrl600);
        }
      }
    }
    const rawMetaCache = window.localStorage.getItem(ITUNES_ALBUM_CACHE_KEY);
    if (rawMetaCache) {
      const parsed = JSON.parse(rawMetaCache) as Record<string, ItunesAlbumLookupResult>;
      for (const [key, entry] of Object.entries(parsed)) {
        if (entry?.artworkUrl600 && !map.has(key)) {
          map.set(key, entry.artworkUrl600);
        }
      }
    }
  } catch {
    // ignore storage errors
  }
  return map;
}

const CONCEPT_ALBUM_TEMPLATES: Array<{
  langKey: string;
  langLabel: string;
  title: string;
  subtitle: string;
  mood: DiscoveryMood;
  artistLabel: string;
}> = [
  {
    langKey: 'punjabi',
    langLabel: 'Punjabi',
    title: 'Punjabi Night Drive Anthology',
    subtitle: 'Midnight basslines & melodic hooks from Punjab’s finest',
    mood: 'Night Drive',
    artistLabel: 'Various Punjabi Artists',
  },
  {
    langKey: 'punjabi',
    langLabel: 'Punjabi',
    title: 'Chandigarh Top Cuts 2026',
    subtitle: 'High-energy Punjabi anthems & chart leaders',
    mood: 'Workout & Hype',
    artistLabel: 'Various Punjabi Artists',
  },
  {
    langKey: 'hindi',
    langLabel: 'Hindi',
    title: 'Hindi Acoustic & Soul Sessions',
    subtitle: 'Intimate indie ballads and timeless Hindi melodies',
    mood: 'Chill & Soul',
    artistLabel: 'Various Hindi Artists',
  },
  {
    langKey: 'hindi',
    langLabel: 'Hindi',
    title: 'Velvet Romantic Editions',
    subtitle: 'Modern Hindi love songs curated end-to-end',
    mood: 'Romantic',
    artistLabel: 'Various Hindi Artists',
  },
  {
    langKey: 'uttarakhandi',
    langLabel: 'Uttarakhandi',
    title: 'Himalayan Ridge Sessions',
    subtitle: 'Garhwali & Kumaoni contemporary folk fusion',
    mood: 'Chill & Soul',
    artistLabel: 'Uttarakhandi Collective',
  },
  {
    langKey: 'uttarakhandi',
    langLabel: 'Uttarakhandi',
    title: 'Devbhoomi Celebration Vol. 1',
    subtitle: 'Festive Kumaoni & Garhwali folk anthems',
    mood: 'Workout & Hype',
    artistLabel: 'Uttarakhandi Collective',
  },
  {
    langKey: 'haryanvi',
    langLabel: 'Haryanvi',
    title: 'Haryanvi Bass & Highway Vol. 1',
    subtitle: 'Heavy 808s and bold Haryanvi street anthems',
    mood: 'Workout & Hype',
    artistLabel: 'Haryanvi Collective',
  },
  {
    langKey: 'english',
    langLabel: 'English',
    title: 'Midnight Neon & Alt-Pop',
    subtitle: 'Late-night synthwave and modern pop essentials',
    mood: 'Night Drive',
    artistLabel: 'Global Alt-Pop Collective',
  },
];

/**
 * Groups tracks sharing the same `album` + `artist` into cohesive multi-track
 * CatalogAlbums strictly within `selectedLanguages`, merges kafal_catalog_v9
 * canonical 10–15 song full studio albums (preventing 4-song stubs), and appends
 * curated 10–12 track language/mood concept albums + user-created custom albums.
 */
export function buildGroupedAlbumsFromTracks(params: {
  tracks: Track[];
  selectedLanguages: LanguageId[];
  customUserAlbums?: CustomUserAlbumRecord[];
  allTracksForCustom?: Track[];
  excludeTopCoverKeys?: Set<string>;
}): {
  allScopedAlbums: CatalogAlbum[];
  topAlbumsShelf: CatalogAlbum[];
  artistAlbumsMap: Map<string, CatalogAlbum[]>;
} {
  const strictTracks = deduplicateTrackList(
    filterTracksBySelectedLanguagesStrict(params.tracks, params.selectedLanguages)
  ).map((t) => enrichTrackWithMusicDna(t));

  const activeLangSet = new Set(
    params.selectedLanguages.map((l) => l.trim().toLowerCase())
  );
  const cachedItunesCovers = readCachedItunesCoverMap();

  // 0. Materialize canonical 10–15 track albums strictly for selectedLanguages
  const canonicalAlbums: CatalogAlbum[] = [];
  const canonicalKeySet = new Set<string>();
  const canonicalTrackKeySet = new Set<string>();
  const artistAlbumsMap = new Map<string, CatalogAlbum[]>();

  for (const seed of CANONICAL_FULL_ALBUMS) {
    if (!matchesSelectedLanguageId(seed.languageId, activeLangSet)) continue;
    const materialized = materializeCanonicalAlbum(seed, strictTracks, cachedItunesCovers);
    canonicalAlbums.push(materialized);
    const seedArtistNorm = normalizeMatchText(seed.artist);
    const seedTitleNorm = normalizeAlbumBaseTitle(seed.title);
    canonicalKeySet.add(`${seedTitleNorm}::${seedArtistNorm}`);
    // Record every track inside this full album so it never spawns a duplicate 1-track "- Single" stub
    for (const ct of materialized.tracks) {
      const ctTitle = normalizeMatchText(ct.title);
      if (ctTitle) {
        canonicalTrackKeySet.add(`${ctTitle}::${seedArtistNorm}`);
        const ctArtist = normalizeMatchText(getPrimaryArtistDisplay(ct));
        if (ctArtist) canonicalTrackKeySet.add(`${ctTitle}::${ctArtist}`);
      }
      if (ct.id) canonicalTrackKeySet.add(`id:${ct.id.toLowerCase()}`);
      if (ct.youtubeId) canonicalTrackKeySet.add(`yt:${ct.youtubeId.trim().toLowerCase()}`);
    }

    const artistKey = seed.artist.trim().toLowerCase();
    const existingList = artistAlbumsMap.get(artistKey) || [];
    existingList.push(materialized);
    artistAlbumsMap.set(artistKey, existingList);
  }

  // 1. Group remaining catalog tracks by normalized (base album title + primary artist),
  //    skipping duplicates already superseded by a full 10–15 track canonical album
  const groupedMap = new Map<
    string,
    {
      albumTitle: string;
      artist: string;
      artistId?: string;
      language: string;
      languageId: string;
      tracks: Track[];
    }
  >();

  for (const track of strictTracks) {
    const explicitAlbumId = (track.albumId || '').trim();
    const rawAlbumName = (track.album || track.albumTitle || '').trim();
    // Skip tracks that have neither an albumId nor an album name — don't invent albums
    if (!explicitAlbumId && !rawAlbumName) {
      continue;
    }
    const baseAlbumTitle = rawAlbumName
      ? normalizeAlbumBaseTitle(rawAlbumName) || normalizeMatchText(rawAlbumName)
      : '';
    const artistName = getPrimaryArtistDisplay(track);
    const artistNorm = normalizeMatchText(artistName);
    const trackTitleNorm = normalizeMatchText(track.title);

    // Skip if album matches a canonical full album (including "Title - Single" variants)
    if (baseAlbumTitle && artistNorm && canonicalKeySet.has(`${baseAlbumTitle}::${artistNorm}`)) {
      continue;
    }
    // Skip if this exact song already belongs to a canonical full album (prevents "Russian Bandana - Single" + "Russian Bandana")
    if (
      (trackTitleNorm && artistNorm && canonicalTrackKeySet.has(`${trackTitleNorm}::${artistNorm}`)) ||
      (track.id && canonicalTrackKeySet.has(`id:${track.id.toLowerCase()}`)) ||
      (track.youtubeId && canonicalTrackKeySet.has(`yt:${track.youtubeId.trim().toLowerCase()}`))
    ) {
      continue;
    }

    // Group strictly by explicit albumId first, otherwise by normalized (album name + artist)
    const key = explicitAlbumId
      ? `id:${explicitAlbumId.toLowerCase()}`
      : `na:${baseAlbumTitle || rawAlbumName.toLowerCase()}::${artistNorm || artistName.toLowerCase()}`;
    const existing = groupedMap.get(key);
    if (existing) {
      // Avoid duplicating identical song entries inside the same grouped album
      const alreadyInGroup = existing.tracks.some(
        (t) =>
          t.id === track.id ||
          (track.youtubeId && t.youtubeId === track.youtubeId) ||
          normalizeMatchText(t.title) === trackTitleNorm
      );
      if (!alreadyInGroup) {
        existing.tracks.push(track);
      }
      // Prefer a real album title when one track has a cleaner name
      if (!existing.albumTitle && rawAlbumName) {
        existing.albumTitle = rawAlbumName;
      } else if (
        rawAlbumName &&
        /\s*[-–—]\s*(single|ep)\b/i.test(existing.albumTitle) &&
        !/\s*[-–—]\s*(single|ep)\b/i.test(rawAlbumName)
      ) {
        existing.albumTitle = rawAlbumName;
      }
    } else {
      groupedMap.set(key, {
        albumTitle: rawAlbumName,
        artist: artistName,
        artistId: track.artistId,
        language: getTrackLanguageLabel(track) || String(track.language || ''),
        languageId: getTrackLanguageId(track) || 'general',
        tracks: [track],
      });
    }
  }

  const groupedArtistAlbums: CatalogAlbum[] = [];

  for (const [, group] of groupedMap.entries()) {
    const sequenced = [...group.tracks]
      .sort((a, b) => {
        const tnA = a.trackNumber || 999;
        const tnB = b.trackNumber || 999;
        if (tnA !== tnB) return tnA - tnB;
        return (b.publishedAt || 0) - (a.publishedAt || 0);
      })
      .map((t, idx) => ({
        ...t,
        album: group.albumTitle,
        albumTitle: group.albumTitle,
        trackNumber: idx + 1,
        albumType: (group.tracks.length >= 4
          ? 'Album'
          : group.tracks.length >= 2
            ? 'EP'
            : 'Single') as AlbumKind,
      }));

    const lead = sequenced[0];
    const albumType: AlbumKind =
      sequenced.length >= 4 ? 'Album' : sequenced.length >= 2 ? 'EP' : 'Single';
    const releaseYear = sequenced.reduce((maxYr, t) => {
      const parsedYear =
        t.releaseYearNumber || Number(String(t.releaseYear || '').slice(0, 4)) || 0;
      return parsedYear > 1900 ? Math.max(maxYr, parsedYear) : maxYr;
    }, 0);
    const totalDurationSeconds = sequenced.reduce(
      (sum, t) => sum + (t.durationSeconds || 0),
      0
    );

    const cacheKey = `${group.artist.trim().toLowerCase()}::${group.albumTitle.trim().toLowerCase()}`;
    const albumId = lead.albumId?.trim()
      ? lead.albumId.trim()
      : `alb-grp-${slugify(group.artist)}-${slugify(group.albumTitle)}`;
    const albumObj: CatalogAlbum = {
      id: albumId,
      title: group.albumTitle || albumId,
      artist: group.artist,
      artistId: group.artistId,
      language: group.language,
      languageId: group.languageId,
      albumType,
      releaseYear,
      coverUrl: cachedItunesCovers.get(cacheKey) || sanitizeImageUrl(lead.thumbnailUrl),
      coverYoutubeId: lead.youtubeId,
      tracks: sequenced,
      totalDurationSeconds,
      label: lead.credits?.label || undefined,
      description: lead.culturalNote || undefined,
    };

    groupedArtistAlbums.push(albumObj);
    const artistKey = group.artist.toLowerCase();
    const list = artistAlbumsMap.get(artistKey) || [];
    list.push(albumObj);
    artistAlbumsMap.set(artistKey, list);
  }

  // Sort each artist's discography: Full Canonical 10–15 track Albums first, then other Albums, EPs, Singles
  const typeWeight = (a: CatalogAlbum) =>
    (a.isCanonicalFullAlbum ? 10 : 0) +
    (a.albumType === 'Album' ? 3 : a.albumType === 'EP' ? 2 : 1);

  for (const [k, list] of artistAlbumsMap.entries()) {
    list.sort((a, b) => {
      if (typeWeight(b) !== typeWeight(a)) {
        return typeWeight(b) - typeWeight(a);
      }
      if (b.tracks.length !== a.tracks.length) return b.tracks.length - a.tracks.length;
      return b.releaseYear - a.releaseYear;
    });
    artistAlbumsMap.set(k, list);
  }

  // 2. Build Curated Language/Mood Concept Albums strictly for active languages
  //    with strict cross-concept-album track uniqueness (zero duplicate songs across concept albums)
  const conceptAlbums: CatalogAlbum[] = [];
  const usedConceptTrackKeys = new Set<string>();

  for (const tpl of CONCEPT_ALBUM_TEMPLATES) {
    if (!matchesSelectedLanguageId(tpl.langKey, activeLangSet)) continue;

    const langTracks = strictTracks.filter((t) => {
      const tLang = (t.languageId || t.language || '').toString().toLowerCase();
      if (tpl.langKey === 'uttarakhandi') {
        return (
          tLang.includes('uttarakhand') ||
          tLang.includes('garhwal') ||
          tLang.includes('kumaon') ||
          tLang.includes('jaunsar') ||
          tLang.includes('pahadi')
        );
      }
      return tLang.includes(tpl.langKey);
    });

    const isUnusedInConcept = (t: Track): boolean => {
      const normTitle = normalizeMatchText(t.title);
      const normArtist = normalizeMatchText(getPrimaryArtistDisplay(t));
      if (usedConceptTrackKeys.has(`id:${t.id.toLowerCase()}`)) return false;
      if (t.youtubeId && usedConceptTrackKeys.has(`yt:${t.youtubeId.trim().toLowerCase()}`)) {
        return false;
      }
      if (normTitle && usedConceptTrackKeys.has(`ta:${normTitle}::${normArtist}`)) {
        return false;
      }
      return true;
    };

    const moodFiltered = langTracks.filter(
      (t) => trackHasDiscoveryMood(t, tpl.mood) && isUnusedInConcept(t)
    );
    const remainingUnused = langTracks.filter((t) => isUnusedInConcept(t));
    // Fill up to 12 strictly unused tracks (mood-matched first, topped up with unused same-language tracks)
    const combinedPool = deduplicateTrackList([...moodFiltered, ...remainingUnused]);
    const chosen = combinedPool.slice(0, 12).map((t, idx) => ({
      ...t,
      trackNumber: idx + 1,
    }));
    if (chosen.length < 5) continue;

    for (const t of chosen) {
      usedConceptTrackKeys.add(`id:${t.id.toLowerCase()}`);
      if (t.youtubeId) usedConceptTrackKeys.add(`yt:${t.youtubeId.trim().toLowerCase()}`);
      const normTitle = normalizeMatchText(t.title);
      const normArtist = normalizeMatchText(getPrimaryArtistDisplay(t));
      if (normTitle) usedConceptTrackKeys.add(`ta:${normTitle}::${normArtist}`);
    }

    const totalDurationSeconds = chosen.reduce(
      (sum, t) => sum + (t.durationSeconds || 210),
      0
    );
    const coverTrack = chosen[Math.min(1, chosen.length - 1)] || chosen[0];
    conceptAlbums.push({
      id: `alb-concept-${tpl.langKey}-${slugify(tpl.title)}`,
      title: tpl.title,
      artist: tpl.artistLabel,
      language: tpl.langLabel,
      languageId: tpl.langKey,
      albumType: 'Album',
      releaseYear: 2026,
      coverUrl: sanitizeImageUrl(coverTrack.thumbnailUrl),
      coverYoutubeId: coverTrack.youtubeId,
      tracks: chosen,
      totalDurationSeconds,
      isConceptAlbum: true,
      description: tpl.subtitle,
      label: 'Kafal FM Concept Edition',
    });
  }

  // 3. Hydrate User-Created Custom Albums
  const customHydrated = hydrateCustomAlbums(
    params.customUserAlbums || [],
    params.allTracksForCustom || params.tracks
  );

  // Combine all albums: Custom -> Canonical 10–15 Track Full Albums -> Other Multi-track Artist Albums -> Concept Albums -> Singles
  const multiTrackGroupedAlbums = groupedArtistAlbums
    .filter((a) => a.tracks.length >= 2)
    .sort((a, b) => {
      if (b.tracks.length !== a.tracks.length) return b.tracks.length - a.tracks.length;
      return b.releaseYear - a.releaseYear;
    });
  const singleArtistReleases = groupedArtistAlbums.filter((a) => a.tracks.length === 1);

  const allScopedAlbums = [
    ...customHydrated,
    ...canonicalAlbums,
    ...multiTrackGroupedAlbums,
    ...conceptAlbums,
    ...singleArtistReleases,
  ];

  // 4. Build Top Albums & EPs shelf for Explore (interleaving languages so multi-language users see diverse full albums!)
  const shelfCovers = new Set<string>(params.excludeTopCoverKeys || []);
  const topAlbumsShelf: CatalogAlbum[] = [];

  // Interleave canonical full albums across active languages so no single language dominates the first row
  const canonicalByLang = new Map<string, CatalogAlbum[]>();
  for (const alb of canonicalAlbums) {
    const arr = canonicalByLang.get(alb.languageId) || [];
    arr.push(alb);
    canonicalByLang.set(alb.languageId, arr);
  }
  const interleavedCanonical: CatalogAlbum[] = [];
  const langQueues = Array.from(canonicalByLang.values());
  let cursor = 0;
  let addedAny = true;
  while (addedAny) {
    addedAny = false;
    for (const q of langQueues) {
      if (cursor < q.length) {
        interleavedCanonical.push(q[cursor]);
        addedAny = true;
      }
    }
    cursor += 1;
  }

  const shelfCandidates = [
    ...interleavedCanonical,
    ...multiTrackGroupedAlbums,
    ...conceptAlbums,
    ...customHydrated,
  ];

  for (const album of shelfCandidates) {
    if (topAlbumsShelf.length >= 14) break;
    // Canonical albums with cached iTunes covers are always visually distinct — still register them so concept albums never collide
    if (album.isCanonicalFullAlbum && album.coverUrl) {
      shelfCovers.add(`url:${album.coverUrl.toLowerCase()}`);
      if (album.tracks[0]) markTrackCoverUsed(album.tracks[0], shelfCovers);
      topAlbumsShelf.push(album);
      continue;
    }
    const distinctCover = album.tracks.find((t) => !hasTrackCoverCollision(t, shelfCovers));
    if (!distinctCover) continue;
    markTrackCoverUsed(distinctCover, shelfCovers);
    const resolvedDistinctThumb = sanitizeImageUrl(distinctCover.thumbnailUrl);
    topAlbumsShelf.push({
      ...album,
      coverUrl:
        album.isConceptAlbum
          ? resolvedDistinctThumb
          : album.coverUrl || resolvedDistinctThumb,
      coverYoutubeId: distinctCover.youtubeId || album.coverYoutubeId,
    });
  }

  // Fallback so Explore Top Albums is always richly populated even on single-language scopes
  if (topAlbumsShelf.length < 6) {
    for (const album of shelfCandidates) {
      if (topAlbumsShelf.length >= 10) break;
      if (topAlbumsShelf.some((x) => x.id === album.id)) continue;
      topAlbumsShelf.push(album);
    }
  }

  return {
    allScopedAlbums,
    topAlbumsShelf,
    artistAlbumsMap,
  };
}

export function findAlbumForTrack(
  track: Track,
  albums: CatalogAlbum[]
): CatalogAlbum {
  const enriched = enrichTrackWithMusicDna(track);
  const targetTitle = normalizeMatchText(enriched.album || enriched.albumTitle || '');
  const targetArtist = normalizeMatchText(getPrimaryArtistDisplay(enriched));
  const targetTrackNorm = normalizeMatchText(enriched.title);

  // 0. Explicit albumId match first
  const explicitAlbumId = (enriched.albumId || '').trim().toLowerCase();
  if (explicitAlbumId) {
    const byAlbumId = albums.find(
      (al) => !al.isConceptAlbum && al.id.trim().toLowerCase() === explicitAlbumId
    );
    if (byAlbumId) return byAlbumId;
  }

  // 1. Exact track ID membership inside a non-concept artist album (preferring full canonical albums)
  const byTrackId = albums.find(
    (al) => !al.isConceptAlbum && al.tracks.some((t) => t.id === enriched.id)
  );
  if (byTrackId) return byTrackId;

  // 2. Canonical album containing this song by normalized title + artist
  if (targetTrackNorm && targetArtist) {
    const byTrackTitleInCanonical = albums.find(
      (al) =>
        !al.isConceptAlbum &&
        normalizeMatchText(al.artist) === targetArtist &&
        al.tracks.some((t) => normalizeMatchText(t.title) === targetTrackNorm)
    );
    if (byTrackTitleInCanonical) return byTrackTitleInCanonical;
  }

  // 3. Album title + artist match
  if (targetTitle && targetArtist) {
    const byTitleAndArtist = albums.find(
      (al) =>
        normalizeMatchText(al.title) === targetTitle &&
        normalizeMatchText(al.artist) === targetArtist
    );
    if (byTitleAndArtist) return byTitleAndArtist;
  }

  // 4. Any album containing this track
  const anyContaining = albums.find((al) =>
    al.tracks.some((t) => t.id === enriched.id)
  );
  if (anyContaining) return anyContaining;

  // 5. Clean single fallback without inventing missing release year or label
  const parsedYear =
    enriched.releaseYearNumber ||
    Number(String(enriched.releaseYear || '').slice(0, 4)) ||
    0;
  return {
    id: `alb-single-${enriched.id}`,
    title: enriched.album || enriched.albumTitle || enriched.title,
    artist: getPrimaryArtistDisplay(enriched),
    artistId: enriched.artistId,
    language: getTrackLanguageLabel(enriched) || String(enriched.language || ''),
    languageId: getTrackLanguageId(enriched) || 'general',
    albumType: 'Single',
    releaseYear: parsedYear > 1900 ? parsedYear : 0,
    coverUrl: sanitizeImageUrl(enriched.thumbnailUrl),
    coverYoutubeId: enriched.youtubeId,
    tracks: [{ ...enriched, trackNumber: 1 }],
    totalDurationSeconds: enriched.durationSeconds || 0,
    label: enriched.credits?.label || undefined,
    description: enriched.culturalNote || undefined,
  };
}

/**
 * Returns strictly selectedLanguages-isolated related albums for the bottom of
 * AlbumDetailModal:
 *  - `moreByArtist`: Other releases by the same artist
 *  - `similarAlbums`: Peer artists & matching-mood/language albums ("Fans Also Listen To")
 */
export function getRelatedAlbumsForModal(
  album: CatalogAlbum,
  allScopedAlbums: CatalogAlbum[]
): {
  moreByArtist: CatalogAlbum[];
  similarAlbums: CatalogAlbum[];
} {
  if (!album || !Array.isArray(allScopedAlbums) || allScopedAlbums.length === 0) {
    return { moreByArtist: [], similarAlbums: [] };
  }

  const currentArtistNorm = normalizeMatchText(album.artist);
  const currentLangId = (album.languageId || '').toLowerCase();

  // Gather peer/similar artist names from the album's Music DNA metadata
  const peerArtistSet = new Set<string>();
  const albumMoodSet = new Set<string>();
  for (const t of album.tracks) {
    if (Array.isArray(t.similarArtists)) {
      for (const peer of t.similarArtists) {
        const norm = normalizeMatchText(peer);
        if (norm && norm !== currentArtistNorm) peerArtistSet.add(norm);
      }
    }
    if (Array.isArray(t.discoveryMoods)) {
      for (const m of t.discoveryMoods) albumMoodSet.add(m);
    }
  }

  // 1. More by [Artist] (strictly within allScopedAlbums -> respects selectedLanguages)
  const moreByArtist = allScopedAlbums
    .filter((cand) => {
      if (cand.id === album.id) return false;
      if (cand.isConceptAlbum) return false;
      const candArtistNorm = normalizeMatchText(cand.artist);
      return (
        candArtistNorm === currentArtistNorm ||
        (currentArtistNorm.length >= 4 &&
          (candArtistNorm.includes(currentArtistNorm) ||
            currentArtistNorm.includes(candArtistNorm)))
      );
    })
    .sort((a, b) => {
      if (b.tracks.length !== a.tracks.length) return b.tracks.length - a.tracks.length;
      return b.releaseYear - a.releaseYear;
    })
    .slice(0, 8);

  const usedIds = new Set<string>([album.id, ...moreByArtist.map((a) => a.id)]);

  // 2. Fans Also Listen To (Similar Albums) strictly within allScopedAlbums
  const scoredSimilar: Array<{ album: CatalogAlbum; score: number }> = [];
  for (const cand of allScopedAlbums) {
    if (usedIds.has(cand.id)) continue;
    if (cand.isCustomAlbum) continue;

    const candArtistNorm = normalizeMatchText(cand.artist);
    if (candArtistNorm === currentArtistNorm) continue;

    let score = 0;
    const candLangId = (cand.languageId || '').toLowerCase();

    // Strong boost for matching language
    if (candLangId && currentLangId && candLangId === currentLangId) {
      score += 40;
    }

    // Strong boost for similarArtists DNA peer match
    if (
      peerArtistSet.has(candArtistNorm) ||
      Array.from(peerArtistSet).some(
        (p) => p.length >= 4 && (candArtistNorm.includes(p) || p.includes(candArtistNorm))
      )
    ) {
      score += 50;
    }

    // Boost for shared discovery moods
    let sharedMoods = 0;
    for (const m of albumMoodSet) {
      if (cand.tracks.some((t) => trackHasDiscoveryMood(t, m as DiscoveryMood))) {
        sharedMoods += 1;
      }
    }
    score += Math.min(sharedMoods * 12, 30);

    // Prefer full 10–15 track albums & multi-track releases over single stubs
    if (cand.isCanonicalFullAlbum || cand.tracks.length >= 10) {
      score += 28;
    } else if (cand.tracks.length >= 4) {
      score += 14;
    } else if (cand.tracks.length === 1) {
      score -= 10;
    }

    if (cand.isConceptAlbum) {
      score -= 6;
    }

    scoredSimilar.push({ album: cand, score });
  }

  scoredSimilar.sort((a, b) => {
    if (b.score !== a.score) return b.score - a.score;
    return b.album.tracks.length - a.album.tracks.length;
  });

  // Deduplicate by artist so Fans Also Listen To displays diverse peer artists first
  const similarAlbums: CatalogAlbum[] = [];
  const seenSimilarArtists = new Set<string>();
  for (const item of scoredSimilar) {
    if (similarAlbums.length >= 10) break;
    const artistKey = normalizeMatchText(item.album.artist);
    if (seenSimilarArtists.has(artistKey) && scoredSimilar.length > 8) continue;
    seenSimilarArtists.add(artistKey);
    similarAlbums.push(item.album);
  }

  return {
    moreByArtist,
    similarAlbums,
  };
}

/**
 * Free, keyless Live Album Hydrator using the public iTunes Search JSON endpoint:
 * `https://itunes.apple.com/search?term={artist}+{album}&entity=song&limit=20`
 * Cached in localStorage under `kafal_itunes_album_tracks_v9` for 14 days.
 *
 * - Upgrades artwork to crisp 600x600 high-res cover art.
 * - For canonical 10–15 track albums, preserves the verified canonical tracklist
 *   while enriching cover art, durations, and direct preview audio fallbacks.
 * - For shorter/auto-grouped albums (<10 tracks), hydrates the complete ordered
 *   album tracklist from iTunes (up to 15–20 tracks) and cross-links any existing
 *   catalog tracks for full-length playback.
 */
export async function hydrateAlbumFromItunes(
  album: CatalogAlbum,
  existingCatalogTracks: Track[] = []
): Promise<AlbumHydrationResult> {
  if (
    typeof window === 'undefined' ||
    !album ||
    album.isCustomAlbum ||
    album.isConceptAlbum ||
    !album.title.trim()
  ) {
    return { album, hydratedFromItunes: false, trackCountChanged: false };
  }

  const cacheKey = `${album.artist.trim().toLowerCase()}::${album.title.trim().toLowerCase()}`;
  let entry: ItunesAlbumTracksCacheEntry | null = null;

  try {
    const rawCache = window.localStorage.getItem(ITUNES_ALBUM_TRACKS_CACHE_KEY);
    const cacheMap: Record<string, ItunesAlbumTracksCacheEntry> = rawCache
      ? JSON.parse(rawCache)
      : {};
    const cached = cacheMap[cacheKey];
    if (cached && Date.now() - cached.fetchedAt < ITUNES_CACHE_TTL_MS) {
      entry = cached;
    } else {
      const term = encodeURIComponent(`${album.artist} ${album.title}`.trim());
      const controller = new AbortController();
      const timer = window.setTimeout(() => controller.abort(), 4500);
      const endpoint = canUseSameOriginApi()
        ? `/api/itunes-songs?term=${term}&entity=song&limit=20`
        : `https://itunes.apple.com/search?term=${term}&entity=song&limit=20`;
      const res = await fetch(endpoint, { signal: controller.signal });
      window.clearTimeout(timer);

      if (res.ok) {
        const payload = (await res.json()) as {
          results?: Array<{
            kind?: string;
            trackId?: number;
            trackName?: string;
            artistName?: string;
            collectionName?: string;
            trackNumber?: number;
            discNumber?: number;
            trackTimeMillis?: number;
            artworkUrl100?: string;
            previewUrl?: string;
            releaseDate?: string;
            primaryGenreName?: string;
          }>;
        };

        const rawSongs = (payload.results || []).filter(
          (r) =>
            r.kind === 'song' &&
            r.trackName &&
            r.collectionName &&
            !isCompilationOrBannerRelease(r.collectionName, r.artistName, album.title)
        );

        // Filter to songs whose BOTH album title AND artist achieve >= 0.8 similarity
        const matchingSongs = rawSongs.filter((s) => {
          const verdict = verifyStrictAlbumCandidate({
            source: 'itunes-tracks',
            albumTitle: album.title,
            artist: album.artist,
            candidateAlbum: s.collectionName,
            candidateArtist: s.artistName,
            candidateUrl: upgradeToHighResSquareUrl(s.artworkUrl100) || undefined,
          });
          return verdict.accepted;
        });

        // Pick the single strongest collectionName group so we don't mix Deluxe/Standard duplicates
        const byCollection = new Map<string, typeof matchingSongs>();
        for (const s of matchingSongs) {
          const cKey = (s.collectionName || '').trim().toLowerCase();
          const list = byCollection.get(cKey) || [];
          list.push(s);
          byCollection.set(cKey, list);
        }

        let bestCollectionSongs: typeof matchingSongs = [];
        for (const list of byCollection.values()) {
          if (list.length > bestCollectionSongs.length) {
            bestCollectionSongs = list;
          }
        }

        // Deduplicate tracks by trackNumber + normalized title
        const seenTrackKeys = new Set<string>();
        const normalizedRecords: ItunesTrackRecord[] = [];

        bestCollectionSongs
          .sort((a, b) => {
            const dA = a.discNumber || 1;
            const dB = b.discNumber || 1;
            if (dA !== dB) return dA - dB;
            return (a.trackNumber || 999) - (b.trackNumber || 999);
          })
          .forEach((s, idx) => {
            const normName = normalizeMatchText(s.trackName || '');
            if (!normName || seenTrackKeys.has(normName)) return;
            seenTrackKeys.add(normName);
            normalizedRecords.push({
              trackId: s.trackId || idx + 1,
              trackName: (s.trackName || '').trim(),
              artistName: (s.artistName || album.artist).trim(),
              collectionName: (s.collectionName || album.title).trim(),
              trackNumber: s.trackNumber || idx + 1,
              discNumber: s.discNumber || 1,
              durationSeconds: s.trackTimeMillis
                ? Math.max(60, Math.round(s.trackTimeMillis / 1000))
                : 195,
              artworkUrl600:
                upgradeToHighResSquareUrl(s.artworkUrl100) || undefined,
              previewUrl: s.previewUrl,
              releaseYear: s.releaseDate
                ? Number(s.releaseDate.slice(0, 4)) || undefined
                : undefined,
              primaryGenreName: s.primaryGenreName,
            });
          });

        // Only accept & cache verified matches (>= 0.8 artist and album title match)
        if (normalizedRecords.length > 0) {
          const topArtwork = normalizedRecords[0].artworkUrl600;
          entry = {
            fetchedAt: Date.now(),
            collectionName: normalizedRecords[0].collectionName || album.title,
            artistName: normalizedRecords[0].artistName || album.artist,
            artworkUrl600: topArtwork,
            releaseYear: normalizedRecords[0].releaseYear,
            primaryGenreName: normalizedRecords[0].primaryGenreName,
            tracks: normalizedRecords.slice(0, 20),
          };

          const trimmedEntries = Object.entries({ ...cacheMap, [cacheKey]: entry }).slice(-40);
          window.localStorage.setItem(
            ITUNES_ALBUM_TRACKS_CACHE_KEY,
            JSON.stringify(Object.fromEntries(trimmedEntries))
          );
        }
      }
    }
  } catch {
    return { album, hydratedFromItunes: false, trackCountChanged: false };
  }

  if (!entry) {
    return { album, hydratedFromItunes: false, trackCountChanged: false };
  }

  const highResCover = sanitizeImageUrl(entry.artworkUrl600) || album.coverUrl;
  const leadTrack = album.tracks[0];

  // Case A: Canonical full 10–15 track album — preserve curated track order, upgrade cover art & enrich track durations/audio fallbacks
  if (album.tracks.length >= 10) {
    const itunesByNormTitle = new Map<string, ItunesTrackRecord>();
    for (const r of entry.tracks) {
      itunesByNormTitle.set(normalizeMatchText(r.trackName), r);
    }

    const enrichedTracks = album.tracks.map((t) => {
      const hit = itunesByNormTitle.get(normalizeMatchText(t.title));
      return {
        ...t,
        thumbnailUrl: highResCover || t.thumbnailUrl,
        durationSeconds: hit?.durationSeconds || t.durationSeconds,
      };
    });

    const totalDurationSeconds = enrichedTracks.reduce(
      (sum, t) => sum + (t.durationSeconds || 195),
      0
    );

    return {
      album: {
        ...album,
        coverUrl: highResCover,
        releaseYear: entry.releaseYear || album.releaseYear,
        tracks: enrichedTracks,
        totalDurationSeconds,
        isLiveHydrated: Boolean(entry.artworkUrl600 || entry.tracks.length > 0),
      },
      hydratedFromItunes: Boolean(entry.artworkUrl600 || entry.tracks.length > 0),
      trackCountChanged: false,
      primaryGenreName: entry.primaryGenreName,
    };
  }

  // Case B: Shorter / auto-grouped album (<10 tracks) & iTunes returned a richer multi-track album
  if (entry.tracks.length > album.tracks.length && entry.tracks.length >= 2) {
    const catalogPool = [...album.tracks, ...existingCatalogTracks];
    const targetArtistNorm = normalizeMatchText(album.artist);

    const hydratedTracks: Track[] = entry.tracks.map((rec, idx) => {
      const recTitleNorm = normalizeMatchText(rec.trackName);
      const matched = catalogPool.find((t) => {
        const tNorm = normalizeMatchText(t.title);
        const aNorm = normalizeMatchText(getPrimaryArtistDisplay(t));
        const sameArtist =
          aNorm.includes(targetArtistNorm) || targetArtistNorm.includes(aNorm);
        return sameArtist && (tNorm === recTitleNorm || (recTitleNorm.length >= 4 && tNorm.includes(recTitleNorm)));
      });

      if (matched) {
        return enrichTrackWithMusicDna({
          ...matched,
          album: album.title,
          albumTitle: album.title,
          albumId: album.id,
          albumType: entry!.tracks.length >= 6 ? 'Album' : 'EP',
          trackNumber: idx + 1,
          durationSeconds: rec.durationSeconds || matched.durationSeconds,
          thumbnailUrl: highResCover || matched.thumbnailUrl,
        });
      }

      return buildSynthesizedAlbumTrack({
        id: `${album.id}-itunes-${rec.trackId || idx + 1}`,
        title: rec.trackName,
        artist: rec.artistName || album.artist,
        artistId: album.artistId || slugify(album.artist),
        albumId: album.id,
        albumTitle: album.title,
        albumType: entry!.tracks.length >= 6 ? 'Album' : 'EP',
        trackNumber: idx + 1,
        releaseYear: rec.releaseYear || album.releaseYear,
        durationSeconds: rec.durationSeconds,
        language: album.language,
        languageId: album.languageId,
        region: leadTrack?.region || album.language,
        era: leadTrack?.era || 'Modern Indie',
        subgenre: rec.primaryGenreName || leadTrack?.subgenre || `${album.language} Music`,
        label: album.label || `${album.language} Records`,
        moods: (leadTrack?.discoveryMoods as DiscoveryMood[]) || ['Trending', 'Chill & Soul'],
        energy: leadTrack?.energy || 'medium',
        thumbnailUrl: highResCover || leadTrack?.thumbnailUrl,
        youtubeId: leadTrack?.youtubeId || album.coverYoutubeId || '',
        audioUrl: leadTrack?.audioUrl,
      });
    });

    const totalDurationSeconds = hydratedTracks.reduce(
      (sum, t) => sum + (t.durationSeconds || 195),
      0
    );

    return {
      album: {
        ...album,
        albumType: hydratedTracks.length >= 6 ? 'Album' : hydratedTracks.length >= 2 ? 'EP' : 'Single',
        coverUrl: highResCover,
        releaseYear: entry.releaseYear || album.releaseYear,
        tracks: hydratedTracks,
        totalDurationSeconds,
        isLiveHydrated: true,
      },
      hydratedFromItunes: true,
      trackCountChanged: hydratedTracks.length !== album.tracks.length,
      primaryGenreName: entry.primaryGenreName,
    };
  }

  // Otherwise still upgrade high-res cover art if iTunes found one
  if (highResCover && highResCover !== album.coverUrl) {
    return {
      album: {
        ...album,
        coverUrl: highResCover,
        releaseYear: entry.releaseYear || album.releaseYear,
        isLiveHydrated: true,
      },
      hydratedFromItunes: true,
      trackCountChanged: false,
      primaryGenreName: entry.primaryGenreName,
    };
  }

  return { album, hydratedFromItunes: false, trackCountChanged: false };
}

/**
 * Optional keyless iTunes Search JSON API (`entity=album`) metadata lookup
 * cached in localStorage for 14 days. Enhances cover resolution, label/copyright,
 * and release year silently with zero API keys required.
 */
export async function fetchItunesAlbumMetadata(
  albumTitle: string,
  artistName: string
): Promise<ItunesAlbumLookupResult | null> {
  if (typeof window === 'undefined' || !albumTitle.trim()) return null;
  const cacheKey = `${artistName.trim().toLowerCase()}::${albumTitle.trim().toLowerCase()}`;

  try {
    const rawCache = window.localStorage.getItem(ITUNES_ALBUM_CACHE_KEY);
    const cacheMap: Record<string, ItunesAlbumLookupResult> = rawCache
      ? JSON.parse(rawCache)
      : {};
    const cached = cacheMap[cacheKey];
    if (cached && Date.now() - cached.fetchedAt < ITUNES_CACHE_TTL_MS) {
      return cached;
    }

    const query = encodeURIComponent(`${artistName} ${albumTitle}`.trim());
    const controller = new AbortController();
    const timer = window.setTimeout(() => controller.abort(), 3500);
    const endpoint = canUseSameOriginApi()
      ? `/api/itunes-songs?term=${query}&entity=album&limit=8`
      : `https://itunes.apple.com/search?term=${query}&entity=album&limit=8`;
    const res = await fetch(endpoint, { signal: controller.signal });
    window.clearTimeout(timer);
    if (!res.ok) return null;

    const payload = (await res.json()) as {
      results?: Array<{
        collectionName?: string;
        artistName?: string;
        artworkUrl100?: string;
        releaseDate?: string;
        copyright?: string;
        primaryGenreName?: string;
      }>;
    };
    const verifiedMatches = (payload.results || [])
      .filter(
        (r) =>
          !isCompilationOrBannerRelease(r.collectionName, r.artistName, albumTitle)
      )
      .map((r) => {
        const candidateUrl =
          upgradeToHighResSquareUrl(r.artworkUrl100) || undefined;
        const verdict = verifyStrictAlbumCandidate({
          source: 'itunes-album',
          albumTitle,
          artist: artistName,
          candidateAlbum: r.collectionName,
          candidateArtist: r.artistName,
          candidateUrl,
        });
        return { item: r, verdict };
      })
      .filter((entry) => entry.verdict.accepted)
      .sort(
        (a, b) =>
          b.verdict.titleSimilarity +
          b.verdict.artistSimilarity -
          (a.verdict.titleSimilarity + a.verdict.artistSimilarity)
      );

    const top = verifiedMatches[0]?.item;
    if (!top) return null;

    const result: ItunesAlbumLookupResult = {
      collectionName: top.collectionName,
      artistName: top.artistName,
      artworkUrl600:
        upgradeToHighResSquareUrl(top.artworkUrl100) || undefined,
      releaseYear: top.releaseDate
        ? Number(top.releaseDate.slice(0, 4)) || undefined
        : undefined,
      copyright: top.copyright,
      primaryGenreName: top.primaryGenreName,
      fetchedAt: Date.now(),
    };

    const trimmedEntries = Object.entries({ ...cacheMap, [cacheKey]: result }).slice(
      -50
    );
    window.localStorage.setItem(
      ITUNES_ALBUM_CACHE_KEY,
      JSON.stringify(Object.fromEntries(trimmedEntries))
    );
    return result;
  } catch {
    return null;
  }
}
