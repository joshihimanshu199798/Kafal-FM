import {
  SpotifyPlaylistSummary,
  SpotifyResult,
  SpotifySafeTrackItem,
  spotifyApiFetch,
} from './spotifyAuth';
import { sanitizeImage } from './spotifyAuth';
import { forwardError } from './spotifyAuth';

export interface SpotifyUserProfileSummary {
  id: string;
  displayName: string;
  avatarUrl?: string;
  playlists: SpotifyPlaylistSummary[];
}

/**
 * Extracts a Spotify `userId` or profile string from:
 * - `https://open.spotify.com/user/{userId}`
 * - `spotify:user:{userId}`
 * - or bare user ID
 */
export function extractSpotifyUserId(rawInput: string): string | null {
  const clean = (rawInput || '').trim();
  if (!clean) return null;

  const urlMatch = clean.match(
    /open\.spotify\.com\/(?:intl-[a-z-]+\/)?user\/([A-Za-z0-9_.-]+)/i
  );
  if (urlMatch?.[1]) {
    return urlMatch[1];
  }

  const uriMatch = clean.match(/^spotify:user:([A-Za-z0-9_.-]+)$/i);
  if (uriMatch?.[1]) {
    return uriMatch[1];
  }

  // If it doesn't look like a URL/URI and doesn't contain spaces or special chars, treat as user ID
  if (/^[A-Za-z0-9_.-]{3,64}$/.test(clean) && !clean.includes('playlist') && !clean.includes('album')) {
    return clean;
  }

  return null;
}

/**
 * Fetches a public Spotify user profile and their public playlists using allowed Personal-tier endpoints:
 * - `GET https://api.spotify.com/v1/users/{userId}`
 * - `GET https://api.spotify.com/v1/users/{userId}/playlists?limit=20`
 */
export async function fetchSpotifyUserProfileAndPlaylists(
  rawUserIdOrUrl: string
): Promise<SpotifyResult<SpotifyUserProfileSummary>> {
  const userId = extractSpotifyUserId(rawUserIdOrUrl) || rawUserIdOrUrl.trim();
  if (!userId) {
    return {
      ok: false,
      userMessage: 'Please enter a valid Spotify User ID or Profile URL.',
      code: 'INVALID_USER_ID',
    };
  }

  const encodedId = encodeURIComponent(userId);
  const [userRes, playlistsRes] = await Promise.all([
    spotifyApiFetch<Record<string, unknown>>(`/users/${encodedId}`),
    spotifyApiFetch<{ items?: unknown[] }>(`/users/${encodedId}/playlists?limit=20`),
  ]);

  if (!userRes.ok && !playlistsRes.ok) {
    return forwardError(userRes);
  }

  const userData = userRes.ok ? userRes.data : {};
  const images = Array.isArray(userData.images)
    ? (userData.images as Array<{ url?: string }>)
    : [];
  const displayName =
    typeof userData.display_name === 'string' && userData.display_name.trim()
      ? userData.display_name.trim()
      : userId;

  const rawItems = playlistsRes.ok && Array.isArray(playlistsRes.data.items)
    ? playlistsRes.data.items
    : [];

  const playlists: SpotifyPlaylistSummary[] = rawItems
    .filter((item): item is Record<string, unknown> =>
      Boolean(item && typeof item === 'object')
    )
    .map((pl) => {
      const plImages = Array.isArray(pl.images)
        ? (pl.images as Array<{ url?: string }>)
        : [];
      const ownerObj =
        pl.owner && typeof pl.owner === 'object'
          ? (pl.owner as Record<string, unknown>)
          : null;
      const tracksMeta =
        pl.tracks && typeof pl.tracks === 'object'
          ? (pl.tracks as Record<string, unknown>)
          : null;

      return {
        id: String(pl.id || ''),
        name: String(pl.name || 'Spotify Playlist').trim(),
        description: String(pl.description || '').trim(),
        coverUrl: sanitizeImage(plImages[0]?.url),
        ownerName:
          typeof ownerObj?.display_name === 'string'
            ? ownerObj.display_name
            : displayName,
        totalTracks:
          typeof tracksMeta?.total === 'number' ? tracksMeta.total : 0,
        isPublic: true,
      };
    })
    .filter((pl) => Boolean(pl.id));

  return {
    ok: true,
    data: {
      id: userId,
      displayName,
      avatarUrl: sanitizeImage(images[0]?.url),
      playlists,
    },
  };
}
