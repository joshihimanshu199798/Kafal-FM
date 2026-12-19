import React, { useState } from 'react';
import {
  AlertCircle,
  Check,
  Copy,
  Disc3,
  Link2,
  Loader2,
  LogOut,
  RefreshCw,
  Settings2,
  Sparkles,
  Upload,
  X,
} from 'lucide-react';
import {
  SpotifyAuthSession,
  getSpotifyClientId,
  getSpotifyRedirectUri,
} from '../services/spotifyAuth';
import { SpotifySyncState } from '../services/spotifySyncService';
import { SafeCoverImage } from './SafeCoverImage';

export interface SpotifySyncPanelFeedback {
  ok: boolean;
  message: string;
}

interface SpotifySyncPanelProps {
  spotifySession: SpotifyAuthSession | null;
  spotifySyncState: SpotifySyncState;
  isConnectingSpotify: boolean;
  isSyncingSpotify: boolean;
  isImportingPublicLink: boolean;
  feedback: SpotifySyncPanelFeedback | null;
  onDismissFeedback: () => void;
  onConnectSpotify: (clientIdOverride?: string) => void;
  onSyncSpotifyNow: () => void;
  onDisconnectSpotify: () => void;
  onImportPublicSpotifyUrl: (url: string) => Promise<boolean>;
  onOpenOtherImportModal?: () => void;
  compact?: boolean;
}

