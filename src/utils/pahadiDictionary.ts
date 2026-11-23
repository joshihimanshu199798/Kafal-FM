import { GlossaryItem, Track } from '../data/tracks';

export interface MoodAtmosphereTheme {
  id:
    | 'romantic-sunset'
    | 'harvest-nature'
    | 'khuded-twilight'
    | 'jagar-sacred'
    | 'cassette-warm';
  label: string;
  backdropClass: string;
  ringColor: string;
  accentHex: string;
}

/**
 * Determines the primary mood atmosphere of a track for the 360° Lyrics Sheet
 * dynamic background color shift (e.g., warm sunset orange for romantic folk,
 * earthy green for harvest/nature songs).
 */
export function resolveTrackMoodTheme(track: Track): MoodAtmosphereTheme {
  const combinedText = `${track.title} ${track.folkForm} ${track.culturalNote} ${track.albumTitle}`.toLowerCase();
  const moods = track.moods || [];

  // 1. Devotional / Jagar takes highest sacred priority
  if (
    moods.includes('jagar') ||
    /jagar|maangal|mangal|devotional|shiva|nanda|golu|bagdwal/i.test(combinedText)
  ) {
    return {
      id: 'jagar-sacred',
      label: 'Sacred Jagar · Ceremonial Saffron',
      backdropClass:
        'bg-gradient-to-br from-amber-500/20 via-yellow-500/10 to-orange-500/5',
      ringColor: 'rgba(245, 158, 11, 0.35)',
      accentHex: '#F59E0B',
    };
  }

  // 2. Harvest, Spring, Forest & Mountain Nature songs -> Earthy Green
  if (
    /harvest|kafal|bedu|bugyal|spring|chait|basant|forest|meadow|pine|deodar|valley|ridge|nature|river|pako|madhuli/i.test(
      combinedText
    )
  ) {
    return {
      id: 'harvest-nature',
      label: 'Harvest & Mountain Nature · Earthy Green',
      backdropClass:
        'bg-gradient-to-br from-emerald-500/20 via-green-600/10 to-teal-500/5',
      ringColor: 'rgba(16, 185, 129, 0.35)',
      accentHex: '#10B981',
    };
  }

  // 3. Romantic, Wedding & Festive Folk -> Warm Sunset Orange
  if (
    moods.includes('wedding') ||
    /romantic|love|maya|maayaa|dulhaniya|bride|wedding|sharara|pichhauda|nathuli|roop|mantar|baisaakh|ghagra|choli/i.test(
      combinedText
    )
  ) {
    return {
      id: 'romantic-sunset',
      label: 'Romantic & Festive Folk · Warm Sunset',
      backdropClass:
        'bg-gradient-to-br from-orange-500/22 via-amber-500/12 to-rose-500/10',
      ringColor: 'rgba(249, 115, 22, 0.38)',
      accentHex: '#F97316',
    };
  }

  // 4. Khuded / Longing / Nostalgic -> Uttarakhand Twilight Indigo
  if (
    moods.includes('khuded') ||
    /khuded|longing|nostalg|home|migration|thando|ghuguti|pigeon/i.test(
      combinedText
    )
  ) {
    return {
      id: 'khuded-twilight',
      label: 'Khuded & Longing · Uttarakhand Twilight',
      backdropClass:
        'bg-gradient-to-br from-indigo-500/20 via-sky-500/10 to-purple-500/5',
      ringColor: 'rgba(99, 102, 241, 0.35)',
      accentHex: '#6366F1',
    };
  }

  // 5. Golden 90s Cassettes / Roadtrip fallback
  if (moods.includes('cassette-90s')) {
    return {
      id: 'cassette-warm',
      label: 'Archival Cassette · Analog Amber',
      backdropClass:
        'bg-gradient-to-br from-amber-600/18 via-orange-500/10 to-transparent',
      ringColor: 'rgba(217, 119, 6, 0.35)',
      accentHex: '#D97706',
    };
  }

  return {
    id: 'harvest-nature',
    label: 'Uttarakhand Breeze · Earthy Green',
    backdropClass:
      'bg-gradient-to-br from-emerald-500/18 via-teal-500/10 to-transparent',
    ringColor: 'rgba(16, 185, 129, 0.35)',
    accentHex: '#10B981',
  };
}

/**
 * Curated Uttarakhandi regional Pahadi terms dictionary (Garhwali, Kumaoni, Jaunsari)
 * merged with each track's specific glossary for instant hover & tap definitions inside lyrics.
 */
