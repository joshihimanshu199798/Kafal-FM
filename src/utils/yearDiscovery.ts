import { Track } from '../data/tracks';

export type DecadeBucketId =
  | 'all'
  | 'pre-90s'
  | '1990s'
  | '2000s'
  | '2010s'
  | '2020-2024'
  | '2025-2026';

export interface DecadeBucket {
  id: DecadeBucketId;
  shortLabel: string;
  title: string;
  devanagariTitle: string;
  yearSpan: string;
  subtitle: string;
  minYear: number;
  maxYear: number;
  liveSearchQuery: string;
}

export const DECADE_BUCKETS: DecadeBucket[] = [
  {
    id: 'all',
    shortLabel: 'All Years',
    title: 'Complete Uttarakhand Timeline',
    devanagariTitle: 'संपूर्ण उत्तराखंड संगीत यात्रा',
    yearSpan: '1952–2026',
    subtitle: 'Every recorded era across Garhwal, Kumaon & Jaunsar',
    minYear: 1900,
    maxYear: 2100,
    liveSearchQuery: 'Uttarakhand Garhwali Kumaoni hit folk songs',
  },
  {
    id: 'pre-90s',
    shortLabel: 'Pre-90s',
    title: 'Heritage & Pre-90s',
    devanagariTitle: 'अमर लोक विरासत',
    yearSpan: '1950–1989',
    subtitle: 'Evergreen Almora & Garhwal foundations including Bedu Pako',
    minYear: 1900,
    maxYear: 1989,
    liveSearchQuery: '1980s old classic Uttarakhand Garhwali Kumaoni folk songs Mohan Upreti Narendra Singh Negi',
  },
  {
    id: '1990s',
    shortLabel: '90s',
    title: '90s Golden Cassette Era',
    devanagariTitle: '90 के दशक के सुनहरे कैसेट',
    yearSpan: '1990–1999',
    subtitle: 'Rama & T-Series cassettes, timeless ballads & mountain nostalgia',
    minYear: 1990,
    maxYear: 1999,
    liveSearchQuery: '90s old Uttarakhand Garhwali Kumaoni hit cassette songs Narendra Singh Negi',
  },
  {
    id: '2000s',
    shortLabel: '2000s',
    title: '2000s Folk Revival',
    devanagariTitle: '2000 का लोक पुनर्जागरण',
    yearSpan: '2000–2009',
    subtitle: 'VCD era duets, Chanchari classics & Pahadi wedding favorites',
    minYear: 2000,
    maxYear: 2009,
    liveSearchQuery: '2000s Uttarakhand Garhwali Kumaoni hit folk songs Pritam Bhartwan Meena Rana',
  },
  {
    id: '2010s',
    shortLabel: '2010s',
    title: '2010s Digital Wave',
    devanagariTitle: '2010 का आधुनिक दौर',
    yearSpan: '2010–2019',
    subtitle: 'Acoustic folk-rock, Pappu Karki anthems & Pandavaas storytelling',
    minYear: 2010,
    maxYear: 2019,
    liveSearchQuery: '2010s hit Uttarakhand Garhwali Kumaoni songs Pappu Karki Pandavaas Amit Saagar',
  },
  {
    id: '2020-2024',
    shortLabel: '2020–24',
    title: '2020s Indie Boom',
    devanagariTitle: '2020–24 इंडी लहर',
    yearSpan: '2020–2024',
    subtitle: 'Viral folk-fusion, acoustic pop & contemporary Uttarakhand voices',
    minYear: 2020,
    maxYear: 2024,
    liveSearchQuery: '2022 2023 2024 trending Uttarakhand Garhwali Kumaoni songs Priyanka Meher Inder Arya',
  },
  {
    id: '2025-2026',
    shortLabel: `${new Date().getFullYear()}`,
    title: `${new Date().getFullYear()} Fresh Drops`,
    devanagariTitle: `नए रिलीज़ ${new Date().getFullYear()}`,
    yearSpan: `${new Date().getFullYear()}`,
    subtitle: 'Latest studio singles, DJ folk remixes & new regional talent',
    minYear: new Date().getFullYear() - 1,
    maxYear: new Date().getFullYear(),
    liveSearchQuery: `New Uttarakhand Garhwali Kumaoni song ${new Date().getFullYear()} official`,
  },
];

export function parseTrackReleaseYear(releaseYear?: string): number | null {
  if (!releaseYear) return null;
  const match = String(releaseYear).match(/(19|20)\d{2}/);
  if (!match) return null;
  const parsed = Number(match[0]);
  return Number.isFinite(parsed) ? parsed : null;
}

export function getTrackDecadeId(track: Track): DecadeBucketId {
  const year = parseTrackReleaseYear(track.releaseYear);
  if (year !== null) {
    if (year <= 1989) return 'pre-90s';
    if (year <= 1999) return '1990s';
    if (year <= 2009) return '2000s';
    if (year <= 2019) return '2010s';
    if (year <= 2024) return '2020-2024';
    return '2025-2026';
  }
  if (track.era === 'Golden Classics') return '1990s';
  if (track.era === '2000s Revival') return '2000s';
  return '2025-2026';
}

export function filterTracksByDecadeAndYear(
  tracks: Track[],
  decadeId: DecadeBucketId,
  exactYear: number | null
): Track[] {
  let result = tracks;

  if (decadeId !== 'all') {
    const bucket = DECADE_BUCKETS.find((b) => b.id === decadeId);
    if (bucket) {
      result = result.filter((t) => {
        const y = parseTrackReleaseYear(t.releaseYear);
        if (y !== null) {
          return y >= bucket.minYear && y <= bucket.maxYear;
        }
        return getTrackDecadeId(t) === decadeId;
      });
    }
  }

  if (exactYear !== null) {
    result = result.filter((t) => parseTrackReleaseYear(t.releaseYear) === exactYear);
  }

  return [...result].sort((a, b) => {
    const ya = parseTrackReleaseYear(a.releaseYear) ?? 0;
    const yb = parseTrackReleaseYear(b.releaseYear) ?? 0;
    return yb - ya;
  });
}

export function getExactYearCounts(
  tracks: Track[],
  decadeId: DecadeBucketId
): Array<{ year: number; count: number }> {
  const inDecade = filterTracksByDecadeAndYear(tracks, decadeId, null);
  const map = new Map<number, number>();
  for (const t of inDecade) {
    const y = parseTrackReleaseYear(t.releaseYear);
    if (y !== null) {
      map.set(y, (map.get(y) || 0) + 1);
    }
  }
  return Array.from(map.entries())
    .map(([year, count]) => ({ year, count }))
    .sort((a, b) => b.year - a.year);
}
