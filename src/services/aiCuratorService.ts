import { Track } from '../data/tracks';
import { getTrackLanguageLabel } from '../data/multiLanguageCatalog';
import { canUseSameOriginApi } from '../utils/capacitorRuntime';

export const RECENT_SEARCHES_STORAGE_KEY = 'kafal_recent_searches_v1';
export const AI_CURATION_CACHE_KEY = 'kafal_ai_curation_cache_v1';
const AI_CACHE_TTL_MS = 12 * 60 * 60 * 1000;

export interface AiRecommendedTrack {
  track: Track;
  reason: string;
}

export interface AiGeneratedAlbum {
  id: string;
  title: string;
  subtitle: string;
  mood: string;
  tracks: Track[];
}

export interface AiCurationResult {
  summary: string;
  recommendations: AiRecommendedTrack[];
  albums: AiGeneratedAlbum[];
  generatedAt: number;
  languageSignature: string;
}

interface StoredAiCurationPayload {
  summary: string;
  recommendations: Array<{ id: string; reason: string }>;
  albums: Array<{ title: string; subtitle: string; mood: string; trackIds: string[] }>;
  generatedAt: number;
  languageSignature: string;
}

export function readRecentSearches(): string[] {
  if (typeof window === 'undefined') return [];
  try {
    const raw = window.localStorage.getItem(RECENT_SEARCHES_STORAGE_KEY);
    if (!raw) return [];
    const parsed = JSON.parse(raw);
    if (!Array.isArray(parsed)) return [];
    return parsed
      .filter((s): s is string => typeof s === 'string' && s.trim().length >= 2)
      .slice(0, 15);
  } catch {
    return [];
  }
}

export function recordRecentSearch(query: string): void {
  if (typeof window === 'undefined') return;
  const clean = query.trim().slice(0, 60);
  if (clean.length < 2) return;
  try {
    const existing = readRecentSearches().filter(
      (s) => s.toLowerCase() !== clean.toLowerCase()
    );
    const next = [clean, ...existing].slice(0, 15);
    window.localStorage.setItem(RECENT_SEARCHES_STORAGE_KEY, JSON.stringify(next));
  } catch {
    // ignore storage quota errors
  }
}

function hydrateAiPayload(
  payload: StoredAiCurationPayload,
  catalog: Track[]
): AiCurationResult | null {
  const byId = new Map<string, Track>();
  for (const t of catalog) byId.set(t.id, t);

  const usedIds = new Set<string>();
  const recommendations: AiRecommendedTrack[] = [];
  for (const r of payload.recommendations || []) {
    const track = byId.get(r.id);
    if (!track || usedIds.has(track.id)) continue;
    usedIds.add(track.id);
    recommendations.push({
      track,
      reason: r.reason || 'Tailored to your taste',
    });
  }

  const albums: AiGeneratedAlbum[] = [];
  for (let i = 0; i < (payload.albums || []).length; i += 1) {
    const alb = payload.albums[i];
    const tracks: Track[] = [];
    for (const tid of alb.trackIds || []) {
      const track = byId.get(tid);
      if (!track || usedIds.has(track.id)) continue;
      usedIds.add(track.id);
      tracks.push(track);
    }
    if (tracks.length >= 3) {
      albums.push({
        id: `ai-album-${i}-${alb.title.toLowerCase().replace(/[^a-z0-9]+/g, '-')}`,
        title: alb.title,
        subtitle: alb.subtitle,
        mood: alb.mood,
        tracks,
      });
    }
  }

  if (recommendations.length === 0 && albums.length === 0) return null;

  return {
    summary: payload.summary,
    recommendations,
    albums,
    generatedAt: payload.generatedAt,
    languageSignature: payload.languageSignature,
  };
}

export function readCachedAiCuration(
  catalog: Track[],
  languageSignature: string
): AiCurationResult | null {
  if (typeof window === 'undefined') return null;
  try {
    const raw = window.localStorage.getItem(AI_CURATION_CACHE_KEY);
    if (!raw) return null;
    const parsed = JSON.parse(raw) as StoredAiCurationPayload;
    if (!parsed || parsed.languageSignature !== languageSignature) return null;
    if (Date.now() - (parsed.generatedAt || 0) > AI_CACHE_TTL_MS) return null;
    return hydrateAiPayload(parsed, catalog);
  } catch {
    return null;
  }
}

export async function requestAiCuration(params: {
  catalog: Track[];
  likedTracks: Track[];
  recentListens: Track[];
  searchQueries: string[];
  activeLanguages: string[];
  languageSignature: string;
}): Promise<{ data: AiCurationResult | null; error: string | null }> {
  if (!canUseSameOriginApi()) {
    return {
      data: null,
      error: 'AI curation requires the live Kafal FM server connection.',
    };
  }

  const compactCandidates = params.catalog
    .filter((t) => !t.isPodcast)
    .slice(0, 90)
    .map((t) => ({
      id: t.id,
      title: t.title,
      artist: t.artist,
      genre: t.subgenre || t.folkForm || 'Music',
      language: getTrackLanguageLabel(t) || '',
    }));

  if (compactCandidates.length < 4) {
    return { data: null, error: 'Add more songs in your selected languages first.' };
  }

  const toSignal = (t: Track) => ({
    title: t.title,
    artist: t.artist,
    genre: t.subgenre || t.folkForm || 'Music',
    language: getTrackLanguageLabel(t) || '',
  });

  try {
    const res = await fetch('/api/ai/curate', {
      method: 'POST',
      headers: { 'Content-Type': 'application/json' },
      body: JSON.stringify({
        likedSongs: params.likedTracks.slice(0, 15).map(toSignal),
        recentListens: params.recentListens.slice(0, 15).map(toSignal),
        searchQueries: params.searchQueries.slice(0, 12),
        activeLanguages: params.activeLanguages,
        candidates: compactCandidates,
      }),
    });

    const json = await res.json().catch(() => ({}));
    if (!res.ok) {
      return {
        data: null,
        error:
          typeof json?.error === 'string' && json.error.trim()
            ? json.error
            : 'Unable to generate AI recommendations right now.',
      };
    }

    const payload: StoredAiCurationPayload = {
      summary: typeof json.summary === 'string' ? json.summary : '',
      recommendations: Array.isArray(json.recommendations) ? json.recommendations : [],
      albums: Array.isArray(json.albums) ? json.albums : [],
      generatedAt: typeof json.generatedAt === 'number' ? json.generatedAt : Date.now(),
      languageSignature: params.languageSignature,
    };

    const hydrated = hydrateAiPayload(payload, params.catalog);
    if (!hydrated) {
      return {
        data: null,
        error: 'No matching catalog tracks were returned. Try refreshing.',
      };
    }

    if (typeof window !== 'undefined') {
      try {
        window.localStorage.setItem(AI_CURATION_CACHE_KEY, JSON.stringify(payload));
      } catch {
        // ignore storage quota errors
      }
    }

    return { data: hydrated, error: null };
  } catch {
    return {
      data: null,
      error: 'Could not reach the AI curator. Check your connection and try again.',
    };
  }
}
