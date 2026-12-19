import {
  DiscoveryMood,
  LanguageId,
  Track,
  TrackEnergy,
} from '../data/tracks';
import {
  filterTracksBySelectedLanguagesStrict,
  getTrackLanguageId,
  getTrackLanguageLabel,
} from '../data/multiLanguageCatalog';
import { CatalogAlbum } from './albumGroupingEngine';
import {
  deriveDiscoveryMoods,
  resolveSimilarArtistsForTrack,
  deriveTrackEnergy,
  deriveTrackIsTrending,
  deriveTrackSubgenre,
  enrichTrackWithMusicDna,
} from './musicDnaEnricher';
import { TasteProfile, spaceOutArtistsWithAntiRepeat } from './tasteScoringEngine';
import { parseTrackEntities } from './trackMetadataParser';
import { sanitizeImageUrl } from './artworkFallback';
import { deduplicateTrackList } from './exploreDeduplication';

export const TASTE_DNA_STORAGE_KEY = 'kafal_taste_dna_v1';
export const ITUNES_PEER_RELEASES_CACHE_KEY = 'kafal_itunes_peer_releases_v1';
const PEER_RELEASES_CACHE_TTL_MS = 24 * 60 * 60 * 1000;

export interface PlaylistReference {
  id: string;
  name: string;
  description?: string;
  trackIds: string[];
}

export interface TasteSeedArtist {
  name: string;
  normalized: string;
  weight: number;
  languageId: string;
  sourceLabel: string; // e.g., 'Late Night R&B playlist' or 'Saved album Misfit'
}

export interface TasteSubgenreEntry {
  name: string;
  weight: number;
  sourceLabel: string;
}

export interface TasteMoodEntry {
  mood: DiscoveryMood;
  weight: number;
}

export interface PeerArtistEdge {
  peerArtist: string;
  normalizedPeer: string;
  seedArtist: string;
  languageId: string;
  languageLabel: string;
  weight: number;
  sourceLabel: string;
}

export interface TasteDnaProfile {
  topSeedArtists: TasteSeedArtist[];
  dominantSubgenres: TasteSubgenreEntry[];
  topMoods: TasteMoodEntry[];
  preferredEnergy: TrackEnergy;
  energyLabel: string;
  peerArtistGraph: PeerArtistEdge[];
  analyzedPlaylistsCount: number;
  analyzedAlbumsCount: number;
  analyzedLikesCount: number;
  analyzedHistoryCount: number;
  hasPersonalVaultSignals: boolean;
  updatedAt: number;
}

export interface ExplainedTrackRecommendation {
  track: Track;
  reason: string;
  score: number;
  sourceKind: 'playlist' | 'album' | 'liked' | 'peer-artist' | 'taste';
  peerArtist?: string;
  seedArtist?: string;
  isLiveItunesRelease?: boolean;
}

interface ItunesPeerReleaseCacheEntry {
  fetchedAt: number;
  artistName: string;
  songs: Array<{
    trackId: number;
    trackName: string;
    artistName: string;
    collectionName: string;
    artworkUrl600?: string;
    previewUrl?: string;
    durationSeconds: number;
    releaseYear: number;
    releaseDate?: string;
    primaryGenreName?: string;
  }>;
}

function normalizeKey(raw?: string | null): string {
  return (raw || '')
    .toLowerCase()
    .replace(/\([^)]*\)/g, ' ')
    .replace(/\[[^\]]*\]/g, ' ')
    .replace(/[^a-z0-9]+/g, ' ')
    .trim();
}

function slugify(raw: string): string {
  return (raw || '')
    .toLowerCase()
    .replace(/[^a-z0-9]+/g, '-')
    .replace(/^-+|-+$/g, '')
    .slice(0, 56);
}

function getPrimaryArtist(track: Track): string {
  const parsed = parseTrackEntities(track);
  return (parsed.primaryArtist || track.artist || 'Independent Artist').trim();
}

function energyToLabel(energy: TrackEnergy): string {
  if (energy === 'high') return 'High-Energy Drive';
  if (energy === 'low') return 'Chill & Atmospheric';
  return 'Balanced Groove';
}

function langIdMatchesSelected(
  langId: string,
  selectedLanguages: LanguageId[]
): boolean {
  if (!selectedLanguages || selectedLanguages.length === 0) return true;
  const active = new Set(selectedLanguages.map((l) => l.trim().toLowerCase()));
  const norm = (langId || '').trim().toLowerCase();
  if (!norm) return true;
  if (active.has(norm)) return true;
  if (
    norm === 'uttarakhandi' &&
    (active.has('garhwali') ||
      active.has('kumaoni') ||
      active.has('jaunsari') ||
      active.has('pahadi'))
  ) {
    return true;
  }
  return false;
}

/**
 * Automatically inspects every user playlist, custom/saved album, liked song,
 * and play history to compute a live client-side Taste DNA Profile.
 */
export interface SpotifyTasteSignalInput {
  topArtists?: Array<{
    id?: string;
    name: string;
    genres?: string[];
  }>;
  topTracks?: Array<{
    id?: string;
    title: string;
    artist: string;
    album?: string;
  }>;
}

export interface ImportedPlaylistSummaryInput {
  id: string;
  title: string;
  tracks: Array<{
    id?: string;
    title: string;
    artist: string;
  }>;
}

