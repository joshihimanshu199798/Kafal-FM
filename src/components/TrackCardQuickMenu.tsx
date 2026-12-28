import React, { useEffect, useRef, useState } from 'react';
import { ListEnd, ListPlus, MoreVertical, Radio, Sparkles } from 'lucide-react';

interface TrackCardQuickMenuProps {
  trackTitle: string;
  onPlayNext?: (e: React.MouseEvent) => void;
  onAddToQueue?: (e: React.MouseEvent) => void;
  onStartArtistRadio?: (e: React.MouseEvent) => void;
  onMoreLikeSong?: (e: React.MouseEvent) => void;
  onPickVersion?: (e: React.MouseEvent) => void;
}

export const TrackCardQuickMenu: React.FC<TrackCardQuickMenuProps> = ({
  trackTitle,
  onPlayNext,
  onAddToQueue,
  onStartArtistRadio,
  onMoreLikeSong,
  onPickVersion,
}) => {
  const [isOpen, setIsOpen] = useState(false);
  const containerRef = useRef<HTMLDivElement | null>(null);

  useEffect(() => {
    if (!isOpen) return;
    const handleOutside = (e: MouseEvent) => {
      if (
        containerRef.current &&
        !containerRef.current.contains(e.target as Node)
      ) {
        setIsOpen(false);
      }
    };
    const handleKey = (e: KeyboardEvent) => {
      if (e.key === 'Escape') setIsOpen(false);
    };
    document.addEventListener('mousedown', handleOutside);
    window.addEventListener('keydown', handleKey);
    return () => {
      document.removeEventListener('mousedown', handleOutside);
      window.removeEventListener('keydown', handleKey);
    };
  }, [isOpen]);

  if (!onPlayNext && !onAddToQueue && !onStartArtistRadio && !onMoreLikeSong && !onPickVersion) {
    return null;
  }

  return (
    <div
      ref={containerRef}
      className="relative shrink-0"
      onClick={(e) => e.stopPropagation()}
    >
      <button
        type="button"
        onClick={(e) => {
          e.stopPropagation();
          setIsOpen((prev) => !prev);
        }}
        aria-label={`Quick actions for ${trackTitle}`}
        aria-expanded={isOpen}
        aria-haspopup="menu"
        title="Queue & Artist Radio actions"
        className="w-7 h-7 rounded-full flex items-center justify-center kafal-text-muted hover:kafal-text-primary hover:bg-[var(--bg-elevated)] transition-colors cursor-pointer"
      >
        <MoreVertical className="w-3.5 h-3.5" />
      </button>

      {isOpen && (
        <div
          role="menu"
          className="absolute right-0 bottom-full mb-1.5 w-44 kafal-card rounded-xl p-1 shadow-xl z-40 space-y-0.5 animate-fade-in-up"
        >
          {onPlayNext && (
            <button
              type="button"
              role="menuitem"
              onClick={(e) => {
                e.stopPropagation();
                onPlayNext(e);
                setIsOpen(false);
              }}
              className="w-full px-2.5 py-2 rounded-lg text-left text-[11.5px] font-semibold kafal-text-primary hover:bg-[var(--bg-elevated)] flex items-center gap-2 cursor-pointer"
            >
              <ListPlus className="w-3.5 h-3.5 kafal-accent-text shrink-0" />
              <span>Play Next</span>
            </button>
          )}
          {onAddToQueue && (
            <button
              type="button"
              role="menuitem"
              onClick={(e) => {
                e.stopPropagation();
                onAddToQueue(e);
                setIsOpen(false);
              }}
              className="w-full px-2.5 py-2 rounded-lg text-left text-[11.5px] font-semibold kafal-text-primary hover:bg-[var(--bg-elevated)] flex items-center gap-2 cursor-pointer"
            >
              <ListEnd className="w-3.5 h-3.5 kafal-accent-text shrink-0" />
              <span>Add to Queue</span>
            </button>
          )}
          {onMoreLikeSong && (
            <button
              type="button"
              role="menuitem"
              onClick={(e) => {
                e.stopPropagation();
                onMoreLikeSong(e);
                setIsOpen(false);
              }}
              className="w-full px-2.5 py-2 rounded-lg text-left text-[11.5px] font-semibold kafal-text-primary hover:bg-[var(--bg-elevated)] flex items-center gap-2 cursor-pointer"
            >
              <Sparkles className="w-3.5 h-3.5 kafal-accent-text shrink-0" />
              <span className="truncate">More like this song</span>
            </button>
          )}
          {onStartArtistRadio && (
            <button
              type="button"
              role="menuitem"
              onClick={(e) => {
                e.stopPropagation();
                onStartArtistRadio(e);
                setIsOpen(false);
              }}
              className="w-full px-2.5 py-2 rounded-lg text-left text-[11.5px] font-semibold kafal-accent-copper-text hover:bg-[var(--bg-elevated)] flex items-center gap-2 cursor-pointer"
            >
              <Radio className="w-3.5 h-3.5 shrink-0" />
              <span>Start Artist Radio</span>
            </button>
          )}
          {onPickVersion && (
            <button
              type="button"
              role="menuitem"
              onClick={(e) => {
                e.stopPropagation();
                onPickVersion(e);
                setIsOpen(false);
              }}
              className="w-full px-2.5 py-2 rounded-lg text-left text-[11.5px] font-semibold text-[#FF3B5C] hover:bg-[#FF3B5C]/12 flex items-center gap-2 cursor-pointer"
            >
              <Sparkles className="w-3.5 h-3.5 shrink-0" />
              <span className="truncate">Wrong Song? Pick Version</span>
            </button>
          )}
        </div>
      )}
    </div>
  );
};
