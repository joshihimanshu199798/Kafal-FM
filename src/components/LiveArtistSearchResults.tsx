import React, { useCallback, useEffect, useMemo, useState } from 'react';
import {
  AlertCircle,
  ArrowRight,
  Heart,
  Loader2,
  Plus,
  RefreshCw,
} from 'lucide-react';
import { ArtistProfile } from '../data/tracks';
import {
  CustomLanguageEntry,
  LanguageId,
  getArtistLanguageLabel,
} from '../data/multiLanguageCatalog';
import {
  buildCustomArtistProfile,
  compactArtistSearchText,
  saveRecentArtistSearch,
  saveRecentDiscoveredArtist,
  searchLiveArtistsWithStatus,
} from '../utils/liveArtistSearch';
import { ArtistPortraitAvatar } from './ArtistPortraitAvatar';

interface LiveArtistSearchResultsProps {
  query: string;
  existingArtists: ArtistProfile[];
  followedArtistIds: string[];
  selectedLanguages: LanguageId[];
  customLanguages?: CustomLanguageEntry[];
  hasLocalMatches?: boolean;
  onFollowArtist: (artist: ArtistProfile) => void;
  onOpenArtist: (artist: ArtistProfile) => void;
  onArtistDiscovered?: (artist: ArtistProfile) => void;
  onRecentSearchesChanged?: (searches: string[]) => void;
}

export const LiveArtistSearchResults: React.FC<
  LiveArtistSearchResultsProps
