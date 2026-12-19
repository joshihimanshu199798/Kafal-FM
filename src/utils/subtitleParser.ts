/**
 * Real Subtitle Parser & Renderer Utilities for SRT, VTT, ASS, and SSA.
 * Supports delay offsets, style customization persisted in localStorage,
 * and clean stripping of ASS/SSA override tags.
 */

export type SubtitleFormat = 'srt' | 'vtt' | 'ass' | 'ssa';

export interface SubtitleCue {
  id: string;
  startSec: number;
  endSec: number;
  text: string;
}

export interface SubtitleTrackData {
  id: string;
  name: string;
  format: SubtitleFormat;
  cues: SubtitleCue[];
}

export interface SubtitleStyleSettings {
  enabled: boolean;
  delaySec: number;
  fontSizePx: number;
  color: string;
  bgOpacity: number;
  bottomOffsetPct: number;
}

const SUBTITLE_STYLE_KEY = 'kafal_subtitle_style_v1';

export const DEFAULT_SUBTITLE_STYLE: SubtitleStyleSettings = {
  enabled: true,
  delaySec: 0,
  fontSizePx: 18,
  color: '#FFFFFF',
  bgOpacity: 0.62,
  bottomOffsetPct: 12,
};

export function loadSubtitleStyle(): SubtitleStyleSettings {
  try {
    const raw = localStorage.getItem(SUBTITLE_STYLE_KEY);
    if (!raw) return { ...DEFAULT_SUBTITLE_STYLE };
    const parsed = JSON.parse(raw) as Partial<SubtitleStyleSettings>;
    return {
      enabled: typeof parsed.enabled === 'boolean' ? parsed.enabled : DEFAULT_SUBTITLE_STYLE.enabled,
      delaySec: typeof parsed.delaySec === 'number' ? Math.max(-10, Math.min(10, parsed.delaySec)) : 0,
      fontSizePx: typeof parsed.fontSizePx === 'number' ? Math.max(12, Math.min(34, parsed.fontSizePx)) : 18,
      color: typeof parsed.color === 'string' && parsed.color ? parsed.color : '#FFFFFF',
      bgOpacity: typeof parsed.bgOpacity === 'number' ? Math.max(0, Math.min(0.95, parsed.bgOpacity)) : 0.62,
      bottomOffsetPct: typeof parsed.bottomOffsetPct === 'number' ? Math.max(4, Math.min(45, parsed.bottomOffsetPct)) : 12,
    };
  } catch {
    return { ...DEFAULT_SUBTITLE_STYLE };
  }
}

export function saveSubtitleStyle(settings: SubtitleStyleSettings): void {
  try {
    localStorage.setItem(SUBTITLE_STYLE_KEY, JSON.stringify(settings));
  } catch {
    // ignore storage errors
  }
}

function parseTimestamp(raw: string): number {
  const cleaned = raw.trim().replace(',', '.');
  const parts = cleaned.split(':');
  if (parts.length === 3) {
    const h = parseFloat(parts[0]) || 0;
    const m = parseFloat(parts[1]) || 0;
    const s = parseFloat(parts[2]) || 0;
    return h * 3600 + m * 60 + s;
  }
  if (parts.length === 2) {
    const m = parseFloat(parts[0]) || 0;
    const s = parseFloat(parts[1]) || 0;
    return m * 60 + s;
  }
  return parseFloat(cleaned) || 0;
}

function stripInlineTags(text: string): string {
  return text
    .replace(/\{[^}]*\}/g, '')
    .replace(/\\N/g, '\n')
    .replace(/\\n/g, '\n')
    .replace(/\\h/g, ' ')
    .replace(/<\/?(?:i|b|u|s|font|c|ruby|rt)[^>]*>/gi, '')
    .replace(/\r/g, '')
    .trim();
}

function parseSrtOrVtt(content: string): SubtitleCue[] {
  const normalized = content
    .replace(/^\uFEFF/, '')
    .replace(/\r\n/g, '\n')
    .replace(/\r/g, '\n')
    .replace(/^WEBVTT[^\n]*\n+/i, '');

  const blocks = normalized.split(/\n{2,}/);
  const cues: SubtitleCue[] = [];

  for (let i = 0; i < blocks.length; i++) {
    const lines = blocks[i].split('\n').map((l) => l.trim()).filter(Boolean);
    if (lines.length === 0) continue;
    if (lines[0].startsWith('NOTE') || lines[0].startsWith('STYLE') || lines[0].startsWith('REGION')) {
      continue;
    }

    const timingIdx = lines.findIndex((l) => l.includes('-->'));
    if (timingIdx < 0) continue;

    const timingLine = lines[timingIdx];
    const [startRaw, endRawPart] = timingLine.split('-->');
    if (!startRaw || !endRawPart) continue;
    const endRaw = endRawPart.trim().split(/\s+/)[0];

    const startSec = parseTimestamp(startRaw);
    const endSec = parseTimestamp(endRaw);
    if (!Number.isFinite(startSec) || !Number.isFinite(endSec) || endSec <= startSec) continue;

    const text = stripInlineTags(lines.slice(timingIdx + 1).join('\n'));
    if (!text) continue;

    cues.push({
      id: `cue_${i}_${Math.round(startSec * 100)}`,
      startSec,
      endSec,
      text,
    });
  }

  return cues.sort((a, b) => a.startSec - b.startSec);
}