export function computeTasteDnaProfile(params: {
  allTracks: Track[];
  scopedTracks: Track[];
  customPlaylists: PlaylistReference[];
  importedPlaylists?: ImportedPlaylistSummaryInput[];
  savedAlbums: CatalogAlbum[];
  likedTracks: Track[];
  recentlyPlayedTracks: Track[];
  selectedLanguages: LanguageId[];
  selectedArtistNames?: string[];
  tasteProfile?: TasteProfile;
  spotifySync?: SpotifyTasteSignalInput;
}): TasteDnaProfile {
  const trackMap = new Map<string, Track>();
  for (const t of params.allTracks) {
    trackMap.set(t.id, enrichTrackWithMusicDna(t));
  }
  for (const alb of params.savedAlbums) {
    for (const t of alb.tracks) {
      if (!trackMap.has(t.id)) {
        trackMap.set(t.id, enrichTrackWithMusicDna(t));
      }
    }
  }

  const artistAcc = new Map<
    string,
    {
      name: string;
      weight: number;
      languageId: string;
      languageLabel: string;
      topSourceLabel: string;
      topSourceWeight: number;
    }
  >();
  const subgenreAcc = new Map<
    string,
    {
      name: string;
      weight: number;
      topSourceLabel: string;
      topSourceWeight: number;
    }
  >();
  const moodAcc = new Map<DiscoveryMood, number>();
  const energyAcc: Record<TrackEnergy, number> = { low: 0, medium: 0, high: 0 };
  const peerAcc = new Map<
    string,
    {
      peerArtist: string;
      seedArtist: string;
      languageId: string;
      languageLabel: string;
      weight: number;
      sourceLabel: string;
    }
  >();

  const recordTrackSignal = (
    rawTrack: Track,
    weight: number,
    sourceLabel: string
  ) => {
    const track = enrichTrackWithMusicDna(rawTrack);
    const artistName = getPrimaryArtist(track);
    const artistKey = normalizeKey(artistName);
    const langId = getTrackLanguageId(track) || 'punjabi';
    const langLabel = getTrackLanguageLabel(track) || String(track.language || 'Music');
    const subgenre = deriveTrackSubgenre(track);
    const subKey = normalizeKey(subgenre);
    const energy = track.energy || deriveTrackEnergy(track);
    const moods =
      track.discoveryMoods && track.discoveryMoods.length > 0
        ? track.discoveryMoods
        : deriveDiscoveryMoods(track, energy, deriveTrackIsTrending(track));
    const peers =
      track.similarArtists && track.similarArtists.length > 0
        ? track.similarArtists
        : resolveSimilarArtistsForTrack(track);

    if (artistKey) {
      const existing = artistAcc.get(artistKey);
      if (existing) {
        existing.weight += weight;
        if (weight >= existing.topSourceWeight) {
          existing.topSourceWeight = weight;
          existing.topSourceLabel = sourceLabel;
        }
      } else {
        artistAcc.set(artistKey, {
          name: artistName,
          weight,
          languageId: langId,
          languageLabel: langLabel,
          topSourceLabel: sourceLabel,
          topSourceWeight: weight,
        });
      }
    }

    if (subKey && subgenre) {
      const existing = subgenreAcc.get(subKey);
      if (existing) {
        existing.weight += weight;
        if (weight >= existing.topSourceWeight) {
          existing.topSourceWeight = weight;
          existing.topSourceLabel = sourceLabel;
        }
      } else {
        subgenreAcc.set(subKey, {
          name: subgenre,
          weight,
          topSourceLabel: sourceLabel,
          topSourceWeight: weight,
        });
      }
    }

    for (const m of moods) {
      moodAcc.set(m, (moodAcc.get(m) || 0) + weight);
    }

    energyAcc[energy] = (energyAcc[energy] || 0) + weight;

    // Build peer artist graph strictly within selectedLanguages
    if (langIdMatchesSelected(langId, params.selectedLanguages)) {
      for (const peerName of peers) {
        const peerKey = normalizeKey(peerName);
        if (!peerKey || peerKey === artistKey) continue;
        const existingPeer = peerAcc.get(peerKey);
        if (existingPeer) {
          existingPeer.weight += weight * 0.85;
        } else {
          peerAcc.set(peerKey, {
            peerArtist: peerName.trim(),
            seedArtist: artistName,
            languageId: langId,
            languageLabel: langLabel,
            weight: weight * 0.85,
            sourceLabel,
          });
        }
      }
    }
  };

  let analyzedPlaylistsCount = 0;
  const countedPlaylistIds = new Set<string>();
  for (const pl of params.customPlaylists) {
    const resolved = pl.trackIds
      .map((id) => trackMap.get(id))
      .filter((t): t is Track => Boolean(t));
    if (resolved.length > 0) {
      analyzedPlaylistsCount += 1;
      countedPlaylistIds.add(pl.id);
      for (const t of resolved) {
        recordTrackSignal(t, 4.2, `your "${pl.name}" playlist`);
      }
    }
  }

  for (const imp of params.importedPlaylists || []) {
    if (!imp || !imp.id || !Array.isArray(imp.tracks) || imp.tracks.length === 0) {
      continue;
    }
    if (countedPlaylistIds.has(imp.id)) continue;
    analyzedPlaylistsCount += 1;
    countedPlaylistIds.add(imp.id);
    const defaultLang = String(params.selectedLanguages[0] || 'punjabi');
    for (const item of imp.tracks.slice(0, 12)) {
      const tKey = normalizeKey(item.title);
      const aKey = normalizeKey(item.artist);
      const matched =
        (item.id ? trackMap.get(item.id) : undefined) ||
        params.allTracks.find(
          (t) =>
            normalizeKey(t.title) === tKey &&
            (!aKey || normalizeKey(getPrimaryArtist(t)).includes(aKey))
        );
      if (matched) {
        recordTrackSignal(matched, 3.6, `your "${imp.title}" playlist`);
      } else if (aKey) {
        const existing = artistAcc.get(aKey);
        if (existing) {
          existing.weight += 2.6;
        } else {
          artistAcc.set(aKey, {
            name: item.artist,
            weight: 2.6,
            languageId: defaultLang,
            languageLabel: defaultLang,
            topSourceLabel: `your "${imp.title}" playlist`,
            topSourceWeight: 2.6,
          });
        }
      }
    }
  }

  let analyzedAlbumsCount = 0;
  for (const alb of params.savedAlbums) {
    if (alb.tracks.length === 0) continue;
    analyzedAlbumsCount += 1;
    // Cap per-album track loop at 8 representative tracks so one 15-track album doesn't drown playlists
    const sample = alb.tracks.slice(0, 8);
    const weightPerTrack = alb.isCustomAlbum ? 3.8 : 2.6;
    const label = alb.isCustomAlbum
      ? `your custom album "${alb.title}"`
      : `you saved "${alb.title}"`;
    for (const t of sample) {
      recordTrackSignal(t, weightPerTrack, label);
    }
  }

  const analyzedLikesCount = params.likedTracks.length;
  for (const t of params.likedTracks) {
    recordTrackSignal(t, 3.2, 'your Liked Songs');
  }

  const analyzedHistoryCount = params.recentlyPlayedTracks.length;
  params.recentlyPlayedTracks.slice(0, 20).forEach((t, idx) => {
    const recencyWeight = Math.max(0.7, 2.0 - idx * 0.08);
    recordTrackSignal(t, recencyWeight, 'your recent listening');
  });

  // Fold in implicit tasteProfile artist/mood scores when present
  if (params.tasteProfile) {
    for (const [mKey, score] of Object.entries(params.tasteProfile.moodScores)) {
      if (score <= 0) continue;
      const matchedMood = ([
        'Trending',
        'Night Drive',
        'Chill & Soul',
        'Workout & Hype',
        'Romantic',
        'Focus',
      ] as DiscoveryMood[]).find((m) => m.toLowerCase() === mKey.toLowerCase());
      if (matchedMood) {
        moodAcc.set(matchedMood, (moodAcc.get(matchedMood) || 0) + score * 0.65);
      }
    }
  }

  // Fold in Spotify top artists & top tracks (if synced via OAuth or public links)
  let spotifySignalCount = 0;
  if (params.spotifySync) {
    const defaultLang = String(params.selectedLanguages[0] || 'punjabi');
    for (const spArtist of (params.spotifySync.topArtists || []).slice(0, 10)) {
      const aName = (spArtist.name || '').trim();
      const aKey = normalizeKey(aName);
      if (!aKey) continue;
      spotifySignalCount += 1;
      // Check if artist exists in catalog to resolve authentic language & peer graph
      const matchingCatalogTrack = params.allTracks.find(
        (t) => normalizeKey(getPrimaryArtist(t)) === aKey
      );
      if (matchingCatalogTrack) {
        recordTrackSignal(matchingCatalogTrack, 3.6, 'your Spotify Top Artists');
      } else {
        const existing = artistAcc.get(aKey);
        if (existing) {
          existing.weight += 3.2;
        } else {
          artistAcc.set(aKey, {
            name: aName,
            weight: 3.2,
            languageId: defaultLang,
            languageLabel: defaultLang,
            topSourceLabel: 'your Spotify Top Artists',
            topSourceWeight: 3.2,
          });
        }
      }

      for (const rawGenre of (spArtist.genres || []).slice(0, 3)) {
        const gKey = normalizeKey(rawGenre);
        if (!gKey) continue;
        const formattedGenre = rawGenre
          .split(/\s+/)
          .map((w) => (w ? w[0].toUpperCase() + w.slice(1) : ''))
          .join(' ');
        const existingSub = subgenreAcc.get(gKey);
        if (existingSub) {
          existingSub.weight += 2.2;
        } else {
          subgenreAcc.set(gKey, {
            name: formattedGenre,
            weight: 2.2,
            topSourceLabel: 'your Spotify Top Artists',
            topSourceWeight: 2.2,
          });
        }
      }
    }

    for (const spTrack of (params.spotifySync.topTracks || []).slice(0, 10)) {
      const tKey = normalizeKey(spTrack.title);
      const aKey = normalizeKey(spTrack.artist);
      if (!tKey) continue;
      spotifySignalCount += 1;
      const matchedCatalog = params.allTracks.find(
        (t) =>
          normalizeKey(t.title) === tKey &&
          (!aKey || normalizeKey(getPrimaryArtist(t)).includes(aKey))
      );
      if (matchedCatalog) {
        recordTrackSignal(matchedCatalog, 2.8, 'your Spotify Top Tracks');
      } else {
        const artistExisting = aKey ? artistAcc.get(aKey) : undefined;
        if (artistExisting) {
          artistExisting.weight += 2.4;
        } else if (aKey) {
          artistAcc.set(aKey, {
            name: spTrack.artist,
            weight: 2.4,
            languageId: defaultLang,
            languageLabel: defaultLang,
            topSourceLabel: 'your Spotify Top Tracks',
            topSourceWeight: 2.4,
          });
        }
      }
    }
  }

  const hasPersonalVaultSignals =
    analyzedPlaylistsCount > 0 ||
    analyzedAlbumsCount > 0 ||
    analyzedLikesCount > 0 ||
    analyzedHistoryCount > 0 ||
    spotifySignalCount > 0;

  // Cold-start enrichment from onboarding selected artists & scoped catalog
  if (!hasPersonalVaultSignals || artistAcc.size < 2) {
    const selectedSet = new Set(
      (params.selectedArtistNames || []).map((n) => normalizeKey(n))
    );
    const seedCandidates =
      selectedSet.size > 0
        ? params.scopedTracks.filter((t) =>
            selectedSet.has(normalizeKey(getPrimaryArtist(t)))
          )
        : params.scopedTracks.slice(0, 12);

    for (const t of seedCandidates.slice(0, 10)) {
      recordTrackSignal(
        t,
        selectedSet.size > 0 ? 2.2 : 1.1,
        selectedSet.size > 0 ? 'your selected artists' : 'your language preferences'
      );
    }
  }

  const topSeedArtists: TasteSeedArtist[] = Array.from(artistAcc.entries())
    .filter(([, info]) => langIdMatchesSelected(info.languageId, params.selectedLanguages))
    .sort((a, b) => b[1].weight - a[1].weight)
    .slice(0, 8)
    .map(([normalized, info]) => ({
      name: info.name,
      normalized,
      weight: Math.round(info.weight * 10) / 10,
      languageId: info.languageId,
      sourceLabel: info.topSourceLabel,
    }));

  const seedArtistKeySet = new Set(topSeedArtists.map((a) => a.normalized));

  const dominantSubgenres: TasteSubgenreEntry[] = Array.from(subgenreAcc.values())
    .sort((a, b) => b.weight - a.weight)
    .slice(0, 4)
    .map((s) => ({
      name: s.name,
      weight: Math.round(s.weight * 10) / 10,
      sourceLabel: s.topSourceLabel,
    }));

  const topMoods: TasteMoodEntry[] = Array.from(moodAcc.entries())
    .sort((a, b) => b[1] - a[1])
    .slice(0, 3)
    .map(([mood, weight]) => ({
      mood,
      weight: Math.round(weight * 10) / 10,
    }));

  let preferredEnergy: TrackEnergy = 'medium';
  if (energyAcc.high > energyAcc.medium && energyAcc.high >= energyAcc.low) {
    preferredEnergy = 'high';
  } else if (energyAcc.low > energyAcc.medium && energyAcc.low > energyAcc.high) {
    preferredEnergy = 'low';
  }

  // Prioritize peer artists that aren't already the #1 seed artist (for fresh discovery!)
  const peerArtistGraph: PeerArtistEdge[] = Array.from(peerAcc.entries())
    .map(([normalizedPeer, info]) => ({
      peerArtist: info.peerArtist,
      normalizedPeer,
      seedArtist: info.seedArtist,
      languageId: info.languageId,
      languageLabel: info.languageLabel,
      weight: Math.round(
        (seedArtistKeySet.has(normalizedPeer) ? info.weight * 0.55 : info.weight) * 10
      ) / 10,
      sourceLabel: info.sourceLabel,
    }))
    .sort((a, b) => b.weight - a.weight)
    .slice(0, 12);

  const dna: TasteDnaProfile = {
    topSeedArtists,
    dominantSubgenres,
    topMoods,
    preferredEnergy,
    energyLabel: energyToLabel(preferredEnergy),
    peerArtistGraph,
    analyzedPlaylistsCount,
    analyzedAlbumsCount,
    analyzedLikesCount,
    analyzedHistoryCount,
    hasPersonalVaultSignals,
    updatedAt: Date.now(),
  };

  // Persist snapshot to localStorage (100% client-side)
  if (typeof window !== 'undefined') {
    try {
      window.localStorage.setItem(TASTE_DNA_STORAGE_KEY, JSON.stringify(dna));
    } catch {
      // ignore storage quota errors
    }
  }

  return dna;
}

