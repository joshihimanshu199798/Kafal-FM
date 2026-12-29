/**
 * Kafal FM — Strict Multi-Signal Track Match Scorer
 *
 * Zero external dependencies, zero paid APIs.
 * - Normalizes title & artist (HTML entities, brackets, feat./ft., Full Song/4K/HD/Audio noise)
 * - Typo-tolerant token overlap + Dice bigram + Levenshtein similarity
 * - Hard rejection filters for slowed/reverb, sped-up, nightcore, 8D, karaoke,
 *   instrumental, reaction, cover, mashup, podcasts, compilations, and bad durations
 * - Requires BOTH strong title match AND artist match (never blind results[0])
 */

export interface MatchScorerRequest {
  title: string;
  artist?: string;
  durationSeconds?: number;
}

export interface MatchScorerCandidate {
  title: string;
  artist?: string;
  channel?: string;
  durationSeconds?: number;
  language?: string;
  isYouTube?: boolean;
}

export interface MatchScoreBreakdown {
  accepted: boolean;
  rejectReason?: string;
  score: number; // 0..1 normalized confidence
  titleScore: number; // 0..1
  artistScore: number; // 0..1
  durationDiffSec?: number;
}

const NOISE_WORDS = new Set([
  'official',
  'video',
  'audio',
  'lyric',
  'lyrics',
  'lyrical',
  'song',
  'songs',
  'music',
  'full',
  'hd',
  '4k',
  '8k',
  'hq',
  'uhd',
  'mv',
  'm/v',
  'feat',
  'ft',
  'featuring',
  'with',
  'prod',
  'produced',
  'from',
  'new',
  'latest',
  'original',
  'version',
  'edit',
  'radio',
  'single',
  'visualizer',
  'visualiser',
  'motion',
  'poster',
  'teaser',
  'promo',
  'status',
  'whatsapp',
  'track',
  'release',
  'presents',
  'records',
  'label',
  'topic',
  'vevo',
  'starring',
  'cast',
  'directed',
  'director',
  'film',
  'movie',
  'series',
  'tseries',
  'saregama',
  'yrf',
  'tips',
  'vyrl',
  'universal',
  'warner',
  'columbia',
  'atlantic',
]);

/**
 * Hard-rejected variant terms unless the user explicitly requested that term in the target title.
 */
const DISALLOWED_VARIANT_RULES: Array<{ label: string; targetAllowRe: RegExp; candRejectRe: RegExp }> = [
  {
    label: 'slowed/reverb',
    targetAllowRe: /\b(slowed|reverb|lofi|lo-fi)\b/i,
    candRejectRe: /\b(slowed|reverb|lofi|lo-fi|slow\s*\+\s*reverb|slowed\s*and\s*reverb|slow\s*version)\b/i,
  },
  {
    label: 'sped-up/nightcore',
    targetAllowRe: /\b(sped\s*up|speed\s*up|nightcore|fast\s*version)\b/i,
    candRejectRe: /\b(sped\s*up|speed\s*up|nightcore|chipmunk)\b/i,
  },
  {
    label: '8d',
    targetAllowRe: /\b(8d|16d|3d)\b/i,
    candRejectRe: /\b(8d|16d|3d\s*audio)\b/i,
  },
  {
    label: 'karaoke/instrumental',
    targetAllowRe: /\b(karaoke|instrumental|bgm|backing\s*track)\b/i,
    candRejectRe: /\b(karaoke|instrumental|backing\s*track|no\s*vocals|minus\s*one)\b/i,
  },
  {
    label: 'reaction',
    targetAllowRe: /\breaction\b/i,
    candRejectRe: /\b(reaction|reacts?\s*to|first\s*time\s*hearing|review|breakdown)\b/i,
  },
  {
    label: 'cover',
    targetAllowRe: /\b(cover|tribute|acoustic\s*cover)\b/i,
    candRejectRe: /\b(cover|tribute|piano\s*cover|guitar\s*cover|flute\s*cover|violin\s*cover)\b/i,
  },
  {
    label: 'mashup',
    targetAllowRe: /\bmashup\b/i,
    candRejectRe: /\b(mashup|mash\s*up|megamix|non\s*stop|nonstop|jukebox)\b/i,
  },
  {
    label: 'podcast/compilation',
    targetAllowRe: /\b(podcast|interview|episode|compilation|album)\b/i,
    candRejectRe:
      /\b(podcast|episode|ep\s*\d+|interview|full\s*album|compilation|1\s*hour|2\s*hour|3\s*hour|10\s*hour|loop\s*\d+|tutorial|lesson|shorts?)\b/i,
  },
  {
    label: 'ringtone/teaser',
    targetAllowRe: /\b(ringtone|teaser|promo)\b/i,
    candRejectRe: /\b(ringtone|caller\s*tune|status\s*video|30\s*sec|teaser|trailer)\b/i,
  },
];

