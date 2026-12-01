import React, { useState } from 'react';
import { ArrowRight, Mountain } from 'lucide-react';
import {
  CustomLanguageEntry,
  LanguageId,
} from '../data/multiLanguageCatalog';
import { LanguageMultiSelectPicker } from './LanguageMultiSelectPicker';

interface WelcomeOnboardingScreenProps {
  initialLanguages?: LanguageId[];
  customLanguages?: CustomLanguageEntry[];
  onComplete: (selectedLanguages: LanguageId[]) => void;
}

export const WelcomeOnboardingScreen: React.FC<
  WelcomeOnboardingScreenProps
> = ({ initialLanguages = [], customLanguages = [], onComplete }) => {
  const [draftLanguages, setDraftLanguages] =
    useState<LanguageId[]>(initialLanguages);

  const selectedCount = draftLanguages.length;
  const canStart = selectedCount > 0;

  const handleStart = () => {
    if (!canStart) return;
    onComplete(draftLanguages);
  };

  return (
    <div
      data-welcome-screen="true"
      className="min-h-dvh kafal-canvas kafal-text-primary flex flex-col"
    >
      {/* Clean Minimal Brand Bar */}
      <header className="w-full max-w-3xl mx-auto px-4 sm:px-6 pt-5 sm:pt-8 pb-2 flex items-center gap-2.5">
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
      </header>

      {/* Main Material 3 Onboarding Container */}
      <main className="flex-1 w-full max-w-3xl mx-auto px-4 sm:px-6 pt-4 sm:pt-6 pb-32 flex flex-col gap-5 animate-fade-in-up">
        <div className="space-y-2">
          <h1 className="font-display font-extrabold text-2xl sm:text-3xl tracking-tight kafal-text-primary leading-tight text-balance">
            What languages do you listen to?
          </h1>
          <p className="text-sm sm:text-[15px] kafal-text-secondary leading-relaxed max-w-2xl">
            Pick one or more languages. We&apos;ll remember your mix and always
            serve the latest tracks in your chosen languages.
          </p>
        </div>

        <section
          aria-label="Choose your listening languages"
          className="kafal-card rounded-3xl p-4 sm:p-6 shadow-sm"
        >
          <LanguageMultiSelectPicker
            selectedLanguages={draftLanguages}
            customLanguages={customLanguages}
            onChangeSelected={setDraftLanguages}
            showBulkActions={false}
            listMaxHeightClass="max-h-[48dvh] sm:max-h-[380px]"
            emptySelectionHint="Select at least 1 language below to personalize Kafal FM."
          />
        </section>
      </main>

      {/* Sticky Bottom Primary CTA Bar */}
      <div className="fixed bottom-0 left-0 right-0 z-30 kafal-glass border-t kafal-hairline">
        <div className="max-w-3xl mx-auto px-4 sm:px-6 py-3.5 pb-[max(0.875rem,env(safe-area-inset-bottom))] flex flex-col sm:flex-row sm:items-center sm:justify-between gap-2.5">
          <p className="text-xs kafal-text-secondary hidden sm:block">
            {canStart
              ? 'Your mix is saved on this device and can be updated anytime in Settings.'
              : 'Choose one or more languages to unlock your personalized feed.'}
          </p>
          <button
            type="button"
            onClick={handleStart}
            disabled={!canStart}
            className="w-full sm:w-auto sm:min-w-[240px] min-h-[48px] px-6 py-3 rounded-2xl kafal-btn-primary text-sm font-bold flex items-center justify-center gap-2 shadow-md transition-all cursor-pointer kafal-press disabled:opacity-45 disabled:cursor-not-allowed disabled:shadow-none focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-[var(--accent-primary)] focus-visible:ring-offset-2"
          >
            <span className="kafal-tabular">
              Start Listening · {selectedCount} selected
            </span>
            <ArrowRight className="w-4 h-4 shrink-0" />
          </button>
        </div>
      </div>
    </div>
  );
};
