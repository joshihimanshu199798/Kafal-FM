import React, { memo } from 'react';
import {
  Compass,
  Library,
  Pause,
  Play,
  User,
  Users,
} from 'lucide-react';
import { Track } from '../data/tracks';
import { SafeCoverImage } from './SafeCoverImage';
import { parseTrackEntities } from '../utils/trackMetadataParser';
import { usePlaybackProgress } from '../utils/playbackProgressStore';
import { getCanonicalTrackKey } from '../playback/trackKey';

export type CapsuleNavTabId = 'explore' | 'artists' | 'media-player' | 'profile';

interface UnifiedBottomCapsuleDockProps {
  activeTab: CapsuleNavTabId;
  onSelectTab: (tab: CapsuleNavTabId) => void;
  currentTrack: Track | null;
  isPlaying: boolean;
  isNowPlayingOpen: boolean;
  onOpenFullPlayer: () => void;
  onPlayPause: () => void;
  onNextTrack: () => void;
  onPreviousTrack: () => void;
  onDismissPlayer?: () => void;
  onSeek?: (newTimeSeconds: number) => void;
  onOpenSearch?: () => void;
  isSearchOpen?: boolean;
  isYouTubeFallbackActive?: boolean;
  isDark?: boolean;
  heroPlayer?: React.ReactNode;
}

const LegacyProgressHairline: React.FC<{
  trackId: string;
  trackDurationSeconds?: number;
}> = memo(({ trackId, trackDurationSeconds }) => {
  const progress = usePlaybackProgress(true);
  const isCurrent = !progress.trackId || progress.trackId === trackId;
  const fullDur =
    typeof trackDurationSeconds === 'number' && trackDurationSeconds >= 45
      ? trackDurationSeconds
      : 0;
  const rawDur = isCurrent ? progress.duration : fullDur || 240;
  const dur = rawDur > 0 && !(rawDur <= 35 && fullDur >= 45) ? rawDur : fullDur || 240;
  const cur = isCurrent ? Math.max(0, progress.currentTime) : 0;
  const ratio = Math.min(1, Math.max(0, dur > 0 ? cur / dur : 0));

  return (
    <div
      aria-hidden="true"
      className="w-full h-[2px] bg-[var(--border-hairline)] overflow-hidden"
    >
      <div
        className="w-full h-full bg-[var(--accent)] origin-left will-change-transform transition-transform duration-150 ease-linear"
        style={{ transform: `scaleX(${ratio})` }}
      />
    </div>
  );
});

LegacyProgressHairline.displayName = 'LegacyProgressHairline';

const NAV_TABS: Array<{
  id: CapsuleNavTabId;
  label: string;
  testId: string;
  Icon: React.ComponentType<{ className?: string }>;
}> = [
  { id: 'explore', label: 'Explore', testId: 'nav-tab-explore', Icon: Compass },
  { id: 'artists', label: 'Artists', testId: 'nav-tab-artists', Icon: Users },
  { id: 'media-player', label: 'Library', testId: 'nav-tab-library', Icon: Library },
  { id: 'profile', label: 'Profile', testId: 'nav-tab-profile', Icon: User },
];

/**
 * Restored 4-tab bottom floating capsule dock (Explore · Artists · Library · Profile)
 * styled with the Graphite Studio & Acid Mint theme.
 */
