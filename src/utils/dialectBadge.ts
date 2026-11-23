import { RegionType } from '../data/tracks';

/**
 * Dual-Mode Nanda Devi Glacier & Copper Dialect Badge Classes (CSS variables in src/index.css):
 * - Alpine Snow (Light): Hand-Hammered Copper (#B85D3B) with #FFFFFF text; All -> Deep Glacial Teal (#0F4C5C)
 * - Midnight Ridge (Dark): Warm Burnished Copper (#E07A5F) with #091318 text; All -> Crisp Glacial Cyan (#38BDF8)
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