const CORE_PAHADI_DICTIONARY: GlossaryItem[] = [
  {
    word: 'Bedu',
    devanagari: 'बेडू',
    dialect: 'Kumaoni / Garhwali',
    literal: 'Wild Uttarakhand fig fruit (Ficus palmata)',
    culturalContext: 'Iconic mountain berry celebrated as a symbol of spring abundance in Uttarakhand.',
  },
  {
    word: 'Pako',
    devanagari: 'पाको',
    dialect: 'Kumaoni / Garhwali',
    literal: 'Ripened / matured',
    culturalContext: 'Marks the seasonal ripening of mountain fruits across the Uttarakhand slopes.',
  },
  {
    word: 'Kafal',
    devanagari: 'काफल',
    dialect: 'Uttarakhandi',
    literal: 'Uttarakhand bayberry (Myrica esculenta)',
    culturalContext: 'Beloved crimson summer berry evoking childhood nostalgia and mountain spring.',
  },
  {
    word: 'Dandi-Kanthi',
    devanagari: 'डांडी-काँठी',
    dialect: 'Garhwali / Kumaoni',
    literal: 'High mountain ridges & forested passes',
    culturalContext: 'Classic poetic expression referring to the scenic Uttarakhand homeland.',
  },
  {
    word: 'Dandi',
    devanagari: 'डांडी',
    dialect: 'Garhwali / Kumaoni',
    literal: 'Hilltop / mountain ridge',
    culturalContext: 'Used in folk verses to evoke high alpine ridges and cool mountain breezes.',
  },
  {
    word: 'Dagadiya',
    devanagari: 'दगड़िया',
    dialect: 'Garhwali / Kumaoni',
    literal: 'Dear companion / close friend',
    culturalContext: 'Affectionate term for friends traveling or dancing together along mountain trails.',
  },
  {
    word: 'Kautik',
    devanagari: 'कौतिक',
    dialect: 'Garhwali / Kumaoni',
    literal: 'Traditional village fair or festival',
    culturalContext: 'Seasonal cultural gatherings featuring Chanchari circle dances, folk songs, and local crafts.',
  },
  {
    word: 'Pichhauda',
    devanagari: 'पिछौड़ी',
    dialect: 'Kumaoni',
    literal: 'Auspicious saffron-red bridal veil',
    culturalContext: 'Traditional hand-printed Kumaoni ceremonial drape worn by married women at weddings and rituals.',
  },
  {
    word: 'Nathuli',
    devanagari: 'नथुली',
    dialect: 'Garhwali / Kumaoni',
    literal: 'Traditional large gold nose ring',
    culturalContext: 'Signature Uttarakhandi bridal ornament symbolizing grace, heritage, and family pride.',
  },
  {
    word: 'Ghaghari',
    devanagari: 'घाघरी',
    dialect: 'Garhwali',
    literal: 'Traditional pleated folk skirt',
    culturalContext: 'Vibrant traditional garment worn during Garhwali village fairs and wedding dances.',
  },
  {
    word: 'Chholiya',
    devanagari: 'छोलिया',
    dialect: 'Kumaoni',
    literal: 'Traditional martial sword dance',
    culturalContext: 'Ancient Kumaoni wedding procession dance accompanied by Ransingha horns and drums.',
  },
  {
    word: 'Ransingha',
    devanagari: 'रणसिंघा',
    dialect: 'Garhwali / Kumaoni',
    literal: 'Curved brass ceremonial horn',
    culturalContext: 'Resonant S-shaped copper/brass horn blown during festivals, Jagars, and royal processions.',
  },
  {
    word: 'Dhol-Damau',
    devanagari: 'ढोल-दमाऊं',
    dialect: 'Garhwali / Kumaoni',
    literal: 'Sacred twin folk drums',
    culturalContext: 'Traditional double-drum ensemble central to Dhol Sagar musicology and mountain celebrations.',
  },
  {
    word: 'Dhol',
    devanagari: 'ढोल',
    dialect: 'Garhwali / Kumaoni',
    literal: 'Large double-headed folk drum',
    culturalContext: 'Heartbeat of Uttarakhandi weddings, fairs, and ceremonial processions.',
  },
  {
    word: 'Hurka',
    devanagari: 'हुड़का',
    dialect: 'Kumaoni / Garhwali',
    literal: 'Hourglass-shaped pressure drum',
    culturalContext: 'Expressive percussion instrument whose pitch bends seamlessly accompany Chanchari and Jagar ballads.',
  },
  {
    word: 'Masakbeen',
    devanagari: 'मसकबीन',
    dialect: 'Garhwali / Kumaoni',
    literal: 'Uttarakhand folk bagpipe',
    culturalContext: 'Scottish-influenced reed bagpipe indigenized by Uttarakhandi folk bands and wedding ensembles.',
  },
  {
    word: 'Bansuri',
    devanagari: 'बांसुरी',
    dialect: 'Uttarakhandi',
    literal: 'Bamboo pastoral flute',
    culturalContext: 'Carries lyrical Raag Pahadi phrases across quiet mountain valleys.',
  },
  {
    word: 'Bugyal',
    devanagari: 'बुग्याल',
    dialect: 'Garhwali / Kumaoni',
    literal: 'High-altitude alpine meadow',
    culturalContext: 'Velvety green Uttarakhand pastures above the treeline celebrated in pastoral folk songs.',
  },
  {
    word: 'Khuded',
    devanagari: 'खुदेड़',
    dialect: 'Garhwali',
    literal: 'Deep homesickness or longing',
    culturalContext: 'Poignant emotional motif expressing nostalgia for one’s ancestral mountain village.',
  },
  {
    word: 'Ghuguti',
    devanagari: 'घुघुती',
    dialect: 'Kumaoni / Garhwali',
    literal: 'Uttarakhand spotted dove',
    culturalContext: 'Symbolic messenger bird in Pahadi folk ballads carrying news between separated loved ones.',
  },
  {
    word: 'Maangal',
    devanagari: 'मंगल',
    dialect: 'Garhwali / Kumaoni',
    literal: 'Auspicious ceremonial wedding chant',
    culturalContext: 'Sacred folk hymns sung by elder women during marriage blessings and rites of passage.',
  },
  {
    word: 'Jagar',
    devanagari: 'जागर',
    dialect: 'Garhwali / Kumaoni',
    literal: 'Sacred spirit-invocation ballad',
    culturalContext: 'Ancient ritual storytelling tradition invoking local Uttarakhand deities through rhythm and chant.',
  },
  {
    word: 'Chanchari',
    devanagari: 'चांचरी',
    dialect: 'Kumaoni / Garhwali',
    literal: 'Traditional circle folk dance & song',
    culturalContext: 'Rhythmic community dance performed in semicircular or circular formations during festivals.',
  },
  {
    word: 'Mantar',
    devanagari: 'मंतर',
    dialect: 'Garhwali',
    literal: 'Enchantment / spell / charm',
    culturalContext: 'Poetic metaphor for captivating beauty or soulful mountain melody.',
  },
  {
    word: 'Thando',
    devanagari: 'ठंडो',
    dialect: 'Garhwali / Kumaoni',
    literal: 'Cool, refreshing, serene',
    culturalContext: 'Describes icy glacial winds, mountain spring water, and soothing evening air.',
  },
  {
    word: 'Buraansh',
    devanagari: 'बुराँश',
    dialect: 'Garhwali / Kumaoni',
    literal: 'Crimson Uttarakhand Rhododendron flower',
    culturalContext: 'State tree blossom of Uttarakhand symbolizing spring passion and vibrant hillside colour.',
  },
  {
    word: 'Byaav',
    devanagari: 'ब्याव',
    dialect: 'Garhwali / Kumaoni',
    literal: 'Mountain wedding ceremony',
    culturalContext: 'Joyous multi-day community celebration featuring folk processions and traditional feasts.',
  },
  {
    word: 'Bhol',
    devanagari: 'भोल',
    dialect: 'Garhwali / Kumaoni',
    literal: 'Tomorrow',
    culturalContext: 'Common Pahadi temporal word used in anticipatory fair and harvest songs.',
  },
  {
    word: 'Pahadi',
    devanagari: 'पहाड़ी',
    dialect: 'Uttarakhandi',
    literal: 'Of the Uttarakhand mountains & people',
    culturalContext: 'Embodies the shared linguistic, musical, and cultural identity of the hills.',
  },
  {
    word: 'Maya',
    devanagari: 'माया',
    dialect: 'Garhwali / Kumaoni',
    literal: 'Deep affection / love / tender bond',
    culturalContext: 'Used across romantic ballads to describe pure heartfelt devotion.',
  },
  {
    word: 'Baro',
    devanagari: 'बारो',
    dialect: 'Kumaoni / Garhwali',
    literal: 'Twelve (all twelve months / year-round)',
    culturalContext: 'Celebrates abundance across every season of the Uttarakhand calendar.',
  },
];