/**
 * Generates the two "AI Picked From Your Playlists" Explore sections strictly
 * within `selectedLanguages`:
 *   1. `similarToVault`: Songs matching user playlists/saved albums/liked DNA with exact reason tags.
 *   2. `peerArtistReleases`: Fresh & trending tracks from connected peer artists in the catalog.
 */
export function buildExplorePlaylistRecommendations(params: {
  dna: TasteDnaProfile;
  scopedTracks: Track[];
  allScopedAlbums: CatalogAlbum[];
  customPlaylists: PlaylistReference[];
  savedAlbums: CatalogAlbum[];
  likedTrackIds: string[];
  selectedLanguages: LanguageId[];
  tasteProfile?: TasteProfile;
}): {
  similarToVault: ExplainedTrackRecommendation[];
  peerArtistCatalogReleases: ExplainedTrackRecommendation[];
} {
  // Combine base scoped tracks + full canonical album deep-cuts (strictly filtered to selectedLanguages)
  const combinedPoolRaw: Track[] = [...params.scopedTracks];
  for (const alb of params.allScopedAlbums) {
    if (!alb.isConceptAlbum && !alb.isCustomAlbum) {
      combinedPoolRaw.push(...alb.tracks.slice(0, 6));
    }
  }

  const strictPool = deduplicateTrackList(
    filterTracksBySelectedLanguagesStrict(combinedPoolRaw, params.selectedLanguages)
  ).map((t) => enrichTrackWithMusicDna(t));

  // Build exclusion set of songs already inside the user's playlists or liked songs so Explore suggests fresh picks
  const alreadyInVaultIds = new Set<string>(params.likedTrackIds);
  for (const pl of params.customPlaylists) {
    for (const id of pl.trackIds) alreadyInVaultIds.add(id);
  }
  const savedAlbumIds = new Set(params.savedAlbums.map((a) => a.id));

  // Build fast lookup maps for attribution reasons
  const seedArtistMap = new Map<string, TasteSeedArtist>();
  for (const s of params.dna.topSeedArtists) {
    seedArtistMap.set(s.normalized, s);
  }
  const peerEdgeMap = new Map<string, PeerArtistEdge>();
  for (const p of params.dna.peerArtistGraph) {
    peerEdgeMap.set(p.normalizedPeer, p);
  }
  const subgenreMap = new Map<string, TasteSubgenreEntry>();
  for (const sg of params.dna.dominantSubgenres) {
    subgenreMap.set(normalizeKey(sg.name), sg);
  }
  const topMoodSet = new Set(params.dna.topMoods.map((m) => m.mood));
  const recentSet = new Set(params.tasteProfile?.recentPlayedIds.slice(0, 12) || []);

  // Build specific playlist name lookup by subgenre / artist for crisp reasons like "Matches your Late Night R&B playlist"
  const playlistByArtist = new Map<string, string>();
  const playlistBySubgenre = new Map<string, string>();
  const trackById = new Map<string, Track>();
  for (const t of strictPool) trackById.set(t.id, t);

  for (const pl of params.customPlaylists) {
    for (const id of pl.trackIds) {
      const t = trackById.get(id);
      if (!t) continue;
      const aKey = normalizeKey(getPrimaryArtist(t));
      const sgKey = normalizeKey(deriveTrackSubgenre(t));
      if (aKey && !playlistByArtist.has(aKey)) playlistByArtist.set(aKey, pl.name);
      if (sgKey && !playlistBySubgenre.has(sgKey)) playlistBySubgenre.set(sgKey, pl.name);
    }
  }

  const savedAlbumByArtist = new Map<string, string>();
  for (const alb of params.savedAlbums) {
    const aKey = normalizeKey(alb.artist);
    if (aKey && !savedAlbumByArtist.has(aKey)) {
      savedAlbumByArtist.set(aKey, alb.title);
    }
  }

  // 1. Score candidates for "Similar Songs to Your Vault"
  const vaultScored: ExplainedTrackRecommendation[] = [];
  for (const track of strictPool) {
    const isAlreadyInVault = alreadyInVaultIds.has(track.id);
    const artistName = getPrimaryArtist(track);
    const artistKey = normalizeKey(artistName);
    const subgenre = deriveTrackSubgenre(track);
    const subKey = normalizeKey(subgenre);
    const energy = track.energy || deriveTrackEnergy(track);
    const moods =
      track.discoveryMoods && track.discoveryMoods.length > 0
        ? track.discoveryMoods
        : deriveDiscoveryMoods(track, energy, deriveTrackIsTrending(track));

    let score = 0;
    let reason = `Matches your ${params.dna.dominantSubgenres[0]?.name || 'Vault'} taste`;
    let sourceKind: ExplainedTrackRecommendation['sourceKind'] = 'taste';

    // Prefer fresh songs not already inside the user's playlists/likes
    if (isAlreadyInVault) {
      score -= 14;
    }
    if (recentSet.has(track.id)) {
      score -= 10;
    }
    if (track.albumId && savedAlbumIds.has(track.albumId) && !isAlreadyInVault) {
      score += 5;
    }

    const seedHit = seedArtistMap.get(artistKey);
    const peerHit = peerEdgeMap.get(artistKey);
    const subHit = subgenreMap.get(subKey);

    if (peerHit) {
      score += 18 + Math.min(peerHit.weight, 10);
      const plName = playlistByArtist.get(normalizeKey(peerHit.seedArtist));
      const albName = savedAlbumByArtist.get(normalizeKey(peerHit.seedArtist));
      if (albName) {
        reason = `Because you saved ${albName}`;
        sourceKind = 'album';
      } else if (plName) {
        reason = `Matches your ${plName} playlist`;
        sourceKind = 'playlist';
      } else {
        reason = `Similar vibe to ${peerHit.seedArtist}`;
        sourceKind = 'peer-artist';
      }
    } else if (seedHit) {
      score += 15 + Math.min(seedHit.weight, 9);
      const plName = playlistByArtist.get(artistKey);
      const albName = savedAlbumByArtist.get(artistKey);
      if (albName) {
        reason = `Because you saved ${albName}`;
        sourceKind = 'album';
      } else if (plName) {
        reason = `Matches your ${plName} playlist`;
        sourceKind = 'playlist';
      } else {
        reason = `More from ${seedHit.name}`;
        sourceKind = 'liked';
      }
    }

    if (subHit) {
      score += 11;
      if (sourceKind === 'taste') {
        const plName = playlistBySubgenre.get(subKey);
        if (plName) {
          reason = `Matches your ${plName} playlist`;
          sourceKind = 'playlist';
        } else {
          reason = `Matches ${subHit.name} in your Vault`;
        }
      }
    }

    const matchedMood = moods.find((m) => topMoodSet.has(m));
    if (matchedMood) {
      score += 6;
      if (sourceKind === 'taste' && !subHit) {
        reason = `Fits your ${matchedMood} mood`;
      }
    }

    if (energy === params.dna.preferredEnergy) {
      score += 3.5;
    }

    const yr = Number(track.releaseYear) || 0;
    if (yr >= 2025) score += 2.5;
    if (track.isTrending) score += 2;

    if (score > 4) {
      vaultScored.push({
        track,
        reason,
        score,
        sourceKind,
      });
    }
  }

  vaultScored.sort((a, b) => b.score - a.score);
  const spacedVaultTracks = spaceOutArtistsWithAntiRepeat(
    vaultScored.slice(0, 32).map((item) => item.track)
  );
  const vaultScoreById = new Map(vaultScored.map((v) => [v.track.id, v]));
  const similarToVault = spacedVaultTracks
    .map((t) => vaultScoreById.get(t.id)!)
    .filter(Boolean)
    .slice(0, 10);

  // 2. Build "New & Trending From Similar Artists" from catalog peer graph
  const similarUsedIds = new Set(similarToVault.map((s) => s.track.id));
  const peerCandidates: ExplainedTrackRecommendation[] = [];

  for (const track of strictPool) {
    if (similarUsedIds.has(track.id)) continue;
    const artistName = getPrimaryArtist(track);
    const artistKey = normalizeKey(artistName);
    const peerEdge = peerEdgeMap.get(artistKey);
    if (!peerEdge) continue;

    const yr = Number(track.releaseYear) || 2025;
    let score = 16 + Math.min(peerEdge.weight, 10);
    if (yr >= 2026) score += 7;
    else if (yr === 2025) score += 4;
    if (track.isTrending) score += 5;
    if (alreadyInVaultIds.has(track.id)) score -= 8;

    peerCandidates.push({
      track,
      reason: `Similar to ${peerEdge.seedArtist}`,
      score,
      sourceKind: 'peer-artist',
      peerArtist: peerEdge.peerArtist,
      seedArtist: peerEdge.seedArtist,
    });
  }

  peerCandidates.sort((a, b) => b.score - a.score);
  const spacedPeerTracks = spaceOutArtistsWithAntiRepeat(
    peerCandidates.slice(0, 24).map((p) => p.track)
  );
  const peerById = new Map(peerCandidates.map((p) => [p.track.id, p]));
  const peerArtistCatalogReleases = spacedPeerTracks
    .map((t) => peerById.get(t.id)!)
    .filter(Boolean)
    .slice(0, 10);

  return {
    similarToVault,
    peerArtistCatalogReleases,
  };
}