export const UnifiedBottomCapsuleDock: React.FC<UnifiedBottomCapsuleDockProps> = ({
  activeTab,
  onSelectTab,
  currentTrack,
  isPlaying,
  isNowPlayingOpen,
  onOpenFullPlayer,
  onPlayPause,
  isSearchOpen = false,
  heroPlayer,
}) => {
  const parsedCurrent = currentTrack ? parseTrackEntities(currentTrack) : null;
  const displayTitle = parsedCurrent?.cleanTitle || currentTrack?.title || 'Now Playing';
  const displayArtist = parsedCurrent?.displayArtistLine || currentTrack?.artist || '';

  return (
    <div
      className="fixed inset-x-0 bottom-0 z-40 pointer-events-none flex flex-col gap-2 px-3 pt-4"
      style={{
        paddingBottom: 'max(10px, env(safe-area-inset-bottom, 0px))',
        background:
          'linear-gradient(to top, var(--bg-canvas) 0%, color-mix(in srgb, var(--bg-canvas) 82%, transparent) 55%, transparent 100%)',
      }}
    >
      {/* Docked 3-State Mini-Player above the 4-tab bar */}
      {heroPlayer ? (
        heroPlayer
      ) : (
        currentTrack &&
        !isNowPlayingOpen && (
          <div className="kafal-dock-frosted pointer-events-auto w-full sm:max-w-[520px] sm:mx-auto rounded-2xl border overflow-hidden">
            <LegacyProgressHairline
              trackId={currentTrack.id}
              trackDurationSeconds={currentTrack.durationSeconds}
            />
            <div className="px-3 h-[54px] flex items-center gap-2.5">
              <button
                type="button"
                onClick={onOpenFullPlayer}
                className="flex-1 min-w-0 flex items-center gap-2.5 text-left cursor-pointer"
              >
                <SafeCoverImage
                  trackId={currentTrack.id}
                  trackKey={getCanonicalTrackKey(currentTrack)}
                  videoId={currentTrack.youtubeId}
                  src={currentTrack.thumbnailUrl}
                  title={displayTitle}
                  artist={parsedCurrent?.primaryArtist}
                  alt={displayTitle}
                  variant="tile"
                  loading="eager"
                  className="w-[38px] h-[38px] rounded-xl overflow-hidden shrink-0 border border-[var(--border-glass)]"
                  imgClassName="w-full h-full object-cover"
                />
                <div className="min-w-0 flex-1">
                  <p className="font-display text-[13px] font-bold text-[var(--text-primary)] truncate leading-tight">
                    {displayTitle}
                  </p>
                  <p className="text-[11px] text-[var(--text-secondary)] truncate leading-tight mt-0.5">
                    {displayArtist}
                  </p>
                </div>
              </button>
              <button
                type="button"
                onClick={onPlayPause}
                aria-label={isPlaying ? 'Pause' : 'Play'}
                style={{ color: 'var(--accent-on-solid, #080A09)' }}
                className="w-9 h-9 rounded-full bg-[var(--accent)] flex items-center justify-center cursor-pointer active:scale-92 shrink-0"
              >
                {isPlaying ? (
                  <Pause className="w-4 h-4 fill-current" />
                ) : (
                  <Play className="w-4 h-4 fill-current ml-0.5" />
                )}
              </button>
            </div>
          </div>
        )
      )}

      {/* Restored 4-Tab Pill Switcher: Explore · Artists · Library · Profile */}
      <nav
        aria-label="Primary Navigation"
        className="kafal-dock-frosted pointer-events-auto w-full sm:max-w-[520px] sm:mx-auto rounded-full border select-none px-1.5 py-1"
      >
        <div className="grid grid-cols-4 items-center gap-1">
          {NAV_TABS.map(({ id, label, testId, Icon }) => {
            const isActive = !isSearchOpen && activeTab === id;
            return (
              <button
                key={id}
                type="button"
                data-testid={testId}
                onClick={() => onSelectTab(id)}
                aria-current={isActive ? 'page' : undefined}
                style={
                  isActive
                    ? {
                        backgroundColor: 'color-mix(in srgb, var(--accent) 20%, transparent)',
                        borderColor: 'color-mix(in srgb, var(--accent) 42%, transparent)',
                        color: 'var(--accent-text)',
                      }
                    : undefined
                }
                className={`relative h-11 rounded-full border border-transparent flex flex-col items-center justify-center gap-0.5 text-[10.5px] font-bold whitespace-nowrap shrink-0 cursor-pointer transition-colors ${
                  isActive
                    ? ''
                    : 'text-[var(--text-primary)]/75 hover:text-[var(--text-primary)]'
                }`}
              >
                <Icon className={`w-[18px] h-[18px] ${isActive ? 'stroke-[2.4]' : 'stroke-[1.9]'}`} />
                <span className="leading-none">{label}</span>
              </button>
            );
          })}
        </div>
      </nav>
    </div>
  );
};
