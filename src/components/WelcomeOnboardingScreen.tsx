import React, { useMemo, useState } from 'react';
import { ArrowRight, Mountain } from 'lucide-react';
import { ArtistProfile } from '../data/tracks';
import {
  CustomLanguageEntry,
  LanguageId,
  MULTI_LANGUAGE_ARTISTS,
  artistMatchesSelectedLanguages,
} from '../data/multiLanguageCatalog';
import { LanguageMultiSelectPicker } from './LanguageMultiSelectPicker';
import { ArtistSelectionScreen } from './ArtistSelectionScreen';

interface WelcomeOnboardingScreenProps {
  initialLanguages?: LanguageId[];
  initialSelectedArtists?: string[];
  customLanguages?: CustomLanguageEntry[];
  allArtists?: ArtistProfile[];
  onComplete: (
    selectedLanguages: LanguageId[],
    selectedArtists: string[],
    addedCustomArtists?: ArtistProfile[]
  ) => void;
}

export const WelcomeOnboardingScreen: React.FC<
  WelcomeOnboardingScreenProps
> = ({
  initialLanguages = [],
  initialSelectedArtists = [],
  customLanguages = [],
  allArtists = MULTI_LANGUAGE_ARTISTS,
  onComplete,
}) => {
  const [step, setStep] = useState<'languages' | 'artists'>('languages');
  const [draftLanguages, setDraftLanguages] =
    useState<LanguageId[]>(initialLanguages);
  const [draftArtists, setDraftArtists] = useState<string[]>(
    initialSelectedArtists
  );
  const [draftCustomArtists, setDraftCustomArtists] = useState<ArtistProfile[]>(
    []
  );

  // Merge catalog artists with any live-searched custom artists added during onboarding
  const mergedArtists = useMemo(() => {
    if (draftCustomArtists.length === 0) return allArtists;
    const map = new Map<string, ArtistProfile>();
    for (const a of allArtists) {
      if (a?.id) map.set(a.id, a);
    }
    for (const a of draftCustomArtists) {
      if (a?.id && !map.has(a.id)) map.set(a.id, a);
    }
    return Array.from(map.values());
  }, [allArtists, draftCustomArtists]);

  const pruneArtistsForLanguages = (
    artistIds: string[],
    languages: LanguageId[]
  ): string[] => {
    if (!artistIds.length || !languages.length) return [];
    const byId = new Map<string, ArtistProfile>();
    for (const artist of mergedArtists) {
      if (artist?.id) byId.set(artist.id, artist);
    }
    const customIdSet = new Set(draftCustomArtists.map((a) => a.id));
    return Array.from(
      new Set(
        artistIds.filter((id) => {
          if (customIdSet.has(id)) return true;
          const profile = byId.get(id);
          return (
            !!profile && artistMatchesSelectedLanguages(profile, languages)
          );
        })
      )
    );
  };

  const handleChangeDraftLanguages = (nextLanguages: LanguageId[]) => {
    setDraftLanguages(nextLanguages);
    setDraftArtists((prev) => pruneArtistsForLanguages(prev, nextLanguages));
  };

  const selectedCount = draftLanguages.length;
  const canContinue = selectedCount > 0;

  if (step === 'artists') {
    return (
      <ArtistSelectionScreen
        variant="onboarding"
        selectedLanguages={draftLanguages}
        customLanguages={customLanguages}
        allArtists={mergedArtists}
        initialSelectedArtists={draftArtists}
        onBack={() => setStep('languages')}
        onConfirm={(pickedArtists, addedCustomArtists = []) => {
          // Keep every artist the user explicitly picked (including cross-language & live-searched artists)
          const uniquePicked = Array.from(new Set(pickedArtists));
          const mergedCustomMap = new Map<string, ArtistProfile>();
          for (const a of draftCustomArtists) {
            if (a?.id) mergedCustomMap.set(a.id, a);
          }
          for (const a of addedCustomArtists) {
            if (a?.id) mergedCustomMap.set(a.id, a);
          }
          const finalCustomArtists = Array.from(mergedCustomMap.values()).filter(
            (a) => uniquePicked.includes(a.id)
          );
          setDraftCustomArtists(finalCustomArtists);
          setDraftArtists(uniquePicked);
          onComplete(draftLanguages, uniquePicked, finalCustomArtists);
        }}
      />
    );
  }

  return (
    <div
      data-welcome-screen="true"
      className="min-h-dvh kafal-canvas kafal-text-primary flex flex-col"
    >
      {/* Clean Minimal Brand Bar */}
      <header className="w-full max-w-3xl mx-auto px-4 sm:px-6 kafal-safe-header sm:pt-8 pb-2 flex items-center justify-between gap-2.5">
        <div className="flex items-center gap-2.5 min-w-0">
          <div className="w-10 h-10 rounded-xl kafal-btn-primary flex items-center justify-center shrink-0 shadow-sm">
            <Mountain className="w-5 h-5" />
          </div>
          <div className="min-w-0">
            <div className="flex items-baseline gap-1.5">
              <span className="font-display font-extrabold text-base tracking-tight kafal-text-primary leading-none">
                Kafal FM
              </span>
              <span className="font-devanagari text-xs font-bold kafal-accent-text leading-none">
                काफल
              </span>
            </div>
            <p className="text-[11px] font-medium kafal-text-muted mt-0.5">
              Fresh Music in Your Languages
            </p>
          </div>
        </div>
        <span className="text-[11px] font-bold uppercase tracking-wider text-[#E11D48] dark:text-[#FF3B5C] kafal-tabular shrink-0">
          Step 1 of 2
        </span>
      </header>

      {/* Main Material 3 Onboarding Container */}
      <main className="flex-1 w-full max-w-3xl mx-auto px-4 sm:px-6 pt-4 sm:pt-6 pb-36 flex flex-col gap-5 animate-fade-in-up">
        <div className="space-y-2">
          <h1 className="font-display font-extrabold text-2xl sm:text-3xl tracking-tight kafal-text-primary leading-tight text-balance">
            What languages do you listen to?
          </h1>
          <p className="text-sm sm:text-[15px] kafal-text-secondary leading-relaxed max-w-2xl">
            Pick 3 languages you love (or at least 1). Next, you&apos;ll choose 3
            favorite artists so Explore shows personalized picks &amp; fresh releases right away.
          </p>
        </div>

        <section
          aria-label="Choose your listening languages"
          className="kafal-card rounded-3xl p-4 sm:p-6 shadow-sm"
        >
          <LanguageMultiSelectPicker
            selectedLanguages={draftLanguages}
            customLanguages={customLanguages}
            onChangeSelected={handleChangeDraftLanguages}
            showBulkActions={false}
            listMaxHeightClass="max-h-[48dvh] sm:max-h-[380px]"
            emptySelectionHint="Select at least 1 language below to personalize Kafal FM."
          />
        </section>
      </main>

      {/* Sticky Bottom Primary CTA Bar */}
      <div className="fixed bottom-0 left-0 right-0 z-30 bg-surface border-t kafal-hairline">
        <div className="max-w-3xl mx-auto px-4 sm:px-6 py-3.5 pb-[max(0.875rem,env(safe-area-inset-bottom))] flex flex-col sm:flex-row sm:items-center sm:justify-between gap-2.5">
          <p className="text-xs kafal-text-secondary hidden sm:block">
            {canContinue
              ? draftLanguages.length >= 3
                ? 'Next: Pick 3 favorite artists in your chosen languages.'
                : `Pick ${3 - draftLanguages.length} more for richer mixes, or continue to choose 3 artists.`
              : 'Pick 3 languages (or at least 1) to continue.'}
          </p>
          <button
            type="button"
            onClick={() => {
              if (!canContinue) return;
              setStep('artists');
            }}
            disabled={!canContinue}
            className="w-full sm:w-auto sm:min-w-[240px] min-h-[48px] px-6 py-3 rounded-2xl bg-[#FF3B5C] hover:bg-[#e11d48] text-white text-sm font-bold flex items-center justify-center gap-2 shadow-md transition-all cursor-pointer kafal-press disabled:opacity-45 disabled:cursor-not-allowed disabled:shadow-none focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-[#FF3B5C] focus-visible:ring-offset-2"
          >
            <span className="kafal-tabular">
              Continue · {selectedCount} selected
            </span>
            <ArrowRight className="w-4 h-4 shrink-0" />
          </button>
        </div>
      </div>
    </div>
  );
};