const PREFERRED_YT_CHANNEL_RE =
  /(-\s*topic\b|\bvevo\b|\bofficial\b|\bmusic\b|\brecords\b|t-series|sony\s*music|zee\s*music|saregama|tips\s*official|yrf|speed\s*records|white\s*hill|think\s*music|aditya\s*music|lahari|desimelodies|jass\s*records|single\s*track\s*studio|times\s*music|\bvyrl\b|universal\s*music|warner\s*music|columbia|atlantic)/i;

export function decodeHtmlEntitiesSafe(input: string): string {
  return (input || '')
    .replace(/&quot;/g, '"')
    .replace(/&#039;|&apos;/g, "'")
    .replace(/&amp;/g, '&')
    .replace(/&lt;/g, '<')
    .replace(/&gt;/g, '>')
    .replace(/&#(\d+);/g, (_m, dec) => String.fromCharCode(Number(dec) || 32))
    .trim();
}

export function normalizeTrackMatchText(input: string): string {
  return decodeHtmlEntitiesSafe(input)
    .toLowerCase()
    .replace(/#shorts\b/gi, ' ')
    .replace(/\([^)]*\)|\[[^\]]*\]|\{[^}]*\}/g, ' ')
    .replace(/\b(?:feat|ft|featuring)\.?\s+[^|–—-]+/gi, ' ')
    .replace(/\b(?:full\s+(?:official\s+)?(?:video\s+)?song|official\s+(?:music\s+)?(?:video|audio)|lyric(?:al|s)?\s+video|4k\s*video|hd\s*video|4k|hd|uhd|hq)\b/gi, ' ')
    .replace(/[^a-z0-9\u0900-\u097f\u0a00-\u0a7f\u0a80-\u0aff\u0b00-\u0b7f\u0b80-\u0bff\u0c00-\u0c7f\u0c80-\u0cff\u0d00-\u0d7f\s]/g, ' ')
    .replace(/\s+/g, ' ')
    .trim();
}

/**
 * Splits a YouTube-style title like "Russian Bandana - Dhanda Nyoliwala | Official Audio"
 * or "Dhanda Nyoliwala - Russian Bandana" into useful segments without discarding the song name.
 */
function stripTrailingPipeNoise(raw: string): string {
  const decoded = decodeHtmlEntitiesSafe(raw);
  const parts = decoded.split(/\s*\|\s*/);
  const kept = parts.filter((seg) => {
    const clean = normalizeTrackMatchText(seg);
    if (!clean) return false;
    const words = clean.split(' ').filter((w) => !NOISE_WORDS.has(w));
    return words.length > 0;
  });
  return kept.length > 0 ? kept.join(' ') : decoded;
}

export function tokenizeMatchText(input: string): string[] {
  const norm = normalizeTrackMatchText(input);
  if (!norm) return [];
  return norm
    .split(' ')
    .filter((w) => (w.length >= 2 || /^\d+$/.test(w)) && !NOISE_WORDS.has(w));
}

/**
 * Lightweight Levenshtein similarity (0..1) with zero external dependencies.
 */
export function levenshteinSimilarity(a: string, b: string): number {
  if (a === b) return 1;
  if (!a || !b) return 0;
  const m = a.length;
  const n = b.length;
  if (Math.abs(m - n) > Math.max(m, n) * 0.65) return 0;

  let prev = new Array<number>(n + 1);
  let curr = new Array<number>(n + 1);
  for (let j = 0; j <= n; j += 1) prev[j] = j;

  for (let i = 1; i <= m; i += 1) {
    curr[0] = i;
    const ca = a.charCodeAt(i - 1);
    for (let j = 1; j <= n; j += 1) {
      const cost = ca === b.charCodeAt(j - 1) ? 0 : 1;
      curr[j] = Math.min(
        prev[j] + 1,
        curr[j - 1] + 1,
        prev[j - 1] + cost
      );
    }
    const tmp = prev;
    prev = curr;
    curr = tmp;
  }
  const dist = prev[n];
  return 1 - dist / Math.max(m, n);
}