/**
 * Free, keyless iTunes Search recent release lookup for connected peer artists:
 * `https://itunes.apple.com/search?term={similarArtist}&entity=song&sort=recent&limit=10`
 * Cached in localStorage for 24h (`kafal_itunes_peer_releases_v1`) and strictly
 * language-tagged to the peer artist's selected language.
 */
export async function fetchLatestReleasesForSimilarArtists(params: {
  peerEdges: PeerArtistEdge[];
  existingCatalogTracks: Track[];
  selectedLanguages: LanguageId[];
  signal?: AbortSignal;
}): Promise<ExplainedTrackRecommendation[]> {
  if (typeof window === 'undefined' || params.peerEdges.length === 0) return [];

  // Query top 3 distinct peer artists matching selectedLanguages
  const targets = params.peerEdges
    .filter((e) => langIdMatchesSelected(e.languageId, params.selectedLanguages))
    .slice(0, 3);

  if (targets.length === 0) return [];

  let cacheMap: Record<string, ItunesPeerReleaseCacheEntry> = {};
  try {
    const raw = window.localStorage.getItem(ITUNES_PEER_RELEASES_CACHE_KEY);
    if (raw) cacheMap = JSON.parse(raw);
  } catch {
    cacheMap = {};
  }

  let cacheDirty = false;
  const results: ExplainedTrackRecommendation[] = [];

  await Promise.all(
    targets.map(async (edge) => {
      const cacheKey = edge.normalizedPeer;
      let entry = cacheMap[cacheKey];

      if (!entry || Date.now() - entry.fetchedAt > PEER_RELEASES_CACHE_TTL_MS) {
        try {
          const controller = new AbortController();
          const timer = window.setTimeout(() => controller.abort(), 4000);
          if (params.signal) {
            params.signal.addEventListener('abort', () => controller.abort(), {
              once: true,
            });
          }

          const url = `https://itunes.apple.com/search?term=${encodeURIComponent(
            edge.peerArtist
          )}&entity=song&sort=recent&limit=10`;
          const res = await fetch(url, { signal: controller.signal });
          window.clearTimeout(timer);

          if (!res.ok) return;
          const payload = (await res.json()) as {
            results?: Array<{
              kind?: string;
              trackId?: number;
              trackName?: string;
              artistName?: string;
              collectionName?: string;
              artworkUrl100?: string;
              previewUrl?: string;
              trackTimeMillis?: number;
              releaseDate?: string;
              primaryGenreName?: string;
            }>;
          };

          const matchedSongs = (payload.results || [])
            .filter((r) => {
              if (r.kind !== 'song' || !r.trackName || !r.artistName) return false;
              const artNorm = normalizeKey(r.artistName);
              return (
                artNorm.includes(edge.normalizedPeer) ||
                edge.normalizedPeer.includes(artNorm)
              );
            })
            .sort((a, b) => {
              const dA = a.releaseDate ? Date.parse(a.releaseDate) || 0 : 0;
              const dB = b.releaseDate ? Date.parse(b.releaseDate) || 0 : 0;
              return dB - dA;
            })
            .slice(0, 4)
            .map((r, idx) => ({
              trackId: r.trackId || idx + 1,
              trackName: (r.trackName || '').trim(),
              artistName: (r.artistName || edge.peerArtist).trim(),
              collectionName: (r.collectionName || r.trackName || '').trim(),
              artworkUrl600: r.artworkUrl100
                ? r.artworkUrl100.replace(/100x100bb/i, '600x600bb')
                : undefined,
              previewUrl: r.previewUrl,
              durationSeconds: r.trackTimeMillis
                ? Math.max(60, Math.round(r.trackTimeMillis / 1000))
                : 195,
              releaseYear: r.releaseDate
                ? Number(r.releaseDate.slice(0, 4)) || 2025
                : 2025,
              releaseDate: r.releaseDate,
              primaryGenreName: r.primaryGenreName,
            }));

          entry = {
            fetchedAt: Date.now(),
            artistName: edge.peerArtist,
            songs: matchedSongs,
          };
          cacheMap[cacheKey] = entry;
          cacheDirty = true;
        } catch {
          return;
        }
      }

      if (!entry || entry.songs.length === 0) return;

      // Pick up to 2 freshest tracks per peer artist
      for (const song of entry.songs.slice(0, 2)) {
        const songNorm = normalizeKey(song.trackName);
        const existingMatch = params.existingCatalogTracks.find(
          (t) =>
            normalizeKey(t.title) === songNorm &&
            normalizeKey(getPrimaryArtist(t)).includes(edge.normalizedPeer)
        );

        if (existingMatch) {
          results.push({
            track: enrichTrackWithMusicDna({
              ...existingMatch,
              thumbnailUrl:
                sanitizeImageUrl(song.artworkUrl600) || existingMatch.thumbnailUrl,
              audioUrl: existingMatch.audioUrl || song.previewUrl,
            }),
            reason: `New from ${edge.peerArtist} · Similar to ${edge.seedArtist}`,
            score: 26 + edge.weight,
            sourceKind: 'peer-artist',
            peerArtist: edge.peerArtist,
            seedArtist: edge.seedArtist,
            isLiveItunesRelease: true,
          });
          continue;
        }

        // Borrow a donor track from the same artist or language for safe fallback youtubeId if needed
        const donorTrack = params.existingCatalogTracks.find(
          (t) =>
            normalizeKey(getPrimaryArtist(t)).includes(edge.normalizedPeer) ||
            getTrackLanguageId(t) === edge.languageId
        );

        const synthesized: Track = enrichTrackWithMusicDna({
          id: `itunes-peer-${slugify(edge.peerArtist)}-${song.trackId}`,
          title: song.trackName,
          devanagariTitle: song.trackName,
          artist: song.artistName,
          artistId: slugify(edge.peerArtist),
          albumId: `alb-itunes-${slugify(song.collectionName)}`,
          albumTitle: song.collectionName || song.trackName,
          album: song.collectionName || song.trackName,
          albumType: 'Single',
          trackNumber: 1,
          releaseYear: String(song.releaseYear || 2025),
          releaseYearNumber: song.releaseYear || 2025,
          releaseDate: song.releaseDate,
          isLatestRelease: song.releaseYear >= 2025,
          valley: edge.languageLabel,
          era: 'Modern Indie',
          region: edge.languageLabel,
          language: edge.languageId,
          languageId: edge.languageId,
          languageGroup: edge.languageId === 'uttarakhandi' ? 'pahadi' : 'other',
          languageLabel: edge.languageLabel,
          folkForm: song.primaryGenreName || `${edge.languageLabel} Contemporary`,
          instruments: ['Vocals', 'Synth', 'Percussion'],
          youtubeId: donorTrack?.youtubeId || '',
          audioUrl: song.previewUrl || donorTrack?.audioUrl,
          audioSource: song.previewUrl ? 'stream' : donorTrack?.audioSource,
          thumbnailUrl:
            sanitizeImageUrl(song.artworkUrl600) || donorTrack?.thumbnailUrl,
          durationSeconds: song.durationSeconds,
          subgenre: song.primaryGenreName || `${edge.languageLabel} Contemporary`,
          moods: ['Trending', 'Night Drive'],
          discoveryMoods: ['Trending', 'Night Drive'],
          energy: 'medium',
          isTrending: true,
          culturalNote: `Recent release by ${song.artistName} (${song.releaseYear}) — recommended via your ${edge.seedArtist} taste profile.`,
          lyrics: { devanagari: [], romanized: [], meaning: [] },
          credits: {
            leadSingers: song.artistName,
            coSingers: '',
            lyricist: song.artistName,
            composer: song.artistName,
            arranger: edge.languageLabel,
            studio: song.collectionName || 'Single Release',
            label: `${edge.languageLabel} Independent`,
            director: '',
            cast: song.artistName,
          },
          behindTheScenes: {
            originAndInspiration: `Discovered via Kafal FM’s client-side peer-artist graph connected to ${edge.seedArtist}.`,
            makingAndAnecdotes: `Release year: ${song.releaseYear}.`,
          },
          glossary: [],
          musicology: {
            folkFormDescription: song.primaryGenreName || `${edge.languageLabel} Pop`,
            bpm: 108,
            taal: '4/4 Contemporary',
            raagInfluence: song.primaryGenreName || 'Contemporary',
            instrumentRoles: [],
          },
          mediaAppearances: [],
        });

        results.push({
          track: synthesized,
          reason: `New from ${edge.peerArtist} · Similar to ${edge.seedArtist}`,
          score: 25 + edge.weight + (song.releaseYear >= 2025 ? 4 : 0),
          sourceKind: 'peer-artist',
          peerArtist: edge.peerArtist,
          seedArtist: edge.seedArtist,
          isLiveItunesRelease: true,
        });
      }
    })
  );

  if (cacheDirty) {
    try {
      const trimmed = Object.entries(cacheMap).slice(-30);
      window.localStorage.setItem(
        ITUNES_PEER_RELEASES_CACHE_KEY,
        JSON.stringify(Object.fromEntries(trimmed))
      );
    } catch {
      // ignore storage errors
    }
  }

  return results;
}

