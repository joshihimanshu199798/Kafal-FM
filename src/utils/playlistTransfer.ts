import {
  DiscoveryMood,
  LanguageId,
  Track,
  TrackRegion,
} from '../data/tracks';
import {
  getTrackLanguageId,
  getTrackLanguageLabel,
} from '../data/multiLanguageCatalog';
import { enrichTrackWithMusicDna } from './musicDnaEnricher';
import { sanitizeImageUrl } from './artworkFallback';
import { TasteDnaProfile } from './playlistTasteAnalyzer';

export type ImportSourceApp =
  | 'spotify'
  | 'apple-music'
  | 'youtube-music'
  | 'jiosaavn'
  | 'soundcloud'
  | 'kafal-json'
  | 'csv-m3u'
  | 'text'
  | 'other';

export interface ImportedTrackItem {
  title: string;
  artist: string;
  album?: string;
  durationSeconds?: number;
  language?: string;
  subgenre?: string;
  moods?: DiscoveryMood[];
  thumbnailUrl?: string;
  releaseYear?: string;
  audioUrl?: string;
  previewUrl?: string;
  sourceTrackUri?: string;
  catalogTrackId?: string;
}

export interface ImportedPlaylistCandidate {
  sourceApp: ImportSourceApp;
  name: string;
  description: string;
  coverUrl?: string;
  sourceUrl?: string;
  moodTags?: string[];
  tracks: ImportedTrackItem[];
  importKind?: 'playlist' | 'recommendations';
  note?: string;
}

export interface KafalSharedPlaylistPayload {
  format: 'kafal-fm-playlist';
  version: 1;
  exportedAt: string;
  app: 'Kafal FM';
  playlist: {
    id: string;
    name: string;
    description: string;
    curatorNote?: string;
    moodTags?: string[];
    createdAt: number;
    trackCount: number;
    tasteSummary?: {
      topArtists: string[];
      subgenres: string[];
      moods: string[];
    };
    tracks: Array<{
      id: string;
      title: string;
      artist: string;
      album?: string;
      language?: string;
      durationSeconds: number;
      subgenre?: string;
      moods?: DiscoveryMood[];
      thumbnailUrl?: string;
      releaseYear?: string;
      audioUrl?: string;
      previewUrl?: string;
    }>;
  };
}

export interface PlaylistExportResult {
  filename: string;
  jsonString: string;
  payload: KafalSharedPlaylistPayload;
}

function slugifyFilePart(raw: string): string {
  return (raw || 'playlist')
    .toLowerCase()
    .replace(/[^a-z0-9]+/g, '-')
    .replace(/^-+|-+$/g, '')
    .slice(0, 48) || 'playlist';
}

function normalizeMatchToken(raw?: string | null): string {
  return (raw || '')
    .toLowerCase()
    .replace(/\u00a0/g, ' ')
    .replace(/\([^)]*\)|\[[^\]]*\]/g, ' ')
    .replace(/\b(feat\.?|ft\.?|remastered|official|audio|video|explicit)\b/gi, ' ')
    .replace(/[^a-z0-9\u0900-\u097f]+/g, ' ')
    .trim();
}

