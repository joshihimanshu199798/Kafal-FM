import React, { useEffect, useRef, useState, useMemo } from 'react';
import { Activity, Music2 } from 'lucide-react';
import { Track } from '../data/tracks';

interface FolkSynthVisualizerProps {
  analyserNode: AnalyserNode | null;
  isPlaying: boolean;
  track: Track;
  crossfadeGain?: number;
  compact?: boolean;
  energy?: 'high' | 'med' | 'low';
}

export const FolkSynthVisualizer: React.FC<FolkSynthVisualizerProps> = ({
  analyserNode,
  isPlaying,
  track,
  crossfadeGain = 1,
  compact = false,
  energy = 'med',
}) => {
  const canvasRef = useRef<HTMLCanvasElement | null>(null);
  const [dominantHz, setDominantHz] = useState<number>(262);

  // Resolve region & mood/energy reactive color palette
  const visualizerPalette = useMemo(() => {
    const isWeddingOrHighEnergy =
      energy === 'high' ||
      track.moods.includes('wedding') ||
      track.moods.includes('roadtrip') ||
      track.releaseYear === '2026';
    const isSpiritualOrKhuded =
      energy === 'low' ||
      track.moods.includes('jagar') ||
      track.moods.includes('khuded');

    if (isWeddingOrHighEnergy) {
      // Warm Festival Marigold, Saffron & Rhododendron Palette
      return {
        stop0: '#0B0D12',
        stop1: '#260D1A',
        barBottom: '#F97316',
        barMid: '#FF3B5C',
        barTop: '#EC4899',
        ribbon: 'rgba(249, 115, 22, 0.82)',
        accentText: 'text-amber-400',
      };
    } else if (isSpiritualOrKhuded) {
      // Deep Mystic Spiritual / Khuded Pine & Indigo Palette
      return {
        stop0: '#0B0D12',
        stop1: '#0F172A',
        barBottom: '#38BDF8',
        barMid: '#818CF8',
        barTop: '#C084FC',
        ribbon: 'rgba(129, 140, 248, 0.82)',
        accentText: 'text-indigo-400',
      };
    } else {
      // Default Regional Alpine Buransh & Glacial Gold Palette
      switch (track.region) {
        case 'Garhwali':
          return {
            stop0: '#060A0D',
            stop1: '#1F0B14',
            barBottom: '#10B981',
            barMid: '#F59E0B',
            barTop: '#FF3B5C',
            ribbon: 'rgba(244, 63, 94, 0.78)',
            accentText: 'text-[#FF3B5C]',
          };
        case 'Kumaoni':
          return {
            stop0: '#060A0D',
            stop1: '#0B1C16',
            barBottom: '#38BDF8',
            barMid: '#10B981',
            barTop: '#F59E0B',
            ribbon: 'rgba(16, 185, 129, 0.78)',
            accentText: 'text-emerald-400',
          };
        case 'Jaunsari':
          return {
            stop0: '#060A0D',
            stop1: '#0A181C',
            barBottom: '#10B981',
            barMid: '#38BDF8',
            barTop: '#14B8A6',
            ribbon: 'rgba(56, 189, 248, 0.78)',
            accentText: 'text-cyan-400',
          };
        default:
          return {
            stop0: '#090C12',
            stop1: '#111622',
            barBottom: '#10B981',
            barMid: '#F59E0B',
            barTop: '#FF3B5C',
            ribbon: 'rgba(56, 189, 248, 0.72)',
            accentText: 'text-[#FF3B5C]',
          };
      }
    }
  }, [track.region, track.moods, track.releaseYear, energy]);

  useEffect(() => {
    const canvas = canvasRef.current;
    if (!canvas) return;
    const ctx = canvas.getContext('2d');
    if (!ctx) return;

    let rafId = 0;
    const bufferLength = analyserNode ? analyserNode.frequencyBinCount : 64;
    const freqData = new Uint8Array(bufferLength);
    const timeData = new Uint8Array(bufferLength);
    const peakCaps = new Float32Array(40).fill(0);

    let lastHzUpdate = 0;

    const renderFrame = (timestamp: number) => {
      const width = canvas.width;
      const height = canvas.height;

      ctx.clearRect(0, 0, width, height);

      // Region/Mood-reactive backdrop gradient
      const bgGrad = ctx.createLinearGradient(0, 0, 0, height);
      bgGrad.addColorStop(0, visualizerPalette.stop0);
      bgGrad.addColorStop(1, visualizerPalette.stop1);
      ctx.fillStyle = bgGrad;
      ctx.fillRect(0, 0, width, height);

      // Subtle horizontal grid lines
      ctx.strokeStyle = 'rgba(148, 163, 184, 0.08)';
      ctx.lineWidth = 1;
      for (let y = Math.floor(height * 0.25); y < height; y += Math.floor(height * 0.25)) {
        ctx.beginPath();
        ctx.moveTo(0, y);
        ctx.lineTo(width, y);
        ctx.stroke();
      }

      if (analyserNode && isPlaying) {
        analyserNode.getByteFrequencyData(freqData);
        analyserNode.getByteTimeDomainData(timeData);

        if (timestamp - lastHzUpdate > 180) {
          let maxVal = 0;
          let maxBin = 0;
          for (let i = 1; i < bufferLength; i++) {
            if (freqData[i] > maxVal) {
              maxVal = freqData[i];
              maxBin = i;
            }
          }
          if (maxVal > 12 && analyserNode.context) {
            const nyquist = analyserNode.context.sampleRate / 2;
            const hz = Math.round((maxBin / bufferLength) * nyquist);
            if (hz > 60 && hz < 2400) {
              setDominantHz(hz);
            }
          }
          lastHzUpdate = timestamp;
        }
      } else {
        freqData.fill(4);
        timeData.fill(128);
      }

      // 1. Draw Real-Time Frequency Spectrum Bars with Palette Gradient
      const numBars = 36;
      const gap = 3;
      const totalBarSpace = width - 24;
      const barWidth = Math.max(3, (totalBarSpace - gap * (numBars - 1)) / numBars);
      const startX = 12;

      const barGrad = ctx.createLinearGradient(0, height, 0, 12);
      barGrad.addColorStop(0, visualizerPalette.barBottom);
      barGrad.addColorStop(0.5, visualizerPalette.barMid);
      barGrad.addColorStop(1, visualizerPalette.barTop);

      for (let i = 0; i < numBars; i++) {
        const binIndex = Math.min(
          bufferLength - 1,
          Math.floor((i / numBars) * Math.min(bufferLength, 52))
        );
        const rawMagnitude = freqData[binIndex] || 0;
        const normalized = (rawMagnitude / 255) * crossfadeGain;
        const barHeight = Math.max(
          3,
          normalized * (height - (compact ? 26 : 36))
        );

        if (barHeight > peakCaps[i]) {
          peakCaps[i] = barHeight;
        } else {
          peakCaps[i] = Math.max(3, peakCaps[i] - 0.85);
        }

        const x = startX + i * (barWidth + gap);
        const y = height - barHeight - 6;

        ctx.fillStyle = barGrad;
        ctx.beginPath();
        ctx.roundRect(x, y, barWidth, barHeight, 2);
        ctx.fill();

        const capY = Math.max(6, height - peakCaps[i] - 9);
        ctx.fillStyle = 'rgba(248, 250, 252, 0.85)';
        ctx.fillRect(x, capY, barWidth, 2);
      }

      // 2. Draw Real-Time Time-Domain Waveform Ribbon
      ctx.beginPath();
      ctx.strokeStyle = visualizerPalette.ribbon;
      ctx.lineWidth = 1.75;

      const sliceWidth = width / bufferLength;
      let wx = 0;
      for (let i = 0; i < bufferLength; i++) {
        const v = (timeData[i] - 128) / 128.0;
        const wy = height * 0.36 + v * (height * 0.24) * crossfadeGain;
        if (i === 0) {
          ctx.moveTo(wx, wy);
        } else {
          ctx.lineTo(wx, wy);
        }
        wx += sliceWidth;
      }
      ctx.stroke();

      rafId = requestAnimationFrame(renderFrame);
    };

    rafId = requestAnimationFrame(renderFrame);
    return () => cancelAnimationFrame(rafId);
  }, [analyserNode, isPlaying, crossfadeGain, compact, visualizerPalette]);

  return (
    <div className="w-full h-full relative flex flex-col justify-between p-3 sm:p-4 select-none">
      {!compact && (
        <div className="flex items-center justify-between text-xs font-semibold z-10">
          <div className="flex items-center gap-2">
            <span className="w-2 h-2 rounded-full bg-[#FF3B5C] animate-ping" />
            <span className="font-display tracking-wider kafal-text-primary">
              Live Folk Synth & Analyser
            </span>
            <span className="px-2 py-0.5 rounded-md kafal-elevated text-[10px] kafal-accent-text font-bold">
              {track.region} · {track.folkForm}
            </span>
          </div>

          <div className="flex items-center gap-2 text-[11px] font-mono kafal-text-secondary">
            <Activity className="w-3.5 h-3.5 text-[#FF3B5C]" />
            <span>Dominant: {dominantHz} Hz</span>
          </div>
        </div>
      )}

      {/* Canvas Element */}
      <div className="absolute inset-0 z-0">
        <canvas
          ref={canvasRef}
          width={640}
          height={compact ? 160 : 220}
          className="w-full h-full object-cover"
        />
      </div>

      {!compact && (
        <div className="relative z-10 flex items-center justify-between text-[11px] kafal-text-muted pt-2 border-t border-[var(--border-hairline)]">
          <span className="truncate">
            Frequency Spectrum & Waveform Ribbon ({track.musicology?.raagInfluence || 'Raag Pahadi'})
          </span>
          <span className="flex items-center gap-1 shrink-0">
            <Music2 className="w-3 h-3 text-[#FF3B5C]" />
            Web Audio API Real-Time Active
          </span>
        </div>
      )}
    </div>
  );
};
