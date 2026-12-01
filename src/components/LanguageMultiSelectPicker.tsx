import React, { useMemo, useState } from 'react';
import { AlertCircle, Check, Plus, Search, X } from 'lucide-react';
import {
  CustomLanguageEntry,
  LanguageId,
  LanguageRegistryEntry,
  getLanguageEntry,
  normalizeLanguageId,
  searchLanguages,
} from '../data/multiLanguageCatalog';

export type FlatLanguageCategoryId =
  | 'all'
  | 'indian-regional'
  | 'north-himalayan'
  | 'south'
  | 'global';

const FLAT_CATEGORY_CHIPS: Array<{
  id: FlatLanguageCategoryId;
  label: string;
}> = [
  { id: 'all', label: 'All' },
  { id: 'indian-regional', label: 'Indian Regional' },
  { id: 'north-himalayan', label: 'North & Himalayan' },
  { id: 'south', label: 'South' },
  { id: 'global', label: 'Global' },
];

const NORTH_HIMALAYAN_IDS = new Set<string>([
  'garhwali',
  'kumaoni',
  'jaunsari',
  'himachali',
  'dogri',
  'nepali',
  'ladakhi',
  'kashmiri',
  'hindi',
  'punjabi',
  'haryanvi',
  'bhojpuri',
  'rajasthani',
  'urdu',
  'maithili',
]);

const SOUTH_IDS = new Set<string>([
  'tamil',
  'telugu',
  'kannada',
  'malayalam',
  'konkani',
]);

const INDIAN_REGIONAL_IDS = new Set<string>([
  'hindi',
  'punjabi',
  'garhwali',
  'kumaoni',
  'jaunsari',
  'himachali',
  'dogri',
  'ladakhi',
  'kashmiri',
  'haryanvi',
  'bhojpuri',
  'rajasthani',
  'marathi',
  'gujarati',
  'urdu',
  'bengali',
  'assamese',
  'odia',
  'maithili',
  'tamil',
  'telugu',
  'kannada',
  'malayalam',
  'konkani',
]);

const GLOBAL_IDS = new Set<string>([
  'english',
  'spanish',
  'korean',
  'japanese',
  'french',
  'arabic',
  'nepali',
]);

function matchesFlatCategory(
  entry: LanguageRegistryEntry,
  category: FlatLanguageCategoryId
): boolean {
  if (category === 'all') return true;
  if (category === 'north-himalayan') return NORTH_HIMALAYAN_IDS.has(entry.id);
  if (category === 'south') return SOUTH_IDS.has(entry.id);
  if (category === 'indian-regional') {
    return INDIAN_REGIONAL_IDS.has(entry.id) || entry.category === 'indian-regional';
  }
  if (category === 'global') {
    return (
      GLOBAL_IDS.has(entry.id) ||
      entry.category === 'global' ||
      Boolean(entry.isCustom)
    );
  }
  return true;
}

interface LanguageMultiSelectPickerProps {
  selectedLanguages: LanguageId[];
  customLanguages?: CustomLanguageEntry[];
  onChangeSelected: (next: LanguageId[]) => void;
  showBulkActions?: boolean;
  minSelected?: number;
  onAddCustomLanguage?: (name: string) => CustomLanguageEntry | null;
  onRemoveCustomLanguage?: (languageId: LanguageId) => void;
  listMaxHeightClass?: string;
  emptySelectionHint?: string;
}

export const LanguageMultiSelectPicker: React.FC<
  LanguageMultiSelectPickerProps
