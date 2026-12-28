import React, { useEffect, useState } from 'react';
import {
  Check,
  ExternalLink,
  Headphones,
  Loader2,
  Music2,
  Search,
  X,
  Youtube,
} from 'lucide-react';
import type { Track } from '../data/tracks';
import {
  UnifiedVersionCandidate,
  findUnifiedVersionCandidates,
} from '../services/streamAutoHealer';
import { buildYouTubeMusicSearchUrl } from '../services/youtubeFallback';
import { sanitizeImageUrl } from '../utils/artworkFallback';

export interface VersionPickerSheetProps {
  track: Track | null;
  preferredQuality?: '96kbps' | '192kbps' | '320kbps';
  currentSourceLabel?: string | null;
  onClose: () => void;
  onSelectCandidate: (track: Track, candidate: UnifiedVersionCandidate) => void;
}

function formatDuration(sec?: number): string {
  if (!sec || !Number.isFinite(sec) || sec <= 0) return '—';
  const total = Math.round(sec);
  const m = Math.floor(total / 60);
  const s = total % 60;
  return `${m}:${String(s).padStart(2, '0')}`;
}

export const VersionPickerSheet: React.FC<VersionPickerSheetProps> = ({
  track,
  preferredQuality = '320kbps',
  currentSourceLabel,
  onClose,
  onSelectCandidate,
}) => {
  const [loading, setLoading] = useState(false);
  const [candidates, setCandidates] = useState<UnifiedVersionCandidate[]>([]);
  const [error, setError] = useState<string | null>(null);
  const [selectedId, setSelectedId] = useState<string | null>(null);

  useEffect(() => {
    if (!track) return;
    let active = true;
    setLoading(true);
    setError(null);
    setCandidates([]);
    setSelectedId(null);

    void findUnifiedVersionCandidates(track, preferredQuality, 5)
      .then((rows) => {
        if (!active) return;
        setCandidates(rows);
      })
      .catch(() => {
        if (!active) return;
        setError('Could not load alternate versions right now.');
      })
      .finally(() => {
        if (active) setLoading(false);
      });

    return () => {
      active = false;
    };
  }, [track?.id, track?.title, track?.artist, preferredQuality]);

  useEffect(() => {
    if (!track) return;
    const onKey = (e: KeyboardEvent) => {
      if (e.key === 'Escape') onClose();
    };
    window.addEventListener('keydown', onKey);
    return () => window.removeEventListener('keydown', onKey);
  }, [track, onClose]);

  if (!track) return null;

  const ytSearchUrl = buildYouTubeMusicSearchUrl(track);

  return (
    <div
      className="fixed inset-0 z-[120] flex items-end sm:items-center justify-center bg-black/75 backdrop-blur-sm p-0 sm:p-4"
      role="dialog"
      aria-modal="true"
      aria-label="Pick exact song version"
      onClick={onClose}
    >
      <div
        className="w-full sm:max-w-lg rounded-t-3xl sm:rounded-3xl bg-[#09090B] border border-white/10 shadow-[0_24px_80px_rgba(0,0,0,0.8)] overflow-hidden max-h-[85vh] flex flex-col"
        onClick={(e) => e.stopPropagation()}
      >
        {/* Header */}
        <div className="px-5 pt-4 pb-3 border-b border-white/8 flex items-start justify-between gap-3">
          <div className="min-w-0">
            <span className="inline-flex items-center gap-1.5 text-[10px] font-bold uppercase tracking-wider text-[#FF3B5C]">
              <Search className="w-3 h-3" />
              <span>Wrong Song? Pick Version</span>
            </span>
            <h3 className="font-display text-base font-extrabold text-white truncate mt-0.5">
              {track.title}
            </h3>
            <p className="text-[11.5px] text-white/55 truncate">
              {track.artist}
              {currentSourceLabel ? ` · Playing: ${currentSourceLabel}` : ''}
            </p>
          </div>
          <button
            type="button"
            onClick={onClose}
            aria-label="Close version picker"
            className="w-8 h-8 rounded-full bg-white/6 hover:bg-white/12 text-white/75 flex items-center justify-center shrink-0 cursor-pointer transition-colors"
          >
            <X className="w-4 h-4" />
          </button>
        </div>

        {/* Body */}
        <div className="flex-1 overflow-y-auto px-4 py-3.5 space-y-2.5">
          {loading && (
            <div className="py-10 flex flex-col items-center justify-center gap-2.5 text-white/60">
              <Loader2 className="w-5 h-5 animate-spin text-[#FF3B5C]" />
              <span className="text-xs font-medium">
                Checking verified matches across JioSaavn, Audius &amp; YouTube...
              </span>
            </div>
          )}

          {!loading && error && (
            <div className="rounded-2xl bg-[#FF3B5C]/10 border border-[#FF3B5C]/25 p-4 text-center space-y-2">
              <p className="text-xs text-white/80">{error}</p>
            </div>
          )}

          {!loading && !error && candidates.length === 0 && (
            <div className="rounded-2xl bg-[#131316] border border-white/8 p-5 text-center space-y-3">
              <div className="w-10 h-10 rounded-full bg-[#FF3B5C]/15 text-[#FF3B5C] mx-auto flex items-center justify-center">
                <Music2 className="w-5 h-5" />
              </div>
              <div className="space-y-1">
                <h4 className="text-sm font-bold text-white">Exact match not found</h4>
                <p className="text-[11.5px] text-white/55 leading-relaxed">
                  Strict verification blocked unrelated songs, covers, and remixes for &ldquo;{track.title}&rdquo;.
                </p>
              </div>
              <a
                href={ytSearchUrl}
                target="_blank"
                rel="noopener noreferrer"
                className="inline-flex items-center gap-1.5 min-h-[40px] px-4 rounded-xl bg-[#FF3B5C] hover:bg-[#ff4f6c] text-white text-xs font-bold transition-colors"
              >
                <ExternalLink className="w-3.5 h-3.5" />
                <span>Search on YouTube Music</span>
              </a>
            </div>
          )}

          {!loading &&
            candidates.map((cand) => {
              const safeThumb = sanitizeImageUrl(cand.thumbnailUrl);
              const isSelected = selectedId === cand.id;
              const matchPct = Math.round(Math.min(1, Math.max(0, cand.score)) * 100);
              const isYouTube = cand.kind === 'youtube';

              return (
                <button
                  key={cand.id}
                  type="button"
                  onClick={() => {
                    setSelectedId(cand.id);
                    onSelectCandidate(track, cand);
                  }}
                  className={`w-full p-2.5 rounded-2xl border text-left flex items-center gap-3 transition-colors cursor-pointer ${
                    isSelected
                      ? 'bg-[#FF3B5C]/14 border-[#FF3B5C]/50'
                      : 'bg-[#131316] hover:bg-[#1a1a1f] border-white/8'
                  }`}
                >
                  <div className="w-12 h-12 rounded-xl overflow-hidden bg-white/6 shrink-0 flex items-center justify-center">
                    {safeThumb ? (
                      <img
                        src={safeThumb}
                        alt={cand.title}
                        referrerPolicy="no-referrer"
                        className="w-full h-full object-cover"
                      />
                    ) : isYouTube ? (
                      <Youtube className="w-5 h-5 text-[#FF3B5C]" />
                    ) : (
                      <Headphones className="w-5 h-5 text-white/60" />
                    )}
                  </div>

                  <div className="min-w-0 flex-1 space-y-0.5">
                    <div className="text-xs font-bold text-white truncate">
                      {cand.title}
                    </div>
                    <div className="text-[11px] text-white/55 truncate">
                      {cand.artist}
                    </div>
                    <div className="flex items-center gap-1.5 flex-wrap pt-0.5">
                      <span
                        className={`inline-flex items-center gap-1 px-1.5 py-0.5 rounded-md text-[10px] font-bold ${
                          isYouTube
                            ? 'bg-[#FF3B5C]/15 text-[#FF3B5C]'
                            : cand.sourceLabel === 'Audius'
                              ? 'bg-purple-500/15 text-purple-300'
                              : 'bg-emerald-500/15 text-emerald-300'
                        }`}
                      >
                        {isYouTube ? (
                          <Youtube className="w-2.5 h-2.5" />
                        ) : (
                          <Headphones className="w-2.5 h-2.5" />
                        )}
                        <span>{cand.sourceLabel}</span>
                      </span>
                      <span className="text-[10px] text-white/45 tabular-nums">
                        {formatDuration(cand.durationSeconds)}
                      </span>
                      <span className="text-[10px] font-semibold text-white/50 tabular-nums">
                        {matchPct}% match
                      </span>
                    </div>
                  </div>

                  <div
                    className={`w-7 h-7 rounded-full flex items-center justify-center shrink-0 ${
                      isSelected
                        ? 'bg-[#FF3B5C] text-white'
                        : 'bg-white/6 text-white/45'
                    }`}
                  >
                    <Check className="w-3.5 h-3.5" />
                  </div>
                </button>
              );
            })}
        </div>

        {/* Footer */}
        <div className="px-4 py-3 border-t border-white/8 bg-[#0c0c0f] flex items-center justify-between gap-2 pb-[max(0.75rem,env(safe-area-inset-bottom))]">
          <span className="text-[10.5px] text-white/45 truncate">
            Your choice locks to cache for this song
          </span>
          <a
            href={ytSearchUrl}
            target="_blank"
            rel="noopener noreferrer"
            className="text-[11px] font-bold text-[#FF3B5C] hover:text-[#ff647d] inline-flex items-center gap-1 shrink-0"
          >
            <ExternalLink className="w-3 h-3" />
            <span>YouTube Music</span>
          </a>
        </div>
      </div>
    </div>
  );
};
