import React, { useEffect, useMemo, useRef, useState } from 'react';
import { AnimatePresence, motion, useReducedMotion } from 'motion/react';
import {
  AlertCircle,
  Check,
  Disc3,
  FileUp,
  Link2,
  ListMusic,
  Loader2,
  Music2,
  Sparkles,
  Upload,
  X,
} from 'lucide-react';
import { LanguageId, Track } from '../data/tracks';
import {
  TasteDnaProfile,
  getSmartRecommendationsForCollection,
} from '../utils/playlistTasteAnalyzer';
import {
  ImportSourceApp,
  ImportedPlaylistCandidate,
  detectPlaylistImportUrl,
  formatSourceAppLabel,
  parseUniversalPlaylistInput,
  resolveImportedTracksAgainstCatalog,
} from '../utils/playlistTransfer';
import { SafeCoverImage } from './SafeCoverImage';
import { extractSpotifyPlaylistId } from '../services/spotifyAuth';
import { fetchAndImportSpotifyPlaylist } from '../services/spotifyImport';

export interface ImportPlaylistCompletePayload {
  playlistName: string;
  description: string;
  sourceApp: ImportSourceApp;
  coverUrl?: string;
  sourceUrl?: string;
  spotifyId?: string;
  tracks: Track[];
  newCustomTracks: Track[];
  moodTags?: string[];
  alsoLikeTracks: boolean;
  importKind: 'playlist' | 'recommendations';
}

export interface ImportPlaylistBatchPayload {
  playlistId: string;
  playlistName: string;
  description: string;
  moodTags?: string[];
  trackIds: string[];
  newCustomTracks: Track[];
  sourceApp: ImportSourceApp;
  spotifyId?: string;
  sourceUrl?: string;
  coverUrl?: string;
  batchTracks: Track[];
}

interface ImportPlaylistModalProps {
  isOpen: boolean;
  onClose: () => void;
  allTracks: Track[];
  selectedLanguages: LanguageId[];
  tasteDna?: TasteDnaProfile;
  onImportBatch?: (payload: ImportPlaylistBatchPayload) => Promise<void> | void;
  onImportComplete: (payload: ImportPlaylistCompletePayload) => void;
}

const SOURCE_CHIPS: Array<{ id: ImportSourceApp; label: string }> = [
  { id: 'spotify', label: 'Spotify' },
  { id: 'apple-music', label: 'Apple Music' },
  { id: 'youtube-music', label: 'YouTube Music' },
  { id: 'jiosaavn', label: 'JioSaavn' },
  { id: 'kafal-json', label: 'Kafal JSON / CSV' },
];

