import React, { useEffect, useMemo, useState } from 'react';
import { Heart, Loader2, Plus, ArrowRight } from 'lucide-react';
import { ArtistProfile } from '../data/tracks';
import {
  CustomLanguageEntry,
  LanguageId,
  getArtistLanguageLabel,
} from '../data/multiLanguageCatalog';
import {
  buildCustomArtistProfile,
  compactArtistSearchText,
  searchLiveArtists,
} from '../utils/liveArtistSearch';
import { ArtistPortraitAvatar } from './ArtistPortraitAvatar';

interface LiveArtistSearchResultsProps {
  query: string;
  existingArtists: ArtistProfile[];
  followedArtistIds: string[];
  selectedLanguages: LanguageId[];
  customLanguages?: CustomLanguageEntry[];
  onFollowArtist: (artist: ArtistProfile) => void;
  onOpenArtist: (artist: ArtistProfile) => void;
}

export const LiveArtistSearchResults: React.FC<
  LiveArtistSearchResultsProps
> = ({
  query,
  existingArtists,
  followedArtistIds,
  selectedLanguages,
  customLanguages = [],
  onFollowArtist,
  onOpenArtist,
}) => {
  const trimmed = query.trim();
  const [results, setResults] = useState<ArtistProfile[]>([]);
  const [loading, setLoading] = useState(false);

  const followedSet = useMemo(
    () => new Set(followedArtistIds),
    [followedArtistIds]
  );

  useEffect(() => {
    if (trimmed.length < 2) {
      setResults([]);
      setLoading(false);
      return;
    }

    const controller = new AbortController();
    setLoading(true);
    const timer = window.setTimeout(async () => {
      try {
        const found = await searchLiveArtists({
          query: trimmed,
          existingArtists,
          fallbackLang: selectedLanguages[0] || 'hindi',
          selectedLanguages,
          customLanguages,
          limit: 8,
          signal: controller.signal,
        });
        if (!controller.signal.aborted) {
          setResults(found);
        }
      } catch {
        if (!controller.signal.aborted) setResults([]);
      } finally {
        if (!controller.signal.aborted) setLoading(false);
      }
    }, 300);

    return () => {
      window.clearTimeout(timer);
      controller.abort();
    };
  }, [trimmed, existingArtists, selectedLanguages, customLanguages]);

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
      className="space-y-3 pt-2"
    >
      <div className="flex items-center justify-between gap-2 px-0.5">
        <div className="flex items-center gap-2">
          <h3 className="font-display font-bold text-sm kafal-text-primary">
            More artists for &ldquo;{trimmed}&rdquo;
          </h3>
          {loading && (
            <Loader2 className="w-3.5 h-3.5 animate-spin kafal-accent-text" />
          )}
        </div>
        {results.length > 0 && (
          <span className="text-[11px] kafal-text-muted kafal-tabular">
            {results.length} found
          </span>
        )}
      </div>

      {results.length > 0 && (
        <div className="grid grid-cols-1 sm:grid-cols-2 gap-2.5">
          {results.map((artist) => {
            const isFollowing = followedSet.has(artist.id);
            return (
              <div
                key={artist.id}
                className="kafal-card rounded-2xl p-3 flex items-center justify-between gap-3 border border-[var(--border-hairline)] hover:border-[var(--accent-primary)]/40 transition-colors"
              >
                <button
                  type="button"
                  onClick={() => onOpenArtist(artist)}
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
                  onClick={() => onFollowArtist(artist)}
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
            onFollowArtist(custom);
            onOpenArtist(custom);
          }}
          className="w-full kafal-card rounded-2xl p-3.5 flex items-center justify-between gap-3 border border-[var(--border-hairline)] hover:border-[var(--accent-primary)]/50 cursor-pointer kafal-press text-left"
        >
          <div className="flex items-center gap-3 min-w-0">
            <div className="w-10 h-10 rounded-full bg-[#FF3B5C]/12 text-[#E11D48] dark:text-[#FF3B5C] flex items-center justify-center shrink-0">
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
