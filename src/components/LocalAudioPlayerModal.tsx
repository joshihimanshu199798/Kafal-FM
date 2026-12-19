import React, { useEffect, useMemo, useRef, useState } from 'react';
import {
  AlertCircle,
  Check,
  ChevronDown,
  Disc3,
  Heart,
  ListMusic,
  Loader2,
  Mic2,
  Pause,
  Pencil,
  Play,
  Repeat,
  Repeat1,
  RotateCcw,
  RotateCw,
  Shuffle,
  SkipBack,
  SkipForward,
  Sliders,
  Speaker,
  Sparkles,
  Timer,
  Upload,
  X,
} from 'lucide-react';
import { Track } from '../data/tracks';
import { fetchTrackLyrics } from '../services/lyricsService';
import {
  LocalMediaItem,
  formatDurationClock,
  formatFileSize,
  getSessionPlaybackUrl,
} from '../utils/localMediaLibrary';
import {
  LOCAL_EQ_LABELS,
  LOCAL_EQ_PRESETS,
  LocalEqPresetName,
  LocalMediaDspController,
  LocalMediaDspState,
  loadLocalDspState,
  saveLocalDspState,
} from '../utils/localMediaDsp';
import {
  AudioOutputDeviceInfo,
  listAudioOutputDevices,
  routeElementToOutput,
  supportsAudioOutputRouting,
} from '../utils/nativeMediaBridge';
import { parseLrcLyrics } from '../utils/subtitleParser';

interface LocalAudioPlayerModalProps {
  queue: LocalMediaItem[];
  currentIndex: number;
  onSelectIndex: (idx: number) => void;
  onClose: () => void;
  onToggleFavorite: (itemId: string) => void;
  onProgress: (itemId: string, posSec: number, durationSec: number, markPlayed?: boolean) => void;
  onUpdateMeta: (itemId: string, patch: Partial<Pick<LocalMediaItem, 'title' | 'artist' | 'album' | 'lyrics'>>) => void;
  onAttachMissingFile?: (item: LocalMediaItem, file: File) => void;
}

const PRESET_NAMES = Object.keys(LOCAL_EQ_PRESETS) as Array<Exclude<LocalEqPresetName, 'Custom'>>;

