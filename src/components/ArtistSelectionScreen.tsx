import React, { useEffect, useMemo, useRef, useState } from 'react';
import { ArrowLeft, ArrowRight, Check, Music2, Search, X } from 'lucide-react';
import { ArtistProfile } from '../data/tracks';
import { ARTIST_EXTENDED_META } from '../data/cultureAndMediaData';
import {
  ARTIST_PICKER_GROUPS,
  CustomLanguageEntry,
  LanguageId,
  MULTI_LANGUAGE_ARTIST_META,
  artistMatchesLanguageId,
  artistMatchesSelectedLanguages,
  getArtistLanguageId,
  getArtistLanguageLabel,
  getLanguageEntry,
  normalizeLanguageId,
} from '../data/multiLanguageCatalog';
import { extractCleanYouTubeId } from '../utils/artworkFallback';
import { ArtistPortraitAvatar } from './ArtistPortraitAvatar';

interface ArtistSelectionScreenProps {
  variant?: 'onboarding' | 'modal';
  selectedLanguages: LanguageId[];
  customLanguages?: CustomLanguageEntry[];
  allArtists: ArtistProfile[];
  initialSelectedArtists?: string[];
  onConfirm: (selectedArtistIds: string[]) => void;
  onBack?: () => void;
  onClose?: () => void;
}

const EXCLUDED_SYNTHETIC_ARTIST_RE =
  /^(?:new-wave-2026|regional-collective-)/i;