/**
 * Computes 8–10 matching "Smart Recommendations" for any specific user playlist
 * or custom album so the user can expand it with 1-tap `+ Add`.
 */
export function getSmartRecommendationsForCollection(params: {
  collectionName: string;
  collectionTracks: Track[];
  candidatePool: Track[];
  selectedLanguages: LanguageId[];
  globalDna?: TasteDnaProfile;
  limit?: number;
  offsetSeed?: number;
}): ExplainedTrackRecommendation[] {
  const limit = params.limit ?? 9;
  const existingIds = new Set(params.collectionTracks.map((t) => t.id));
  const existingTitleArtists = new Set(
    params.collectionTracks.map(
      (t) => `${normalizeKey(t.title)}::${normalizeKey(getPrimaryArtist(t))}`
    )
  );

  const strictCandidates = deduplicateTrackList(
    filterTracksBySelectedLanguagesStrict(
      params.candidatePool,
      params.selectedLanguages
    )
  )
    .map((t) => enrichTrackWithMusicDna(t))
    .filter((t) => {
      if (existingIds.has(t.id)) return false;
      const sig = `${normalizeKey(t.title)}::${normalizeKey(getPrimaryArtist(t))}`;
      return !existingTitleArtists.has(sig);
    });

  if (strictCandidates.length === 0) return [];

  // Derive collection-local taste vectors (artists, peer artists, subgenres, moods, energy)
  const localArtistCounts = new Map<string, { name: string; count: number }>();
  const localPeerMap = new Map<string, string>(); // peerNorm -> seedArtistName
  const localSubgenres = new Map<string, { name: string; count: number }>();
  const localMoods = new Map<DiscoveryMood, number>();
  const localEnergy: Record<TrackEnergy, number> = { low: 0, medium: 0, high: 0 };

  for (const raw of params.collectionTracks) {
    const t = enrichTrackWithMusicDna(raw);
    const artist = getPrimaryArtist(t);
    const aKey = normalizeKey(artist);
    if (aKey) {
      const prev = localArtistCounts.get(aKey);
      localArtistCounts.set(aKey, { name: artist, count: (prev?.count || 0) + 1 });
    }
    const peers =
      t.similarArtists && t.similarArtists.length > 0
        ? t.similarArtists
        : resolveSimilarArtistsForTrack(t);
    for (const peer of peers) {
      const pKey = normalizeKey(peer);
      if (pKey && pKey !== aKey && !localPeerMap.has(pKey)) {
        localPeerMap.set(pKey, artist);
      }
    }
    const sg = deriveTrackSubgenre(t);
    const sgKey = normalizeKey(sg);
    if (sgKey) {
      const prev = localSubgenres.get(sgKey);
      localSubgenres.set(sgKey, { name: sg, count: (prev?.count || 0) + 1 });
    }
    const energy = t.energy || deriveTrackEnergy(t);
    localEnergy[energy] += 1;
    const moods =
      t.discoveryMoods && t.discoveryMoods.length > 0
        ? t.discoveryMoods
        : deriveDiscoveryMoods(t, energy, deriveTrackIsTrending(t));
    for (const m of moods) {
      localMoods.set(m, (localMoods.get(m) || 0) + 1);
    }
  }

  // Fallback to global Taste DNA when collection is brand new / empty
  const useGlobalFallback = params.collectionTracks.length === 0 && params.globalDna;
  if (useGlobalFallback && params.globalDna) {
    for (const s of params.globalDna.topSeedArtists) {
      localArtistCounts.set(s.normalized, { name: s.name, count: 1 });
    }
    for (const p of params.globalDna.peerArtistGraph) {
      localPeerMap.set(p.normalizedPeer, p.seedArtist);
    }
    for (const sg of params.globalDna.dominantSubgenres) {
      localSubgenres.set(normalizeKey(sg.name), { name: sg.name, count: 1 });
    }
    for (const m of params.globalDna.topMoods) {
      localMoods.set(m.mood, 1);
    }
  }

  const targetEnergy: TrackEnergy =
    localEnergy.high > localEnergy.medium && localEnergy.high >= localEnergy.low
      ? 'high'
      : localEnergy.low > localEnergy.medium && localEnergy.low > localEnergy.high
        ? 'low'
        : params.globalDna?.preferredEnergy || 'medium';

  const scored: ExplainedTrackRecommendation[] = strictCandidates.map((track) => {
    const artist = getPrimaryArtist(track);
    const aKey = normalizeKey(artist);
    const sg = deriveTrackSubgenre(track);
    const sgKey = normalizeKey(sg);
    const energy = track.energy || deriveTrackEnergy(track);
    const moods =
      track.discoveryMoods && track.discoveryMoods.length > 0
        ? track.discoveryMoods
        : deriveDiscoveryMoods(track, energy, deriveTrackIsTrending(track));

    let score = 0;
    let reason = `Fits "${params.collectionName}"`;
    let sourceKind: ExplainedTrackRecommendation['sourceKind'] = 'playlist';

    const peerSeed = localPeerMap.get(aKey);
    const directArtist = localArtistCounts.get(aKey);
    const subHit = localSubgenres.get(sgKey);

    if (peerSeed) {
      score += 20;
      reason = `Similar artist to ${peerSeed}`;
      sourceKind = 'peer-artist';
    } else if (directArtist) {
      score += 17 + Math.min(directArtist.count * 2, 6);
      reason = `More from ${directArtist.name}`;
    }

    if (subHit) {
      score += 12 + Math.min(subHit.count, 4);
      if (!peerSeed && !directArtist) {
        reason = `Matches ${subHit.name}`;
      }
    }

    const bestMood = moods.find((m) => localMoods.has(m));
    if (bestMood) {
      score += 7;
      if (!peerSeed && !directArtist && !subHit) {
        reason = `${bestMood} mood match`;
      }
    }

    if (energy === targetEnergy) {
      score += 3;
    }

    if (track.isTrending) score += 2.5;
    if ((Number(track.releaseYear) || 0) >= 2025) score += 2;

    return {
      track,
      reason,
      score,
      sourceKind,
    };
  });

  scored.sort((a, b) => b.score - a.score);

  // Support lightweight "Refresh suggestions" pagination via offsetSeed
  const spaced = spaceOutArtistsWithAntiRepeat(scored.slice(0, 40).map((s) => s.track));
  const byId = new Map(scored.map((s) => [s.track.id, s]));
  const ordered = spaced.map((t) => byId.get(t.id)!).filter(Boolean);

  if (ordered.length <= limit) return ordered;
  const shift = ((params.offsetSeed || 0) * 4) % Math.max(1, ordered.length - limit + 1);
  return ordered.slice(shift, shift + limit);
}