function cleanHttpAudioUrl(raw?: string): string | undefined {
  if (!raw || typeof raw !== 'string') return undefined;
  const trimmed = raw.trim();
  if (!/^https?:\/\//i.test(trimmed)) return undefined;
  return trimmed;
}

/**
 * Exports a single custom playlist & its resolved tracks into a portable,
 * shareable `.json` file that can be re-imported by any Kafal FM user.
 */
export function buildCustomPlaylistExportPayload(
  playlist: {
    id: string;
    name: string;
    description?: string;
    curatorNote?: string;
    moodTags?: string[];
    createdAt: number;
  },
  tracks: Track[],
  tasteDna?: TasteDnaProfile
): PlaylistExportResult {
  const artistCounts = new Map<string, number>();
  const subgenreSet = new Set<string>();
  const moodSet = new Set<string>();

  const exportedTracks = tracks.map((t) => {
    const artist = (t.artist || 'Independent Artist').trim();
    artistCounts.set(artist, (artistCounts.get(artist) || 0) + 1);
    if (t.subgenre) subgenreSet.add(t.subgenre);
    for (const m of t.discoveryMoods || []) moodSet.add(m);

    return {
      id: t.id,
      title: t.title,
      artist,
      album: t.albumTitle || t.album || undefined,
      language: getTrackLanguageLabel(t) || t.languageLabel || t.language || undefined,
      durationSeconds: t.durationSeconds > 0 ? t.durationSeconds : 210,
      subgenre: t.subgenre || undefined,
      moods:
        t.discoveryMoods && t.discoveryMoods.length > 0
          ? t.discoveryMoods
          : undefined,
      thumbnailUrl: sanitizeImageUrl(t.thumbnailUrl),
      releaseYear: t.releaseYear || undefined,
      audioUrl: cleanHttpAudioUrl(t.audioUrl),
      previewUrl: cleanHttpAudioUrl(t.previewUrl),
    };
  });

  const topArtists = Array.from(artistCounts.entries())
    .sort((a, b) => b[1] - a[1])
    .slice(0, 5)
    .map(([name]) => name);

  const payload: KafalSharedPlaylistPayload = {
    format: 'kafal-fm-playlist',
    version: 1,
    exportedAt: new Date().toISOString(),
    app: 'Kafal FM',
    playlist: {
      id: playlist.id,
      name: playlist.name,
      description: playlist.description || 'Shared from Kafal FM Vault',
      curatorNote: playlist.curatorNote,
      moodTags:
        playlist.moodTags && playlist.moodTags.length > 0
          ? playlist.moodTags
          : Array.from(moodSet).slice(0, 4),
      createdAt: playlist.createdAt || Date.now(),
      trackCount: exportedTracks.length,
      tasteSummary: {
        topArtists,
        subgenres:
          subgenreSet.size > 0
            ? Array.from(subgenreSet).slice(0, 4)
            : (tasteDna?.dominantSubgenres || []).slice(0, 3).map((s) => s.name),
        moods: Array.from(moodSet).slice(0, 4),
      },
      tracks: exportedTracks,
    },
  };

  const jsonString = JSON.stringify(payload, null, 2);
  const dateStamp = new Date().toISOString().slice(0, 10);
  const filename = `kafal-playlist-${slugifyFilePart(playlist.name)}-${dateStamp}.json`;

  return { filename, jsonString, payload };
}

export function exportCustomPlaylistToJson(
  playlist: {
    id: string;
    name: string;
    description?: string;
    curatorNote?: string;
    moodTags?: string[];
    createdAt: number;
  },
  tracks: Track[],
  tasteDna?: TasteDnaProfile
): PlaylistExportResult {
  const result = buildCustomPlaylistExportPayload(playlist, tracks, tasteDna);

  if (typeof window !== 'undefined' && typeof document !== 'undefined') {
    const blob = new Blob([result.jsonString], { type: 'application/json' });
    const url = URL.createObjectURL(blob);
    const a = document.createElement('a');
    a.href = url;
    a.download = result.filename;
    document.body.appendChild(a);
    a.click();
    document.body.removeChild(a);
    globalThis.setTimeout(() => URL.revokeObjectURL(url), 1000);
  }

  return result;
}

export function formatSourceAppLabel(sourceApp: ImportSourceApp): string {
  switch (sourceApp) {
    case 'spotify':
      return 'Spotify';
    case 'apple-music':
      return 'Apple Music';
    case 'youtube-music':
      return 'YouTube Music';
    case 'jiosaavn':
      return 'JioSaavn';
    case 'soundcloud':
      return 'SoundCloud';
    case 'kafal-json':
      return 'Kafal FM JSON';
    case 'csv-m3u':
      return 'CSV / M3U';
    case 'text':
      return 'Track List';
    default:
      return 'External Playlist';
  }
}

export function detectPlaylistImportUrl(raw: string): string | null {
  const trimmed = (raw || '').trim();
  if (!trimmed || trimmed.includes('\n')) return null;

  const spotifyUriMatch = trimmed.match(
    /^spotify:(playlist|album|track):([a-zA-Z0-9]+)$/i
  );
  if (spotifyUriMatch) {
    return `https://open.spotify.com/${spotifyUriMatch[1].toLowerCase()}/${spotifyUriMatch[2]}`;
  }

  if (/^https?:\/\/\S+$/i.test(trimmed)) {
    return trimmed;
  }
  return null;
}

/**
 * RFC-4180 compliant CSV parser (handles quoted cells, embedded commas, escaped quotes).
 */
function parseCsvRows(rawCsv: string): string[][] {
  const rows: string[][] = [];
  let row: string[] = [];
  let cell = '';
  let inQuotes = false;

  const clean = rawCsv.replace(/^\uFEFF/, '');
  for (let i = 0; i < clean.length; i += 1) {
    const ch = clean[i];
    const next = clean[i + 1];

    if (inQuotes) {
      if (ch === '"' && next === '"') {
        cell += '"';
        i += 1;
      } else if (ch === '"') {
        inQuotes = false;
      } else {
        cell += ch;
      }
      continue;
    }

    if (ch === '"') {
      inQuotes = true;
    } else if (ch === ',') {
      row.push(cell.trim());
      cell = '';
    } else if (ch === '\r' && next === '\n') {
      row.push(cell.trim());
      if (row.some((c) => c.length > 0)) rows.push(row);
      row = [];
      cell = '';
      i += 1;
    } else if (ch === '\n' || ch === '\r') {
      row.push(cell.trim());
      if (row.some((c) => c.length > 0)) rows.push(row);
      row = [];
      cell = '';
    } else {
      cell += ch;
    }
  }

  if (cell.length > 0 || row.length > 0) {
    row.push(cell.trim());
    if (row.some((c) => c.length > 0)) rows.push(row);
  }

  return rows;
}

function parseDurationAny(raw: unknown): number | undefined {
  if (typeof raw === 'number' && Number.isFinite(raw) && raw > 0) {
    return raw > 1500 ? Math.round(raw / 1000) : Math.round(raw);
  }
  if (typeof raw === 'string') {
    const clean = raw.trim();
    if (!clean) return undefined;
    if (/^\d+$/.test(clean)) {
      const n = Number(clean);
      return n > 1500 ? Math.round(n / 1000) : n;
    }
    const parts = clean.split(':').map((p) => Number(p.trim()));
    if (parts.length === 2 && parts.every((n) => Number.isFinite(n))) {
      return parts[0] * 60 + parts[1];
    }
    if (parts.length === 3 && parts.every((n) => Number.isFinite(n))) {
      return parts[0] * 3600 + parts[1] * 60 + parts[2];
    }
  }
  return undefined;
}

function stripFileExtension(filename?: string): string {
  if (!filename) return '';
  return filename
    .replace(/\.(json|csv|m3u8?|txt|tsv)$/i, '')
    .replace(/[_-]+/g, ' ')
    .trim();
}

function deduplicateImportedItems(items: ImportedTrackItem[]): ImportedTrackItem[] {
  const seen = new Set<string>();
  const out: ImportedTrackItem[] = [];
  for (const item of items) {
    const title = (item.title || '').replace(/\u00a0/g, ' ').trim();
    const artist = (item.artist || 'Independent Artist')
      .replace(/\u00a0/g, ' ')
      .trim();
    if (!title) continue;
    const key = `${normalizeMatchToken(title)}::${normalizeMatchToken(artist)}`;
    if (seen.has(key)) continue;
    seen.add(key);
    out.push({
      ...item,
      title,
      artist,
    });
  }
  return out;
}

/**
 * Parses Kafal FM JSON, Spotify Exportify CSV, Spotify Privacy Export JSON,
 * M3U/M3U8, or plain-text tracklists from Spotify/Apple Music/YouTube Music/etc.
 */
export function parseUniversalPlaylistInput(
  rawText: string,
  options?: {
    filename?: string;
    preferredSourceApp?: ImportSourceApp;
    defaultName?: string;
  }
): ImportedPlaylistCandidate | null {
  const trimmed = (rawText || '').replace(/^\uFEFF/, '').trim();
  if (!trimmed) return null;

  const fallbackName =
    options?.defaultName?.trim() ||
    stripFileExtension(options?.filename) ||
    'Imported Playlist';

  // 1. Try JSON Formats (Kafal FM Playlist JSON, Spotify Privacy Export, Generic Track Array)
  if (trimmed.startsWith('{') || trimmed.startsWith('[')) {
    try {
      const parsed = JSON.parse(trimmed) as Record<string, unknown> | unknown[];

      // 1A. Kafal FM Shared Playlist JSON (`format: 'kafal-fm-playlist'`)
      if (
        !Array.isArray(parsed) &&
        parsed.playlist &&
        typeof parsed.playlist === 'object'
      ) {
        const plObj = parsed.playlist as Record<string, unknown>;
        const rawTracks = Array.isArray(plObj.tracks) ? plObj.tracks : [];
        const items: ImportedTrackItem[] = rawTracks
          .filter((t): t is Record<string, unknown> => Boolean(t && typeof t === 'object'))
          .map((t) => ({
            catalogTrackId: typeof t.id === 'string' ? t.id : undefined,
            title: String(t.title || t.trackName || t.name || '').trim(),
            artist: String(t.artist || t.artistName || 'Independent Artist').trim(),
            album: typeof t.album === 'string' ? t.album : undefined,
            language: typeof t.language === 'string' ? t.language : undefined,
            durationSeconds: parseDurationAny(t.durationSeconds ?? t.duration),
            subgenre: typeof t.subgenre === 'string' ? t.subgenre : undefined,
            moods: Array.isArray(t.moods)
              ? (t.moods.filter((m): m is DiscoveryMood => typeof m === 'string') as DiscoveryMood[])
              : undefined,
            thumbnailUrl: sanitizeImageUrl(
              typeof t.thumbnailUrl === 'string' ? t.thumbnailUrl : undefined
            ),
            releaseYear:
              typeof t.releaseYear === 'string' ? t.releaseYear : undefined,
            audioUrl: cleanHttpAudioUrl(
              typeof t.audioUrl === 'string' ? t.audioUrl : undefined
            ),
            previewUrl: cleanHttpAudioUrl(
              typeof t.previewUrl === 'string' ? t.previewUrl : undefined
            ),
          }));
        const cleanItems = deduplicateImportedItems(items);
        if (cleanItems.length > 0) {
          return {
            sourceApp: 'kafal-json',
            name: String(plObj.name || fallbackName),
            description: String(
              plObj.description || 'Imported from Kafal FM playlist JSON'
            ),
            moodTags: Array.isArray(plObj.moodTags)
              ? plObj.moodTags.filter((m): m is string => typeof m === 'string')
              : undefined,
            tracks: cleanItems,
          };
        }
      }

      // 1B. Spotify Privacy Export `Playlist1.json` (`playlists: [{ name, items: [{ track: { trackName, artistName, albumName, trackUri } }] }]`)
      if (
        !Array.isArray(parsed) &&
        Array.isArray(parsed.playlists) &&
        parsed.playlists.length > 0
      ) {
        const firstPl = parsed.playlists.find(
          (p): p is Record<string, unknown> =>
            Boolean(
              p &&
                typeof p === 'object' &&
                Array.isArray((p as Record<string, unknown>).items) &&
                ((p as Record<string, unknown>).items as unknown[]).length > 0
            )
        );
        if (firstPl) {
          const rawItems = firstPl.items as Array<Record<string, unknown>>;
          const items: ImportedTrackItem[] = rawItems.map((entry) => {
            const tr =
              (entry.track as Record<string, unknown> | undefined) || entry;
            return {
              title: String(tr.trackName || tr.name || tr.title || '').trim(),
              artist: String(
                tr.artistName || tr.artist || 'Spotify Artist'
              ).trim(),
              album:
                typeof tr.albumName === 'string' ? tr.albumName : undefined,
              sourceTrackUri:
                typeof tr.trackUri === 'string' ? tr.trackUri : undefined,
            };
          });
          const cleanItems = deduplicateImportedItems(items);
          if (cleanItems.length > 0) {
            return {
              sourceApp: 'spotify',
              name: String(firstPl.name || fallbackName),
              description: `Imported from Spotify export (${cleanItems.length} tracks)`,
              tracks: cleanItems,
            };
          }
        }
      }

      // 1C. Kafal Full Backup JSON (`customPlaylists` + `customTracks`)
      if (
        !Array.isArray(parsed) &&
        Array.isArray(parsed.customPlaylists) &&
        parsed.customPlaylists.length > 0
      ) {
        const backupTracks = Array.isArray(parsed.customTracks)
          ? (parsed.customTracks as Array<Record<string, unknown>>)
          : [];
        const backupById = new Map<string, Record<string, unknown>>();
        for (const t of backupTracks) {
          if (typeof t.id === 'string') backupById.set(t.id, t);
        }
        const firstPl = parsed.customPlaylists[0] as Record<string, unknown>;
        const trackIds = Array.isArray(firstPl.trackIds)
          ? firstPl.trackIds.filter((id): id is string => typeof id === 'string')
          : [];
        const items: ImportedTrackItem[] = trackIds
          .map((id) => {
            const found = backupById.get(id);
            if (!found) {
              return {
                catalogTrackId: id,
                title: id,
                artist: 'Catalog Track',
              } as ImportedTrackItem;
            }
            return {
              catalogTrackId: id,
              title: String(found.title || ''),
              artist: String(found.artist || 'Independent Artist'),
              album:
                typeof found.albumTitle === 'string'
                  ? found.albumTitle
                  : undefined,
              durationSeconds: parseDurationAny(found.durationSeconds),
            } as ImportedTrackItem;
          })
          .filter((it) => it.title);

        if (items.length > 0) {
          return {
            sourceApp: 'kafal-json',
            name: String(firstPl.name || fallbackName),
            description: String(
              firstPl.description || 'Imported from Kafal FM backup'
            ),
            tracks: items,
          };
        }
      }

      // 1D. Generic Array or `{ tracks / items / songs }` JSON
      const candidateArr: unknown[] = Array.isArray(parsed)
        ? parsed
        : Array.isArray(parsed.tracks)
          ? parsed.tracks
          : Array.isArray(parsed.items)
            ? parsed.items
            : Array.isArray(parsed.songs)
              ? parsed.songs
              : [];

      if (candidateArr.length > 0) {
        const items: ImportedTrackItem[] = candidateArr
          .filter((el): el is Record<string, unknown> => Boolean(el && typeof el === 'object'))
          .map((el) => {
            const inner =
              el.track && typeof el.track === 'object'
                ? (el.track as Record<string, unknown>)
                : el;
            const artistsArr = Array.isArray(inner.artists)
              ? (inner.artists as Array<unknown>)
                  .map((a) =>
                    typeof a === 'string'
                      ? a
                      : typeof (a as { name?: string })?.name === 'string'
                        ? (a as { name: string }).name
                        : ''
                  )
                  .filter(Boolean)
                  .join(', ')
              : '';
            const albumObj =
              inner.album && typeof inner.album === 'object'
                ? (inner.album as Record<string, unknown>)
                : null;
            return {
              catalogTrackId:
                typeof inner.id === 'string' ? inner.id : undefined,
              title: String(
                inner.title || inner.trackName || inner.name || inner.song || ''
              ).trim(),
              artist: String(
                inner.artist ||
                  inner.artistName ||
                  artistsArr ||
                  inner.subtitle ||
                  'Independent Artist'
              ).trim(),
              album:
                typeof inner.album === 'string'
                  ? inner.album
                  : typeof inner.albumName === 'string'
                    ? inner.albumName
                    : typeof albumObj?.name === 'string'
                      ? albumObj.name
                      : undefined,
              durationSeconds: parseDurationAny(
                inner.durationSeconds ?? inner.duration_ms ?? inner.duration
              ),
              language:
                typeof inner.language === 'string' ? inner.language : undefined,
              thumbnailUrl: sanitizeImageUrl(
                typeof inner.thumbnailUrl === 'string'
                  ? inner.thumbnailUrl
                  : typeof inner.artworkUrl === 'string'
                    ? inner.artworkUrl
                    : undefined
              ),
              audioUrl: cleanHttpAudioUrl(
                typeof inner.audioUrl === 'string' ? inner.audioUrl : undefined
              ),
              previewUrl: cleanHttpAudioUrl(
                typeof inner.previewUrl === 'string'
                  ? inner.previewUrl
                  : undefined
              ),
            };
          });
        const cleanItems = deduplicateImportedItems(items);
        if (cleanItems.length > 0) {
          const obj = Array.isArray(parsed) ? null : parsed;
          const isSpotifyHint = JSON.stringify(cleanItems[0] || '')
            .toLowerCase()
            .includes('spotify');
          return {
            sourceApp:
              options?.preferredSourceApp ||
              (isSpotifyHint ? 'spotify' : 'kafal-json'),
            name: String(obj?.name || obj?.title || fallbackName),
            description: String(
              obj?.description ||
                `Imported ${cleanItems.length} tracks from JSON`
            ),
            tracks: cleanItems,
          };
        }
      }
    } catch {
      // fall through to CSV / M3U / Text
    }
  }

  // 2. M3U / M3U8 Playlist
  if (/#EXTM3U|#EXTINF:/i.test(trimmed)) {
    const lines = trimmed.split(/\r?\n/);
    let playlistTitle = fallbackName;
    const items: ImportedTrackItem[] = [];
    let pendingTitle = '';
    let pendingArtist = '';
    let pendingDuration: number | undefined;

    for (const rawLine of lines) {
      const line = rawLine.trim();
      if (!line) continue;
      if (line.toUpperCase().startsWith('#PLAYLIST:')) {
        playlistTitle = line.slice(10).trim() || playlistTitle;
        continue;
      }
      if (line.toUpperCase().startsWith('#EXTINF:')) {
        const metaPart = line.slice(8);
        const commaIdx = metaPart.indexOf(',');
        const durStr = commaIdx >= 0 ? metaPart.slice(0, commaIdx) : '';
        const label = commaIdx >= 0 ? metaPart.slice(commaIdx + 1).trim() : '';
        const durNum = Number(durStr);
        pendingDuration = Number.isFinite(durNum) && durNum > 0 ? durNum : undefined;
        const dashSplit = label.split(/\s+[-–—]\s+/);
        if (dashSplit.length >= 2) {
          pendingArtist = dashSplit[0].trim();
          pendingTitle = dashSplit.slice(1).join(' - ').trim();
        } else {
          pendingTitle = label;
          pendingArtist = 'Imported Artist';
        }
        continue;
      }
      if (line.startsWith('#')) continue;
      const streamUrl = cleanHttpAudioUrl(line);
      if (pendingTitle) {
        items.push({
          title: pendingTitle,
          artist: pendingArtist || 'Imported Artist',
          durationSeconds: pendingDuration,
          audioUrl: streamUrl,
        });
        pendingTitle = '';
        pendingArtist = '';
        pendingDuration = undefined;
      } else if (streamUrl) {
        const fileLabel = decodeURIComponent(
          line.split('/').pop()?.replace(/\.\w+$/, '') || 'Audio Track'
        );
        items.push({
          title: fileLabel,
          artist: 'Imported Audio',
          audioUrl: streamUrl,
        });
      }
    }

    if (pendingTitle) {
      items.push({
        title: pendingTitle,
        artist: pendingArtist || 'Imported Artist',
        durationSeconds: pendingDuration,
      });
    }

    const cleanItems = deduplicateImportedItems(items);
    if (cleanItems.length > 0) {
      return {
        sourceApp: options?.preferredSourceApp || 'csv-m3u',
        name: playlistTitle,
        description: `Imported M3U playlist (${cleanItems.length} tracks)`,
        tracks: cleanItems,
      };
    }
  }

  // 3. CSV (Spotify Exportify, TuneMyMusic, Soundiiz, Apple Music CSV)
  const firstLine = trimmed.split(/\r?\n/)[0] || '';
  if (
    firstLine.includes(',') &&
    /(track\s*name|song|title|artist|album|uri)/i.test(firstLine)
  ) {
    const rows = parseCsvRows(trimmed);
    if (rows.length >= 2) {
      const headers = rows[0].map((h) => h.toLowerCase().trim());
      const findCol = (patterns: RegExp[]): number =>
        headers.findIndex((h) => patterns.some((p) => p.test(h)));

      const titleIdx = findCol([
        /^track\s*name$/,
        /^song(\s*name)?$/,
        /^title$/,
        /^name$/,
      ]);
      const artistIdx = findCol([
        /^artist\s*name(\(s\)|s)?$/,
        /^artists?$/,
        /^singer$/,
      ]);
      const albumIdx = findCol([/^album(\s*name)?$/]);
      const durIdx = findCol([/duration/]);
      const genreIdx = findCol([/genre/]);
      const dateIdx = findCol([/release\s*date/, /^year$/]);
      const uriIdx = findCol([/uri/, /^url$/]);

      if (titleIdx !== -1) {
        const isSpotifyCsv =
          headers.some((h) => h.includes('spotify')) ||
          rows.slice(1, 4).some((r) => (r[uriIdx] || '').includes('spotify:'));
        const items: ImportedTrackItem[] = rows.slice(1).map((r) => ({
          title: (r[titleIdx] || '').trim(),
          artist:
            (artistIdx >= 0 ? r[artistIdx] : '')
              ?.split(/;|•/)
              .map((s) => s.trim())
              .filter(Boolean)
              .join(', ') || 'Independent Artist',
          album: albumIdx >= 0 ? r[albumIdx] || undefined : undefined,
          durationSeconds: durIdx >= 0 ? parseDurationAny(r[durIdx]) : undefined,
          subgenre: genreIdx >= 0 ? r[genreIdx]?.split(',')[0]?.trim() : undefined,
          releaseYear:
            dateIdx >= 0 && r[dateIdx]
              ? r[dateIdx].slice(0, 4)
              : undefined,
          sourceTrackUri: uriIdx >= 0 ? r[uriIdx] || undefined : undefined,
        }));

        const cleanItems = deduplicateImportedItems(items);
        if (cleanItems.length > 0) {
          return {
            sourceApp:
              options?.preferredSourceApp ||
              (isSpotifyCsv ? 'spotify' : 'csv-m3u'),
            name: fallbackName,
            description: `Imported ${
              isSpotifyCsv ? 'Spotify CSV' : 'CSV playlist'
            } (${cleanItems.length} tracks)`,
            tracks: cleanItems,
          };
        }
      }
    }
  }

  // 4. Plain Text / Shared Copy-Paste Track List (or Tab-Separated)
  const lines = trimmed
    .split(/\r?\n/)
    .map((l) => l.trim())
    .filter((l) => l && !l.startsWith('#'));

  if (lines.length > 0) {
    const items: ImportedTrackItem[] = [];
    for (const rawLine of lines) {
      // Ignore header-only lines
      if (/^(title|song|track)\s*[\t,|-]/i.test(rawLine)) continue;

      const noPrefix = rawLine
        .replace(/^\d+[.)]\s*/, '')
        .replace(/^[-*•]\s*/, '')
        .trim();
      if (!noPrefix) continue;

      if (noPrefix.includes('\t')) {
        const parts = noPrefix.split('\t').map((p) => p.trim());
        items.push({
          title: parts[0],
          artist: parts[1] || 'Independent Artist',
          album: parts[2] || undefined,
        });
        continue;
      }

      const byMatch = noPrefix.match(/^(.+?)\s+by\s+(.+)$/i);
      if (byMatch) {
        items.push({
          title: byMatch[1].trim(),
          artist: byMatch[2].trim(),
        });
        continue;
      }

      const sepMatch = noPrefix.match(/^(.+?)\s+(?:[-–—|•])\s+(.+)$/);
      if (sepMatch) {
        items.push({
          title: sepMatch[1].trim(),
          artist: sepMatch[2].trim(),
        });
        continue;
      }

      if (noPrefix.includes(',')) {
        const [first, second] = noPrefix.split(',').map((s) => s.trim());
        if (first && second) {
          items.push({ title: first, artist: second });
          continue;
        }
      }

      items.push({
        title: noPrefix,
        artist: 'Imported Artist',
      });
    }

    const cleanItems = deduplicateImportedItems(items);
    if (cleanItems.length > 0) {
      return {
        sourceApp: options?.preferredSourceApp || 'text',
        name: fallbackName,
        description: `Imported ${cleanItems.length} songs from pasted list`,
        tracks: cleanItems,
      };
    }
  }

  return null;
}

