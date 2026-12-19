import { useEffect, useMemo, useState } from 'react';
import { LanguageId, Track } from '../data/tracks';
import { CatalogAlbum } from '../utils/albumGroupingEngine';
import { TasteProfile } from '../utils/tasteScoringEngine';
import {
  ExplainedTrackRecommendation,
  ImportedPlaylistSummaryInput,
  PlaylistReference,
  SpotifyTasteSignalInput,
  TasteDnaProfile,
  buildExplorePlaylistRecommendations,
  computeTasteDnaProfile,
  fetchLatestReleasesForSimilarArtists,
} from '../utils/playlistTasteAnalyzer';

export interface UseTasteProfileParams {
  allTracks: Track[];
  scopedTracks: Track[];
  allScopedAlbums: CatalogAlbum[];
  customPlaylists: PlaylistReference[];
  importedPlaylists?: ImportedPlaylistSummaryInput[];
  savedAlbums: CatalogAlbum[];
  likedTracks: Track[];
  likedTrackIds: string[];
  recentlyPlayedTracks: Track[];
  selectedLanguages: LanguageId[];
  selectedArtistNames: string[];
  tasteProfile: TasteProfile;
  spotifySync?: SpotifyTasteSignalInput;
}

export interface UseTasteProfileResult {
  tasteDna: TasteDnaProfile;
  similarToVault: ExplainedTrackRecommendation[];
  newFromSimilarArtists: ExplainedTrackRecommendation[];
  isLoadingLivePeerReleases: boolean;
}

/**
 * 100% Free Client-Side AI Taste & Playlist Analyzer Hook.
 * Automatically recomputes Taste DNA whenever the user adds a song to a
 * playlist, likes a track, saves/creates an album, or plays tracks—persisted
 * in localStorage and enriched with keyless iTunes recent artist lookups.
 */
export function useTasteProfile(
  params: UseTasteProfileParams
): UseTasteProfileResult {
  const [liveItunesReleases, setLiveItunesReleases] = useState<
    ExplainedTrackRecommendation[]
  >([]);
  const [isLoadingLivePeerReleases, setIsLoadingLivePeerReleases] =
    useState(false);

  // 1. Live Taste DNA computation (re-runs reactively on any Vault mutation)
  const tasteDna = useMemo<TasteDnaProfile>(
    () =>
      computeTasteDnaProfile({
        allTracks: params.allTracks,
        scopedTracks: params.scopedTracks,
        customPlaylists: params.customPlaylists,
        importedPlaylists: params.importedPlaylists,
        savedAlbums: params.savedAlbums,
        likedTracks: params.likedTracks,
        recentlyPlayedTracks: params.recentlyPlayedTracks,
        selectedLanguages: params.selectedLanguages,
        selectedArtistNames: params.selectedArtistNames,
        tasteProfile: params.tasteProfile,
        spotifySync: params.spotifySync,
      }),
    [
      params.allTracks,
      params.scopedTracks,
      params.customPlaylists,
      params.importedPlaylists,
      params.savedAlbums,
      params.likedTracks,
      params.recentlyPlayedTracks,
      params.selectedLanguages,
      params.selectedArtistNames,
      params.tasteProfile,
      params.spotifySync,
    ]
  );

  // 2. Instant catalog-backed Explore recommendations (zero latency)
  const { similarToVault, peerArtistCatalogReleases } = useMemo(
    () =>
      buildExplorePlaylistRecommendations({
        dna: tasteDna,
        scopedTracks: params.scopedTracks,
        allScopedAlbums: params.allScopedAlbums,
        customPlaylists: params.customPlaylists,
        savedAlbums: params.savedAlbums,
        likedTrackIds: params.likedTrackIds,
        selectedLanguages: params.selectedLanguages,
        tasteProfile: params.tasteProfile,
      }),
    [
      tasteDna,
      params.scopedTracks,
      params.allScopedAlbums,
      params.customPlaylists,
      params.savedAlbums,
      params.likedTrackIds,
      params.selectedLanguages,
      params.tasteProfile,
    ]
  );

  // Stable signature of top peer artists + languages to trigger keyless iTunes lookup
  const peerLookupKey = useMemo(() => {
    const topPeers = tasteDna.peerArtistGraph
      .slice(0, 3)
      .map((p) => `${p.normalizedPeer}:${p.languageId}`)
      .join('|');
    const langs = [...params.selectedLanguages].sort().join(',');
    return `${langs}__${topPeers}`;
  }, [tasteDna.peerArtistGraph, params.selectedLanguages]);

  // 3. Keyless iTunes Search recent release lookup for connected peer artists
  useEffect(() => {
    if (tasteDna.peerArtistGraph.length === 0) {
      setLiveItunesReleases([]);
      setIsLoadingLivePeerReleases(false);
      return;
    }

    const controller = new AbortController();
    let cancelled = false;
    setIsLoadingLivePeerReleases(true);

    fetchLatestReleasesForSimilarArtists({
      peerEdges: tasteDna.peerArtistGraph,
      existingCatalogTracks: params.scopedTracks,
      selectedLanguages: params.selectedLanguages,
      signal: controller.signal,
    })
      .then((fetched) => {
        if (!cancelled) {
          setLiveItunesReleases(fetched);
          setIsLoadingLivePeerReleases(false);
        }
      })
      .catch(() => {
        if (!cancelled) {
          setIsLoadingLivePeerReleases(false);
        }
      });

    return () => {
      cancelled = true;
      controller.abort();
    };
  }, [peerLookupKey]);

  // Merge live iTunes peer releases + catalog peer releases (deduplicated, strictly language-scoped)
  const newFromSimilarArtists = useMemo(() => {
    const seen = new Set<string>();
    const merged: ExplainedTrackRecommendation[] = [];

    const addUnique = (items: ExplainedTrackRecommendation[]) => {
      for (const item of items) {
        const key = `${item.track.title.toLowerCase().trim()}::${item.track.artist
          .toLowerCase()
          .trim()}`;
        if (seen.has(key) || seen.has(item.track.id)) continue;
        seen.add(key);
        seen.add(item.track.id);
        merged.push(item);
      }
    };

    // Interleave live iTunes recent drops with full-length catalog peer releases
    addUnique(liveItunesReleases.slice(0, 4));
    addUnique(peerArtistCatalogReleases);
    addUnique(liveItunesReleases.slice(4));

    return merged.slice(0, 12);
  }, [liveItunesReleases, peerArtistCatalogReleases]);

  return {
    tasteDna,
    similarToVault,
    newFromSimilarArtists,
    isLoadingLivePeerReleases,
  };
}