export const LocalAudioPlayerModal: React.FC<LocalAudioPlayerModalProps> = ({
  queue,
  currentIndex,
  onSelectIndex,
  onClose,
  onToggleFavorite,
  onProgress,
  onUpdateMeta,
  onAttachMissingFile,
}) => {
  const item = queue[currentIndex];
  const audioRef = useRef<HTMLAudioElement>(null);
  const dspRef = useRef<LocalMediaDspController | null>(null);
  const relinkInputRef = useRef<HTMLInputElement>(null);
  const lyricsInputRef = useRef<HTMLInputElement>(null);
  const lastSavedRef = useRef(0);

  const [tab, setTab] = useState<'player' | 'eq' | 'lyrics' | 'queue'>('player');
  const [isPlaying, setIsPlaying] = useState(false);
  const [currentTime, setCurrentTime] = useState(0);
  const [duration, setDuration] = useState(item?.durationSec || 0);
  const [shuffle, setShuffle] = useState(false);
  const [repeatMode, setRepeatMode] = useState<'off' | 'all' | 'one'>('off');
  const [decodeError, setDecodeError] = useState<string | null>(null);

  // A-B Repeat
  const [pointA, setPointA] = useState<number | null>(null);
  const [pointB, setPointB] = useState<number | null>(null);

  // DSP / 10-band EQ
  const [dsp, setDsp] = useState<LocalMediaDspState>(() => loadLocalDspState());

  // Sleep timer
  const [sleepEndAt, setSleepEndAt] = useState<number | null>(null);
  const [sleepMinsLeft, setSleepMinsLeft] = useState<number | null>(null);

  // Output routing
  const [outputDevices, setOutputDevices] = useState<AudioOutputDeviceInfo[]>([]);
  const [selectedSinkId, setSelectedSinkId] = useState('default');
  const canRouteOutput = useMemo(() => supportsAudioOutputRouting(), []);

  // Metadata edit mode
  const [editingMeta, setEditingMeta] = useState(false);
  const [editTitle, setEditTitle] = useState(item?.title || '');
  const [editArtist, setEditArtist] = useState(item?.artist || '');
  const [editAlbum, setEditAlbum] = useState(item?.album || '');

  // Live online synced lyrics search state
  const [lyricsLoading, setLyricsLoading] = useState(false);
  const [lyricsStatus, setLyricsStatus] = useState<string | null>(null);

  const mediaUrl = useMemo(() => (item ? getSessionPlaybackUrl(item) : null), [item]);

  useEffect(() => {
    if (!item) return;
    setEditTitle(item.title);
    setEditArtist(item.artist);
    setEditAlbum(item.album);
    setLyricsStatus(null);
    setLyricsLoading(false);
    setDuration(item.durationSec || 0);
    setCurrentTime(0);
    setPointA(null);
    setPointB(null);
    setDecodeError(null);
    lastSavedRef.current = 0;
  }, [item?.id]);

  // Create/dispose dedicated 10-band DSP controller
  useEffect(() => {
    dspRef.current = new LocalMediaDspController();
    return () => {
      dspRef.current?.dispose();
      dspRef.current = null;
    };
  }, []);

  useEffect(() => {
    saveLocalDspState(dsp);
    dspRef.current?.applyState(dsp);
  }, [dsp]);

  // Load output devices if browser allows
  useEffect(() => {
    if (!canRouteOutput) return;
    void listAudioOutputDevices().then(setOutputDevices);
  }, [canRouteOutput]);

  // Sleep timer countdown
  useEffect(() => {
    if (!sleepEndAt) {
      setSleepMinsLeft(null);
      return;
    }
    const tick = () => {
      const rem = sleepEndAt - Date.now();
      if (rem <= 0) {
        audioRef.current?.pause();
        setSleepEndAt(null);
        setSleepMinsLeft(null);
      } else {
        setSleepMinsLeft(Math.ceil(rem / 60000));
      }
    };
    tick();
    const id = window.setInterval(tick, 10000);
    return () => window.clearInterval(id);
  }, [sleepEndAt]);

  // Attach DSP on playback element readiness
  useEffect(() => {
    const el = audioRef.current;
    if (el && mediaUrl && dspRef.current) {
      dspRef.current.attach(el);
      dspRef.current.applyState(dsp);
    }
  }, [mediaUrl, item?.id]);

  // Media Session metadata
  useEffect(() => {
    if (!item || !('mediaSession' in navigator)) return;
    try {
      navigator.mediaSession.metadata = new MediaMetadata({
        title: item.title,
        artist: item.artist,
        album: item.album,
      });
      navigator.mediaSession.setActionHandler('play', () => void audioRef.current?.play());
      navigator.mediaSession.setActionHandler('pause', () => audioRef.current?.pause());
      navigator.mediaSession.setActionHandler('previoustrack', handlePrev);
      navigator.mediaSession.setActionHandler('nexttrack', handleNext);
    } catch {
      // ignore
    }
  }, [item?.id, item?.title, item?.artist, item?.album]);

  const lrcLines = useMemo(() => {
    if (!item?.lyrics) return [];
    return parseLrcLyrics(item.lyrics);
  }, [item?.lyrics]);

  const activeLrcIndex = useMemo(() => {
    if (lrcLines.length === 0) return -1;
    let active = -1;
    for (let i = 0; i < lrcLines.length; i++) {
      if (currentTime >= lrcLines[i].timeSec) active = i;
      else break;
    }
    return active;
  }, [lrcLines, currentTime]);

  if (!item) return null;

  const handlePrev = () => {
    if (audioRef.current && audioRef.current.currentTime > 3) {
      audioRef.current.currentTime = 0;
      setCurrentTime(0);
      return;
    }
    if (currentIndex > 0) onSelectIndex(currentIndex - 1);
    else if (repeatMode === 'all' && queue.length > 0) onSelectIndex(queue.length - 1);
  };

  const handleNext = () => {
    if (queue.length === 0) return;
    if (shuffle && queue.length > 1) {
      let next = currentIndex;
      while (next === currentIndex) {
        next = Math.floor(Math.random() * queue.length);
      }
      onSelectIndex(next);
      return;
    }
    if (currentIndex < queue.length - 1) onSelectIndex(currentIndex + 1);
    else if (repeatMode === 'all') onSelectIndex(0);
  };

  const togglePlay = () => {
    const el = audioRef.current;
    if (!el || !mediaUrl) return;
    dspRef.current?.resume();
    if (el.paused) {
      void el.play().catch(() => {
        setDecodeError('Playback could not start. Check codec support in Media Player decoder info.');
      });
    } else {
      el.pause();
    }
  };

  const applyPreset = (preset: Exclude<LocalEqPresetName, 'Custom'>) => {
    setDsp((prev) => ({
      ...prev,
      enabled: true,
      preset,
      bands: [...LOCAL_EQ_PRESETS[preset]],
    }));
  };

  const updateBand = (index: number, db: number) => {
    setDsp((prev) => {
      const nextBands = [...prev.bands];
      nextBands[index] = db;
      return { ...prev, enabled: true, preset: 'Custom', bands: nextBands };
    });
  };

  const handleOutputChange = async (sinkId: string) => {
    setSelectedSinkId(sinkId);
    await routeElementToOutput(audioRef.current, sinkId);
  };

  const handleLyricsUpload = async (e: React.ChangeEvent<HTMLInputElement>) => {
    const file = e.target.files?.[0];
    e.target.value = '';
    if (!file) return;
    const text = await file.text();
    onUpdateMeta(item.id, { lyrics: text });
    setTab('lyrics');
  };

  const saveMeta = () => {
    onUpdateMeta(item.id, {
      title: editTitle.trim() || item.title,
      artist: editArtist.trim() || item.artist,
      album: editAlbum.trim() || item.album,
    });
    setEditingMeta(false);
  };

  return (
    <div className="fixed inset-0 z-[1150] bg-[#0B0914]/98 backdrop-blur-2xl text-white flex flex-col overflow-hidden">
      <input
        ref={relinkInputRef}
        type="file"
        accept="audio/*,.flac,.wav,.ogg,.opus,.m4a,.aac,.wma,.aiff,.alac,.ape,.ac3,.dts,.dsf,.dff"
        className="hidden"
        onChange={(e) => {
          const f = e.target.files?.[0];
          e.target.value = '';
          if (f && onAttachMissingFile) onAttachMissingFile(item, f);
        }}
      />
      <input
        ref={lyricsInputRef}
        type="file"
        accept=".lrc,.txt"
        className="hidden"
        onChange={handleLyricsUpload}
      />

      {mediaUrl && (
        <audio
          ref={audioRef}
          src={mediaUrl}
          autoPlay
          onLoadedMetadata={(e) => {
            const dur = Number.isFinite(e.currentTarget.duration) ? e.currentTarget.duration : 0;
            setDuration(dur);
            if (item.playbackPosSec > 3 && dur > 8 && item.playbackPosSec < dur - 4) {
              e.currentTarget.currentTime = item.playbackPosSec;
              setCurrentTime(item.playbackPosSec);
            }
          }}
          onPlay={() => {
            setIsPlaying(true);
            setDecodeError(null);
            dspRef.current?.resume();
          }}
          onPause={() => {
            setIsPlaying(false);
            if (audioRef.current) {
              onProgress(item.id, audioRef.current.currentTime, audioRef.current.duration || duration);
            }
          }}
          onTimeUpdate={(e) => {
            const t = e.currentTarget.currentTime;
            if (pointA !== null && pointB !== null && pointB > pointA + 0.5 && t >= pointB) {
              e.currentTarget.currentTime = pointA;
              setCurrentTime(pointA);
              return;
            }
            setCurrentTime(t);
            if (Math.abs(t - lastSavedRef.current) >= 4) {
              lastSavedRef.current = t;
              onProgress(item.id, t, e.currentTarget.duration || duration);
            }
          }}
          onEnded={() => {
            onProgress(item.id, duration, duration, true);
            if (repeatMode === 'one' && audioRef.current) {
              audioRef.current.currentTime = 0;
              void audioRef.current.play();
              return;
            }
            handleNext();
          }}
          onError={() => {
            setDecodeError(
              `Browser engine could not decode ${item.codecLabel}. Standard MP3/AAC/WAV/OGG/Opus/FLAC formats play natively; WMA/APE/DTS/DSD require native Android FFmpeg.`
            );
          }}
        />
      )}

      {/* Subtle Ambient Glow */}
      <div className="pointer-events-none absolute -top-24 left-1/2 -translate-x-1/2 w-[380px] h-[260px] rounded-full bg-purple-600/25 blur-[90px]" />
      <div className="pointer-events-none absolute bottom-0 right-0 w-[260px] h-[260px] rounded-full bg-pink-600/18 blur-[100px]" />

      {/* Header */}
      <div className="relative z-10 flex items-center justify-between px-4 pt-4 pb-2">
        <button
          type="button"
          onClick={onClose}
          className="w-9 h-9 rounded-full bg-white/10 hover:bg-white/20 flex items-center justify-center"
          aria-label="Close player"
        >
          <ChevronDown className="w-5 h-5" />
        </button>

        <div className="flex items-center gap-1 rounded-full bg-white/8 p-1 border border-white/10">
          {([
            { id: 'player', label: 'Player' },
            { id: 'eq', label: '10-Band EQ' },
            { id: 'lyrics', label: 'Lyrics' },
            { id: 'queue', label: 'Queue' },
          ] as const).map((t) => (
            <button
              key={t.id}
              type="button"
              onClick={() => setTab(t.id)}
              className={`px-3 py-1 rounded-full text-[11px] font-bold transition ${
                tab === t.id
                  ? 'bg-gradient-to-r from-purple-600 to-pink-500 text-white'
                  : 'text-white/65 hover:text-white'
              }`}
            >
              {t.label}
            </button>
          ))}
        </div>

        <button
          type="button"
          onClick={() => onToggleFavorite(item.id)}
          className="w-9 h-9 rounded-full bg-white/10 hover:bg-white/20 flex items-center justify-center"
          aria-label="Toggle favorite"
        >
          <Heart className={`w-4.5 h-4.5 ${item.favorite ? 'fill-pink-500 text-pink-500' : 'text-white/80'}`} />
        </button>
      </div>

      {/* Main Content */}
      <div className="relative z-10 flex-1 overflow-y-auto px-5 py-3 flex flex-col">
        {tab === 'player' && (
          <div className="flex-1 flex flex-col justify-between max-w-md w-full mx-auto gap-5">
            {/* Artwork / Vinyl */}
            <div className="flex flex-col items-center pt-2">
              <div className="w-60 h-60 rounded-3xl bg-gradient-to-br from-purple-900/80 via-[#1C1430] to-pink-900/60 border border-white/15 shadow-[0_24px_60px_rgba(0,0,0,0.65)] flex flex-col items-center justify-center relative overflow-hidden">
                <Disc3 className={`w-28 h-28 text-purple-200/85 ${isPlaying ? 'animate-[spin_9s_linear_infinite]' : ''}`} />
                <div className="absolute bottom-3 left-3 right-3 flex items-center justify-between text-[10px] font-bold uppercase tracking-wider text-white/70">
                  <span className="px-2 py-0.5 rounded bg-black/40 border border-white/10">{item.codecLabel}</span>
                  <span className="px-2 py-0.5 rounded bg-black/40 border border-white/10">
                    {item.bitrateKbps ? `${item.bitrateKbps} kbps · ` : ''}
                    {formatFileSize(item.size)}
                  </span>
                </div>
              </div>
            </div>

            {/* Metadata + Relink/Error */}
            <div className="space-y-2">
              {!editingMeta ? (
                <div className="flex items-start justify-between gap-2">
                  <div className="min-w-0">
                    <h2 className="text-xl font-bold truncate leading-tight">{item.title}</h2>
                    <p className="text-sm text-purple-200/80 truncate">{item.artist}</p>
                    <p className="text-xs text-white/45 truncate">{item.album} · {item.folder}</p>
                  </div>
                  <button
                    type="button"
                    onClick={() => setEditingMeta(true)}
                    className="w-8 h-8 rounded-full bg-white/10 hover:bg-white/20 flex items-center justify-center shrink-0"
                    title="Edit track metadata"
                  >
                    <Pencil className="w-3.5 h-3.5" />
                  </button>
                </div>
              ) : (
                <div className="space-y-2 rounded-2xl bg-white/8 border border-white/15 p-3">
                  <input
                    value={editTitle}
                    onChange={(e) => setEditTitle(e.target.value)}
                    placeholder="Title"
                    className="w-full px-3 py-1.5 rounded-lg bg-black/40 text-xs text-white border border-white/15 outline-none"
                  />
                  <div className="grid grid-cols-2 gap-2">
                    <input
                      value={editArtist}
                      onChange={(e) => setEditArtist(e.target.value)}
                      placeholder="Artist"
                      className="px-3 py-1.5 rounded-lg bg-black/40 text-xs text-white border border-white/15 outline-none"
                    />
                    <input
                      value={editAlbum}
                      onChange={(e) => setEditAlbum(e.target.value)}
                      placeholder="Album"
                      className="px-3 py-1.5 rounded-lg bg-black/40 text-xs text-white border border-white/15 outline-none"
                    />
                  </div>
                  <div className="flex justify-end gap-2">
                    <button
                      type="button"
                      onClick={() => setEditingMeta(false)}
                      className="px-3 py-1 rounded-full bg-white/10 text-[11px] font-semibold"
                    >
                      Cancel
                    </button>
                    <button
                      type="button"
                      onClick={saveMeta}
                      className="px-3 py-1 rounded-full bg-pink-500 text-[11px] font-bold flex items-center gap-1"
                    >
                      <Check className="w-3 h-3" /> Save
                    </button>
                  </div>
                </div>
              )}

              {!mediaUrl && (
                <div className="rounded-xl bg-purple-500/15 border border-purple-400/35 p-3 flex items-center justify-between gap-3">
                  <span className="text-[11px] text-purple-100 leading-snug">
                    Browser session reset. Re-select <span className="font-semibold">{item.fileName}</span> to play.
                  </span>
                  <button
                    type="button"
                    onClick={() => relinkInputRef.current?.click()}
                    className="px-3 py-1.5 rounded-full bg-gradient-to-r from-purple-600 to-pink-500 text-[11px] font-bold shrink-0 flex items-center gap-1"
                  >
                    <Upload className="w-3 h-3" /> Locate
                  </button>
                </div>
              )}

              {decodeError && (
                <div className="rounded-xl bg-pink-500/15 border border-pink-400/35 p-3 flex items-start gap-2">
                  <AlertCircle className="w-4 h-4 text-pink-400 shrink-0 mt-0.5" />
                  <span className="text-[11px] text-pink-100 leading-relaxed">{decodeError}</span>
                </div>
              )}
            </div>

            {/* Seek + A-B Markers */}
            <div className="space-y-1.5">
              <div className="relative">
                <input
                  type="range"
                  min={0}
                  max={duration || 1}
                  step={0.1}
                  value={Math.min(currentTime, duration || 1)}
                  onChange={(e) => {
                    const val = parseFloat(e.target.value);
                    if (audioRef.current) audioRef.current.currentTime = val;
                    setCurrentTime(val);
                  }}
                  className="w-full h-1.5 accent-pink-500 cursor-pointer"
                />
                {pointA !== null && duration > 0 && (
                  <div
                    className="pointer-events-none absolute top-0 w-1 h-2.5 bg-purple-400 rounded-full"
                    style={{ left: `${(pointA / duration) * 100}%` }}
                  />
                )}
                {pointB !== null && duration > 0 && (
                  <div
                    className="pointer-events-none absolute top-0 w-1 h-2.5 bg-pink-400 rounded-full"
                    style={{ left: `${(pointB / duration) * 100}%` }}
                  />
                )}
              </div>
              <div className="flex items-center justify-between text-[11px] font-mono text-white/60">
                <span>{formatDurationClock(currentTime)}</span>
                <div className="flex items-center gap-1.5 font-sans">
                  <button
                    type="button"
                    onClick={() => setPointA(currentTime)}
                    className={`px-2 py-0.5 rounded text-[10px] font-bold ${pointA !== null ? 'bg-purple-600 text-white' : 'bg-white/10 text-white/70'}`}
                  >
                    A {pointA !== null ? formatDurationClock(pointA) : ''}
                  </button>
                  <button
                    type="button"
                    onClick={() => setPointB(currentTime)}
                    className={`px-2 py-0.5 rounded text-[10px] font-bold ${pointB !== null ? 'bg-pink-600 text-white' : 'bg-white/10 text-white/70'}`}
                  >
                    B {pointB !== null ? formatDurationClock(pointB) : ''}
                  </button>
                  {(pointA !== null || pointB !== null) && (
                    <button
                      type="button"
                      onClick={() => {
                        setPointA(null);
                        setPointB(null);
                      }}
                      className="p-0.5 text-white/60 hover:text-white"
                      aria-label="Clear A-B repeat"
                    >
                      <X className="w-3 h-3" />
                    </button>
                  )}
                </div>
                <span>{formatDurationClock(duration)}</span>
              </div>
            </div>

            {/* Transport Controls */}
            <div className="flex items-center justify-between px-1">
              <button
                type="button"
                onClick={() => setShuffle((s) => !s)}
                className={`p-2 ${shuffle ? 'text-pink-400' : 'text-white/55 hover:text-white'}`}
                aria-label="Shuffle"
              >
                <Shuffle className="w-4.5 h-4.5" />
              </button>
              <button
                type="button"
                onClick={handlePrev}
                className="p-2 text-white/85 hover:text-white"
                aria-label="Previous"
              >
                <SkipBack className="w-6 h-6" />
              </button>
              <button
                type="button"
                onClick={() => {
                  if (!audioRef.current) return;
                  audioRef.current.currentTime = Math.max(0, audioRef.current.currentTime - 10);
                }}
                className="p-1.5 text-white/70 hover:text-white"
                aria-label="Back 10 seconds"
              >
                <RotateCcw className="w-4.5 h-4.5" />
              </button>
              <button
                type="button"
                onClick={togglePlay}
                className="w-16 h-16 rounded-full bg-gradient-to-br from-purple-500 to-pink-500 flex items-center justify-center shadow-[0_0_28px_rgba(236,72,153,0.45)] hover:scale-105 transition"
                aria-label={isPlaying ? 'Pause' : 'Play'}
              >
                {isPlaying ? <Pause className="w-7 h-7 fill-white" /> : <Play className="w-7 h-7 fill-white ml-0.5" />}
              </button>
              <button
                type="button"
                onClick={() => {
                  if (!audioRef.current) return;
                  audioRef.current.currentTime = Math.min(duration, audioRef.current.currentTime + 10);
                }}
                className="p-1.5 text-white/70 hover:text-white"
                aria-label="Forward 10 seconds"
              >
                <RotateCw className="w-4.5 h-4.5" />
              </button>
              <button
                type="button"
                onClick={handleNext}
                className="p-2 text-white/85 hover:text-white"
                aria-label="Next"
              >
                <SkipForward className="w-6 h-6" />
              </button>
              <button
                type="button"
                onClick={() => setRepeatMode((m) => (m === 'off' ? 'all' : m === 'all' ? 'one' : 'off'))}
                className={`p-2 ${repeatMode !== 'off' ? 'text-purple-400' : 'text-white/55 hover:text-white'}`}
                aria-label="Repeat mode"
              >
                {repeatMode === 'one' ? <Repeat1 className="w-4.5 h-4.5" /> : <Repeat className="w-4.5 h-4.5" />}
              </button>
            </div>

            {/* Bottom Quick Row: Speed / Sleep / Output */}
            <div className="flex items-center justify-between gap-2 pb-2 text-[11px]">
              <button
                type="button"
                onClick={() => {
                  const rates = [0.75, 1, 1.25, 1.5, 2];
                  const idx = rates.indexOf(dsp.playbackRate);
                  setDsp((prev) => ({ ...prev, playbackRate: rates[(idx + 1) % rates.length] }));
                }}
                className="px-3 py-1.5 rounded-full bg-white/8 border border-white/10 font-semibold"
              >
                Speed {dsp.playbackRate}x
              </button>
              <button
                type="button"
                onClick={() => {
                  const next = !sleepEndAt ? 15 : sleepMinsLeft && sleepMinsLeft <= 15 ? 30 : sleepMinsLeft && sleepMinsLeft <= 30 ? 60 : 0;
                  setSleepEndAt(next === 0 ? null : Date.now() + next * 60000);
                }}
                className="px-3 py-1.5 rounded-full bg-white/8 border border-white/10 font-semibold flex items-center gap-1"
              >
                <Timer className="w-3.5 h-3.5 text-purple-300" />
                {sleepMinsLeft ? `${sleepMinsLeft}m` : 'Sleep'}
              </button>
              <button
                type="button"
                onClick={() => setTab('eq')}
                className="px-3 py-1.5 rounded-full bg-purple-600/25 border border-purple-400/35 font-semibold flex items-center gap-1 text-purple-100"
              >
                <Sliders className="w-3.5 h-3.5" />
                {dsp.preset}
              </button>
            </div>
          </div>
        )}

        {tab === 'eq' && (
          <div className="max-w-lg w-full mx-auto space-y-5 pb-6">
            <div className="flex items-center justify-between">
              <div>
                <h3 className="text-base font-bold">10-Band Audio Equalizer</h3>
                <p className="text-[11px] text-white/55">Web Audio DSP · Browser floating-point output (not bit-perfect)</p>
              </div>
              <button
                type="button"
                onClick={() => setDsp((prev) => ({ ...prev, enabled: !prev.enabled }))}
                className={`w-11 h-6 rounded-full p-0.5 transition ${dsp.enabled ? 'bg-gradient-to-r from-purple-500 to-pink-500' : 'bg-white/20'}`}
              >
                <div className={`w-5 h-5 rounded-full bg-white transition-transform ${dsp.enabled ? 'translate-x-5' : ''}`} />
              </button>
            </div>

            {/* Presets */}
            <div className="flex flex-wrap gap-1.5">
              {PRESET_NAMES.map((p) => (
                <button
                  key={p}
                  type="button"
                  onClick={() => applyPreset(p)}
                  className={`px-3 py-1.5 rounded-full text-xs font-semibold transition ${
                    dsp.preset === p
                      ? 'bg-gradient-to-r from-purple-600 to-pink-500 text-white'
                      : 'bg-white/8 text-white/75 hover:bg-white/15'
                  }`}
                >
                  {p}
                </button>
              ))}
            </div>

            {/* 10 Vertical Sliders */}
            <div className="rounded-2xl bg-white/5 border border-white/10 p-4">
              <div className="grid grid-cols-10 gap-1 items-end h-44">
                {dsp.bands.map((db, idx) => (
                  <div key={LOCAL_EQ_LABELS[idx]} className="flex flex-col items-center gap-2 h-full justify-between">
                    <span className="text-[9px] font-mono text-purple-200">{db > 0 ? `+${db}` : db}</span>
                    <div className="flex-1 flex items-center justify-center w-full">
                      <input
                        type="range"
                        min={-12}
                        max={12}
                        step={1}
                        value={db}
                        onChange={(e) => updateBand(idx, parseInt(e.target.value, 10))}
                        className="w-28 -rotate-90 accent-pink-500 cursor-pointer"
                        aria-label={`${LOCAL_EQ_LABELS[idx]} Hz band`}
                      />
                    </div>
                    <span className="text-[9px] font-bold text-white/60">{LOCAL_EQ_LABELS[idx]}</span>
                  </div>
                ))}
              </div>
            </div>

            {/* Bass Boost / Virtualizer / Stereo Balance */}
            <div className="space-y-4 rounded-2xl bg-white/5 border border-white/10 p-4">
              <div className="space-y-1">
                <div className="flex justify-between text-xs">
                  <span className="font-semibold">Bass Boost (85 Hz shelf)</span>
                  <span className="font-mono text-purple-200">{dsp.bassBoost}%</span>
                </div>
                <input
                  type="range"
                  min={0}
                  max={100}
                  value={dsp.bassBoost}
                  onChange={(e) => setDsp((prev) => ({ ...prev, bassBoost: parseInt(e.target.value, 10) }))}
                  className="w-full accent-purple-500"
                />
              </div>

              <div className="space-y-1">
                <div className="flex justify-between text-xs">
                  <span className="font-semibold">Virtualizer (Stereo Space)</span>
                  <span className="font-mono text-pink-200">{dsp.virtualizer}%</span>
                </div>
                <input
                  type="range"
                  min={0}
                  max={100}
                  value={dsp.virtualizer}
                  onChange={(e) => setDsp((prev) => ({ ...prev, virtualizer: parseInt(e.target.value, 10) }))}
                  className="w-full accent-pink-500"
                />
              </div>

              <div className="space-y-1">
                <div className="flex justify-between text-xs">
                  <span className="font-semibold">Stereo Balance (L / R)</span>
                  <span className="font-mono text-white/80">
                    {dsp.balance === 0 ? 'Center' : dsp.balance < 0 ? `L ${Math.round(Math.abs(dsp.balance) * 100)}%` : `R ${Math.round(dsp.balance * 100)}%`}
                  </span>
                </div>
                <input
                  type="range"
                  min={-1}
                  max={1}
                  step={0.05}
                  value={dsp.balance}
                  onChange={(e) => setDsp((prev) => ({ ...prev, balance: parseFloat(e.target.value) }))}
                  className="w-full accent-purple-400"
                />
              </div>

              <div className="flex items-center justify-between pt-2 border-t border-white/10">
                <div>
                  <div className="text-xs font-semibold">Preserve Pitch on Speed Change</div>
                  <div className="text-[10px] text-white/50">Turn off for tape/varispeed pitch control</div>
                </div>
                <button
                  type="button"
                  onClick={() => setDsp((prev) => ({ ...prev, preservesPitch: !prev.preservesPitch }))}
                  className={`w-10 h-6 rounded-full p-0.5 transition ${dsp.preservesPitch ? 'bg-purple-500' : 'bg-white/20'}`}
                >
                  <div className={`w-5 h-5 rounded-full bg-white transition-transform ${dsp.preservesPitch ? 'translate-x-4' : ''}`} />
                </button>
              </div>
            </div>

            {/* Output Routing */}
            {canRouteOutput && outputDevices.length > 0 && (
              <div className="rounded-2xl bg-white/5 border border-white/10 p-4 space-y-2">
                <div className="text-xs font-bold flex items-center gap-1.5">
                  <Speaker className="w-4 h-4 text-purple-300" /> Audio Output Device
                </div>
                <select
                  value={selectedSinkId}
                  onChange={(e) => void handleOutputChange(e.target.value)}
                  className="w-full rounded-xl bg-black/50 border border-white/15 px-3 py-2 text-xs text-white outline-none"
                >
                  {outputDevices.map((d) => (
                    <option key={d.deviceId} value={d.deviceId}>
                      {d.label}
                    </option>
                  ))}
                </select>
              </div>
            )}
          </div>
        )}

        {tab === 'lyrics' && (
          <div className="max-w-md w-full mx-auto flex-1 flex flex-col gap-3 pb-6">
            <div className="flex items-center justify-between gap-2 flex-wrap">
              <h3 className="text-sm font-bold flex items-center gap-2">
                <Mic2 className="w-4 h-4 text-pink-400" /> Lyrics
              </h3>
              <div className="flex items-center gap-2">
                <button
                  type="button"
                  disabled={lyricsLoading}
                  onClick={async () => {
                    if (!item) return;
                    setLyricsLoading(true);
                    setLyricsStatus(null);
                    try {
                      const cleanArtist =
                        item.artist &&
                        !/^(unknown artist|local audio|various)$/i.test(item.artist.trim())
                          ? item.artist.trim()
                          : '';
                      const trackShell = {
                        id: `local-${item.id}`,
                        title: item.title,
                        devanagariTitle: item.title,
                        artist: cleanArtist,
                        artistId: '',
                        albumId: '',
                        albumTitle: item.album || '',
                        releaseYear: '',
                        valley: '',
                        era: 'contemporary' as Track['era'],
                        region: 'hindi' as Track['region'],
                        folkForm: '',
                        instruments: [],
                        youtubeId: '',
                        durationSeconds: Math.round(duration || item.durationSec || 0),
                        moods: [],
                        culturalNote: '',
                        lyrics: { devanagari: [], roman: [], meaning: '' },
                      } as unknown as Track;

                      const payload = await fetchTrackLyrics(trackShell, {
                        forceRefresh: true,
                      });

                      if (payload.syncedLines && payload.syncedLines.length > 0) {
                        const lrcText = payload.syncedLines
                          .map((line) => {
                            const mins = Math.floor(line.timeSec / 60);
                            const secs = line.timeSec - mins * 60;
                            const mm = String(mins).padStart(2, '0');
                            const ss = secs.toFixed(2).padStart(5, '0');
                            return `[${mm}:${ss}] ${line.text}`;
                          })
                          .join('\n');
                        onUpdateMeta(item.id, { lyrics: lrcText });
                        setLyricsStatus(`Saved ${payload.syncedLines.length} synced lines offline.`);
                      } else if (payload.plainLines && payload.plainLines.length > 0) {
                        onUpdateMeta(item.id, { lyrics: payload.plainLines.join('\n') });
                        setLyricsStatus('Saved lyrics offline.');
                      } else {
                        setLyricsStatus('No lyrics found online. Try editing title/artist or load an .lrc file.');
                      }
                    } catch {
                      setLyricsStatus('Could not reach lyrics service right now.');
                    } finally {
                      setLyricsLoading(false);
                    }
                  }}
                  className="px-3 py-1.5 rounded-full bg-gradient-to-r from-purple-600 to-pink-500 text-white text-[11px] font-bold flex items-center gap-1 disabled:opacity-60 cursor-pointer"
                >
                  {lyricsLoading ? (
                    <Loader2 className="w-3 h-3 animate-spin" />
                  ) : (
                    <Sparkles className="w-3 h-3" />
                  )}
                  <span>{lyricsLoading ? 'Searching...' : 'Find Lyrics'}</span>
                </button>
                <button
                  type="button"
                  onClick={() => lyricsInputRef.current?.click()}
                  className="px-3 py-1.5 rounded-full bg-white/10 hover:bg-white/20 text-[11px] font-semibold flex items-center gap-1 cursor-pointer"
                >
                  <Upload className="w-3 h-3" /> Load .lrc
                </button>
              </div>
            </div>

            {lyricsStatus && (
              <div className="text-[11px] text-purple-200 bg-purple-500/15 border border-purple-400/30 rounded-xl px-3 py-2">
                {lyricsStatus}
              </div>
            )}

            {lrcLines.length > 0 ? (
              <div className="space-y-2.5 py-2">
                {lrcLines.map((line, i) => (
                  <button
                    key={`${line.timeSec}_${i}`}
                    type="button"
                    onClick={() => {
                      if (audioRef.current) audioRef.current.currentTime = line.timeSec;
                      setCurrentTime(line.timeSec);
                    }}
                    className={`block w-full text-left text-base leading-relaxed transition ${
                      i === activeLrcIndex
                        ? 'text-white font-bold scale-[1.02] origin-left'
                        : i < activeLrcIndex
                          ? 'text-white/40'
                          : 'text-white/60 hover:text-white/90'
                    }`}
                  >
                    {line.text || '♪'}
                  </button>
                ))}
              </div>
            ) : item.lyrics ? (
              <div className="whitespace-pre-line text-sm text-white/80 leading-relaxed py-2">
                {item.lyrics}
              </div>
            ) : (
              <div className="flex-1 flex flex-col items-center justify-center text-center space-y-3 py-16">
                <Mic2 className="w-10 h-10 text-white/25" />
                <p className="text-xs text-white/55 max-w-[260px]">
                  Tap <span className="text-white font-semibold">Find Lyrics</span> to fetch synced lyrics online and save them offline, or load a local <span className="text-white">.lrc</span> file.
                </p>
              </div>
            )}
          </div>
        )}

        {tab === 'queue' && (
          <div className="max-w-md w-full mx-auto space-y-1.5 pb-6">
            <h3 className="text-sm font-bold flex items-center gap-2 mb-3">
              <ListMusic className="w-4 h-4 text-purple-300" /> Local Queue ({queue.length})
            </h3>
            {queue.map((qItem, idx) => (
              <button
                key={qItem.id}
                type="button"
                onClick={() => onSelectIndex(idx)}
                className={`w-full text-left px-3 py-2.5 rounded-xl flex items-center justify-between gap-3 transition ${
                  idx === currentIndex
                    ? 'bg-gradient-to-r from-purple-600/35 to-pink-500/25 border border-purple-400/40'
                    : 'bg-white/5 hover:bg-white/10'
                }`}
              >
                <div className="min-w-0">
                  <div className="text-xs font-bold truncate">{qItem.title}</div>
                  <div className="text-[11px] text-white/55 truncate">
                    {qItem.artist} · {qItem.codecLabel}
                  </div>
                </div>
                <span className="text-[11px] font-mono text-white/50 shrink-0">
                  {formatDurationClock(qItem.durationSec)}
                </span>
              </button>
            ))}
          </div>
        )}
      </div>
    </div>
  );
};