const HINDI_ARTIST_HINTS =
  /\b(arijit singh|pritam|shreya ghoshal|anuv jain|aditya rikhari|jubin nautiyal|vishal|shekhar|atif aslam|darshan raval|sachet|parampara|sonu nigam|sunidhi chauhan|kk|mohit chauhan|ar rahman|a\.?r\.? rahman|badshah|armaan malik|neha kakkar|tulsi kumar|amit trivedi|bharat chauhan|zaeden|when chai met toast|prateek kuhad|lucky ali)\b/i;

const PUNJABI_ARTIST_HINTS =
  /\b(talwiinder|karan aujla|diljit dosanjh|shubh|ap dhillon|arjan dhillon|sidhu moose wala|ammy virk|guru randhawa|b praak|harrdy sandhu|parmish verma|satinder sartaaj|babbu maan|garry sandhu|nimrat khaira|jass manak|navaan sandhu|cheema y|gurinder gill|hanumankind|raf saperra|prem dhillon)\b/i;

const PAHADI_ARTIST_HINTS =
  /\b(narendra singh negi|pritam bhartwan|pawandeep rajan|pandavaas|inder arya|meena rana|pappu karki|mohan upreti|gajendra rana|bk samant|b\.?k\.? samant|kishan mahipal|mangalesh dangwal|hema negi|nandlal bharti|rohitaash|rohit chauhan|kamlesh upadhyay|garhwali|kumaoni|jaunsari|pahadi)\b/i;