export const ImportPlaylistModal: React.FC<ImportPlaylistModalProps> = ({
  isOpen,
  onClose,
  allTracks,
  selectedLanguages,
  tasteDna,
  onImportBatch,
  onImportComplete,
}) => {
  const prefersReducedMotion = useReducedMotion();
  const fileInputRef = useRef<HTMLInputElement | null>(null);

  const [importKind, setImportKind] = useState<'playlist' | 'recommendations'>(
    'playlist'
  );
  const [preferredApp, setPreferredApp] = useState<ImportSourceApp>('spotify');
  const [urlInput, setUrlInput] = useState('');
  const [pasteText, setPasteText] = useState('');
  const [isFetchingUrl, setIsFetchingUrl] = useState(false);
  const [errorMessage, setErrorMessage] = useState<string | null>(null);

  // Parsed preview state
  const [candidate, setCandidate] = useState<ImportedPlaylistCandidate | null>(
    null
  );
  const [draftName, setDraftName] = useState('');
  const [draftDesc, setDraftDesc] = useState('');
  const [excludedIndices, setExcludedIndices] = useState<Set<number>>(
    () => new Set()
  );
  const [includeKafalRecommendations, setIncludeKafalRecommendations] =
    useState(true);
  const [alsoLikeImported, setAlsoLikeImported] = useState(false);
  const [fetchStage, setFetchStage] = useState<0 | 1 | 2>(0);
  const [fetchProgressText, setFetchProgressText] = useState<string | null>(null);
  const [previewFilter, setPreviewFilter] = useState<'all' | 'matched' | 'new'>('all');
  const [previewVisibleCount, setPreviewVisibleCount] = useState(40);
  const [batchImportState, setBatchImportState] = useState<{
    active: boolean;
    saved: number;
    total: number;
    batchIndex: number;
    totalBatches: number;
  } | null>(null);

  useEffect(() => {
    if (!isFetchingUrl) {
      setFetchStage(0);
      return;
    }
    setFetchStage(0);
    const t1 = window.setTimeout(() => setFetchStage(1), 650);
    const t2 = window.setTimeout(() => setFetchStage(2), 1650);
    return () => {
      window.clearTimeout(t1);
      window.clearTimeout(t2);
    };
  }, [isFetchingUrl]);

  const resetFormState = () => {
    setUrlInput('');
    setPasteText('');
    setErrorMessage(null);
    setCandidate(null);
    setDraftName('');
    setDraftDesc('');
    setExcludedIndices(new Set());
    setIsFetchingUrl(false);
    setFetchProgressText(null);
    setPreviewFilter('all');
    setPreviewVisibleCount(40);
    setBatchImportState(null);
  };

  const applyParsedCandidate = (parsed: ImportedPlaylistCandidate) => {
    setCandidate(parsed);
    setDraftName(
      importKind === 'recommendations' &&
        !/recommend|discover|mix/i.test(parsed.name)
        ? `${parsed.name} · Mix`
        : parsed.name
    );
    setDraftDesc(parsed.description);
    setExcludedIndices(new Set());
    setErrorMessage(null);
  };

  const handleFetchFromUrl = async (e?: React.FormEvent) => {
    if (e) e.preventDefault();
    const cleanUrl = urlInput.trim();
    if (!cleanUrl) {
      setErrorMessage('Paste a public Spotify, Apple Music, YouTube Music, or JioSaavn URL.');
      return;
    }

    // Fast, CORS-safe Spotify oEmbed + multi-tier embed fallback path
    const spotifyId = extractSpotifyPlaylistId(cleanUrl);
    if (spotifyId) {
      setIsFetchingUrl(true);
      setFetchProgressText('Connecting to Spotify...');
      setErrorMessage(null);
      try {
        const res = await fetchAndImportSpotifyPlaylist(cleanUrl, {
          batchSize: 50,
          onProgress: (p) => setFetchProgressText(p.message),
        });
        if (!res.ok) {
          setErrorMessage(res.userMessage);
          return;
        }
        applyParsedCandidate({
          sourceApp: 'spotify',
          name: res.data.title,
          description:
            res.data.description ||
            `Imported from Spotify · ${res.data.tracks.length} tracks`,
          coverUrl: res.data.coverUrl || undefined,
          sourceUrl: res.data.sourceUrl,
          tracks: res.data.tracks.map((t) => ({
            title: t.title,
            artist: t.artist,
            album: t.album,
            durationSeconds: t.durationSeconds,
            thumbnailUrl: t.thumbnailUrl || res.data.coverUrl || undefined,
            sourceTrackUri: t.spotifyUri,
          })),
          importKind,
        });
      } catch {
        setErrorMessage(
          'Could not fetch that Spotify playlist right now. Confirm it is Public, or paste its track list / CSV below.'
        );
      } finally {
        setIsFetchingUrl(false);
      }
      return;
    }

    const detected = detectPlaylistImportUrl(cleanUrl);
    if (!detected) {
      // Maybe the user pasted track lines into the URL box by mistake—try text parser
      const asText = parseUniversalPlaylistInput(cleanUrl, {
        preferredSourceApp: preferredApp,
      });
      if (asText && asText.tracks.length > 0) {
        applyParsedCandidate(asText);
        return;
      }
      setErrorMessage('Enter a valid https:// playlist link (or spotify:playlist: URI).');
      return;
    }

    setIsFetchingUrl(true);
    setErrorMessage(null);
    try {
      const resp = await fetch('/api/import-playlist-url', {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({ url: detected }),
      });
      const data = (await resp.json()) as {
        ok?: boolean;
        error?: string;
        sourceApp?: ImportSourceApp;
        name?: string;
        description?: string;
        coverUrl?: string;
        sourceUrl?: string;
        rawText?: string;
        tracks?: Array<{
          title: string;
          artist: string;
          album?: string;
          durationSeconds?: number;
          thumbnailUrl?: string;
          previewUrl?: string;
          sourceTrackUri?: string;
        }>;
      };

      if (!resp.ok || !data.ok) {
        setErrorMessage(
          data.error ||
            'Could not read that link. Make sure the playlist is Public, or paste its track list / CSV below.'
        );
        return;
      }

      if (data.rawText) {
        const parsedRaw = parseUniversalPlaylistInput(data.rawText, {
          preferredSourceApp: data.sourceApp || preferredApp,
        });
        if (!parsedRaw || parsedRaw.tracks.length === 0) {
          setErrorMessage('That file link did not contain any recognizable tracks.');
          return;
        }
        applyParsedCandidate({
          ...parsedRaw,
          sourceUrl: data.sourceUrl || detected,
        });
        return;
      }

      const list = Array.isArray(data.tracks) ? data.tracks : [];
      if (list.length === 0) {
        setErrorMessage(
          'No tracks found at that link. Export as CSV/JSON or paste the song list below.'
        );
        return;
      }

      applyParsedCandidate({
        sourceApp: data.sourceApp || preferredApp,
        name:
          data.name ||
          (importKind === 'recommendations'
            ? `${formatSourceAppLabel(preferredApp)} Recommendations`
            : `${formatSourceAppLabel(preferredApp)} Playlist`),
        description:
          data.description ||
          `Imported from ${formatSourceAppLabel(data.sourceApp || preferredApp)}`,
        coverUrl: data.coverUrl,
        sourceUrl: data.sourceUrl || detected,
        tracks: list,
        importKind,
      });
    } catch {
      setErrorMessage(
        'Network error fetching that URL. Paste your song list or upload a CSV/JSON file below.'
      );
    } finally {
      setIsFetchingUrl(false);
    }
  };

  const handleFileUpload = (files: FileList | null) => {
    if (!files || files.length === 0) return;
    const file = files[0];
    const reader = new FileReader();
    reader.onload = () => {
      const text = typeof reader.result === 'string' ? reader.result : '';
      const parsed = parseUniversalPlaylistInput(text, {
        filename: file.name,
        preferredSourceApp: preferredApp,
      });
      if (!parsed || parsed.tracks.length === 0) {
        setErrorMessage(
          `Could not find tracks in "${file.name}". Supported formats: Kafal .json, Spotify Exportify .csv, Spotify Playlist1.json, .m3u, or plain text.`
        );
        return;
      }
      applyParsedCandidate({ ...parsed, importKind });
    };
    reader.onerror = () => {
      setErrorMessage(`Could not read file "${file.name}".`);
    };
    reader.readAsText(file);
  };

  const handleParsePasted = () => {
    const clean = pasteText.trim();
    if (!clean) {
      setErrorMessage('Paste tracks (e.g., "Tera Chera - Talwiinder"), JSON, or CSV first.');
      return;
    }

    // If user pasted just a URL into the textarea, route to URL fetcher
    const possibleUrl = detectPlaylistImportUrl(clean);
    if (possibleUrl) {
      setUrlInput(possibleUrl);
      void handleFetchFromUrl();
      return;
    }

    const parsed = parseUniversalPlaylistInput(clean, {
      preferredSourceApp: preferredApp,
      defaultName:
        importKind === 'recommendations'
          ? `${formatSourceAppLabel(preferredApp)} Recommendations`
          : `${formatSourceAppLabel(preferredApp)} Import`,
    });
    if (!parsed || parsed.tracks.length === 0) {
      setErrorMessage(
        'Could not parse tracks from the pasted text. Try one song per line like "Song Title - Artist".'
      );
      return;
    }
    applyParsedCandidate({ ...parsed, importKind });
  };

  const selectedImportedItems = useMemo(() => {
    if (!candidate) return [];
    return candidate.tracks.filter((_, idx) => !excludedIndices.has(idx));
  }, [candidate, excludedIndices]);

  // Pre-resolve against catalog & compute matching Kafal recommendations
  const resolutionPreview = useMemo(() => {
    if (!candidate || selectedImportedItems.length === 0) return null;
    const resolved = resolveImportedTracksAgainstCatalog({
      items: selectedImportedItems,
      catalogTracks: allTracks,
      selectedLanguages,
      sourceApp: candidate.sourceApp,
      playlistName: draftName.trim() || candidate.name,
    });

    const extraRecommendations = includeKafalRecommendations
      ? getSmartRecommendationsForCollection({
          collectionName: draftName.trim() || candidate.name,
          collectionTracks: resolved.resolvedTracks,
          candidatePool: allTracks,
          selectedLanguages: [],
          globalDna: tasteDna,
          limit: 8,
        })
      : [];

    return {
      ...resolved,
      extraRecommendations,
    };
  }, [
    candidate,
    selectedImportedItems,
    allTracks,
    selectedLanguages,
    draftName,
    includeKafalRecommendations,
    tasteDna,
  ]);

  // Per-track catalog match status mirroring resolveImportedTracksAgainstCatalog
  const trackMatchFlags = useMemo(() => {
    if (!candidate) return [] as boolean[];
    const norm = (s: string) =>
      s
        .toLowerCase()
        .replace(/[^a-z0-9\u0900-\u097f]+/g, ' ')
        .trim();
    const byId = new Set(allTracks.map((t) => t.id));
    const bySig = new Set<string>();
    const byTitle = new Map<string, string[]>();
    for (const t of allTracks) {
      const tn = norm(t.title);
      const an = norm(t.artist);
      if (tn && an) bySig.add(`${tn}::${an}`);
      if (tn) {
        const list = byTitle.get(tn) || [];
        list.push(an);
        byTitle.set(tn, list);
      }
    }
    return candidate.tracks.map((item) => {
      if (item.catalogTrackId && byId.has(item.catalogTrackId)) return true;
      const tn = norm(item.title);
      const an = norm(item.artist);
      if (tn && an && bySig.has(`${tn}::${an}`)) return true;
      if (tn && byTitle.has(tn)) {
        const candidates = byTitle.get(tn) || [];
        return candidates.some(
          (ca) => !an || ca.includes(an) || an.includes(ca)
        );
      }
      return false;
    });
  }, [candidate, allTracks]);

  const matchedTotalCount = useMemo(
    () => trackMatchFlags.filter(Boolean).length,
    [trackMatchFlags]
  );
  const newStreamTotalCount = Math.max(
    0,
    trackMatchFlags.length - matchedTotalCount
  );

  const handleConfirmImport = async () => {
    if (!candidate || !resolutionPreview || batchImportState?.active) return;
    const finalName =
      draftName.trim() || candidate.name || 'Imported Playlist';

    const recTracks = includeKafalRecommendations
      ? resolutionPreview.extraRecommendations.map((r) => r.track)
      : [];

    const combinedTracks = [...resolutionPreview.resolvedTracks];
    const existingIds = new Set(combinedTracks.map((t) => t.id));
    for (const rt of recTracks) {
      if (!existingIds.has(rt.id)) {
        existingIds.add(rt.id);
        combinedTracks.push(rt);
      }
    }

    const extractedSpotifyId = candidate.sourceUrl
      ? extractSpotifyPlaylistId(candidate.sourceUrl) || undefined
      : undefined;

    const finalDesc =
      draftDesc.trim() ||
      candidate.description ||
      `Imported from ${formatSourceAppLabel(candidate.sourceApp)}`;
    const playlistId = extractedSpotifyId
      ? `sp-pl-${extractedSpotifyId}`
      : `custom-pl-${Date.now()}`;
    const newCustomIdSet = new Set(resolutionPreview.newCustomTracks.map((t) => t.id));

    // Persist large playlists in safe batches of 40 tracks so IndexedDB stays fast and partial imports never drop
    const BATCH_SIZE = 40;
    const totalBatches = Math.max(1, Math.ceil(combinedTracks.length / BATCH_SIZE));
    if (onImportBatch && combinedTracks.length > BATCH_SIZE) {
      const accumulatedTrackIds: string[] = [];
      const accumulatedTracks: Track[] = [];
      setBatchImportState({
        active: true,
        saved: 0,
        total: combinedTracks.length,
        batchIndex: 0,
        totalBatches,
      });

      for (let i = 0; i < combinedTracks.length; i += BATCH_SIZE) {
        const chunk = combinedTracks.slice(i, i + BATCH_SIZE);
        const batchIndex = Math.floor(i / BATCH_SIZE) + 1;
        accumulatedTracks.push(...chunk);
        accumulatedTrackIds.push(...chunk.map((t) => t.id));
        const chunkCustom = chunk.filter((t) => newCustomIdSet.has(t.id));

        for (let attempt = 0; attempt < 2; attempt += 1) {
          try {
            await onImportBatch({
              playlistId,
              playlistName: finalName,
              description: finalDesc,
              moodTags: candidate.moodTags,
              trackIds: [...accumulatedTrackIds],
              newCustomTracks: chunkCustom,
              sourceApp: candidate.sourceApp,
              spotifyId: extractedSpotifyId,
              sourceUrl: candidate.sourceUrl,
              coverUrl: candidate.coverUrl || combinedTracks[0]?.thumbnailUrl,
              batchTracks: [...accumulatedTracks],
            });
            break;
          } catch {
            if (attempt === 0) {
              await new Promise((r) => globalThis.setTimeout(r, 250));
            }
          }
        }

        setBatchImportState({
          active: true,
          saved: accumulatedTracks.length,
          total: combinedTracks.length,
          batchIndex,
          totalBatches,
        });
        await new Promise((r) => globalThis.setTimeout(r, 0));
      }
      setBatchImportState(null);
    }

    onImportComplete({
      playlistName: finalName,
      description: finalDesc,
      sourceApp: candidate.sourceApp,
      coverUrl: candidate.coverUrl || combinedTracks[0]?.thumbnailUrl,
      sourceUrl: candidate.sourceUrl,
      spotifyId: extractedSpotifyId,
      tracks: combinedTracks,
      newCustomTracks: resolutionPreview.newCustomTracks,
      moodTags: candidate.moodTags,
      alsoLikeTracks: alsoLikeImported,
      importKind,
    });

    resetFormState();
    onClose();
  };

  return (
    <AnimatePresence>
      {isOpen && (
        <motion.div
          key="import-playlist-backdrop"
          initial={prefersReducedMotion ? { opacity: 1 } : { opacity: 0 }}
          animate={{ opacity: 1 }}
          exit={prefersReducedMotion ? { opacity: 0 } : { opacity: 0 }}
          transition={{ duration: 0.18 }}
          onClick={() => {
            resetFormState();
            onClose();
          }}
          className="fixed inset-0 z-50 bg-black/55 backdrop-blur-xs flex items-end sm:items-center justify-center p-2.5 sm:p-4"
        >
          <motion.div
            key="import-playlist-dialog"
            role="dialog"
            aria-modal="true"
            aria-label="Import Spotify or Other App Playlist and Recommendations"
            initial={
              prefersReducedMotion
                ? false
                : { opacity: 0, scale: 0.96, y: 14 }
            }
            animate={{ opacity: 1, scale: 1, y: 0 }}
            exit={
              prefersReducedMotion
                ? { opacity: 0 }
                : { opacity: 0, scale: 0.97, y: 10 }
            }
            transition={{ duration: 0.2, ease: [0.16, 1, 0.3, 1] }}
            onClick={(e) => e.stopPropagation()}
            className="w-full max-w-xl max-h-[88vh] flex flex-col rounded-3xl kafal-surface border border-[var(--border-ink)] shadow-2xl overflow-hidden"
          >
            {/* Header */}
            <div className="px-5 pt-5 pb-3.5 border-b border-[var(--border-hairline)] flex items-start justify-between gap-3 shrink-0">
              <div className="min-w-0">
                <p className="text-[11px] font-bold tracking-wide text-[#FF3B5C]">
                  Cross-App Library Transfer
                </p>
                <h2 className="font-display font-extrabold text-lg kafal-text-primary leading-snug">
                  Import Playlist &amp; Recommendations
                </h2>
              </div>
              <button
                type="button"
                onClick={() => {
                  resetFormState();
                  onClose();
                }}
                aria-label="Close import dialog"
                className="w-10 h-10 rounded-full kafal-elevated flex items-center justify-center kafal-text-muted hover:kafal-text-primary cursor-pointer shrink-0"
              >
                <X className="w-4 h-4" />
              </button>
            </div>

            {/* Body */}
            <div className="flex-1 overflow-y-auto px-5 py-4 space-y-4">
              {/* Segmented Switch: Playlist vs Recommendations */}
              <div
                role="tablist"
                aria-label="Import type"
                className="grid grid-cols-2 gap-1.5 p-1 rounded-2xl bg-[var(--bg-elevated)] border border-[var(--border-hairline)]"
              >
                <button
                  type="button"
                  role="tab"
                  aria-selected={importKind === 'playlist'}
                  onClick={() => setImportKind('playlist')}
                  className={`min-h-[42px] px-3 py-2 rounded-xl text-xs font-bold flex items-center justify-center gap-1.5 transition-all cursor-pointer ${
                    importKind === 'playlist'
                      ? 'kafal-btn-primary shadow-xs'
                      : 'kafal-text-secondary hover:kafal-text-primary'
                  }`}
                >
                  <ListMusic className="w-3.5 h-3.5 shrink-0" />
                  <span className="truncate">Playlist</span>
                </button>
                <button
                  type="button"
                  role="tab"
                  aria-selected={importKind === 'recommendations'}
                  onClick={() => setImportKind('recommendations')}
                  className={`min-h-[42px] px-3 py-2 rounded-xl text-xs font-bold flex items-center justify-center gap-1.5 transition-all cursor-pointer ${
                    importKind === 'recommendations'
                      ? 'kafal-btn-primary shadow-xs'
                      : 'kafal-text-secondary hover:kafal-text-primary'
                  }`}
                >
                  <Sparkles className="w-3.5 h-3.5 shrink-0" />
                  <span className="truncate">Recommendations Mix</span>
                </button>
              </div>

              {!candidate ? (
                <>
                  {/* Source App Selector */}
                  <div className="space-y-1.5">
                    <p className="text-xs font-semibold kafal-text-secondary">
                      Source app
                    </p>
                    <div className="flex items-center gap-1.5 flex-wrap">
                      {SOURCE_CHIPS.map((src) => {
                        const active = preferredApp === src.id;
                        return (
                          <button
                            key={src.id}
                            type="button"
                            onClick={() => setPreferredApp(src.id)}
                            className={`min-h-[38px] px-3 py-1.5 rounded-xl text-xs font-bold border transition-all cursor-pointer whitespace-nowrap ${
                              active
                                ? 'bg-[#FF3B5C]/15 border-[#FF3B5C] text-[#FF3B5C]'
                                : 'bg-[var(--bg-elevated)] border-[var(--border-hairline)] kafal-text-secondary hover:kafal-text-primary'
                            }`}
                          >
                            {src.label}
                          </button>
                        );
                      })}
                    </div>
                  </div>

                  {/* Option 1: Public Playlist / Mix Link */}
                  <form onSubmit={handleFetchFromUrl} className="space-y-2">
                    <label
                      htmlFor="kafal-import-url-input"
                      className="text-xs font-bold kafal-text-primary flex items-center gap-1.5"
                    >
                      <Link2 className="w-3.5 h-3.5 kafal-accent-text shrink-0" />
                      <span>
                        {importKind === 'recommendations'
                          ? 'Paste Spotify Discover Weekly / Mix / Playlist Link'
                          : 'Paste Public Spotify, Apple Music, YouTube Music, or JioSaavn Link'}
                      </span>
                    </label>
                    <div className="flex items-center gap-2">
                      <input
                        id="kafal-import-url-input"
                        type="text"
                        value={urlInput}
                        onChange={(e) => setUrlInput(e.target.value)}
                        placeholder="https://open.spotify.com/playlist/..."
                        className="flex-1 min-w-0 min-h-[44px] px-3.5 py-2 rounded-2xl bg-[var(--bg-elevated)] border border-[var(--border-hairline)] text-sm kafal-text-primary placeholder:text-[var(--text-muted)] focus:outline-none focus-visible:ring-2 focus-visible:ring-[var(--accent-primary)]"
                      />
                      <button
                        type="submit"
                        disabled={isFetchingUrl || !urlInput.trim()}
                        className="min-h-[44px] px-4 py-2 rounded-2xl kafal-btn-primary text-xs font-extrabold inline-flex items-center gap-1.5 disabled:opacity-45 cursor-pointer shrink-0 whitespace-nowrap"
                      >
                        {isFetchingUrl ? (
                          <>
                            <Loader2 className="w-3.5 h-3.5 animate-spin" />
                            <span>Fetching</span>
                          </>
                        ) : (
                          <span>Fetch</span>
                        )}
                      </button>
                    </div>
                    {isFetchingUrl && (
                      <div className="mt-2 p-3.5 rounded-2xl bg-[var(--bg-elevated)] border border-[#FF3B5C]/25 space-y-2">
                        <div className="flex items-center justify-between text-xs font-semibold">
                          <span className="kafal-text-primary flex items-center gap-2">
                            <Loader2 className="w-3.5 h-3.5 animate-spin text-[#FF3B5C]" />
                            {fetchProgressText ||
                              (fetchStage === 0
                                ? 'Connecting to source...'
                                : fetchStage === 1
                                  ? 'Reading playlist tracklist...'
                                  : 'Matching catalog & artwork...')}
                          </span>
                          <span className="text-[11px] text-[#FF3B5C] kafal-tabular">
                            {fetchStage === 0 ? '30%' : fetchStage === 1 ? '65%' : '90%'}
                          </span>
                        </div>
                        <div className="h-1.5 w-full rounded-full bg-black/[0.08] dark:bg-white/[0.1] overflow-hidden">
                          <div
                            className="h-full rounded-full bg-[#FF3B5C] transition-all duration-500 ease-out"
                            style={{
                              width:
                                fetchStage === 0
                                  ? '30%'
                                  : fetchStage === 1
                                    ? '65%'
                                    : '90%',
                            }}
                          />
                        </div>
                      </div>
                    )}
                  </form>

                  {/* Option 2: File Upload (.json, .csv, .m3u, .txt) */}
                  <div className="space-y-1.5">
                    <input
                      ref={fileInputRef}
                      type="file"
                      accept=".json,.csv,.m3u,.m3u8,.txt,application/json,text/csv,text/plain"
                      className="hidden"
                      onChange={(e) => {
                        handleFileUpload(e.target.files);
                        e.target.value = '';
                      }}
                    />
                    <button
                      type="button"
                      onClick={() => fileInputRef.current?.click()}
                      className="w-full min-h-[48px] px-4 py-3 rounded-2xl border border-dashed border-[var(--border-ink)] bg-[var(--bg-elevated)]/65 hover:border-[var(--accent-primary)]/60 flex items-center justify-between gap-3 text-left transition-colors cursor-pointer"
                    >
                      <div className="flex items-center gap-3 min-w-0">
                        <div className="w-9 h-9 rounded-xl kafal-card flex items-center justify-center shrink-0">
                          <FileUp className="w-4 h-4 kafal-accent-text" />
                        </div>
                        <div className="min-w-0">
                          <p className="text-xs font-bold kafal-text-primary truncate">
                            Upload Playlist File (.json, .csv, .m3u, .txt)
                          </p>
                          <p className="text-[11px] kafal-text-muted truncate">
                            Supports Kafal JSON · Spotify Exportify CSV · Spotify Playlist1.json · M3U
                          </p>
                        </div>
                      </div>
                      <Upload className="w-4 h-4 kafal-text-muted shrink-0" />
                    </button>
                  </div>

                  {/* Option 3: Paste Track List / JSON / CSV */}
                  <div className="space-y-2">
                    <label
                      htmlFor="kafal-import-paste-area"
                      className="text-xs font-bold kafal-text-primary block"
                    >
                      Or Paste Songs, Liked Mix, CSV, or Shared JSON
                    </label>
                    <textarea
                      id="kafal-import-paste-area"
                      rows={4}
                      value={pasteText}
                      onChange={(e) => setPasteText(e.target.value)}
                      placeholder={
                        importKind === 'recommendations'
                          ? 'Paste your Spotify Daily Mix / liked tracks (1 per line):\nTera Chera - Talwiinder\nKesariya - Arijit Singh\nNights - Frank Ocean'
                          : 'Paste tracks (Title - Artist), CSV, or shared Kafal playlist JSON:\n1. Tera Chera - Talwiinder\n2. Gulabi Sharara - Inder Arya'
                      }
                      className="w-full p-3.5 rounded-2xl bg-[var(--bg-elevated)] border border-[var(--border-hairline)] text-xs kafal-text-primary placeholder:text-[var(--text-muted)] focus:outline-none focus-visible:ring-2 focus-visible:ring-[var(--accent-primary)] resize-y"
                    />
                    <div className="flex items-center justify-end">
                      <button
                        type="button"
                        disabled={!pasteText.trim()}
                        onClick={handleParsePasted}
                        className="min-h-[40px] px-4 py-2 rounded-2xl kafal-feature-pill hover:border-[var(--accent-primary)]/45 text-xs font-bold disabled:opacity-45 cursor-pointer whitespace-nowrap"
                      >
                        Parse Pasted Tracks
                      </button>
                    </div>
                  </div>
                </>
              ) : (
                /* Preview & Customize Parsed Import */
                <div className="space-y-4">
                  <div className="flex items-start gap-3">
                    <div className="w-14 h-14 aspect-square rounded-2xl overflow-hidden bg-[var(--bg-elevated)] border border-[var(--border-hairline)] shrink-0 flex items-center justify-center">
                      {candidate.coverUrl ? (
                        <SafeCoverImage
                          src={candidate.coverUrl}
                          alt={draftName || candidate.name}
                          title={draftName || candidate.name}
                          className="w-full h-full"
                          imgClassName="w-full h-full object-cover"
                        />
                      ) : (
                        <Disc3 className="w-6 h-6 kafal-accent-text" />
                      )}
                    </div>
                    <div className="min-w-0 flex-1 space-y-2">
                      <input
                        type="text"
                        value={draftName}
                        onChange={(e) => setDraftName(e.target.value)}
                        aria-label="Imported playlist name"
                        maxLength={70}
                        className="w-full min-h-[40px] px-3 py-1.5 rounded-xl bg-[var(--bg-elevated)] border border-[var(--border-hairline)] text-sm font-bold kafal-text-primary focus:outline-none focus-visible:ring-2 focus-visible:ring-[var(--accent-primary)]"
                      />
                      <div className="flex items-center gap-1.5 text-[11.5px] kafal-text-muted flex-wrap kafal-tabular">
                        <span className="font-semibold text-[#FF3B5C]">
                          {formatSourceAppLabel(candidate.sourceApp)}
                        </span>
                        <span aria-hidden="true">·</span>
                        <span>
                          {selectedImportedItems.length} of{' '}
                          {candidate.tracks.length} songs selected
                        </span>
                        {resolutionPreview && (
                          <>
                            <span aria-hidden="true">·</span>
                            <span>
                              {resolutionPreview.catalogMatchCount} catalog matches
                            </span>
                          </>
                        )}
                      </div>
                    </div>
                    <button
                      type="button"
                      onClick={() => {
                        setCandidate(null);
                        setErrorMessage(null);
                      }}
                      className="min-h-[36px] px-3 py-1.5 rounded-xl bg-[var(--bg-elevated)] text-xs font-semibold kafal-text-secondary hover:kafal-text-primary cursor-pointer shrink-0"
                    >
                      Change
                    </button>
                  </div>

                  {/* Enhancement Options */}
                  <div className="space-y-2 pt-1 border-t border-[var(--border-hairline)]">
                    <label className="flex items-center gap-2.5 min-h-[38px] cursor-pointer text-xs kafal-text-primary">
                      <input
                        type="checkbox"
                        checked={includeKafalRecommendations}
                        onChange={(e) =>
                          setIncludeKafalRecommendations(e.target.checked)
                        }
                        className="w-4 h-4 accent-[#FF3B5C] rounded cursor-pointer"
                      />
                      <span>
                        Generate &amp; append matching Kafal FM recommendations
                        {resolutionPreview &&
                        resolutionPreview.extraRecommendations.length > 0
                          ? ` (+${resolutionPreview.extraRecommendations.length} songs)`
                          : ''}
                      </span>
                    </label>

                    <label className="flex items-center gap-2.5 min-h-[38px] cursor-pointer text-xs kafal-text-primary">
                      <input
                        type="checkbox"
                        checked={alsoLikeImported}
                        onChange={(e) => setAlsoLikeImported(e.target.checked)}
                        className="w-4 h-4 accent-[#FF3B5C] rounded cursor-pointer"
                      />
                      <span>
                        Also add imported tracks to Liked Songs (boosts Explore Taste DNA)
                      </span>
                    </label>
                  </div>

                  {/* Match Summary Bar & Filter Tabs */}
                  {candidate.tracks.length > 0 && (
                    <div className="space-y-2.5 pt-1 border-t border-[var(--border-hairline)]">
                      <div className="space-y-1.5">
                        <div className="flex items-center justify-between text-[11px] font-semibold">
                          <span className="text-[#FF3B5C] kafal-tabular">
                            {matchedTotalCount} catalog matched
                          </span>
                          <span className="kafal-text-muted kafal-tabular">
                            {newStreamTotalCount} new streams
                          </span>
                        </div>
                        <div className="h-1.5 w-full rounded-full bg-black/[0.08] dark:bg-white/[0.1] overflow-hidden">
                          <div
                            className="h-full rounded-full bg-[#FF3B5C] transition-all duration-300"
                            style={{
                              width: `${Math.round(
                                (matchedTotalCount /
                                  Math.max(1, candidate.tracks.length)) *
                                  100
                              )}%`,
                            }}
                          />
                        </div>
                      </div>
                      <div className="flex items-center gap-1.5">
                        {(
                          [
                            { id: 'all', label: `All (${candidate.tracks.length})` },
                            { id: 'matched', label: `Matched (${matchedTotalCount})` },
                            { id: 'new', label: `New (${newStreamTotalCount})` },
                          ] as const
                        ).map((tab) => (
                          <button
                            key={tab.id}
                            type="button"
                            onClick={() => setPreviewFilter(tab.id)}
                            className={`px-3 py-1.5 rounded-full text-[11px] font-bold transition-colors cursor-pointer ${
                              previewFilter === tab.id
                                ? 'bg-[#FF3B5C] text-white'
                                : 'bg-[var(--bg-elevated)] kafal-text-secondary hover:kafal-text-primary'
                            }`}
                          >
                            {tab.label}
                          </button>
                        ))}
                      </div>
                    </div>
                  )}

                  {/* Chunked Preview List (first 40 rows + Load more for 60fps imports) */}
                  <div className="divide-y divide-[var(--border-hairline)]/60 max-h-56 overflow-y-auto border border-[var(--border-hairline)] rounded-2xl px-2">
                    {(() => {
                      const filteredEntries = candidate.tracks
                        .map((tr, idx) => ({
                          tr,
                          idx,
                          isCatalogMatch: Boolean(trackMatchFlags[idx]),
                        }))
                        .filter(({ isCatalogMatch }) => {
                          if (previewFilter === 'matched' && !isCatalogMatch) return false;
                          if (previewFilter === 'new' && isCatalogMatch) return false;
                          return true;
                        });
                      const visibleEntries = filteredEntries.slice(0, previewVisibleCount);
                      const remaining = Math.max(0, filteredEntries.length - visibleEntries.length);

                      return (
                        <>
                          {visibleEntries.map(({ tr, idx, isCatalogMatch }) => {
                            const included = !excludedIndices.has(idx);
                            return (
                              <button
                                key={`${tr.title}-${tr.artist}-${idx}`}
                                type="button"
                                onClick={() => {
                                  setExcludedIndices((prev) => {
                                    const next = new Set(prev);
                                    if (next.has(idx)) next.delete(idx);
                                    else next.add(idx);
                                    return next;
                                  });
                                }}
                                className={`w-full min-h-[44px] py-2 px-1.5 flex items-center gap-2.5 text-left transition-opacity cursor-pointer ${
                                  included ? 'opacity-100' : 'opacity-45'
                                }`}
                              >
                                <span
                                  className={`w-5 h-5 rounded-md flex items-center justify-center shrink-0 border ${
                                    included
                                      ? 'bg-[#FF3B5C] border-transparent text-white '
                                      : 'border-[var(--border-ink)]'
                                  }`}
                                >
                                  {included && <Check className="w-3 h-3 stroke-[3]" />}
                                </span>
                                <div className="w-9 h-9 rounded-lg overflow-hidden bg-[var(--bg-elevated)] shrink-0 flex items-center justify-center">
                                  {tr.thumbnailUrl ? (
                                    <SafeCoverImage
                                      src={tr.thumbnailUrl}
                                      alt={tr.title}
                                      title={tr.title}
                                      artist={tr.artist}
                                      loading="lazy"
                                      className="w-full h-full"
                                      imgClassName="w-full h-full object-cover"
                                    />
                                  ) : (
                                    <Music2 className="w-4 h-4 kafal-text-muted" />
                                  )}
                                </div>
                                <div className="min-w-0 flex-1">
                                  <p className="text-xs font-bold kafal-text-primary truncate">
                                    {tr.title}
                                  </p>
                                  <p className="text-[11px] kafal-text-muted truncate">
                                    {tr.artist}
                                    {tr.album ? ` · ${tr.album}` : ''}
                                  </p>
                                </div>
                                <span
                                  className={`text-[10px] font-bold px-2 py-0.5 rounded-full shrink-0 ${
                                    isCatalogMatch
                                      ? 'bg-[#FF3B5C]/12 text-[#FF3B5C]'
                                      : 'bg-[var(--bg-elevated)] kafal-text-muted'
                                  }`}
                                >
                                  {isCatalogMatch ? 'Matched' : 'New'}
                                </span>
                              </button>
                            );
                          })}
                          {remaining > 0 && (
                            <div className="py-2 flex justify-center">
                              <button
                                type="button"
                                onClick={() => setPreviewVisibleCount((n) => n + 40)}
                                className="min-h-[34px] px-4 py-1 rounded-full kafal-feature-pill text-[11px] font-bold cursor-pointer"
                              >
                                Load more ({remaining} remaining)
                              </button>
                            </div>
                          )}
                        </>
                      );
                    })()}
                  </div>
                </div>
              )}

              {errorMessage && (
                <div
                  role="alert"
                  className="p-3 rounded-2xl bg-red-500/10 border border-red-500/30 flex items-start gap-2.5 text-xs text-red-700 dark:text-red-300"
                >
                  <AlertCircle className="w-4 h-4 shrink-0 mt-0.5" />
                  <p className="leading-relaxed">{errorMessage}</p>
                </div>
              )}
            </div>

            {/* Footer */}
            {candidate && resolutionPreview && (
              <div className="px-5 py-3.5 border-t border-[var(--border-hairline)] flex items-center justify-between gap-3 shrink-0">
                <p className="text-xs kafal-text-muted kafal-tabular truncate">
                  {batchImportState?.active
                    ? `Saving batch ${batchImportState.batchIndex}/${batchImportState.totalBatches} · ${batchImportState.saved}/${batchImportState.total} tracks`
                    : `${
                        resolutionPreview.resolvedTracks.length +
                        (includeKafalRecommendations
                          ? resolutionPreview.extraRecommendations.length
                          : 0)
                      } total songs ready`}
                </p>
                <button
                  type="button"
                  disabled={selectedImportedItems.length === 0 || Boolean(batchImportState?.active)}
                  onClick={() => void handleConfirmImport()}
                  className="min-h-[44px] px-5 py-2 rounded-full kafal-btn-primary text-xs sm:text-sm font-extrabold inline-flex items-center gap-1.5 disabled:opacity-45 cursor-pointer kafal-press whitespace-nowrap shrink-0"
                >
                  {batchImportState?.active ? (
                    <Loader2 className="w-4 h-4 animate-spin" />
                  ) : (
                    <Check className="w-4 h-4" />
                  )}
                  <span>
                    {batchImportState?.active
                      ? `Saving ${batchImportState.saved}/${batchImportState.total}`
                      : importKind === 'recommendations'
                        ? 'Save Mix & Recommendations'
                        : 'Import Playlist'}
                  </span>
                </button>
              </div>
            )}
          </motion.div>
        </motion.div>
      )}
    </AnimatePresence>
  );
};