/**
 * Sørensen–Dice bigram similarity (0..1).
 */
export function diceSimilarity(a: string, b: string): number {
  const sa = a.replace(/\s+/g, '');
  const sb = b.replace(/\s+/g, '');
  if (!sa || !sb) return 0;
  if (sa === sb) return 1;
  if (sa.length < 2 || sb.length < 2) return sa === sb ? 1 : 0;

  const bigramsA = new Map<string, number>();
  for (let i = 0; i < sa.length - 1; i += 1) {
    const bg = sa.slice(i, i + 2);
    bigramsA.set(bg, (bigramsA.get(bg) || 0) + 1);
  }
  let matches = 0;
  for (let i = 0; i < sb.length - 1; i += 1) {
    const bg = sb.slice(i, i + 2);
    const count = bigramsA.get(bg) || 0;
    if (count > 0) {
      matches += 1;
      bigramsA.set(bg, count - 1);
    }
  }
  return (2 * matches) / (sa.length - 1 + (sb.length - 1));
}

function tokenPairSimilarity(a: string, b: string): number {
  if (a === b) return 1;
  if (a.length < 3 || b.length < 3) return 0;
  const lev = levenshteinSimilarity(a, b);
  if (lev >= 0.78) return lev;
  const dice = diceSimilarity(a, b);
  return dice >= 0.8 ? dice * 0.96 : 0;
}

/**
 * Computes a typo-tolerant token coverage + phrase similarity score (0..1).
 * `recallWeight` balances target coverage vs extra unrelated words in candidate titles.
 */
function computeFuzzyTitleScore(targetTitle: string, candidateTitle: string): number {
  const tTokens = tokenizeMatchText(targetTitle);
  const cTokens = tokenizeMatchText(stripTrailingPipeNoise(candidateTitle));
  if (tTokens.length === 0 || cTokens.length === 0) return 0;

  const tCompact = tTokens.join('');
  const cCompact = cTokens.join('');
  if (tCompact === cCompact) return 1;

  // Match each target token to its best candidate token (typo-tolerant)
  const usedCand = new Set<number>();
  let targetHitSum = 0;
  let exactHits = 0;

  for (const t of tTokens) {
    let bestSim = 0;
    let bestIdx = -1;
    for (let j = 0; j < cTokens.length; j += 1) {
      if (usedCand.has(j)) continue;
      const sim = tokenPairSimilarity(t, cTokens[j]);
      if (sim > bestSim) {
        bestSim = sim;
        bestIdx = j;
      }
    }
    if (bestIdx >= 0 && bestSim >= 0.75) {
      usedCand.add(bestIdx);
      targetHitSum += bestSim;
      if (bestSim >= 0.99) exactHits += 1;
    }
  }

  const targetCoverage = targetHitSum / tTokens.length;
  // Precision penalizes completely different longer titles that just happen to contain one shared word
  const extraCount = Math.max(0, cTokens.length - tTokens.length);
  const extraPenalty = extraCount > 3 ? Math.min(0.32, (extraCount - 3) * 0.07) : 0;
  const phraseSim = Math.max(
    diceSimilarity(tCompact, cCompact),
    levenshteinSimilarity(tCompact, cCompact)
  );

  // If the entire candidate title contains the full target phrase cleanly (common in YT uploads)
  const containsFullPhrase =
    cTokens.length >= tTokens.length &&
    targetCoverage >= 0.92 &&
    (exactHits >= Math.max(1, tTokens.length - 1) || targetHitSum / tTokens.length >= 0.85);

  if (containsFullPhrase) {
    return Math.max(0.86, Math.min(1, targetCoverage - extraPenalty * 0.35));
  }

  const blended = targetCoverage * 0.72 + phraseSim * 0.28 - extraPenalty;
  return Math.max(0, Math.min(1, blended));
}