const HARYANVI_ARTIST_HINTS =
  /\b(dhanda nyoliwala|masoom sharma|mitta ror|vikram sarkar|ajay hooda|kd desirock|gulzaar chhaniwala|pranjal dahiya|renuka panwar|khasa aala chahar|banjaare|haryanvi)\b/i;

const KOREAN_ARTIST_HINTS =
  /\b(bts|blackpink|newjeans|stray kids|seventeen|aespa|iu|jungkook|jimin|twice|ive|txt|enhypen|le sserafim)\b/i;

function inferLanguageMeta(
  item: ImportedTrackItem,
  selectedLanguages: LanguageId[]
): { langId: string; langLabel: string; region: TrackRegion } {
  const hay = `${item.language || ''} ${item.title} ${item.artist} ${item.album || ''} ${item.subgenre || ''}`;

  if (/\bpahadi|garhwali|kumaoni|jaunsari|uttarakhand/i.test(hay) || PAHADI_ARTIST_HINTS.test(hay)) {
    const region: TrackRegion = /kumaon/i.test(hay)
      ? 'Kumaoni'
      : /jaunsar/i.test(hay)
        ? 'Jaunsari'
        : 'Garhwali';
    return { langId: 'uttarakhandi', langLabel: 'Uttarakhandi', region };
  }
  if (/\bpunjabi/i.test(hay) || PUNJABI_ARTIST_HINTS.test(hay)) {
    return { langId: 'punjabi', langLabel: 'Punjabi', region: 'punjabi' };
  }
  if (/\bharyanvi/i.test(hay) || HARYANVI_ARTIST_HINTS.test(hay)) {
    return { langId: 'haryanvi', langLabel: 'Haryanvi', region: 'haryanvi' };
  }
  if (/\bhindi|bollywood|indian indie/i.test(hay) || HINDI_ARTIST_HINTS.test(hay)) {
    return { langId: 'hindi', langLabel: 'Hindi', region: 'hindi' };
  }
  if (/\bkorean|k-?pop/i.test(hay) || KOREAN_ARTIST_HINTS.test(hay)) {
    return { langId: 'korean', langLabel: 'Korean', region: 'korean' };
  }
  if (/\btamil|kollywood/i.test(hay)) {
    return { langId: 'tamil', langLabel: 'Tamil', region: 'tamil' };
  }
  if (/\btelugu|tollywood/i.test(hay)) {
    return { langId: 'telugu', langLabel: 'Telugu', region: 'telugu' };
  }
  if (/[\u0900-\u097f]/.test(hay)) {
    const fallback = selectedLanguages.includes('uttarakhandi')
      ? { langId: 'uttarakhandi', langLabel: 'Uttarakhandi', region: 'Garhwali' as TrackRegion }
      : { langId: 'hindi', langLabel: 'Hindi', region: 'hindi' as TrackRegion };
    return fallback;
  }

  if (item.language && item.language.trim()) {
    const clean = item.language.trim();
    return { langId: clean.toLowerCase(), langLabel: clean, region: clean.toLowerCase() };
  }

  return { langId: 'english', langLabel: 'English', region: 'english' };
}