export const SpotifySyncPanel: React.FC<SpotifySyncPanelProps> = ({
  spotifySession,
  spotifySyncState,
  isConnectingSpotify,
  isSyncingSpotify,
  isImportingPublicLink,
  feedback,
  onDismissFeedback,
  onConnectSpotify,
  onSyncSpotifyNow,
  onDisconnectSpotify,
  onImportPublicSpotifyUrl,
  onOpenOtherImportModal,
  compact = false,
}) => {
  const [publicUrlInput, setPublicUrlInput] = useState('');
  const [showClientConfig, setShowClientConfig] = useState(false);
  const [clientIdInput, setClientIdInput] = useState(() => getSpotifyClientId());
  const [copiedRedirect, setCopiedRedirect] = useState(false);

  const redirectUri = getSpotifyRedirectUri();
  const hasClientId = Boolean(getSpotifyClientId() || clientIdInput.trim());

  const handlePublicSubmit = async (e: React.FormEvent) => {
    e.preventDefault();
    const clean = publicUrlInput.trim();
    if (!clean || isImportingPublicLink) return;
    const ok = await onImportPublicSpotifyUrl(clean);
    if (ok) {
      setPublicUrlInput('');
    }
  };

  const handleCopyRedirectUri = async () => {
    try {
      await navigator.clipboard.writeText(redirectUri);
      setCopiedRedirect(true);
      globalThis.setTimeout(() => setCopiedRedirect(false), 1800);
    } catch {
      // ignore clipboard errors cleanly
    }
  };

  const topArtists = spotifySyncState.topArtists || [];
  const syncedPlaylists = spotifySyncState.playlists || [];

  return (
    <section
      aria-label="Spotify Playlist and Taste Sync"
      className={`kafal-card rounded-3xl ${compact ? 'p-4' : 'p-4 sm:p-5'} space-y-4 border border-[var(--border-hairline)]`}
    >
      {/* Header Row */}
      <div className="flex items-start justify-between gap-3 flex-wrap">
        <div className="space-y-0.5 min-w-0 flex-1">
          <p className="text-[10.5px] font-bold uppercase tracking-wider text-emerald-600 dark:text-emerald-400 flex items-center gap-1.5">
            <Sparkles className="w-3.5 h-3.5 shrink-0" />
            <span>Spotify Sync &amp; Zero-Config Import</span>
          </p>
          <h3 className="font-display font-extrabold text-base sm:text-lg kafal-text-primary">
            Spotify Playlist &amp; Taste Sync
          </h3>
          <p className="text-xs kafal-text-secondary leading-relaxed">
            Sync your Spotify playlists &amp; top artists via PKCE or paste any public Spotify playlist link—plays full songs via free HTML5 audio.
          </p>
        </div>

        {/* Connect / Connected Controls */}
        <div className="flex items-center gap-2 flex-wrap shrink-0">
          {spotifySession ? (
            <>
              <button
                type="button"
                onClick={onSyncSpotifyNow}
                disabled={isSyncingSpotify}
                className="min-h-[38px] px-3.5 py-1.5 rounded-full kafal-btn-primary text-xs font-bold inline-flex items-center gap-1.5 cursor-pointer kafal-press disabled:opacity-60"
              >
                {isSyncingSpotify ? (
                  <Loader2 className="w-3.5 h-3.5 animate-spin" />
                ) : (
                  <RefreshCw className="w-3.5 h-3.5" />
                )}
                <span>{isSyncingSpotify ? 'Syncing...' : 'Sync Library'}</span>
              </button>
              <button
                type="button"
                onClick={onDisconnectSpotify}
                aria-label="Disconnect Spotify"
                className="min-h-[38px] px-3 py-1.5 rounded-full bg-[var(--bg-elevated)] border border-[var(--border-hairline)] hover:border-red-500/40 text-xs font-semibold kafal-text-secondary hover:text-red-500 inline-flex items-center gap-1.5 cursor-pointer"
              >
                <LogOut className="w-3.5 h-3.5" />
                <span>Disconnect</span>
              </button>
            </>
          ) : (
            <>
              <button
                type="button"
                onClick={() => {
                  if (!hasClientId) {
                    setShowClientConfig(true);
                    return;
                  }
                  onConnectSpotify(clientIdInput.trim() || undefined);
                }}
                disabled={isConnectingSpotify}
                className="min-h-[38px] px-4 py-1.5 rounded-full bg-[#1DB954] hover:bg-[#1aa34a] text-white text-xs font-bold inline-flex items-center gap-1.5 cursor-pointer kafal-press disabled:opacity-60 shadow-sm"
              >
                {isConnectingSpotify ? (
                  <Loader2 className="w-3.5 h-3.5 animate-spin" />
                ) : (
                  <Disc3 className="w-3.5 h-3.5" />
                )}
                <span>
                  {isConnectingSpotify ? 'Connecting...' : 'Connect Spotify'}
                </span>
              </button>
              <button
                type="button"
                onClick={() => setShowClientConfig((prev) => !prev)}
                aria-label="Spotify OAuth setup details"
                title="Spotify Client ID & Redirect URI"
                className="w-9 h-9 rounded-full bg-[var(--bg-elevated)] border border-[var(--border-hairline)] flex items-center justify-center kafal-text-muted hover:kafal-text-primary cursor-pointer"
              >
                <Settings2 className="w-4 h-4" />
              </button>
            </>
          )}
        </div>
      </div>

      {/* Connected Listener Summary */}
      {spotifySession && (
        <div className="rounded-2xl px-3.5 py-2.5 bg-[var(--bg-elevated)] border border-[var(--border-hairline)] flex items-center justify-between gap-3 flex-wrap">
          <div className="flex items-center gap-2.5 min-w-0">
            {spotifySyncState.user?.avatarUrl ? (
              <SafeCoverImage
                src={spotifySyncState.user.avatarUrl}
                alt={spotifySyncState.user.displayName}
                className="w-8 h-8 rounded-full object-cover shrink-0"
              />
            ) : (
              <div className="w-8 h-8 rounded-full bg-emerald-500/15 text-emerald-600 dark:text-emerald-400 flex items-center justify-center shrink-0">
                <Disc3 className="w-4 h-4" />
              </div>
            )}
            <div className="min-w-0">
              <p className="text-xs font-bold kafal-text-primary truncate">
                {spotifySyncState.user?.displayName || 'Connected to Spotify'}
              </p>
              <p className="text-[11px] kafal-text-muted kafal-tabular truncate">
                {syncedPlaylists.length} synced playlists · {topArtists.length} top artists
                {spotifySyncState.lastSyncedAt
                  ? ` · Updated ${new Date(
                      spotifySyncState.lastSyncedAt
                    ).toLocaleTimeString([], {
                      hour: '2-digit',
                      minute: '2-digit',
                    })}`
                  : ''}
              </p>
            </div>
          </div>
          <span className="px-2 py-0.5 rounded-full bg-emerald-500/15 text-emerald-700 dark:text-emerald-300 text-[10px] font-bold">
            PKCE Active
          </span>
        </div>
      )}

      {/* Optional PKCE Client ID & Redirect URI Drawer (shown when unconfigured or toggled) */}
      {showClientConfig && !spotifySession && (
        <div className="rounded-2xl p-3.5 bg-[var(--bg-elevated)] border border-[var(--border-hairline)] space-y-2.5 text-xs">
          <div className="flex items-center justify-between gap-2">
            <p className="font-bold kafal-text-primary">
              Spotify Developer App Setup (PKCE — No Secret)
            </p>
            <button
              type="button"
              onClick={() => setShowClientConfig(false)}
              className="w-6 h-6 rounded-full flex items-center justify-center kafal-text-muted hover:kafal-text-primary cursor-pointer"
              aria-label="Close Spotify setup details"
            >
              <X className="w-3.5 h-3.5" />
            </button>
          </div>

          <div className="space-y-1">
            <label
              htmlFor="spotify-pkce-client-id"
              className="text-[11px] font-semibold kafal-text-secondary block"
            >
              Spotify Client ID (`VITE_SPOTIFY_CLIENT_ID`)
            </label>
            <div className="flex items-center gap-2">
              <input
                id="spotify-pkce-client-id"
                type="text"
                value={clientIdInput}
                onChange={(e) => setClientIdInput(e.target.value)}
                placeholder="Paste your 32-character Spotify Client ID..."
                className="flex-1 min-w-0 min-h-[38px] px-3 py-1.5 rounded-xl bg-[var(--bg-surface)] border border-[var(--border-hairline)] text-xs kafal-text-primary placeholder:text-[var(--text-muted)] focus:outline-none focus-visible:ring-2 focus-visible:ring-[var(--accent-primary)]"
              />
              <button
                type="button"
                disabled={!clientIdInput.trim() || isConnectingSpotify}
                onClick={() => onConnectSpotify(clientIdInput.trim())}
                className="min-h-[38px] px-3.5 py-1.5 rounded-xl bg-[#1DB954] text-white text-xs font-bold disabled:opacity-45 cursor-pointer shrink-0"
              >
                Save &amp; Connect
              </button>
            </div>
          </div>

          <div className="flex items-center justify-between gap-2 flex-wrap pt-1 text-[11px] kafal-text-muted">
            <span className="truncate">
              Redirect URI: <code className="font-mono kafal-text-primary">{redirectUri}</code>
            </span>
            <button
              type="button"
              onClick={handleCopyRedirectUri}
              className="px-2.5 py-1 rounded-lg bg-[var(--bg-surface)] border border-[var(--border-hairline)] text-[10.5px] font-semibold kafal-text-primary inline-flex items-center gap-1 cursor-pointer"
            >
              {copiedRedirect ? (
                <>
                  <Check className="w-3 h-3 text-emerald-500" />
                  <span>Copied</span>
                </>
              ) : (
                <>
                  <Copy className="w-3 h-3" />
                  <span>Copy URI</span>
                </>
              )}
            </button>
          </div>
        </div>
      )}

      {/* Zero-Config Public Spotify Playlist Link Form (Works Without Login) */}
      <form onSubmit={handlePublicSubmit} className="space-y-2">
        <label
          htmlFor={compact ? 'spotify-public-url-vault' : 'spotify-public-url-profile'}
          className="text-[11px] font-bold uppercase tracking-wider kafal-text-muted block"
        >
          Paste Public Spotify Playlist Link (No Login Required)
        </label>
        <div className="flex items-center gap-2 flex-col sm:flex-row">
          <div className="relative flex-1 w-full">
            <Link2
              className="w-4 h-4 kafal-text-muted absolute left-3.5 top-1/2 -translate-y-1/2 pointer-events-none"
              aria-hidden="true"
            />
            <input
              id={compact ? 'spotify-public-url-vault' : 'spotify-public-url-profile'}
              type="text"
              value={publicUrlInput}
              onChange={(e) => setPublicUrlInput(e.target.value)}
              placeholder="https://open.spotify.com/playlist/..."
              className="w-full min-h-[42px] pl-10 pr-3.5 py-2 rounded-2xl bg-[var(--bg-elevated)] border border-[var(--border-hairline)] text-xs sm:text-sm kafal-text-primary placeholder:text-[var(--text-muted)] focus:outline-none focus-visible:ring-2 focus-visible:ring-[var(--accent-primary)]"
            />
          </div>
          <div className="flex items-center gap-2 w-full sm:w-auto shrink-0">
            <button
              type="submit"
              disabled={!publicUrlInput.trim() || isImportingPublicLink}
              className="flex-1 sm:flex-none min-h-[42px] px-4 py-2 rounded-2xl kafal-btn-primary text-xs font-bold inline-flex items-center justify-center gap-1.5 disabled:opacity-45 cursor-pointer kafal-press"
            >
              {isImportingPublicLink ? (
                <Loader2 className="w-3.5 h-3.5 animate-spin" />
              ) : (
                <Upload className="w-3.5 h-3.5" />
              )}
              <span>{isImportingPublicLink ? 'Importing...' : 'Import Link'}</span>
            </button>
            {onOpenOtherImportModal && (
              <button
                type="button"
                onClick={onOpenOtherImportModal}
                className="min-h-[42px] px-3 py-2 rounded-2xl kafal-feature-pill text-xs font-semibold inline-flex items-center gap-1 cursor-pointer shrink-0"
              >
                <span>CSV / Other Apps</span>
              </button>
            )}
          </div>
        </div>
      </form>

      {/* Synced Top Artists Taste Signal Strip */}
      {topArtists.length > 0 && (
        <div className="pt-1 space-y-1.5">
          <p className="text-[10.5px] font-bold uppercase tracking-wider kafal-text-muted">
            Synced Spotify Taste Signals
          </p>
          <div className="flex items-center gap-1.5 flex-wrap">
            {topArtists.slice(0, 6).map((artist) => (
              <span
                key={artist.id}
                className="px-2.5 py-1 rounded-full bg-[var(--bg-elevated)] border border-[var(--border-hairline)] text-[11px] font-semibold kafal-text-primary inline-flex items-center gap-1.5"
              >
                {artist.imageUrl && (
                  <SafeCoverImage
                    src={artist.imageUrl}
                    alt={artist.name}
                    className="w-4 h-4 rounded-full object-cover"
                  />
                )}
                <span>{artist.name}</span>
              </span>
            ))}
          </div>
        </div>
      )}

      {/* Feedback Banner */}
      {feedback && (
        <div
          role={feedback.ok ? 'status' : 'alert'}
          aria-live="polite"
          className={`rounded-2xl px-3.5 py-2.5 text-xs flex items-start justify-between gap-2.5 border ${
            feedback.ok
              ? 'bg-emerald-500/10 border-emerald-500/30 text-emerald-700 dark:text-emerald-300'
              : 'bg-red-500/10 border-red-500/35 text-red-700 dark:text-red-300'
          }`}
        >
          <div className="flex items-start gap-2 min-w-0">
            {feedback.ok ? (
              <Check className="w-4 h-4 shrink-0 mt-0.5" />
            ) : (
              <AlertCircle className="w-4 h-4 shrink-0 mt-0.5" />
            )}
            <span className="leading-relaxed font-medium">
              {feedback.message}
            </span>
          </div>
          <button
            type="button"
            onClick={onDismissFeedback}
            aria-label="Dismiss Spotify notice"
            className="w-6 h-6 rounded-full flex items-center justify-center hover:bg-black/10 dark:hover:bg-white/10 shrink-0 cursor-pointer"
          >
            <X className="w-3.5 h-3.5" />
          </button>
        </div>
      )}
    </section>
  );
};
