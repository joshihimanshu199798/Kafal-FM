import { Album, Track } from '../data/tracks';
import { parseTrackEntities } from './trackMetadataParser';

export interface RecommendedAlbumItem {
  album: Album;
  tracks: Track[];
  reason: string;
  score: number;
}

interface Input {
  albums: Album[];
  tracks: Track[];
  likedIds: string[];
  recentTrackIds: string[];
  playCounts: Record<string, number>;
  followedArtists?: string[];
  selectedLanguages?: string[];
  limit?: number;
}

const key = (value?: string) => (value || '').trim().toLowerCase();

export function computeRecommendedAlbums({
  albums, tracks, likedIds, recentTrackIds, playCounts,
  followedArtists = [], selectedLanguages = [], limit = 10,
}: Input): RecommendedAlbumItem[] {
  const allowedLanguages = new Set(selectedLanguages.map(key));
  const inScope = tracks.filter((track) => {
    if (track.isPodcast) return false;
    if (allowedLanguages.size === 0) return false;
    const language = key(track.languageId || track.language || track.region);
    return allowedLanguages.has(language);
  });
  const trackMap = new Map(inScope.map((track) => [track.id, track]));
  const liked = likedIds.map((id) => trackMap.get(id)).filter(Boolean) as Track[];
  const recent = recentTrackIds.map((id) => trackMap.get(id)).filter(Boolean) as Track[];
  const followed = new Set(followedArtists.map(key));
  const artistWeights = new Map<string, number>();
  const genreWeights = new Map<string, number>();
  const moodWeights = new Map<string, number>();
  const add = (map: Map<string, number>, name: string, amount: number) => {
    if (name) map.set(name, (map.get(name) || 0) + amount);
  };
  const artistOf = (track: Track) => key(parseTrackEntities(track).primaryArtist || track.artist);
  liked.forEach((track) => {
    add(artistWeights, artistOf(track), 5);
    add(genreWeights, key(track.folkForm), 3.5);
    track.moods.forEach((mood) => add(moodWeights, key(mood), 2));
  });
  recent.forEach((track, index) => {
    const recency = Math.max(1, 2.5 - index * 0.15);
    add(artistWeights, artistOf(track), 3 * recency);
    add(genreWeights, key(track.folkForm), 2 * recency);
    track.moods.forEach((mood) => add(moodWeights, key(mood), recency));
  });

  const candidates = albums.map((album) => {
    const albumTracks = inScope.filter((track) => track.albumId === album.id);
    if (albumTracks.length === 0) return null;
    const artist = key(album.artist);
    const genre = key(albumTracks[0]?.folkForm);
    const artistScore = artistWeights.get(artist) || albumTracks.reduce(
      (best, track) => Math.max(best, artistWeights.get(artistOf(track)) || 0), 0
    );
    const genreScore = genreWeights.get(genre) || 0;
    const moodScore = albumTracks.reduce((sum, track) =>
      sum + track.moods.reduce((m, mood) => sum + (moodWeights.get(key(mood)) || 0), 0), 0
    ) / Math.max(1, albumTracks.length);
    const followedBonus = followed.has(artist) || albumTracks.some((track) => followed.has(artistOf(track))) ? 8 : 0;
    const playedBonus = albumTracks.reduce((sum, track) => sum + Math.min(4, playCounts[track.id] || 0), 0);
    const likedBonus = albumTracks.some((track) => likedIds.includes(track.id)) ? 5 : 0;
    const score = artistScore * 1.2 + genreScore + moodScore * 0.65 + followedBonus + playedBonus + likedBonus;
    const hasSignals = liked.length + recent.length + Object.keys(playCounts).length + followed.size > 0;
    const reason = followedBonus > 0 ? 'From an artist you follow'
      : artistScore > genreScore && artistScore > 0 ? 'Artists you enjoy'
      : genreScore > 0 ? 'Matches your listening taste'
      : likedBonus > 0 || playedBonus > 0 ? 'Based on your listening'
      : 'Explore this collection';
    return { album, tracks: albumTracks, reason: hasSignals ? reason : 'Popular in your selected languages', score };
  }).filter(Boolean) as RecommendedAlbumItem[];

  return candidates.sort((a, b) => b.score - a.score || b.tracks.length - a.tracks.length)
    .slice(0, limit);
}
