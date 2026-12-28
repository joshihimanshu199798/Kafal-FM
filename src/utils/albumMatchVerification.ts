/**
 * Strict normalized string & artist matching helpers for Top Albums & EPs cover verification.
 * Requires >= 0.8 similarity on BOTH artist and album title before accepting any cover from
 * iTunes, Deezer, or JioSaavn.
 */

export interface RejectedAlbumCoverLog {
  source: string;
  albumTitle: string;
  artist: string;
  candidateAlbum: string;
  candidateArtist: string;
  candidateUrl?: string;
  titleSimilarity: number;
  artistSimilarity: number;
  reason: string;
  timestamp: number;
}

const recentRejectedAlbumCovers: RejectedAlbumCoverLog[] = [];
const MAX_REJECTION_LOGS = 120;

export function normalizeAlbumCompareText(raw: string): string {
  return String(raw || '')
    .normalize('NFKC')
    .toLowerCase()
    .replace(/\([^)]*\)|\[[^\]]*\]/g, ' ')
    .replace(/\s*-\s*(single|ep|deluxe|edition|explicit)\s*$/gi, ' ')
    .replace(/[^\p{L}\p{N}\s]+/gu, ' ')
    .replace(/\s+/g, ' ')
    .trim();
}

function buildBigrams(str: string): string[] {
  const s = ` ${str} `;
  const out: string[] = [];
  for (let i = 0; i < s.length - 1; i += 1) {
    out.push(s.slice(i, i + 2));
  }
  return out;
}

function diceBigramSimilarity(a: string, b: string): number {
  if (!a || !b) return 0;
  if (a === b) return 1;
  const bigramsA = buildBigrams(a);
  const bigramsB = buildBigrams(b);
  if (bigramsA.length === 0 || bigramsB.length === 0) return 0;

  const countsB = new Map<string, number>();
  for (const bg of bigramsB) {
    countsB.set(bg, (countsB.get(bg) || 0) + 1);
  }
  let matches = 0;
  for (const bg of bigramsA) {
    const c = countsB.get(bg) || 0;
    if (c > 0) {
      matches += 1;
      countsB.set(bg, c - 1);
    }
  }
  return (2 * matches) / (bigramsA.length + bigramsB.length);
}

export function computeNormalizedTextSimilarity(a: string, b: string): number {
  const na = normalizeAlbumCompareText(a);
  const nb = normalizeAlbumCompareText(b);
  if (!na || !nb) return 0;
  if (na === nb) return 1;

  const tokA = new Set(na.split(' ').filter((w) => w.length >= 1));
  const tokB = new Set(nb.split(' ').filter((w) => w.length >= 1));
  if (tokA.size === 0 || tokB.size === 0) return 0;

  let intersection = 0;
  for (const t of tokA) {
    if (tokB.has(t)) intersection += 1;
  }
  const unionSize = tokA.size + tokB.size - intersection;
  const jaccard = unionSize > 0 ? intersection / unionSize : 0;
  const dice = diceBigramSimilarity(na, nb);

  return Number((jaccard * 0.55 + dice * 0.45).toFixed(4));
}

function splitArtistCredits(rawArtist: string): string[] {
  return String(rawArtist || '')
    .split(/\s*(?:,|&|feat\.?|ft\.?|with|\/|\+)\s*/i)
    .map((part) => part.trim())
    .filter(Boolean);
}

export function computeAlbumArtistSimilarity(
  expectedArtist: string,
  candidateArtist: string
): number {
  const whole = computeNormalizedTextSimilarity(expectedArtist, candidateArtist);
  if (whole >= 0.8) return whole;

  const expectedParts = splitArtistCredits(expectedArtist);
  const candParts = splitArtistCredits(candidateArtist);
  let best = whole;
  for (const ep of expectedParts) {
    for (const cp of candParts) {
      const s = computeNormalizedTextSimilarity(ep, cp);
      if (s > best) best = s;
    }
  }
  return best;
}

export const STRICT_ALBUM_SIMILARITY_THRESHOLD = 0.8;

export function verifyStrictAlbumCandidate(params: {
  source: string;
  albumTitle: string;
  artist: string;
  candidateAlbum?: string;
  candidateTitle?: string;
  candidateArtist?: string;
  candidateUrl?: string;
}): {
  accepted: boolean;
  titleSimilarity: number;
  artistSimilarity: number;
} {
  const candidateAlbum = (params.candidateAlbum || params.candidateTitle || '').trim();
  const candidateArtist = (params.candidateArtist || '').trim();
  const titleSimilarity = computeNormalizedTextSimilarity(
    params.albumTitle,
    candidateAlbum
  );
  const artistSimilarity = computeAlbumArtistSimilarity(
    params.artist,
    candidateArtist
  );

  const accepted =
    Boolean(params.albumTitle.trim()) &&
    Boolean(params.artist.trim()) &&
    titleSimilarity >= STRICT_ALBUM_SIMILARITY_THRESHOLD &&
    artistSimilarity >= STRICT_ALBUM_SIMILARITY_THRESHOLD;

  if (!accepted) {
    const reason =
      titleSimilarity < STRICT_ALBUM_SIMILARITY_THRESHOLD &&
      artistSimilarity < STRICT_ALBUM_SIMILARITY_THRESHOLD
        ? 'album title and artist below 0.8 similarity'
        : titleSimilarity < STRICT_ALBUM_SIMILARITY_THRESHOLD
          ? 'album title below 0.8 similarity'
          : 'artist below 0.8 similarity';
    logRejectedAlbumCover({
      source: params.source,
      albumTitle: params.albumTitle,
      artist: params.artist,
      candidateAlbum,
      candidateArtist,
      candidateUrl: params.candidateUrl,
      titleSimilarity,
      artistSimilarity,
      reason,
      timestamp: Date.now(),
    });
  }

  return { accepted, titleSimilarity, artistSimilarity };
}

export function logRejectedAlbumCover(entry: RejectedAlbumCoverLog): void {
  if (recentRejectedAlbumCovers.length >= MAX_REJECTION_LOGS) {
    recentRejectedAlbumCovers.shift();
  }
  recentRejectedAlbumCovers.push(entry);
  console.warn(
    `[RejectedAlbumCover] source=${entry.source} album=${JSON.stringify(
      entry.albumTitle
    )} artist=${JSON.stringify(entry.artist)} candidateAlbum=${JSON.stringify(
      entry.candidateAlbum
    )} candidateArtist=${JSON.stringify(
      entry.candidateArtist
    )} titleSim=${entry.titleSimilarity.toFixed(2)} artistSim=${entry.artistSimilarity.toFixed(
      2
    )} reason=${entry.reason}`
  );
}

export function getRejectedAlbumCoverLogs(): RejectedAlbumCoverLog[] {
  return [...recentRejectedAlbumCovers];
}