/**
 * Matches imported tracks against the existing Kafal FM catalog by ID or normalized
 * title+artist, and builds full custom `Track` records for songs not yet in catalog.
 */
export function resolveImportedTracksAgainstCatalog(params: {
  items: ImportedTrackItem[];
  catalogTracks: Track[];
  selectedLanguages: LanguageId[];
  sourceApp: ImportSourceApp;
  playlistName: string;
}): {
  resolvedTrackIds: string[];
  resolvedTracks: Track[];
  newCustomTracks: Track[];
  catalogMatchCount: number;
  synthesizedCount: number;
} {
  const byId = new Map<string, Track>();
  const bySignature = new Map<string, Track>();
  const byTitleOnly = new Map<string, Track[]>();

  for (const t of params.catalogTracks) {
    byId.set(t.id, t);
    const titleNorm = normalizeMatchToken(t.title);
    const artistNorm = normalizeMatchToken(t.artist);
    if (titleNorm) {
      if (artistNorm) {
        bySignature.set(`${titleNorm}::${artistNorm}`, t);
      }
      const list = byTitleOnly.get(titleNorm) || [];
      list.push(t);
      byTitleOnly.set(titleNorm, list);
    }
  }

  const resolvedTrackIds: string[] = [];
  const resolvedTracks: Track[] = [];
  const newCustomTracks: Track[] = [];
  const seenIds = new Set<string>();
  let catalogMatchCount = 0;
  let synthesizedCount = 0;
  const now = Date.now();
  const sourceLabel = formatSourceAppLabel(params.sourceApp);

  params.items.forEach((item, idx) => {
    let matched: Track | undefined;

    if (item.catalogTrackId && byId.has(item.catalogTrackId)) {
      matched = byId.get(item.catalogTrackId);
    }

    const titleNorm = normalizeMatchToken(item.title);
    const artistNorm = normalizeMatchToken(item.artist);

    if (!matched && titleNorm && artistNorm) {
      matched = bySignature.get(`${titleNorm}::${artistNorm}`);
    }

    if (!matched && titleNorm) {
      const candidates = byTitleOnly.get(titleNorm) || [];
      matched = candidates.find((cand) => {
        const candArtist = normalizeMatchToken(cand.artist);
        if (!artistNorm || artistNorm === 'imported artist' || artistNorm === 'independent artist') {
          return true;
        }
        return candArtist.includes(artistNorm) || artistNorm.includes(candArtist);
      });
    }

    if (matched) {
      catalogMatchCount += 1;
      if (!seenIds.has(matched.id)) {
        seenIds.add(matched.id);
        resolvedTrackIds.push(matched.id);
        resolvedTracks.push(matched);
      }
      return;
    }

    // Synthesize a first-class persisted custom Track playable via JioSaavn/Audius HTML5 audio
    const langMeta = inferLanguageMeta(item, params.selectedLanguages);
    const cleanTitleSlug = slugifyFilePart(item.title).slice(0, 26);
    const cleanArtistSlug = slugifyFilePart(item.artist).slice(0, 20);
    const trackId = `imp-${cleanTitleSlug}-${cleanArtistSlug}-${now.toString(36).slice(-4)}-${idx}`;
    const safeAudio = cleanHttpAudioUrl(item.audioUrl);
    const safePreview = cleanHttpAudioUrl(item.previewUrl);

    const synthesized: Track = enrichTrackWithMusicDna({
      id: trackId,
      title: item.title,
      devanagariTitle: item.title,
      artist: item.artist || 'Independent Artist',
      artistId: `artist-${cleanArtistSlug || 'imported'}`,
      albumId: `alb-imp-${slugifyFilePart(item.album || params.playlistName)}`,
      albumTitle: item.album || params.playlistName,
      album: item.album || params.playlistName,
      albumType: item.album ? 'Album' : 'Single',
      trackNumber: idx + 1,
      releaseYear: item.releaseYear || String(new Date().getFullYear()),
      addedAt: now - idx,
      valley: langMeta.langLabel,
      era: 'Modern Indie',
      region: langMeta.region,
      language: langMeta.langId,
      languageId: langMeta.langId,
      languageGroup: langMeta.langId === 'uttarakhandi' ? 'pahadi' : 'other',
      languageLabel: langMeta.langLabel,
      folkForm: item.subgenre || `${langMeta.langLabel} Import`,
      instruments: ['Vocals', 'Studio Mix'],
      youtubeId: '',
      audioUrl: safeAudio,
      previewUrl: safePreview,
      audioSource: safeAudio ? 'stream' : undefined,
      sourceName: sourceLabel,
      sourceUrl: item.sourceTrackUri,
      thumbnailUrl: sanitizeImageUrl(item.thumbnailUrl),
      durationSeconds:
        item.durationSeconds && item.durationSeconds > 10
          ? item.durationSeconds
          : 210,
      subgenre: item.subgenre,
      moods: item.moods || ['Trending', 'Chill & Soul'],
      discoveryMoods: item.moods,
      culturalNote: `Imported from ${sourceLabel} into "${params.playlistName}".`,
      lyrics: { devanagari: [], romanized: [], meaning: [] },
      credits: {
        leadSingers: item.artist || 'Independent Artist',
        coSingers: '',
        lyricist: item.artist || 'Independent Artist',
        composer: item.artist || 'Independent Artist',
        arranger: sourceLabel,
        studio: item.album || params.playlistName,
        label: sourceLabel,
        director: '',
        cast: item.artist || 'Independent Artist',
      },
      behindTheScenes: {
        originAndInspiration: `Imported by listener from ${sourceLabel} (${params.playlistName}).`,
        makingAndAnecdotes: 'Audio streams automatically via Kafal FM HTML5 audio engine.',
      },
      glossary: [],
      musicology: {
        folkFormDescription: item.subgenre || `${langMeta.langLabel} Contemporary`,
        bpm: 108,
        taal: '4/4 Contemporary',
        raagInfluence: item.subgenre || 'Contemporary',
        instrumentRoles: [],
      },
      mediaAppearances: [],
      isCustom: true,
      isInternetDiscovered: false,
    });

    synthesizedCount += 1;
    if (!seenIds.has(synthesized.id)) {
      seenIds.add(synthesized.id);
      resolvedTrackIds.push(synthesized.id);
      resolvedTracks.push(synthesized);
      newCustomTracks.push(synthesized);
    }
  });

  // Also ensure matched tracks keep accurate language detection metadata
  for (const t of resolvedTracks) {
    if (!t.languageId) {
      t.languageId = getTrackLanguageId(t);
    }
  }

  return {
    resolvedTrackIds,
    resolvedTracks,
    newCustomTracks,
    catalogMatchCount,
    synthesizedCount,
  };
}