function parseAssOrSsa(content: string): SubtitleCue[] {
  const lines = content.replace(/^\uFEFF/, '').split(/\r?\n/);
  const cues: SubtitleCue[] = [];
  let inEvents = false;
  let formatColumns: string[] = [];

  for (let i = 0; i < lines.length; i++) {
    const line = lines[i].trim();
    if (/^\[Events\]/i.test(line)) {
      inEvents = true;
      continue;
    }
    if (line.startsWith('[') && !/^\[Events\]/i.test(line)) {
      inEvents = false;
      continue;
    }
    if (!inEvents && !line.startsWith('Dialogue:')) continue;

    if (/^Format:/i.test(line)) {
      formatColumns = line
        .slice(7)
        .split(',')
        .map((c) => c.trim().toLowerCase());
      continue;
    }

    if (/^Dialogue:/i.test(line)) {
      const body = line.slice(9).trim();
      const expectedCols = formatColumns.length > 0 ? formatColumns.length : 10;
      const parts: string[] = [];
      let remainder = body;

      for (let c = 0; c < expectedCols - 1; c++) {
        const commaIdx = remainder.indexOf(',');
        if (commaIdx < 0) break;
        parts.push(remainder.slice(0, commaIdx).trim());
        remainder = remainder.slice(commaIdx + 1);
      }
      parts.push(remainder.trim());

      const startIdx = formatColumns.indexOf('start') >= 0 ? formatColumns.indexOf('start') : 1;
      const endIdx = formatColumns.indexOf('end') >= 0 ? formatColumns.indexOf('end') : 2;
      const textIdx = formatColumns.indexOf('text') >= 0 ? formatColumns.indexOf('text') : parts.length - 1;

      const startSec = parseTimestamp(parts[startIdx] || '');
      const endSec = parseTimestamp(parts[endIdx] || '');
      const text = stripInlineTags(parts[textIdx] || '');

      if (!text || !Number.isFinite(startSec) || !Number.isFinite(endSec) || endSec <= startSec) {
        continue;
      }

      cues.push({
        id: `ass_${i}_${Math.round(startSec * 100)}`,
        startSec,
        endSec,
        text,
      });
    }
  }

  return cues.sort((a, b) => a.startSec - b.startSec);
}

export function detectSubtitleFormat(fileName: string, content: string): SubtitleFormat {
  const lower = fileName.toLowerCase();
  if (lower.endsWith('.ass')) return 'ass';
  if (lower.endsWith('.ssa')) return 'ssa';
  if (lower.endsWith('.vtt')) return 'vtt';
  if (lower.endsWith('.srt')) return 'srt';
  if (/^\uFEFF?WEBVTT/i.test(content)) return 'vtt';
  if (/\[Script Info\]/i.test(content) || /^Dialogue:/m.test(content)) return 'ass';
  return 'srt';
}

export function parseSubtitleFile(fileName: string, content: string): SubtitleTrackData {
  const format = detectSubtitleFormat(fileName, content);
  const cues = format === 'ass' || format === 'ssa'
    ? parseAssOrSsa(content)
    : parseSrtOrVtt(content);

  return {
    id: `sub_${fileName.replace(/[^a-z0-9]/gi, '_')}_${Date.now()}`,
    name: fileName,
    format,
    cues,
  };
}

export function getActiveSubtitleCue(
  cues: SubtitleCue[],
  currentTimeSec: number,
  delaySec: number
): SubtitleCue | null {
  if (!cues.length) return null;
  const adjustedTime = currentTimeSec - delaySec;
  let lo = 0;
  let hi = cues.length - 1;

  while (lo <= hi) {
    const mid = (lo + hi) >> 1;
    const cue = cues[mid];
    if (adjustedTime < cue.startSec) {
      hi = mid - 1;
    } else if (adjustedTime > cue.endSec) {
      lo = mid + 1;
    } else {
      return cue;
    }
  }
  return null;
}

/**
 * Simple LRC lyric parser for local audio files.
 */
export interface LrcLine {
  timeSec: number;
  text: string;
}

export function parseLrcLyrics(content: string): LrcLine[] {
  const lines = content.split(/\r?\n/);
  const result: LrcLine[] = [];
  const timeRegex = /\[(\d{1,2}):(\d{2})(?:\.(\d{1,3}))?\]/g;

  for (const raw of lines) {
    const matches = Array.from(raw.matchAll(timeRegex));
    if (matches.length === 0) continue;
    const text = raw.replace(timeRegex, '').trim();
    for (const m of matches) {
      const mins = parseInt(m[1], 10) || 0;
      const secs = parseInt(m[2], 10) || 0;
      const fracRaw = m[3] || '0';
      const frac = parseInt(fracRaw, 10) / Math.pow(10, fracRaw.length);
      result.push({ timeSec: mins * 60 + secs + frac, text });
    }
  }

  return result.sort((a, b) => a.timeSec - b.timeSec);
}