export const ArtistSelectionScreen: React.FC<ArtistSelectionScreenProps> = ({
  variant = 'onboarding',
  selectedLanguages,
  customLanguages = [],
  allArtists,
  initialSelectedArtists = [],
  onConfirm,
  onBack,
  onClose,
}) => {
  const [searchQuery, setSearchQuery] = useState('');
  const [activeLangFilter, setActiveLangFilter] = useState<'all' | LanguageId>(
    'all'
  );

  // Normalized active language IDs
  const normalizedLanguages = useMemo(
    () =>
      Array.from(
        new Set(
          (selectedLanguages || [])
            .map((id) => normalizeLanguageId(id))
            .filter(Boolean)
        )
      ),
    [selectedLanguages]
  );

  // Build language filter pills strictly from selectedLanguages
  const languageFilterPills = useMemo(() => {
    return normalizedLanguages.map((langId) => {
      const entry = getLanguageEntry(langId, customLanguages);
      return {
        id: langId,
        label: entry?.shortLabel || entry?.name || langId,
      };
    });
  }, [normalizedLanguages, customLanguages]);

  // Build ordered verified artist pool strictly scoped to selectedLanguages
  const scopedArtists = useMemo(() => {
    const artistById = new Map<string, ArtistProfile>();
    for (const artist of allArtists) {
      if (!artist?.id || EXCLUDED_SYNTHETIC_ARTIST_RE.test(artist.id)) continue;
      artistById.set(artist.id, artist);
    }

    const ordered: ArtistProfile[] = [];
    const seen = new Set<string>();

    const pushIfValid = (artist?: ArtistProfile | null) => {
      if (!artist || !artist.id || seen.has(artist.id)) return;
      if (EXCLUDED_SYNTHETIC_ARTIST_RE.test(artist.id)) return;
      seen.add(artist.id);
      ordered.push(artist);
    };

    // 1. Prioritized chart grid order from ARTIST_PICKER_GROUPS for every selected language
    for (const langId of normalizedLanguages) {
      const groupIds = ARTIST_PICKER_GROUPS[langId] || [];
      for (const id of groupIds) {
        pushIfValid(artistById.get(id));
      }
    }

    // 2. Append any remaining catalog artists matching selectedLanguages
    for (const artist of allArtists) {
      if (
        artistMatchesSelectedLanguages(artist, normalizedLanguages) &&
        !seen.has(artist.id)
      ) {
        pushIfValid(artist);
      }
    }

    return ordered;
  }, [allArtists, normalizedLanguages]);

  const scopedIdSet = useMemo(
    () => new Set(scopedArtists.map((a) => a.id)),
    [scopedArtists]
  );

  // Selected IDs initialized strictly inside the active language pool
  const [draftSelectedIds, setDraftSelectedIds] = useState<string[]>(() =>
    Array.from(
      new Set((initialSelectedArtists || []).filter((id) => scopedIdSet.has(id)))
    )
  );
  const [lastTappedArtistId, setLastTappedArtistId] = useState<string | null>(
    () => {
      const validInitial = (initialSelectedArtists || []).filter((id) =>
        scopedIdSet.has(id)
      );
      return validInitial[validInitial.length - 1] || null;
    }
  );

  const initialKey = useMemo(
    () => (initialSelectedArtists || []).join('|'),
    [initialSelectedArtists]
  );
  const prevInitialKeyRef = useRef<string>(initialKey);

  // Prune out-of-scope IDs if languages change; only re-seed from prop if initialSelectedArtists itself changed
  useEffect(() => {
    const initialChanged = prevInitialKeyRef.current !== initialKey;
    prevInitialKeyRef.current = initialKey;
    if (initialChanged) {
      setDraftSelectedIds(
        Array.from(
          new Set(
            (initialSelectedArtists || []).filter((id) => scopedIdSet.has(id))
          )
        )
      );
      return;
    }
    setDraftSelectedIds((prev) => prev.filter((id) => scopedIdSet.has(id)));
  }, [scopedIdSet, initialKey, initialSelectedArtists]);

  // Guarantee unique non-duplicated cover/videoId per artist tile (never recycle the same thumbnail across artists)
  const uniqueAvatarByArtistId = useMemo(() => {
    const usedVideoIds = new Set<string>();
    const usedCoverUrls = new Set<string>();
    const map = new Map<
      string,
      { photoVideoId?: string; coverImageUrl?: string; blockCollision: boolean }
    >();

    for (const artist of scopedArtists) {
      const ext =
        ARTIST_EXTENDED_META[artist.id] || MULTI_LANGUAGE_ARTIST_META[artist.id];
      const rawCover = (ext?.coverImageUrl || '').trim();
      const rawVid =
        extractCleanYouTubeId(artist.photoVideoId) ||
        extractCleanYouTubeId(rawCover) ||
        '';

      const vidCollision = rawVid ? usedVideoIds.has(rawVid) : false;
      const coverCollision = rawCover ? usedCoverUrls.has(rawCover) : false;

      if (vidCollision || coverCollision) {
        map.set(artist.id, {
          photoVideoId: '',
          coverImageUrl: '',
          blockCollision: true,
        });
      } else {
        if (rawVid) usedVideoIds.add(rawVid);
        if (rawCover) usedCoverUrls.add(rawCover);
        map.set(artist.id, {
          photoVideoId: rawVid || undefined,
          coverImageUrl: rawCover || undefined,
          blockCollision: false,
        });
      }
    }
    return map;
  }, [scopedArtists]);

  useEffect(() => {
    if (
      activeLangFilter !== 'all' &&
      !normalizedLanguages.includes(normalizeLanguageId(activeLangFilter))
    ) {
      setActiveLangFilter('all');
    }
  }, [activeLangFilter, normalizedLanguages]);

  const selectedSet = useMemo(
    () => new Set(draftSelectedIds),
    [draftSelectedIds]
  );

  const handleToggleArtist = (artistId: string) => {
    const alreadySelected = draftSelectedIds.includes(artistId);
    if (!alreadySelected) {
      setLastTappedArtistId(artistId);
    }
    setDraftSelectedIds((prev) =>
      prev.includes(artistId)
        ? prev.filter((id) => id !== artistId)
        : [...prev, artistId]
    );
  };

  // Dynamic same-language similarity bubbling + language filter + search filter
  const displayedArtists = useMemo(() => {
    const q = searchQuery.trim().toLowerCase();

    const filtered = scopedArtists.filter((artist) => {
      if (
        activeLangFilter !== 'all' &&
        !artistMatchesLanguageId(artist, activeLangFilter)
      ) {
        return false;
      }
      if (q) {
        const hay = [
          artist.name,
          artist.devanagariName || '',
          getArtistLanguageLabel(artist),
          artist.region || '',
          ...(artist.searchKeywords || []),
        ]
          .join(' ')
          .toLowerCase();
        if (!hay.includes(q)) return false;
      }
      return true;
    });

    if (draftSelectedIds.length === 0) {
      return filtered;
    }

    const artistById = new Map<string, ArtistProfile>();
    for (const a of scopedArtists) artistById.set(a.id, a);

    // Collect similarity scores for unselected artists from selected artists (weighted most toward last tapped)
    const similarityScoreMap = new Map<string, number>();
    const selectedLangSet = new Set<LanguageId>();

    draftSelectedIds.forEach((selId, orderIdx) => {
      const selProfile = artistById.get(selId);
      if (selProfile) {
        selectedLangSet.add(getArtistLanguageId(selProfile));
      }
      const meta =
        MULTI_LANGUAGE_ARTIST_META[selId] || ARTIST_EXTENDED_META[selId];
      const recencyBoost = selId === lastTappedArtistId ? 8 : 3 + orderIdx * 0.25;

      for (const relId of meta?.relatedArtistIds || []) {
        const relArtist = artistById.get(relId);
        if (!relArtist || selectedSet.has(relId)) continue;
        // Same-language similarity bubbling
        const selLang = selProfile ? getArtistLanguageId(selProfile) : null;
        const sameLang =
          selLang &&
          (artistMatchesLanguageId(relArtist, selLang) ||
            getArtistLanguageId(relArtist) === selLang);
        if (sameLang) {
          similarityScoreMap.set(
            relId,
            (similarityScoreMap.get(relId) || 0) + recencyBoost
          );
        }
      }
    });

    const lastTappedProfile = lastTappedArtistId
      ? artistById.get(lastTappedArtistId)
      : null;
    const lastTappedLang = lastTappedProfile
      ? getArtistLanguageId(lastTappedProfile)
      : null;

    const selectedItems: ArtistProfile[] = [];
    const unselectedItems: ArtistProfile[] = [];

    for (const artist of filtered) {
      if (selectedSet.has(artist.id)) {
        selectedItems.push(artist);
      } else {
        unselectedItems.push(artist);
      }
    }

    // Keep selected artists ordered by pick order so selection feels anchored
    const pickIndex = new Map<string, number>();
    draftSelectedIds.forEach((id, idx) => pickIndex.set(id, idx));
    selectedItems.sort(
      (a, b) => (pickIndex.get(a.id) ?? 0) - (pickIndex.get(b.id) ?? 0)
    );

    // Bubble related same-language artists to the top immediately after selected artists
    const baseIndex = new Map<string, number>();
    filtered.forEach((a, idx) => baseIndex.set(a.id, idx));

    unselectedItems.sort((a, b) => {
      const aSim = similarityScoreMap.get(a.id) || 0;
      const bSim = similarityScoreMap.get(b.id) || 0;
      const aSameLastLang =
        lastTappedLang && artistMatchesLanguageId(a, lastTappedLang) ? 1.5 : 0;
      const bSameLastLang =
        lastTappedLang && artistMatchesLanguageId(b, lastTappedLang) ? 1.5 : 0;
      const aLangMatch = selectedLangSet.has(getArtistLanguageId(a)) ? 0.5 : 0;
      const bLangMatch = selectedLangSet.has(getArtistLanguageId(b)) ? 0.5 : 0;

      const aTotal = aSim + aSameLastLang + aLangMatch;
      const bTotal = bSim + bSameLastLang + bLangMatch;
      if (Math.abs(bTotal - aTotal) > 0.01) {
        return bTotal - aTotal;
      }
      return (baseIndex.get(a.id) ?? 0) - (baseIndex.get(b.id) ?? 0);
    });

    return [...selectedItems, ...unselectedItems];
  }, [
    scopedArtists,
    activeLangFilter,
    searchQuery,
    draftSelectedIds,
    lastTappedArtistId,
    selectedSet,
  ]);

  const minRequired = Math.min(3, Math.max(0, scopedArtists.length));
  const selectedCount = draftSelectedIds.length;
  const canConfirm =
    scopedArtists.length === 0 || selectedCount >= minRequired;
  const remainingNeeded = Math.max(0, minRequired - selectedCount);

  return (
    <div
      data-artist-picker="true"
      className={
        variant === 'modal'
          ? 'fixed inset-0 z-[75] kafal-canvas kafal-text-primary flex flex-col overflow-y-auto'
          : 'min-h-dvh kafal-canvas kafal-text-primary flex flex-col'
      }
      role={variant === 'modal' ? 'dialog' : undefined}
      aria-modal={variant === 'modal' ? 'true' : undefined}
      aria-labelledby="artist-picker-heading"
    >
      {/* Top Bar */}
      <header className="sticky top-0 z-20 kafal-glass border-b kafal-hairline">
        <div className="w-full max-w-3xl mx-auto px-4 sm:px-6 pt-[max(0.875rem,env(safe-area-inset-top,0px))] pb-3 space-y-3">
          <div className="flex items-center justify-between gap-3">
            {variant === 'onboarding' && onBack ? (
              <button
                type="button"
                onClick={onBack}
                aria-label="Back to language selection"
                className="min-w-[44px] min-h-[44px] -ml-2 px-2.5 rounded-full inline-flex items-center gap-1.5 text-xs font-bold kafal-text-secondary hover:kafal-text-primary hover:bg-[var(--bg-elevated)] cursor-pointer kafal-press"
              >
                <ArrowLeft className="w-4 h-4 shrink-0" />
                <span>Languages</span>
              </button>
            ) : (
              <span className="text-[11px] font-bold uppercase tracking-wider text-[#E11D48] dark:text-[#FF3B5C]">
                Preferred Artists
              </span>
            )}

            <span className="text-xs font-bold kafal-text-secondary kafal-tabular">
              {selectedCount} selected
            </span>

            {variant === 'modal' && onClose ? (
              <button
                type="button"
                onClick={onClose}
                aria-label="Close artist selection"
                className="w-11 h-11 -mr-2 rounded-full flex items-center justify-center kafal-text-secondary hover:kafal-text-primary hover:bg-[var(--bg-elevated)] cursor-pointer kafal-press"
              >
                <X className="w-5 h-5" />
              </button>
            ) : (
              <div className="w-11 shrink-0" aria-hidden="true" />
            )}
          </div>

          <div className="space-y-1">
            <h1
              id="artist-picker-heading"
              className="font-display font-extrabold text-2xl sm:text-[28px] tracking-tight kafal-text-primary leading-tight text-balance"
            >
              Choose 3 or more artists you like
            </h1>
            <p className="text-xs sm:text-sm kafal-text-secondary leading-relaxed">
              Tap an artist to bring similar voices in the same language to the top.
            </p>
          </div>

          {/* Search Input */}
          <div className="relative">
            <Search className="w-4 h-4 kafal-text-muted absolute left-3.5 top-1/2 -translate-y-1/2 pointer-events-none" />
            <input
              type="text"
              value={searchQuery}
              onChange={(e) => setSearchQuery(e.target.value)}
              placeholder="Search artists..."
              aria-label="Search artists"
              className="w-full min-h-[44px] pl-10 pr-10 py-2 rounded-2xl bg-[var(--bg-elevated)] border border-[var(--border-hairline)] text-sm kafal-text-primary placeholder:text-[var(--text-muted)] focus:outline-none focus-visible:ring-2 focus-visible:ring-[#FF3B5C]"
            />
            {searchQuery && (
              <button
                type="button"
                onClick={() => setSearchQuery('')}
                aria-label="Clear artist search"
                className="w-8 h-8 rounded-full flex items-center justify-center absolute right-1.5 top-1/2 -translate-y-1/2 kafal-text-muted hover:kafal-text-primary cursor-pointer"
              >
                <X className="w-4 h-4" />
              </button>
            )}
          </div>

          {/* Language Filter Pills */}
          {languageFilterPills.length > 0 && (
            <div
              role="tablist"
              aria-label="Filter artists by selected language"
              className="flex items-center gap-2 overflow-x-auto no-scrollbar pb-0.5 -mx-4 px-4 sm:mx-0 sm:px-0"
            >
              <button
                type="button"
                role="tab"
                aria-selected={activeLangFilter === 'all'}
                onClick={() => setActiveLangFilter('all')}
                className={`min-h-[36px] px-3.5 py-1.5 rounded-full text-xs font-bold whitespace-nowrap shrink-0 cursor-pointer transition-colors kafal-press ${
                  activeLangFilter === 'all'
                    ? 'bg-[#FF3B5C] text-white shadow-xs'
                    : 'bg-[var(--bg-elevated)] kafal-text-secondary hover:kafal-text-primary border border-[var(--border-hairline)]'
                }`}
              >
                All
              </button>
              {languageFilterPills.map((pill) => {
                const isActive = activeLangFilter === pill.id;
                return (
                  <button
                    key={pill.id}
                    type="button"
                    role="tab"
                    aria-selected={isActive}
                    onClick={() =>
                      setActiveLangFilter((prev) =>
                        prev === pill.id ? 'all' : pill.id
                      )
                    }
                    className={`min-h-[36px] px-3.5 py-1.5 rounded-full text-xs font-bold whitespace-nowrap shrink-0 cursor-pointer transition-colors kafal-press ${
                      isActive
                        ? 'bg-[#FF3B5C] text-white shadow-xs'
                        : 'bg-[var(--bg-elevated)] kafal-text-secondary hover:kafal-text-primary border border-[var(--border-hairline)]'
                    }`}
                  >
                    {pill.label}
                  </button>
                );
              })}
            </div>
          )}
        </div>
      </header>

      {/* 3-Column Circular Portrait Grid */}
      <main className="flex-1 w-full max-w-3xl mx-auto px-4 sm:px-6 pt-5 pb-36">
        {displayedArtists.length === 0 ? (
          <div className="kafal-card rounded-3xl p-8 text-center space-y-2.5">
            <div className="w-12 h-12 rounded-2xl kafal-elevated flex items-center justify-center mx-auto text-[#E11D48] dark:text-[#FF3B5C]">
              <Music2 className="w-6 h-6" />
            </div>
            <p className="font-display font-bold text-base kafal-text-primary">
              No matching artists found
            </p>
            <p className="text-xs kafal-text-secondary">
              {searchQuery
                ? `Try another spelling or clear "${searchQuery}".`
                : 'Continue to Explore to discover official releases in your selected languages.'}
            </p>
          </div>
        ) : (
          <div className="grid grid-cols-3 gap-x-3 gap-y-5 sm:gap-x-5 sm:gap-y-6">
            {displayedArtists.map((artist) => {
              const isSelected = selectedSet.has(artist.id);
              const langLabel = getArtistLanguageLabel(artist);
              return (
                <button
                  key={artist.id}
                  type="button"
                  aria-pressed={isSelected}
                  onClick={() => handleToggleArtist(artist.id)}
                  className="group flex flex-col items-center text-center gap-2 py-1 px-1 rounded-2xl cursor-pointer kafal-press focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-[#FF3B5C]"
                >
                  <div className="relative">
                    <div
                      className={`rounded-full p-[3px] transition-all duration-200 ${
                        isSelected
                          ? 'ring-[3px] ring-[#FF3B5C] bg-[#FF3B5C]/12 shadow-md'
                          : 'ring-1 ring-[var(--border-hairline)] group-hover:ring-[#FF3B5C]/60'
                      }`}
                    >
                      <ArtistPortraitAvatar
                        artist={
                          uniqueAvatarByArtistId.get(artist.id)?.blockCollision
                            ? { ...artist, photoVideoId: '' }
                            : artist
                        }
                        name={artist.name}
                        photoVideoId={
                          uniqueAvatarByArtistId.get(artist.id)?.photoVideoId
                        }
                        coverImageUrl={
                          uniqueAvatarByArtistId.get(artist.id)?.coverImageUrl
                        }
                        sizeClass="w-20 h-20 sm:w-24 sm:h-24"
                        ringClass="ring-0"
                        loading="lazy"
                      />
                    </div>

                    {isSelected && (
                      <span
                        aria-hidden="true"
                        className="absolute bottom-0.5 right-0.5 w-6 h-6 rounded-full bg-[#FF3B5C] text-white border-2 border-[var(--bg-canvas)] flex items-center justify-center shadow-sm"
                      >
                        <Check className="w-3.5 h-3.5 stroke-[3]" />
                      </span>
                    )}
                  </div>

                  <div className="w-full min-w-0 space-y-0.5">
                    <p
                      className={`text-xs sm:text-[13px] font-bold leading-snug line-clamp-2 ${
                        isSelected
                          ? 'text-[#E11D48] dark:text-[#FF3B5C]'
                          : 'kafal-text-primary'
                      }`}
                    >
                      {artist.name}
                    </p>
                    {normalizedLanguages.length > 1 && langLabel && (
                      <p className="text-[10.5px] font-medium kafal-text-muted truncate">
                        {langLabel}
                      </p>
                    )}
                  </div>
                </button>
              );
            })}
          </div>
        )}
      </main>

      {/* Sticky Bottom Primary CTA Bar */}
      <div className="fixed bottom-0 left-0 right-0 z-30 bg-surface border-t kafal-hairline">
        <div className="max-w-3xl mx-auto px-4 sm:px-6 py-3.5 pb-[max(0.875rem,env(safe-area-inset-bottom))] flex flex-col sm:flex-row sm:items-center sm:justify-between gap-2.5">
          <p className="text-xs kafal-text-secondary kafal-tabular">
            {scopedArtists.length === 0
              ? 'Custom language selected — discover official tracks in Explore.'
              : canConfirm
                ? `${selectedCount} ${
                    selectedCount === 1 ? 'artist' : 'artists'
                  } locked for your Explore feed & 2026 drops.`
                : `Pick ${remainingNeeded} more ${
                    remainingNeeded === 1 ? 'artist' : 'artists'
                  } to personalize your mix.`}
          </p>

          <button
            type="button"
            disabled={!canConfirm}
            onClick={() => onConfirm(draftSelectedIds)}
            className="w-full sm:w-auto sm:min-w-[230px] min-h-[48px] px-6 py-3 rounded-2xl bg-[#FF3B5C] hover:bg-[#e11d48] text-white text-sm font-bold flex items-center justify-center gap-2 shadow-md transition-all cursor-pointer kafal-press disabled:opacity-45 disabled:cursor-not-allowed disabled:shadow-none focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-[#FF3B5C] focus-visible:ring-offset-2"
          >
            <span className="kafal-tabular">
              {variant === 'modal'
                ? `Save Artists · ${selectedCount} selected`
                : `Start Listening · ${selectedCount} selected`}
            </span>
            <ArrowRight className="w-4 h-4 shrink-0" />
          </button>
        </div>
      </div>
    </div>
  );
};