> = ({
  query,
  existingArtists,
  followedArtistIds,
  selectedLanguages,
  customLanguages = [],
  hasLocalMatches = true,
  onFollowArtist,
  onOpenArtist,
  onArtistDiscovered,
  onRecentSearchesChanged,
}) => {
  const trimmed = query.trim();
  const [results, setResults] = useState<ArtistProfile[]>([]);
  const [loading, setLoading] = useState(false);
  const [errorMsg, setErrorMsg] = useState<string | null>(null);
  const [retryNonce, setRetryNonce] = useState(0);

  const followedSet = useMemo(
    () => new Set(followedArtistIds),
    [followedArtistIds]
  );

  useEffect(() => {
    if (trimmed.length < 2) {
      setResults([]);
      setLoading(false);
      setErrorMsg(null);
      return;
    }

    const controller = new AbortController();
    setLoading(true);
    setErrorMsg(null);

    const timer = window.setTimeout(async () => {
      try {
        const outcome = await searchLiveArtistsWithStatus({
          query: trimmed,
          existingArtists,
          fallbackLang: selectedLanguages[0] || 'hindi',
          selectedLanguages,
          customLanguages,
          limit: 10,
          signal: controller.signal,
        });
        if (!controller.signal.aborted) {
          setResults(outcome.artists);
          setErrorMsg(outcome.error || null);
          if (outcome.artists.length > 0 && onRecentSearchesChanged) {
            onRecentSearchesChanged(saveRecentArtistSearch(trimmed));
          }
        }
      } catch {
        if (!controller.signal.aborted) {
          setResults([]);
          setErrorMsg('Unable to search live artists right now.');
        }
      } finally {
        if (!controller.signal.aborted) setLoading(false);
      }
    }, 280);

    return () => {
      window.clearTimeout(timer);
      controller.abort();
    };
  }, [
    trimmed,
    existingArtists,
    selectedLanguages,
    customLanguages,
    retryNonce,
    onRecentSearchesChanged,
  ]);

  const recordDiscovered = useCallback(
    (artist: ArtistProfile) => {
      saveRecentDiscoveredArtist(artist);
      onArtistDiscovered?.(artist);
      if (onRecentSearchesChanged) {
        onRecentSearchesChanged(saveRecentArtistSearch(trimmed));
      }
    },
    [onArtistDiscovered, onRecentSearchesChanged, trimmed]
  );

  const showCustomAdd = useMemo(() => {
    if (trimmed.length < 2) return false;
    const qCompact = compactArtistSearchText(trimmed);
    if (!qCompact) return false;
    const all = [...existingArtists, ...results];
    return !all.some((a) => compactArtistSearchText(a.name) === qCompact);
  }, [trimmed, existingArtists, results]);

  if (trimmed.length < 2) return null;

  return (
    <section
      aria-label="Live artist search results"
      className="space-y-3 pt-1"
    >
      <div className="flex items-center justify-between gap-2 px-0.5">
        <div className="flex items-center gap-2 min-w-0">
          <h3 className="font-display font-bold text-sm kafal-text-primary truncate">
            {hasLocalMatches
              ? `More artists for “${trimmed}”`
              : `Live catalog results for “${trimmed}”`}
          </h3>
          {loading && (
            <Loader2 className="w-3.5 h-3.5 animate-spin kafal-accent-text shrink-0" />
          )}
        </div>
        {!loading && results.length > 0 && (
          <span className="text-[11px] kafal-text-muted kafal-tabular shrink-0">
            {results.length} found
          </span>
        )}
      </div>

      {loading && results.length === 0 && (
        <div className="kafal-card rounded-2xl p-4 flex items-center gap-3 text-xs kafal-text-secondary">
          <Loader2 className="w-4 h-4 animate-spin kafal-accent-text shrink-0" />
          <span>Searching live artist catalog for &ldquo;{trimmed}&rdquo;...</span>
        </div>
      )}

      {!loading && errorMsg && (
        <div className="kafal-card rounded-2xl p-3.5 border border-amber-500/30 bg-amber-500/10 flex items-center justify-between gap-3 flex-wrap">
          <div className="flex items-start gap-2 min-w-0">
            <AlertCircle className="w-4 h-4 text-amber-400 shrink-0 mt-0.5" />
            <p className="text-xs kafal-text-primary leading-relaxed">{errorMsg}</p>
          </div>
          <button
            type="button"
            onClick={() => setRetryNonce((n) => n + 1)}
            className="min-h-[34px] px-3 rounded-xl kafal-elevated border border-[var(--border-hairline)] text-xs font-bold flex items-center gap-1.5 cursor-pointer shrink-0"
          >
            <RefreshCw className="w-3.5 h-3.5" />
            <span>Retry</span>
          </button>
        </div>
      )}

      {results.length > 0 && (
        <div className="grid grid-cols-1 sm:grid-cols-2 gap-2.5">
          {Array.from(new Map(results.map((a) => [a.id, a])).values()).map((artist) => {
            const isFollowing = followedSet.has(artist.id);
            return (
              <div
                key={artist.id}
                className="kafal-card rounded-2xl p-3 flex items-center justify-between gap-3 border border-[var(--border-hairline)] hover:border-[var(--accent-primary)]/40 transition-colors"
              >
                <button
                  type="button"
                  onClick={() => {
                    recordDiscovered(artist);
                    onOpenArtist(artist);
                  }}
                  className="flex items-center gap-3 min-w-0 flex-1 text-left cursor-pointer"
                >
                  <ArtistPortraitAvatar
                    artist={artist}
                    name={artist.name}
                    coverImageUrl={artist.photoUrl}
                    sizeClass="w-12 h-12"
                    roundedClass="rounded-full"
                    ringClass="ring-1 ring-[var(--border-hairline)]"
                  />
                  <div className="min-w-0 flex-1">
                    <p className="font-display font-bold text-sm kafal-text-primary truncate">
                      {artist.name}
                    </p>
                    <p className="text-[11px] kafal-text-muted truncate">
                      {getArtistLanguageLabel(artist)}
                      {artist.roleTitle ? ` · ${artist.roleTitle}` : ''}
                    </p>
                  </div>
                </button>

                <button
                  type="button"
                  onClick={() => {
                    recordDiscovered(artist);
                    onFollowArtist(artist);
                  }}
                  aria-label={
                    isFollowing
                      ? `Unfollow ${artist.name}`
                      : `Follow ${artist.name}`
                  }
                  className={`min-h-[36px] px-3 rounded-full text-xs font-bold flex items-center gap-1.5 shrink-0 cursor-pointer kafal-press ${
                    isFollowing
                      ? 'kafal-highlight-bg'
                      : 'bg-[var(--bg-elevated)] border border-[var(--border-hairline)] kafal-text-primary hover:border-[var(--accent-primary)]'
                  }`}
                >
                  <Heart
                    className={`w-3.5 h-3.5 ${
                      isFollowing ? 'fill-current' : ''
                    }`}
                  />
                  <span>{isFollowing ? 'Following' : 'Follow'}</span>
                </button>
              </div>
            );
          })}
        </div>
      )}

      {!loading && !errorMsg && results.length === 0 && !hasLocalMatches && (
        <div className="kafal-card rounded-2xl p-4 text-center space-y-1">
          <p className="text-xs font-bold kafal-text-primary">
            No catalog match found for &ldquo;{trimmed}&rdquo;
          </p>
          <p className="text-[11px] kafal-text-muted">
            You can add them directly below to open their page and fetch songs.
          </p>
        </div>
      )}

      {!loading && showCustomAdd && (
        <button
          type="button"
          onClick={() => {
            const custom = buildCustomArtistProfile({
              name: trimmed,
              fallbackLang: selectedLanguages[0] || 'hindi',
              selectedLanguages,
              customLanguages,
            });
            recordDiscovered(custom);
            onFollowArtist(custom);
            onOpenArtist(custom);
          }}
          className="w-full kafal-card rounded-2xl p-3.5 flex items-center justify-between gap-3 border border-[var(--border-hairline)] hover:border-[var(--accent-primary)]/50 cursor-pointer kafal-press text-left"
        >
          <div className="flex items-center gap-3 min-w-0">
            <div className="w-10 h-10 rounded-full bg-[#10B981]/12 text-[#059669] dark:text-[#10B981] flex items-center justify-center shrink-0">
              <Plus className="w-5 h-5" />
            </div>
            <div className="min-w-0">
              <p className="text-sm font-bold kafal-text-primary truncate">
                Add &amp; Follow &ldquo;{trimmed}&rdquo;
              </p>
              <p className="text-[11px] kafal-text-muted">
                Open artist page and load their songs
              </p>
            </div>
          </div>
          <ArrowRight className="w-4 h-4 kafal-text-muted shrink-0" />
        </button>
      )}
    </section>
  );
};