function stripPunctuation(token: string): string {
  return token
    .replace(/[.,!?;:"'()\[\]{}—–\-।|/\\]/g, '')
    .trim()
    .toLowerCase();
}

/**
 * Finds a matching regional Pahadi glossary definition for any word token in the lyrics
 * (checks track-specific glossary first, then the curated regional Pahadi dictionary).
 */
export function findPahadiGlossaryMatch(
  rawWord: string,
  trackGlossary: GlossaryItem[] = []
): GlossaryItem | null {
  const clean = stripPunctuation(rawWord);
  if (!clean || clean.length < 2) return null;

  const pool = [...trackGlossary, ...CORE_PAHADI_DICTIONARY];

  for (const item of pool) {
    const itemLatin = stripPunctuation(item.word);
    const itemDeva = stripPunctuation(item.devanagari);

    // Check individual parts of hyphenated terms (e.g., "Dandi-Kanthi" -> "dandi", "kanthi")
    const latinParts = itemLatin.split(/[\s-]+/).filter(Boolean);
    const devaParts = itemDeva.split(/[\s-]+/).filter(Boolean);

    if (
      clean === itemLatin ||
      clean === itemDeva ||
      latinParts.some((p) => p.length >= 3 && (clean === p || clean.startsWith(p))) ||
      devaParts.some((p) => p.length >= 2 && (clean === p || clean.startsWith(p)))
    ) {
      return item;
    }
  }

  return null;
}
