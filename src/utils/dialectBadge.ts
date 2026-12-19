import { RegionType } from '../data/tracks';

/**
 * Dual-Mode Nanda Devi Glacier & Copper Dialect Badge Classes (CSS variables in src/index.css):
 * - Obsidian Pulse: Coral-Crimson (#FF3B5C) with #FFFFFF text
 * - Obsidian Pulse: Surface (#141417) with hairline border
 */
export function getDialectBadgeClasses(region: RegionType | 'All' | string): string {
  if (region === 'Garhwali') return 'kafal-dialect-garhwali';
  if (region === 'Kumaoni') return 'kafal-dialect-kumaoni';
  if (region === 'Jaunsari') return 'kafal-dialect-jaunsari';
  return 'kafal-dialect-all';
}

export function getDialectDotColor(region: RegionType | 'All' | string): string {
  if (region === 'Garhwali') return 'bg-[var(--dialect-garhwali-bg)]';
  if (region === 'Kumaoni') return 'bg-[var(--dialect-kumaoni-bg)]';
  if (region === 'Jaunsari') return 'bg-[var(--dialect-jaunsari-bg)]';
  return 'bg-[var(--accent-primary)]';
}