function computeFuzzyArtistScore(
  targetArtist: string,
  candidateArtist: string,
  candidateChannel = '',
  candidateTitle = ''
): number {
  const cleanedTarget = targetArtist.split(/[,&/]|\b(?:feat|ft|with|x)\b/i)[0] || targetArtist;
  const tTokens = tokenizeMatchText(cleanedTarget);
  if (tTokens.length === 0) return 0.6; // no artist specified on request

  // Strip "- Topic" from YouTube Topic channels
  const cleanChannel = candidateChannel.replace(/-\s*topic\b/gi, ' ').trim();
  const haystacks = [
    tokenizeMatchText(candidateArtist),
    tokenizeMatchText(cleanChannel),
    tokenizeMatchText(candidateTitle),
  ].filter((h) => h.length > 0);

  if (haystacks.length === 0) return 0;

  let bestScore = 0;
  const tCompact = tTokens.join('');

  for (let hIdx = 0; hIdx < haystacks.length; hIdx += 1) {
    const hTokens = haystacks[hIdx];
    const hCompact = hTokens.join('');

    if (hCompact === tCompact || hCompact.includes(tCompact)) {
      // Slightly prefer matching the dedicated artist/channel field over title mention
      const fieldBonus = hIdx <= 1 ? 1.0 : 0.95;
      bestScore = Math.max(bestScore, fieldBonus);
      continue;
    }

    let sum = 0;
    for (const t of tTokens) {
      let bestTok = 0;
      for (const h of hTokens) {
        bestTok = Math.max(bestTok, tokenPairSimilarity(t, h));
      }
      if (bestTok >= 0.75) sum += bestTok;
    }
    const coverage = sum / tTokens.length;
    const weighted = hIdx <= 1 ? coverage : coverage * 0.92;
    bestScore = Math.max(bestScore, weighted);
  }

  return Math.max(0, Math.min(1, bestScore));
}