> = ({
  selectedLanguages,
  customLanguages = [],
  onChangeSelected,
  showBulkActions = false,
  minSelected = 0,
  onAddCustomLanguage,
  onRemoveCustomLanguage,
  listMaxHeightClass = 'max-h-[360px]',
  emptySelectionHint,
}) => {
  const [query, setQuery] = useState('');
  const [activeCategory, setActiveCategory] =
    useState<FlatLanguageCategoryId>('all');
  const [guardNotice, setGuardNotice] = useState<string | null>(null);
  const [pendingClearConfirm, setPendingClearConfirm] = useState(false);

  const normalizedSelected = useMemo(
    () =>
      Array.from(
        new Set(selectedLanguages.map((id) => normalizeLanguageId(id)))
      ),
    [selectedLanguages]
  );

  const selectedSet = useMemo(
    () => new Set(normalizedSelected),
    [normalizedSelected]
  );

  // Exclude the parent umbrella 'pahadi' meta-entry so every language is flat (no nesting)
  const flatVisibleLanguages = useMemo(() => {
    const trimmed = query.trim();
    const searched = searchLanguages(trimmed, {
      selectedIds: normalizedSelected,
      customLanguages,
    }).filter((entry) => entry.id !== 'pahadi');

    if (trimmed) {
      return searched;
    }
    return searched.filter((entry) => matchesFlatCategory(entry, activeCategory));
  }, [query, activeCategory, normalizedSelected, customLanguages]);

  const selectedEntries = useMemo(
    () =>
      normalizedSelected.map((id) => {
        const entry = getLanguageEntry(id, customLanguages);
        return {
          id,
          label: entry?.shortLabel || entry?.name || id,
        };
      }),
    [normalizedSelected, customLanguages]
  );

  const visibleCountLabel = useMemo(() => {
    const count = flatVisibleLanguages.length;
    const noun = count === 1 ? 'language' : 'languages';
    if (query.trim()) {
      return `${count} matching ${noun}`;
    }
    switch (activeCategory) {
      case 'indian-regional':
        return `${count} Indian Regional ${noun}`;
      case 'north-himalayan':
        return `${count} North & Himalayan ${noun}`;
      case 'south':
        return `${count} South ${noun}`;
      case 'global':
        return `${count} Global ${noun}`;
      default:
        return `${count} ${noun}`;
    }
  }, [flatVisibleLanguages.length, query, activeCategory]);

  const allVisibleSelected = useMemo(
    () =>
      flatVisibleLanguages.length > 0 &&
      flatVisibleLanguages.every((lang) => selectedSet.has(lang.id)),
    [flatVisibleLanguages, selectedSet]
  );

  const primaryActiveEntry = selectedEntries[0] || null;

  const handleToggle = (id: LanguageId) => {
    const norm = normalizeLanguageId(id);
    setPendingClearConfirm(false);
    if (selectedSet.has(norm)) {
      if (minSelected > 0 && normalizedSelected.length <= minSelected) {
        setGuardNotice(
          'Keep at least 1 active language so Kafal FM can populate your feed. Select another language first before removing this one.'
        );
        return;
      }
      setGuardNotice(null);
      onChangeSelected(normalizedSelected.filter((item) => item !== norm));
    } else {
      setGuardNotice(null);
      onChangeSelected([...normalizedSelected, norm]);
    }
  };

  const handleSelectAllVisible = () => {
    setGuardNotice(null);
    setPendingClearConfirm(false);
    const merged = Array.from(
      new Set([
        ...normalizedSelected,
        ...flatVisibleLanguages.map((lang) => lang.id),
      ])
    );
    onChangeSelected(merged);
  };

  const handleClearAll = () => {
    if (minSelected > 0) {
      if (normalizedSelected.length <= minSelected) {
        setPendingClearConfirm(false);
        setGuardNotice(
          'At least 1 listening language must stay active. Add another language first if you want to switch.'
        );
        return;
      }
      setGuardNotice(null);
      setPendingClearConfirm(true);
      return;
    }
    setGuardNotice(null);
    setPendingClearConfirm(false);
    onChangeSelected([]);
  };

  const handleConfirmClearToPrimary = () => {
    const keepId = normalizedSelected[0];
    setPendingClearConfirm(false);
    setGuardNotice(null);
    if (keepId) {
      onChangeSelected([keepId]);
    }
  };

  return (
    <div className="space-y-4">
      {/* Search Bar */}
      <div className="relative">
        <Search
          className="w-4 h-4 kafal-text-muted absolute left-3.5 top-1/2 -translate-y-1/2 pointer-events-none"
          aria-hidden="true"
        />
        <input
          type="search"
          value={query}
          onChange={(e) => setQuery(e.target.value)}
          placeholder="Search language or native script..."
          aria-label="Search languages by English name or native script"
          className="w-full min-h-[46px] pl-10 pr-10 py-2.5 rounded-2xl bg-[var(--bg-elevated)] border border-[var(--border-hairline)] text-sm kafal-text-primary placeholder:text-[var(--text-muted)] placeholder:text-ellipsis focus:outline-none focus-visible:ring-2 focus-visible:ring-[var(--accent-primary)] transition-colors"
        />
        {query && (
          <button
            type="button"
            onClick={() => setQuery('')}
            aria-label="Clear search"
            className="absolute right-1.5 top-1/2 -translate-y-1/2 w-9 h-9 rounded-full flex items-center justify-center kafal-text-muted hover:kafal-text-primary cursor-pointer"
          >
            <X className="w-4 h-4" />
          </button>
        )}
      </div>

      {/* Category Filter Chips */}
      <div
        role="tablist"
        aria-label="Language categories"
        className="flex items-center gap-2 overflow-x-auto no-scrollbar pb-0.5"
      >
        {FLAT_CATEGORY_CHIPS.map((chip) => {
          const isActive = !query.trim() && activeCategory === chip.id;
          return (
            <button
              key={chip.id}
              type="button"
              role="tab"
              aria-selected={isActive}
              onClick={() => {
                setQuery('');
                setActiveCategory(chip.id);
              }}
              className={`min-h-[40px] px-3.5 py-2 rounded-full text-xs font-semibold whitespace-nowrap shrink-0 transition-colors cursor-pointer kafal-press focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-[var(--accent-primary)] ${
                isActive
                  ? 'kafal-btn-primary shadow-sm'
                  : 'bg-[var(--bg-elevated)] kafal-text-secondary hover:kafal-text-primary border border-[var(--border-hairline)]'
              }`}
            >
              {chip.label}
            </button>
          );
        })}
      </div>

      {/* Removable Selected Chips Row */}
      {selectedEntries.length > 0 ? (
        <div
          aria-label="Selected languages"
          className="flex items-center gap-1.5 flex-wrap"
        >
          {selectedEntries.map((item) => (
            <span
              key={item.id}
              className="inline-flex items-center gap-1 pl-3 pr-1.5 py-1 rounded-full bg-[var(--bg-active-card)] border border-[var(--accent-primary)]/35 text-xs font-semibold kafal-text-primary"
            >
              <span>{item.label}</span>
              <button
                type="button"
                onClick={() => handleToggle(item.id)}
                aria-label={`Remove ${item.label}`}
                className="w-6 h-6 rounded-full flex items-center justify-center kafal-text-muted hover:kafal-text-primary hover:bg-[var(--bg-elevated)] transition-colors cursor-pointer"
              >
                <X className="w-3.5 h-3.5" />
              </button>
            </span>
          ))}
        </div>
      ) : emptySelectionHint ? (
        <p className="text-xs kafal-text-muted px-0.5">{emptySelectionHint}</p>
      ) : null}

      {/* Count + Optional Select All / Clear Row */}
      <div className="flex items-center justify-between gap-3 px-0.5">
        <p className="text-xs font-medium kafal-text-secondary kafal-tabular">
          {visibleCountLabel}
          {query.trim() ? (
            <span className="kafal-text-muted">
              {' '}
              for &ldquo;{query.trim()}&rdquo;
            </span>
          ) : null}
        </p>

        {showBulkActions && (
          <div className="flex items-center gap-1.5 shrink-0">
            <button
              type="button"
              onClick={handleSelectAllVisible}
              disabled={flatVisibleLanguages.length === 0 || allVisibleSelected}
              className="min-h-[36px] px-2.5 py-1 rounded-lg text-xs font-semibold kafal-accent-text hover:bg-[var(--bg-elevated)] disabled:opacity-40 disabled:cursor-not-allowed transition-colors cursor-pointer"
            >
              Select all
            </button>
            <span aria-hidden="true" className="kafal-text-muted text-xs">
              ·
            </span>
            <button
              type="button"
              onClick={handleClearAll}
              disabled={normalizedSelected.length === 0}
              className="min-h-[36px] px-2.5 py-1 rounded-lg text-xs font-semibold kafal-text-secondary hover:kafal-text-primary hover:bg-[var(--bg-elevated)] disabled:opacity-40 disabled:cursor-not-allowed transition-colors cursor-pointer"
            >
              Clear
            </button>
          </div>
        )}
      </div>

      {/* Inline Guard Prompt / Warning (Prevents accidentally leaving 0 active languages) */}
      {pendingClearConfirm && primaryActiveEntry && (
        <div
          role="alert"
          className="rounded-2xl p-3.5 bg-[var(--bg-active-card)] border border-[var(--accent-primary)]/40 flex flex-col sm:flex-row sm:items-center justify-between gap-3"
        >
          <div className="flex items-start gap-2.5 min-w-0">
            <AlertCircle className="w-4 h-4 kafal-accent-text shrink-0 mt-0.5" />
            <p className="text-xs kafal-text-primary leading-relaxed">
              At least 1 listening language must stay active. Keep only{' '}
              <strong className="font-bold">{primaryActiveEntry.label}</strong>{' '}
              and remove the other {normalizedSelected.length - 1}?
            </p>
          </div>
          <div className="flex items-center gap-2 shrink-0 self-end sm:self-center">
            <button
              type="button"
              onClick={() => setPendingClearConfirm(false)}
              className="min-h-[36px] px-3 py-1.5 rounded-xl bg-[var(--bg-elevated)] text-xs font-semibold kafal-text-secondary hover:kafal-text-primary cursor-pointer"
            >
              Cancel
            </button>
            <button
              type="button"
              onClick={handleConfirmClearToPrimary}
              className="min-h-[36px] px-3 py-1.5 rounded-xl kafal-btn-primary text-xs font-semibold cursor-pointer"
            >
              Keep {primaryActiveEntry.label}
            </button>
          </div>
        </div>
      )}

      {guardNotice && (
        <div
          role="alert"
          className="rounded-2xl px-3.5 py-2.5 bg-amber-500/12 border border-amber-500/35 flex items-start justify-between gap-2.5 text-xs text-amber-900 dark:text-amber-200"
        >
          <div className="flex items-start gap-2 min-w-0">
            <AlertCircle className="w-4 h-4 shrink-0 mt-0.5 text-amber-600 dark:text-amber-400" />
            <p className="leading-relaxed">{guardNotice}</p>
          </div>
          <button
            type="button"
            onClick={() => setGuardNotice(null)}
            aria-label="Dismiss warning"
            className="w-6 h-6 rounded-full flex items-center justify-center hover:bg-black/10 dark:hover:bg-white/10 shrink-0 cursor-pointer"
          >
            <X className="w-3.5 h-3.5" />
          </button>
        </div>
      )}

      {/* Flat Multi-Select Checkbox List (No nesting, no colored dots) */}
      {flatVisibleLanguages.length > 0 ? (
        <div
          role="group"
          aria-label="Available languages"
          className={`grid grid-cols-1 sm:grid-cols-2 gap-2 ${listMaxHeightClass} overflow-y-auto pr-0.5`}
        >
          {flatVisibleLanguages.map((lang) => {
            const isSelected = selectedSet.has(lang.id);
            const hasDistinctNative =
              Boolean(lang.nativeName) &&
              lang.nativeName!.toLowerCase() !== lang.name.toLowerCase();

            return (
              <div
                key={lang.id}
                className={`flex items-stretch rounded-2xl border transition-colors ${
                  isSelected
                    ? 'bg-[var(--bg-active-card)] border-[var(--accent-primary)]'
                    : 'bg-[var(--bg-elevated)]/65 border-[var(--border-hairline)] hover:border-[var(--border-ink)]'
                }`}
              >
                <button
                  type="button"
                  role="checkbox"
                  aria-checked={isSelected}
                  onClick={() => handleToggle(lang.id)}
                  className="flex-1 min-w-0 min-h-[54px] px-3.5 py-2.5 text-left flex items-center gap-3 cursor-pointer focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-[var(--accent-primary)] rounded-2xl"
                >
                  {/* Material 3 Checkbox */}
                  <span
                    aria-hidden="true"
                    className={`w-5 h-5 rounded-md border-2 flex items-center justify-center shrink-0 transition-colors ${
                      isSelected
                        ? 'bg-[var(--accent-primary)] border-[var(--accent-primary)] text-white dark:text-[#0c161d]'
                        : 'border-[var(--border-ink)] bg-transparent'
                    }`}
                  >
                    {isSelected && <Check className="w-3.5 h-3.5 stroke-[3]" />}
                  </span>

                  {/* Language Name + Native Script & Region */}
                  <div className="min-w-0 flex-1">
                    <div className="flex items-baseline gap-2 min-w-0">
                      <span className="text-sm font-semibold kafal-text-primary truncate">
                        {lang.name}
                      </span>
                      {hasDistinctNative && (
                        <span className="text-xs kafal-text-secondary truncate shrink-0">
                          {lang.nativeName}
                        </span>
                      )}
                    </div>
                    <p className="text-[11.5px] kafal-text-muted truncate mt-0.5">
                      {lang.originRegion}
                    </p>
                  </div>
                </button>

                {lang.isCustom && onRemoveCustomLanguage && (
                  <button
                    type="button"
                    onClick={() => onRemoveCustomLanguage(lang.id)}
                    aria-label={`Remove custom language ${lang.name}`}
                    title={`Remove ${lang.name}`}
                    className="px-3 flex items-center justify-center kafal-text-muted hover:text-red-500 cursor-pointer shrink-0"
                  >
                    <X className="w-4 h-4" />
                  </button>
                )}
              </div>
            );
          })}
        </div>
      ) : (
        <div className="py-8 px-4 rounded-2xl bg-[var(--bg-elevated)]/60 border border-[var(--border-hairline)] text-center space-y-2.5">
          <p className="text-sm font-semibold kafal-text-primary">
            No matching language found
          </p>
          <p className="text-xs kafal-text-secondary max-w-sm mx-auto">
            Try searching by English name, native script, or region
            {onAddCustomLanguage
              ? ' — or add it as a custom language below.'
              : '.'}
          </p>
          {query.trim() && onAddCustomLanguage && (
            <button
              type="button"
              onClick={() => {
                const created = onAddCustomLanguage(query.trim());
                if (created) {
                  setQuery('');
                  setActiveCategory('all');
                }
              }}
              className="mt-1 inline-flex items-center gap-1.5 min-h-[42px] px-4 py-2 rounded-xl kafal-btn-primary text-xs font-semibold cursor-pointer"
            >
              <Plus className="w-3.5 h-3.5" />
              <span>Add &ldquo;{query.trim()}&rdquo;</span>
            </button>
          )}
        </div>
      )}
    </div>
  );
};
