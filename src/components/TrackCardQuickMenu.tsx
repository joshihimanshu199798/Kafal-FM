import React, { useCallback, useEffect, useLayoutEffect, useRef, useState } from 'react';
import { createPortal } from 'react-dom';
import { EyeOff, ListEnd, ListPlus, MoreVertical, Radio, Sparkles } from 'lucide-react';

interface TrackCardQuickMenuProps {
  trackTitle: string;
  onPlayNext?: (e: React.MouseEvent) => void;
  onAddToQueue?: (e: React.MouseEvent) => void;
  onStartArtistRadio?: (e: React.MouseEvent) => void;
  onMoreLikeSong?: (e: React.MouseEvent) => void;
  onPickVersion?: (e: React.MouseEvent) => void;
  onNotInterested?: (e: React.MouseEvent) => void;
}

const MENU_WIDTH = 188;
const VIEWPORT_MARGIN = 10;

export const TrackCardQuickMenu: React.FC<TrackCardQuickMenuProps> = React.memo(({
  trackTitle,
  onPlayNext,
  onAddToQueue,
  onStartArtistRadio,
  onMoreLikeSong,
  onPickVersion,
  onNotInterested,
}) => {
  const [isOpen, setIsOpen] = useState(false);
  const [menuPos, setMenuPos] = useState<{ top: number; left: number; openAbove: boolean } | null>(null);
  const triggerRef = useRef<HTMLButtonElement | null>(null);
  const menuRef = useRef<HTMLDivElement | null>(null);

  const hasActions = Boolean(
    onPlayNext ||
      onAddToQueue ||
      onStartArtistRadio ||
      onMoreLikeSong ||
      onPickVersion ||
      onNotInterested
  );

  const updateMenuPosition = useCallback(() => {
    const btn = triggerRef.current;
    if (!btn) return;
    const rect = btn.getBoundingClientRect();
    const estimatedHeight = menuRef.current?.offsetHeight || 168;
    const spaceAbove = rect.top - VIEWPORT_MARGIN;
    const spaceBelow = window.innerHeight - rect.bottom - VIEWPORT_MARGIN;
    const openAbove = spaceAbove >= estimatedHeight || spaceAbove > spaceBelow;
    const rawLeft = rect.right - MENU_WIDTH;
    const left = Math.max(
      VIEWPORT_MARGIN,
      Math.min(rawLeft, window.innerWidth - MENU_WIDTH - VIEWPORT_MARGIN)
    );
    const top = openAbove
      ? Math.max(VIEWPORT_MARGIN, rect.top - estimatedHeight - 6)
      : Math.min(window.innerHeight - estimatedHeight - VIEWPORT_MARGIN, rect.bottom + 6);
    setMenuPos({ top, left, openAbove });
  }, []);

  useLayoutEffect(() => {
    if (!isOpen) {
      setMenuPos(null);
      return;
    }
    updateMenuPosition();
  }, [isOpen, updateMenuPosition]);

  useEffect(() => {
    if (!isOpen) return;
    const handleOutside = (e: Event) => {
      const target = e.target as Node | null;
      if (
        target &&
        (triggerRef.current?.contains(target) || menuRef.current?.contains(target))
      ) {
        return;
      }
      setIsOpen(false);
    };
    const handleKey = (e: KeyboardEvent) => {
      if (e.key === 'Escape') setIsOpen(false);
    };
    const handleScrollOrResize = () => {
      setIsOpen(false);
    };
    document.addEventListener('pointerdown', handleOutside);
    window.addEventListener('keydown', handleKey);
    window.addEventListener('resize', handleScrollOrResize, { passive: true });
    window.addEventListener('scroll', handleScrollOrResize, { capture: true, passive: true });
    return () => {
      document.removeEventListener('pointerdown', handleOutside);
      window.removeEventListener('keydown', handleKey);
      window.removeEventListener('resize', handleScrollOrResize);
      window.removeEventListener('scroll', handleScrollOrResize, { capture: true });
    };
  }, [isOpen]);

  if (!hasActions) {
    return null;
  }

  return (
    <div
      className="relative shrink-0"
      onClick={(e) => e.stopPropagation()}
    >
      <button
        ref={triggerRef}
        type="button"
        onClick={(e) => {
          e.stopPropagation();
          setIsOpen((prev) => !prev);
        }}
        aria-label={`More actions for ${trackTitle}`}
        aria-expanded={isOpen}
        aria-haspopup="menu"
        title="More actions"
        className="w-7 h-7 rounded-full flex items-center justify-center kafal-text-muted hover:kafal-text-primary hover:bg-[var(--bg-elevated)] transition-colors cursor-pointer"
      >
        <MoreVertical className="w-3.5 h-3.5" />
      </button>

      {isOpen &&
        menuPos &&
        typeof document !== 'undefined' &&
        createPortal(
          <div
            ref={menuRef}
            role="menu"
            aria-label={`Actions for ${trackTitle}`}
            onClick={(e) => e.stopPropagation()}
            style={{
              position: 'fixed',
              top: menuPos.top,
              left: menuPos.left,
              width: MENU_WIDTH,
              zIndex: 9999,
            }}
            className="kafal-card rounded-xl p-1 shadow-2xl space-y-0.5 border border-[var(--border-hairline)] animate-fade-in-up"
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
            {onNotInterested && (
              <button
                type="button"
                role="menuitem"
                onClick={(e) => {
                  e.stopPropagation();
                  onNotInterested(e);
                  setIsOpen(false);
                }}
                className="w-full px-2.5 py-2 rounded-lg text-left text-[11.5px] font-semibold kafal-text-secondary hover:text-red-500 hover:bg-red-500/10 flex items-center gap-2 cursor-pointer border-t border-[var(--border-hairline)] mt-0.5 pt-2"
              >
                <EyeOff className="w-3.5 h-3.5 shrink-0" />
                <span>Not Interested</span>
              </button>
            )}
          </div>,
          document.body
        )}
    </div>
  );
});

TrackCardQuickMenu.displayName = 'TrackCardQuickMenu';