export function hasDisallowedVariant(
  targetTitle: string,
  candidateTitle: string
): string | null {
  const rawTarget = decodeHtmlEntitiesSafe(targetTitle);
  const rawCand = decodeHtmlEntitiesSafe(candidateTitle);
  if (/#shorts\b/i.test(rawCand)) return 'shorts';

  for (const rule of DISALLOWED_VARIANT_RULES) {
    if (rule.candRejectRe.test(rawCand) && !rule.targetAllowRe.test(rawTarget)) {
      return rule.label;
    }
  }
  return null;
}

/**
 * Evaluates a candidate against the requested track with strict multi-signal gating.
 * Returns `{ accepted: false, rejectReason }` if the candidate fails ANY hard filter.
 */
export function scoreTrackCandidate(
  request: MatchScorerRequest,
  candidate: MatchScorerCandidate
): MatchScoreBreakdown {
  const targetTitle = decodeHtmlEntitiesSafe(request.title || '');
  const targetArtist = decodeHtmlEntitiesSafe(request.artist || '');
  const candTitle = decodeHtmlEntitiesSafe(candidate.title || '');
  const candArtist = decodeHtmlEntitiesSafe(candidate.artist || '');
  const candChannel = decodeHtmlEntitiesSafe(candidate.channel || '');

  if (!targetTitle || !candTitle) {
    return {
      accepted: false,
      rejectReason: 'empty-title',
      score: 0,
      titleScore: 0,
      artistScore: 0,
    };
  }

  // 1. Hard variant rejection filter (slowed/reverb, sped-up, nightcore, 8D, karaoke, instrumental, reaction, cover, mashup, podcast/compilation)
  const disallowed = hasDisallowedVariant(targetTitle, candTitle);
  if (disallowed) {
    return {
      accepted: false,
      rejectReason: `disallowed-variant:${disallowed}`,
      score: 0,
      titleScore: 0,
      artistScore: 0,
    };
  }

  // 2. Hard duration gate
  const candDur =
    typeof candidate.durationSeconds === 'number' && Number.isFinite(candidate.durationSeconds)
      ? candidate.durationSeconds
      : 0;
  const targetDur =
    typeof request.durationSeconds === 'number' && Number.isFinite(request.durationSeconds)
      ? request.durationSeconds
      : 0;

  let durationDiffSec: number | undefined;
  if (candDur > 0) {
    if (candDur < 45) {
      return {
        accepted: false,
        rejectReason: 'too-short',
        score: 0,
        titleScore: 0,
        artistScore: 0,
      };
    }
    const maxNormalSongDur = targetDur > 540 ? targetDur + 45 : 600;
    if (candDur > maxNormalSongDur) {
      return {
        accepted: false,
        rejectReason: 'too-long',
        score: 0,
        titleScore: 0,
        artistScore: 0,
      };
    }
    if (targetDur >= 60) {
      durationDiffSec = Math.abs(candDur - targetDur);
      if (durationDiffSec > 45) {
        return {
          accepted: false,
          rejectReason: `duration-mismatch:${Math.round(durationDiffSec)}s`,
          score: 0,
          titleScore: 0,
          artistScore: 0,
          durationDiffSec,
        };
      }
    }
  }

  // 3. Multi-signal fuzzy title & artist matching
  const titleScore = computeFuzzyTitleScore(targetTitle, candTitle);
  const hasTargetArtist = tokenizeMatchText(targetArtist).length > 0;
  const artistScore = computeFuzzyArtistScore(
    targetArtist,
    candArtist,
    candChannel,
    candTitle
  );

  // Hard gate: core song title must reasonably match
  if (titleScore < 0.56) {
    return {
      accepted: false,
      rejectReason: `low-title-match:${titleScore.toFixed(2)}`,
      score: titleScore * 0.74 + artistScore * 0.26,
      titleScore,
      artistScore,
      durationDiffSec,
    };
  }

  // Never block on exact label/cast metadata when the normalized core song title is a strong match
  if (hasTargetArtist && artistScore < 0.42 && titleScore < 0.78) {
    return {
      accepted: false,
      rejectReason: `low-artist-match:${artistScore.toFixed(2)}`,
      score: titleScore * 0.7 + artistScore * 0.3,
      titleScore,
      artistScore,
      durationDiffSec,
    };
  }

  // Composite score (0..1) — normalized core song title is the primary criterion
  let composite = titleScore * 0.74 + artistScore * 0.26;

  // Duration closeness bonus (when both known and already within ±45s)
  if (typeof durationDiffSec === 'number') {
    if (durationDiffSec <= 10) composite += 0.05;
    else if (durationDiffSec <= 25) composite += 0.025;
  }

  // YouTube Music / Topic / Official Audio / Lyric Video prioritization
  if (candidate.isYouTube) {
    const cleanChanNorm = normalizeTrackMatchText(candChannel.replace(/-\s*topic\b/gi, ' '));
    const cleanTargetArtistNorm = normalizeTrackMatchText(
      targetArtist.split(/[,&/]|\b(?:feat|ft|with|x)\b/i)[0] || ''
    );
    const channelMatchesArtist =
      Boolean(cleanTargetArtistNorm) &&
      Boolean(cleanChanNorm) &&
      (cleanChanNorm === cleanTargetArtistNorm ||
        cleanChanNorm.includes(cleanTargetArtistNorm));

    if (/-\s*topic\b/i.test(candChannel)) composite += 0.18;
    else if (channelMatchesArtist) composite += 0.13;
    else if (/\bvevo\b/i.test(candChannel)) composite += 0.12;
    else if (PREFERRED_YT_CHANNEL_RE.test(candChannel)) composite += 0.08;

    if (/\bofficial\s*audio\b/i.test(candTitle)) composite += 0.10;
    else if (/\b(?:lyric(?:s|al)?\s*video|official\s*lyrics?)\b/i.test(candTitle)) composite += 0.08;
    else if (/\b(?:audio|lyric(?:s|al)?)\b/i.test(candTitle)) composite += 0.04;

    if (/\bold\s*version\b/i.test(candTitle) && !/\bold\s*version\b/i.test(targetTitle)) {
      composite -= 0.08;
    }
  }

  const finalScore = Math.max(0, Math.min(1, Number(composite.toFixed(3))));
  const minComposite = titleScore >= 0.78 ? 0.54 : hasTargetArtist ? 0.56 : 0.6;

  if (finalScore < minComposite) {
    return {
      accepted: false,
      rejectReason: `low-composite:${finalScore.toFixed(2)}`,
      score: finalScore,
      titleScore,
      artistScore,
      durationDiffSec,
    };
  }

  return {
    accepted: true,
    score: finalScore,
    titleScore: Number(titleScore.toFixed(3)),
    artistScore: Number(artistScore.toFixed(3)),
    durationDiffSec,
  };
}

/**
 * Re-verifies a cached entry against the requested song before reusing it.
 * If stale/wrong, callers delete the cache entry automatically and fetch fresh.
 */
export function verifyCachedMatch(
  request: MatchScorerRequest,
  cached: {
    matchedTitle?: string;
    matchedArtist?: string;
    durationSeconds?: number;
    isYouTube?: boolean;
    channel?: string;
  }
): boolean {
  if (!cached.matchedTitle) return false;
  const check = scoreTrackCandidate(request, {
    title: cached.matchedTitle,
    artist: cached.matchedArtist,
    channel: cached.channel,
    durationSeconds: cached.durationSeconds,
    isYouTube: cached.isYouTube,
  });
  return check.accepted;
}
