import {
  ArtistProfile,
  LanguageGroup,
  LanguageMode,
  LanguageType,
  RegionType,
  Track,
} from './tracks';
import {
  ArtistExtendedMeta,
  CuratedPlaylist,
  PodcastEpisode,
} from './cultureAndMediaData';
import { getDialectBadgeClasses } from '../utils/dialectBadge';

export const LANGUAGE_MODE_STORAGE_KEY = 'kafal_fm_language_mode_v2';
export const MULTI_LANGUAGE_STORAGE_KEY = 'kafal_fm_all_languages_v1';

export type OtherLanguageFilterOption =
  | 'All'
  | 'Pahadi'
  | 'Hindi'
  | 'Punjabi'
  | 'English';

export const OTHER_LANGUAGE_FILTER_OPTIONS: OtherLanguageFilterOption[] = [
  'All',
  'Pahadi',
  'Hindi',
  'Punjabi',
  'English',
];

export type LanguageFilterOption =
  | 'All'
  | 'Uttarakhandi'
  | 'Hindi'
  | 'Punjabi'
  | 'English';

export const LANGUAGE_FILTER_OPTIONS: LanguageFilterOption[] = [
  'All',
  'Uttarakhandi',
  'Hindi',
  'Punjabi',
  'English',
];

const PAHADI_DIALECTS = new Set<string>(['Garhwali', 'Kumaoni', 'Jaunsari']);

export function readInitialLanguageMode(): LanguageMode {
  try {
    const saved = localStorage.getItem(LANGUAGE_MODE_STORAGE_KEY);
    if (saved === 'pahadi' || saved === 'other') return saved;
    const legacy = localStorage.getItem(MULTI_LANGUAGE_STORAGE_KEY);
    if (legacy === 'true') return 'other';
  } catch {
    // ignore storage failures
  }
  return 'pahadi';
}

export function getTrackLanguageGroup(track?: Track | null): LanguageGroup {
  if (!track) return 'pahadi';
  if (track.languageGroup) return track.languageGroup;
  if (track.language && track.language !== 'Uttarakhandi') return 'other';
  if (track.region && !PAHADI_DIALECTS.has(track.region)) return 'other';
  return 'pahadi';
}

export function getTrackLanguageLabel(track?: Track | null): string {
  if (!track) return 'Garhwali';
  if (track.languageLabel) return track.languageLabel;
  if (track.language && track.language !== 'Uttarakhandi') return track.language;
  if (track.region) return track.region;
  return 'Garhwali';
}

export function getTrackLanguage(track?: Track | null): LanguageType {
  if (!track) return 'Uttarakhandi';
  if (track.language) return track.language;
  if (track.languageGroup === 'other') {
    const lbl = track.languageLabel;
    if (lbl === 'Hindi' || lbl === 'Punjabi' || lbl === 'English') return lbl;
    return 'Hindi';
  }
  return 'Uttarakhandi';
}

export function getArtistLanguageGroup(
  artist?: ArtistProfile | null
): LanguageGroup {
  if (!artist) return 'pahadi';
  if (artist.languageGroup) return artist.languageGroup;
  if (artist.language && artist.language !== 'Uttarakhandi') return 'other';
  if (artist.region && !PAHADI_DIALECTS.has(artist.region)) return 'other';
  return 'pahadi';
}

export function getArtistLanguageLabel(artist?: ArtistProfile | null): string {
  if (!artist) return 'Garhwali';
  if (artist.languageLabel) return artist.languageLabel;
  if (artist.language && artist.language !== 'Uttarakhandi') {
    return artist.language;
  }
  if (artist.region) return artist.region;
  return 'Garhwali';
}

export function getArtistLanguage(artist?: ArtistProfile | null): LanguageType {
  if (!artist) return 'Uttarakhandi';
  if (artist.language) return artist.language;
  if (artist.languageGroup === 'other') {
    const lbl = artist.languageLabel;
    if (lbl === 'Hindi' || lbl === 'Punjabi' || lbl === 'English') return lbl;
    return 'Hindi';
  }
  return 'Uttarakhandi';
}

export function isPahadiTrack(track?: Track | null): boolean {
  return getTrackLanguageGroup(track) === 'pahadi';
}

export function isOtherLanguageTrack(track?: Track | null): boolean {
  return getTrackLanguageGroup(track) === 'other';
}

export function isPahadiArtist(artist?: ArtistProfile | null): boolean {
  return getArtistLanguageGroup(artist) === 'pahadi';
}

export function isOtherLanguageArtist(artist?: ArtistProfile | null): boolean {
  return getArtistLanguageGroup(artist) === 'other';
}

// Backwards-compatible aliases
export const isUttarakhandiTrack = isPahadiTrack;
export const isUttarakhandiArtist = isPahadiArtist;

export function detectExplicitLanguageFromText(text: string): LanguageType | null {
  const lower = (text || '').toLowerCase();
  if (!lower.trim()) return null;

  // Check Pahadi / Uttarakhandi dialects first
  if (
    /\b(garhwali|kumaoni|jaunsari|uttarakhand|uttarakhandi|pahadi|pahari|devbhoomi|narendra singh negi|pritam bhartwan|pappu karki|inder arya|priyanka meher|pandavaas|amit saagar|meena rana|bk samant|manglesh dangwal|gajendra rana|kishan mahipal|ruhaan bhardwaj|karishma shah|bedu pako|gulabi sharara|chaita ki chaitwal|fwa baga|tharu|jagar|chanchari|nyoli|harul|chholiya|khuded)\b/.test(
      lower
    )
  ) {
    return 'Uttarakhandi';
  }

  // Check Punjabi keywords & artists before Hindi
  if (
    /\b(punjabi|talwiinder|diljit dosanjh|karan aujla|ap dhillon|sidhu moose\s*wala|shubh|gurdas maan|ammy virk|harrdy sandhu|guru randhawa|gippy grewal|parmish verma|b praak|satinder sartaaj|babbu maan|nimrat khaira|jass manak|bhangra|chandigarh|punjab|jatt|mutiyaar|gabru|tauba tauba|softly|brown munde|hass hass|wishes talwiinder|lover diljit|geet mp3|white hill music|jattlife)\b/.test(
      lower
    )
  ) {
    return 'Punjabi';
  }

  // Check Hindi / Bollywood artists, labels & songs
  if (
    /\b(hindi|bollywood|arijit singh|shreya ghoshal|anuv jain|faheem abdullah|pritam|a\.?\s*r\.?\s*rahman|atif aslam|jubin nautiyal|vishal mishra|darshan raval|sonu nigam|sunidhi chauhan|kk\b|mohit chauhan|armaan malik|shaan|udit narayan|alka yagnik|kumar sanu|lata mangeshkar|kishore kumar|amit trivedi|sachin[\s-]*jigar|mithoon|sachet[\s-]*parampara|neha kakkar|badshah|honey singh|kesariya|tum hi ho|husn|ishq|jo tum mere ho|t-series|sony music india|zee music|tips official|yrf|saregama|agar tum saath ho|deewani mastani|tu mil jaaye|gehra hua|sajni|o maahi|chaleya|apna bana le|mangal rang|pehle bhi main|kaise hua|raataan lambiyan|tum hi aana|channa mereya|hawayein|tera hone laga hoon|jeene laga hoon)\b/.test(
      lower
    )
  ) {
    return 'Hindi';
  }

  // Check English artists & explicit English markers (NEVER match generic "official music video")
  if (
    /\b(the weeknd|coldplay|cigarettes after sex|ed sheeran|taylor swift|billie eilish|bruno mars|adele|arctic monkeys|imagine dragons|dua lipa|sabrina carpenter|olivia rodrigo|harry styles|shawn mendes|justin bieber|lana del rey|charlie puth|maroon 5|one direction|blinding lights|starboy|viva la vida|apocalypse|yellow coldplay|perfect ed sheeran|english pop|english song|english indie)\b/.test(
      lower
    )
  ) {
    return 'English';
  }

  if (/[\u0A00-\u0A7F]/.test(text)) {
    return 'Punjabi';
  }

  if (/[\u0900-\u097F]/.test(text)) {
    return 'Hindi';
  }

  return null;
}

export function inferLanguageFromText(text: string): LanguageType {
  return detectExplicitLanguageFromText(text) || 'Uttarakhandi';
}

export function inferLanguageMetaFromText(
  text: string,
  fallbackDialect: RegionType = 'Garhwali'
): {
  language: LanguageType;
  languageGroup: LanguageGroup;
  languageLabel: string;
  region: RegionType | 'Hindi' | 'Punjabi' | 'English';
} {
  const lang = inferLanguageFromText(text);
  if (lang === 'Uttarakhandi') {
    const lower = (text || '').toLowerCase();
    const dialect: RegionType =
      /kumaon|kumauni|chholiya|nyoli|jhora|pappu|bk samant|fwa baga/.test(lower)
        ? 'Kumaoni'
        : /jaunsar|jaunsari|harul|taandi|mahasu|ajju/.test(lower)
          ? 'Jaunsari'
          : fallbackDialect;
    return {
      language: 'Uttarakhandi',
      languageGroup: 'pahadi',
      languageLabel: dialect,
      region: dialect,
    };
  }
  return {
    language: lang,
    languageGroup: 'other',
    languageLabel: lang,
    region: lang,
  };
}

/**
 * Normalizes a track's language metadata so `language`, `languageGroup`, `languageLabel`,
 * and `region` are always 100% consistent and a track can never belong to two languages at once.
 */
export function normalizeTrackLanguageMetadata(track: Track): Track {
  const rawLabel = (track.languageLabel || '').trim();
  const rawLang = track.language;
  const rawRegion = (track.region || '').trim();

  // For live/internet-discovered tracks, double-check explicit language cues in title & artist
  // so previously mislabeled cached tracks are repaired cleanly.
  if (track.isInternetDiscovered) {
    const explicit = detectExplicitLanguageFromText(
      `${track.title} ${track.artist} ${track.albumTitle || ''}`
    );
    if (explicit && explicit !== 'Uttarakhandi') {
      if (
        track.language !== explicit ||
        track.languageLabel !== explicit ||
        track.region !== explicit ||
        track.languageGroup !== 'other'
      ) {
        return {
          ...track,
          language: explicit,
          languageGroup: 'other',
          languageLabel: explicit,
          region: explicit,
        };
      }
    }
  }

  // Non-Pahadi canonical language check (Hindi / Punjabi / English)
  const nonPahadiLang =
    rawLang === 'Hindi' || rawLang === 'Punjabi' || rawLang === 'English'
      ? rawLang
      : rawLabel === 'Hindi' || rawLabel === 'Punjabi' || rawLabel === 'English'
        ? rawLabel
        : rawRegion === 'Hindi' || rawRegion === 'Punjabi' || rawRegion === 'English'
          ? rawRegion
          : null;

  if (nonPahadiLang) {
    if (
      track.language === nonPahadiLang &&
      track.languageGroup === 'other' &&
      track.languageLabel === nonPahadiLang &&
      track.region === nonPahadiLang
    ) {
      return track;
    }
    return {
      ...track,
      language: nonPahadiLang,
      languageGroup: 'other',
      languageLabel: nonPahadiLang,
      region: nonPahadiLang,
    };
  }

  // Pahadi canonical dialect check (Garhwali / Kumaoni / Jaunsari)
  const dialect: RegionType =
    rawLabel === 'Kumaoni' || rawRegion === 'Kumaoni'
      ? 'Kumaoni'
      : rawLabel === 'Jaunsari' || rawRegion === 'Jaunsari'
        ? 'Jaunsari'
        : 'Garhwali';

  if (
    track.language === 'Uttarakhandi' &&
    track.languageGroup === 'pahadi' &&
    track.languageLabel === dialect &&
    track.region === dialect
  ) {
    return track;
  }

  return {
    ...track,
    language: 'Uttarakhandi',
    languageGroup: 'pahadi',
    languageLabel: dialect,
    region: dialect,
  };
}

export function getLanguageBadgeClasses(lang: string): string {
  switch (lang) {
    case 'Hindi':
      return 'bg-amber-500/12 text-amber-800 dark:bg-amber-400/15 dark:text-amber-300 border border-amber-500/25';
    case 'Punjabi':
      return 'bg-orange-500/12 text-orange-800 dark:bg-orange-400/15 dark:text-orange-300 border border-orange-500/25';
    case 'English':
      return 'bg-sky-500/12 text-sky-800 dark:bg-sky-400/15 dark:text-sky-300 border border-sky-500/25';
    case 'Uttarakhandi':
    default:
      return 'bg-teal-600/12 text-teal-800 dark:bg-teal-400/15 dark:text-teal-300 border border-teal-600/25';
  }
}

export function getLanguageOrDialectBadgeClasses(label: string): string {
  if (PAHADI_DIALECTS.has(label)) {
    return getDialectBadgeClasses(label);
  }
  return getLanguageBadgeClasses(label);
}

export const MULTI_LANGUAGE_ARTISTS: ArtistProfile[] = [
  // Hindi Hits & Indie
  {
    id: 'arijit-singh',
    name: 'Arijit Singh',
    devanagariName: 'Arijit Singh',
    region: 'Hindi',
    language: 'Hindi',
    languageGroup: 'other',
    languageLabel: 'Hindi',
    roleTitle: 'Modern Soul of Hindi Playback & Melodic Ballads',
    bio: 'One of India’s most celebrated vocalists, renowned for deeply expressive Hindi romantic, Sufi, and acoustic film songs.',
    photoVideoId: 'Umqb9KENgmk',
    monogram: 'AS',
    searchKeywords: ['Arijit Singh', 'Arijit Singh Hindi songs'],
  },
  {
    id: 'pritam',
    name: 'Pritam',
    devanagariName: 'Pritam',
    region: 'Hindi',
    language: 'Hindi',
    languageGroup: 'other',
    languageLabel: 'Hindi',
    roleTitle: 'Iconic Hindi Film Composer & Melodic Arranger',
    bio: 'Chart-defining Hindi music composer celebrated for lush orchestral ballads, modern pop hooks, and timeless cinema soundtracks.',
    photoVideoId: '284Ov7ysmfA',
    monogram: 'PR',
    searchKeywords: ['Pritam', 'Pritam Hindi songs', 'Pritam Chakraborty'],
  },
  {
    id: 'shreya-ghoshal',
    name: 'Shreya Ghoshal',
    devanagariName: 'Shreya Ghoshal',
    region: 'Hindi',
    language: 'Hindi',
    languageGroup: 'other',
    languageLabel: 'Hindi',
    roleTitle: 'Classical & Contemporary Hindi Playback Virtuoso',
    bio: 'Five-time National Award winning vocalist celebrated for crystalline classical phrasing and timeless Hindi melodies.',
    photoVideoId: 'h6lHUn20J5g',
    monogram: 'SG',
    searchKeywords: ['Shreya Ghoshal', 'Shreya Ghoshal Hindi songs'],
  },
  {
    id: 'jubin-nautiyal',
    name: 'Jubin Nautiyal',
    devanagariName: 'Jubin Nautiyal',
    region: 'Hindi',
    language: 'Hindi',
    languageGroup: 'other',
    languageLabel: 'Hindi',
    roleTitle: 'Dehradun-Born Hindi Playback & Soulful Balladeer',
    bio: 'Acclaimed vocalist from Uttarakhand whose warm, resonant tenor powers modern Hindi romantic anthems and acoustic ballads.',
    photoVideoId: 'gvyUuxdRdR4',
    monogram: 'JN',
    searchKeywords: ['Jubin Nautiyal', 'Jubin Nautiyal Hindi songs'],
  },
  {
    id: 'vishal-mishra',
    name: 'Vishal Mishra',
    devanagariName: 'Vishal Mishra',
    region: 'Hindi',
    language: 'Hindi',
    languageGroup: 'other',
    languageLabel: 'Hindi',
    roleTitle: 'Hindi Singer-Composer & Contemporary Romantic Voice',
    bio: 'Modern Hindi composer and vocalist known for intensely emotional piano-driven film ballads and soaring choruses.',
    photoVideoId: 'iAIBF2ngbWY',
    monogram: 'VM',
    searchKeywords: ['Vishal Mishra', 'Vishal Mishra Pehle Bhi Main Kaise Hua'],
  },
  {
    id: 'atif-aslam',
    name: 'Atif Aslam',
    devanagariName: 'Atif Aslam',
    region: 'Hindi',
    language: 'Hindi',
    languageGroup: 'other',
    languageLabel: 'Hindi',
    roleTitle: 'Iconic Pop-Rock & Hindi Romantic Vocalist',
    bio: 'Beloved South Asian vocalist renowned for his unmistakable vocal grit, soaring ballads, and timeless Hindi film classics.',
    photoVideoId: 'rLR37BR88T0',
    monogram: 'AA',
    searchKeywords: ['Atif Aslam', 'Atif Aslam Hindi romantic songs'],
  },
  {
    id: 'anuv-jain',
    name: 'Anuv Jain',
    devanagariName: 'Anuv Jain',
    region: 'Hindi',
    language: 'Hindi',
    languageGroup: 'other',
    languageLabel: 'Hindi',
    roleTitle: 'Hindi Indie Singer-Songwriter & Acoustic Storyteller',
    bio: 'Beloved Indian independent songwriter known for stripped-back guitar chords, intimate vocals, and poetic heartbreak ballads.',
    photoVideoId: 'gJLVT_TfvDM',
    monogram: 'AJ',
    searchKeywords: ['Anuv Jain', 'Anuv Jain Husn Baarishein'],
  },
  {
    id: 'faheem-abdullah',
    name: 'Faheem Abdullah',
    devanagariName: 'Faheem Abdullah',
    region: 'Hindi',
    language: 'Hindi',
    languageGroup: 'other',
    languageLabel: 'Hindi',
    roleTitle: 'Kashmiri-Hindi Indie Vocalist & Composer',
    bio: 'Rising indie-Sufi artist from Srinagar whose poetic Hindi-Urdu ballad "Ishq" captivated listeners across India.',
    photoVideoId: 'hHuG7FIKgtc',
    monogram: 'FA',
    searchKeywords: ['Faheem Abdullah', 'Faheem Abdullah Ishq'],
  },

  // Punjabi Vibes
  {
    id: 'talwiinder',
    name: 'Talwiinder',
    devanagariName: 'Talwiinder',
    region: 'Punjabi',
    language: 'Punjabi',
    languageGroup: 'other',
    languageLabel: 'Punjabi',
    roleTitle: 'Atmospheric Punjabi Alt-Pop & R&B Vocalist',
    bio: 'Genre-blending Punjabi singer-songwriter famous for dreamy synth textures, soulful falsetto, and emotionally raw melodies.',
    photoVideoId: 'Gz38Yj09k3A',
    monogram: 'TW',
    searchKeywords: ['Talwiinder', 'Talwiinder Wishes Khayaal'],
  },
  {
    id: 'diljit-dosanjh',
    name: 'Diljit Dosanjh',
    devanagariName: 'Diljit Dosanjh',
    region: 'Punjabi',
    language: 'Punjabi',
    languageGroup: 'other',
    languageLabel: 'Punjabi',
    roleTitle: 'Global Punjabi Pop Superstar & Performer',
    bio: 'Trailblazing Punjabi vocalist and global arena headliner bridging bhangra roots with sleek contemporary pop production.',
    photoVideoId: 'mH_LFkWxpI0',
    monogram: 'DD',
    searchKeywords: ['Diljit Dosanjh', 'Diljit Dosanjh Lover Born to Shine'],
  },
  {
    id: 'karan-aujla',
    name: 'Karan Aujla',
    devanagariName: 'Karan Aujla',
    region: 'Punjabi',
    language: 'Punjabi',
    languageGroup: 'other',
    languageLabel: 'Punjabi',
    roleTitle: 'Punjabi Lyricist, Hitmaker & Hip-Hop Pop Icon',
    bio: 'Chart-topping Punjabi songwriter and vocalist acclaimed for slick hooks, sharp lyricism, and infectious modern Punjabi beats.',
    photoVideoId: 'cWMxCE2HTag',
    monogram: 'KA',
    searchKeywords: ['Karan Aujla', 'Karan Aujla Softly Tauba Tauba'],
  },
  {
    id: 'ap-dhillon',
    name: 'AP Dhillon',
    devanagariName: 'AP Dhillon',
    region: 'Punjabi',
    language: 'Punjabi',
    languageGroup: 'other',
    languageLabel: 'Punjabi',
    roleTitle: 'Punjabi-Canadian Synth-Pop & Lo-Fi Groove Pioneer',
    bio: 'Co-founder of Run-Up Records whose nocturnal synth-pop grooves and moody Punjabi hooks reshaped global South Asian music.',
    photoVideoId: 'vX2cDW8LUWk',
    monogram: 'AP',
    searchKeywords: ['AP Dhillon', 'AP Dhillon Excuses Brown Munde'],
  },

  // English Essentials
  {
    id: 'the-weeknd',
    name: 'The Weeknd',
    devanagariName: 'The Weeknd',
    region: 'English',
    language: 'English',
    languageGroup: 'other',
    languageLabel: 'English',
    roleTitle: 'Synth-Pop & Dark R&B Global Icon',
    bio: 'Grammy-winning Canadian artist celebrated for cinematic 80s synth-pop anthems, neon nightscapes, and soaring falsetto vocals.',
    photoVideoId: '4NRXx6U8ABQ',
    monogram: 'TW',
    searchKeywords: ['The Weeknd', 'The Weeknd Blinding Lights Starboy'],
  },
  {
    id: 'coldplay',
    name: 'Coldplay',
    devanagariName: 'Coldplay',
    region: 'English',
    language: 'English',
    languageGroup: 'other',
    languageLabel: 'English',
    roleTitle: 'British Alternative & Stadium Anthem Band',
    bio: 'Iconic British band crafting luminous piano-driven anthems, soaring guitar melodies, and unifying live concert experiences.',
    photoVideoId: 'yKNxeF4KMsY',
    monogram: 'CP',
    searchKeywords: ['Coldplay', 'Coldplay Yellow Viva La Vida'],
  },
  {
    id: 'cigarettes-after-sex',
    name: 'Cigarettes After Sex',
    devanagariName: 'Cigarettes After Sex',
    region: 'English',
    language: 'English',
    languageGroup: 'other',
    languageLabel: 'English',
    roleTitle: 'Ambient Dream-Pop & Monochrome Slowcore Band',
    bio: 'El Paso ambient pop band led by Greg Gonzalez, beloved for reverb-drenched guitars, whispered vocals, and midnight romance.',
    photoVideoId: 'sElE_BfQ67s',
    monogram: 'CA',
    searchKeywords: ['Cigarettes After Sex', 'Cigarettes After Sex Apocalypse K'],
  },
  {
    id: 'ed-sheeran',
    name: 'Ed Sheeran',
    devanagariName: 'Ed Sheeran',
    region: 'English',
    language: 'English',
    languageGroup: 'other',
    languageLabel: 'English',
    roleTitle: 'Acoustic Pop Storyteller & Loop-Pedal Virtuoso',
    bio: 'British singer-songwriter renowned for heartfelt acoustic ballads, clever rhythmic phrasing, and timeless melodies.',
    photoVideoId: '2Vv-BfVoq4g',
    monogram: 'ES',
    searchKeywords: ['Ed Sheeran', 'Ed Sheeran Perfect Photograph'],
  },
];

export const MULTI_LANGUAGE_ARTIST_META: Record<string, ArtistExtendedMeta> = {
  'arijit-singh': {
    artistId: 'arijit-singh',
    verified: true,
    followersCount: 14200000,
    monthlyListeners: '44.5M',
    coverImageUrl: 'https://i.ytimg.com/vi/k3g_WjLCsXM/hqdefault.jpg',
    languages: ['Hindi', 'Bengali', 'Urdu'],
    originDistrict: 'Jiaganj, West Bengal, India',
    awards: ['National Film Award', '7× Filmfare Best Male Playback'],
    relatedArtistIds: ['pritam', 'shreya-ghoshal', 'vishal-mishra', 'jubin-nautiyal'],
  },
  pritam: {
    artistId: 'pritam',
    verified: true,
    followersCount: 8400000,
    monthlyListeners: '38.2M',
    coverImageUrl: 'https://i.ytimg.com/vi/284Ov7ysmfA/hqdefault.jpg',
    languages: ['Hindi', 'Bengali'],
    originDistrict: 'Kolkata & Mumbai, India',
    awards: ['National Film Award', '6× Filmfare Best Music Director'],
    relatedArtistIds: ['arijit-singh', 'shreya-ghoshal', 'atif-aslam', 'vishal-mishra'],
  },
  'shreya-ghoshal': {
    artistId: 'shreya-ghoshal',
    verified: true,
    followersCount: 9800000,
    monthlyListeners: '28.2M',
    coverImageUrl: 'https://i.ytimg.com/vi/h6lHUn20J5g/hqdefault.jpg',
    languages: ['Hindi', 'Bengali', 'Tamil', 'Malayalam'],
    originDistrict: 'Murshidabad & Mumbai, India',
    awards: ['5× National Film Award', '7× Filmfare Award'],
    relatedArtistIds: ['arijit-singh', 'pritam', 'jubin-nautiyal', 'vishal-mishra'],
  },
  'jubin-nautiyal': {
    artistId: 'jubin-nautiyal',
    verified: true,
    followersCount: 7900000,
    monthlyListeners: '26.4M',
    coverImageUrl: 'https://i.ytimg.com/vi/gvyUuxdRdR4/hqdefault.jpg',
    languages: ['Hindi', 'Garhwali', 'Jaunsari'],
    originDistrict: 'Dehradun, Uttarakhand, India',
    awards: ['IIFA Best Male Playback Singer', 'Mirchi Music Award'],
    relatedArtistIds: ['arijit-singh', 'vishal-mishra', 'atif-aslam', 'shreya-ghoshal'],
  },
  'vishal-mishra': {
    artistId: 'vishal-mishra',
    verified: true,
    followersCount: 5400000,
    monthlyListeners: '23.9M',
    coverImageUrl: 'https://i.ytimg.com/vi/iAIBF2ngbWY/hqdefault.jpg',
    languages: ['Hindi'],
    originDistrict: 'Unnao, Uttar Pradesh & Mumbai, India',
    awards: ['Filmfare Best Music Album', 'Mirchi Listener Choice'],
    relatedArtistIds: ['arijit-singh', 'jubin-nautiyal', 'pritam', 'anuv-jain'],
  },
  'atif-aslam': {
    artistId: 'atif-aslam',
    verified: true,
    followersCount: 11800000,
    monthlyListeners: '21.5M',
    coverImageUrl: 'https://i.ytimg.com/vi/rLR37BR88T0/hqdefault.jpg',
    languages: ['Hindi', 'Urdu', 'Punjabi'],
    originDistrict: 'Wazirabad & Lahore',
    awards: ['Tamgha-e-Imtiaz', 'Multiple Filmfare Nominee'],
    relatedArtistIds: ['pritam', 'arijit-singh', 'jubin-nautiyal', 'vishal-mishra'],
  },
  'anuv-jain': {
    artistId: 'anuv-jain',
    verified: true,
    followersCount: 4600000,
    monthlyListeners: '16.8M',
    coverImageUrl: 'https://i.ytimg.com/vi/gJLVT_TfvDM/hqdefault.jpg',
    languages: ['Hindi', 'Punjabi'],
    originDistrict: 'Ludhiana, Punjab, India',
    awards: ['Spotify India Top Indie Artist', 'Breakout Songwriter'],
    relatedArtistIds: ['faheem-abdullah', 'arijit-singh', 'vishal-mishra'],
  },
  'faheem-abdullah': {
    artistId: 'faheem-abdullah',
    verified: true,
    followersCount: 2350000,
    monthlyListeners: '12.4M',
    coverImageUrl: 'https://i.ytimg.com/vi/hHuG7FIKgtc/hqdefault.jpg',
    languages: ['Hindi', 'Urdu', 'Kashmiri'],
    originDistrict: 'Srinagar, Jammu & Kashmir, India',
    awards: ['Viral Indie Chart #1 (Ishq)', 'Emerging Sufi-Indie Voice'],
    relatedArtistIds: ['anuv-jain', 'arijit-singh', 'shreya-ghoshal'],
  },
  talwiinder: {
    artistId: 'talwiinder',
    verified: true,
    followersCount: 3400000,
    monthlyListeners: '14.1M',
    coverImageUrl: 'https://i.ytimg.com/vi/Gz38Yj09k3A/hqdefault.jpg',
    languages: ['Punjabi', 'Hindi'],
    originDistrict: 'Tarn Taran, Punjab & San Francisco',
    awards: ['Alt-Punjabi Breakout Artist', 'Viral Global Punjabi Chart'],
    relatedArtistIds: ['ap-dhillon', 'karan-aujla', 'diljit-dosanjh'],
  },
  'diljit-dosanjh': {
    artistId: 'diljit-dosanjh',
    verified: true,
    followersCount: 11200000,
    monthlyListeners: '22.6M',
    coverImageUrl: 'https://i.ytimg.com/vi/mH_LFkWxpI0/hqdefault.jpg',
    languages: ['Punjabi', 'Hindi'],
    originDistrict: 'Dosanjh Kalan, Jalandhar, Punjab',
    awards: ['Coachella Trailblazer', 'National Award Winner'],
    relatedArtistIds: ['karan-aujla', 'ap-dhillon', 'talwiinder'],
  },
  'karan-aujla': {
    artistId: 'karan-aujla',
    verified: true,
    followersCount: 8900000,
    monthlyListeners: '19.5M',
    coverImageUrl: 'https://i.ytimg.com/vi/cWMxCE2HTag/hqdefault.jpg',
    languages: ['Punjabi', 'Hindi'],
    originDistrict: 'Ghurala, Ludhiana, Punjab',
    awards: ['Juno Fan Choice Award', 'Billboard Global Chartmaker'],
    relatedArtistIds: ['diljit-dosanjh', 'ap-dhillon', 'talwiinder'],
  },
  'ap-dhillon': {
    artistId: 'ap-dhillon',
    verified: true,
    followersCount: 7400000,
    monthlyListeners: '15.9M',
    coverImageUrl: 'https://i.ytimg.com/vi/vX2cDW8LUWk/hqdefault.jpg',
    languages: ['Punjabi', 'English'],
    originDistrict: 'Gurdaspur, Punjab & Victoria, Canada',
    awards: ['Juno Nominee', 'Global Punjabi Synth-Pop Pioneer'],
    relatedArtistIds: ['talwiinder', 'karan-aujla', 'diljit-dosanjh'],
  },
  'the-weeknd': {
    artistId: 'the-weeknd',
    verified: true,
    followersCount: 89000000,
    monthlyListeners: '114M',
    coverImageUrl: 'https://i.ytimg.com/vi/4NRXx6U8ABQ/hqdefault.jpg',
    languages: ['English'],
    originDistrict: 'Toronto, Canada',
    awards: ['4× Grammy Award Winner', 'Global Streaming Record Holder'],
    relatedArtistIds: ['coldplay', 'cigarettes-after-sex', 'ed-sheeran'],
  },
  coldplay: {
    artistId: 'coldplay',
    verified: true,
    followersCount: 54000000,
    monthlyListeners: '88M',
    coverImageUrl: 'https://i.ytimg.com/vi/yKNxeF4KMsY/hqdefault.jpg',
    languages: ['English'],
    originDistrict: 'London, United Kingdom',
    awards: ['7× Grammy Award Winner', '9× Brit Award Winner'],
    relatedArtistIds: ['ed-sheeran', 'the-weeknd', 'cigarettes-after-sex'],
  },
  'cigarettes-after-sex': {
    artistId: 'cigarettes-after-sex',
    verified: true,
    followersCount: 16500000,
    monthlyListeners: '27.4M',
    coverImageUrl: 'https://i.ytimg.com/vi/sElE_BfQ67s/hqdefault.jpg',
    languages: ['English'],
    originDistrict: 'El Paso, Texas, USA',
    awards: ['Multi-Platinum Indie Dream-Pop Collective'],
    relatedArtistIds: ['the-weeknd', 'coldplay', 'ed-sheeran'],
  },
  'ed-sheeran': {
    artistId: 'ed-sheeran',
    verified: true,
    followersCount: 112000000,
    monthlyListeners: '76M',
    coverImageUrl: 'https://i.ytimg.com/vi/2Vv-BfVoq4g/hqdefault.jpg',
    languages: ['English'],
    originDistrict: 'Framlingham, Suffolk, United Kingdom',
    awards: ['4× Grammy Award Winner', 'Ivor Novello Songwriter'],
    relatedArtistIds: ['coldplay', 'the-weeknd', 'cigarettes-after-sex'],
  },
};

function makeMultiLanguageTrack(input: {
  id: string;
  title: string;
  artist: string;
  artistId: string;
  albumTitle: string;
  releaseYear: string;
  language: 'Hindi' | 'Punjabi' | 'English';
  genre: string;
  youtubeId: string;
  youtubeSearchQuery: string;
  durationSeconds: number;
  bpm: number;
  culturalNote: string;
}): Track {
  return {
    id: input.id,
    title: input.title,
    devanagariTitle: input.title,
    artist: input.artist,
    artistId: input.artistId,
    albumId: `ml-album-${input.language.toLowerCase()}`,
    albumTitle: input.albumTitle,
    releaseYear: input.releaseYear,
    isLatestRelease: Number(input.releaseYear) >= 2022,
    valley: `${input.language} Music`,
    era: Number(input.releaseYear) <= 2005 ? 'Golden Classics' : 'Modern Indie',
    region: input.language,
    language: input.language,
    languageGroup: 'other',
    languageLabel: input.language,
    folkForm: input.genre,
    instruments: ['Vocals', 'Acoustic Guitar', 'Synth & Percussion'],
    youtubeId: input.youtubeId,
    youtubeSearchQuery: input.youtubeSearchQuery,
    thumbnailUrl: `https://i.ytimg.com/vi/${input.youtubeId}/hqdefault.jpg`,
    durationSeconds: input.durationSeconds,
    moods: ['roadtrip'],
    culturalNote: input.culturalNote,
    lyrics: {
      devanagari: [
        input.title,
        `${input.artist} — ${input.albumTitle}`,
        input.culturalNote,
      ],
      romanized: [
        input.title,
        `${input.artist} · ${input.language} (${input.releaseYear})`,
        'Tap "AI Enrich Lyrics" to fetch complete synchronized verses.',
      ],
      meaning: [
        `${input.title} by ${input.artist}`,
        input.culturalNote,
        'Streaming via Kafal FM Other Languages discovery.',
      ],
    },
    credits: {
      leadSingers: input.artist,
      coSingers: 'Featured Ensemble',
      lyricist: input.artist,
      composer: input.artist,
      arranger: 'Studio Production',
      studio: input.language,
      label: input.albumTitle,
      director: 'Official Release',
      cast: input.artist,
    },
    behindTheScenes: {
      originAndInspiration: input.culturalNote,
      makingAndAnecdotes: `Curated highlight in Kafal FM’s ${input.language} catalog.`,
    },
    glossary: [],
    musicology: {
      folkFormDescription: `${input.language} ${input.genre}`,
      bpm: input.bpm,
      taal: '4/4 Contemporary Groove',
      raagInfluence:
        input.language === 'English' ? 'Modern Diatonic' : 'Hindustani Melodic',
      instrumentRoles: [],
    },
    mediaAppearances: [],
  };
}

export const MULTI_LANGUAGE_TRACKS: Track[] = [
  // Hindi Hits, Bollywood Essentials & Indie Singles (Clean Single Tracks Only)
  makeMultiLanguageTrack({
    id: 'ml-hindi-tu-mil-jaaye',
    title: 'Tu Mil Jaaye',
    artist: 'Arijit Singh',
    artistId: 'arijit-singh',
    albumTitle: 'Tu Mil Jaaye (Single)',
    releaseYear: '2025',
    language: 'Hindi',
    genre: 'Hindi Romantic Ballad',
    youtubeId: 'k3g_WjLCsXM',
    youtubeSearchQuery: 'Arijit Singh Tu Mil Jaaye official audio',
    durationSeconds: 248,
    bpm: 96,
    culturalNote:
      'Tender contemporary Hindi ballad carried by Arijit Singh’s expressive phrasing and warm acoustic strings.',
  }),
  makeMultiLanguageTrack({
    id: 'ml-hindi-gehra-hua',
    title: 'Gehra Hua',
    artist: 'Arijit Singh',
    artistId: 'arijit-singh',
    albumTitle: 'Gehra Hua (Single)',
    releaseYear: '2025',
    language: 'Hindi',
    genre: 'Hindi Soulful Ballad',
    youtubeId: 'ElZfdU54Cp8',
    youtubeSearchQuery: 'Arijit Singh Gehra Hua official audio',
    durationSeconds: 256,
    bpm: 92,
    culturalNote:
      'Deeply emotive Hindi love single weaving soft piano arpeggios with heartfelt vocal swells.',
  }),
  makeMultiLanguageTrack({
    id: 'ml-hindi-sajni',
    title: 'Sajni',
    artist: 'Arijit Singh',
    artistId: 'arijit-singh',
    albumTitle: 'Laapataa Ladies',
    releaseYear: '2024',
    language: 'Hindi',
    genre: 'Hindi Folk-Acoustic Ballad',
    youtubeId: 'k3g_WjLCsXM',
    youtubeSearchQuery: 'Arijit Singh Sajni Laapataa Ladies official audio',
    durationSeconds: 170,
    bpm: 100,
    culturalNote:
      'Heartwarming Hindi gem composed by Ram Sampath with poetic lyrics by Prashant Pandey.',
  }),
  makeMultiLanguageTrack({
    id: 'ml-hindi-o-maahi',
    title: 'O Maahi',
    artist: 'Arijit Singh',
    artistId: 'arijit-singh',
    albumTitle: 'Dunki',
    releaseYear: '2023',
    language: 'Hindi',
    genre: 'Hindi Contemporary Romance',
    youtubeId: 'Etkd-07gnxM',
    youtubeSearchQuery: 'Arijit Singh O Maahi Dunki Pritam official audio',
    durationSeconds: 233,
    bpm: 95,
    culturalNote:
      'Luminous Pritam-composed romantic anthem sung by Arijit Singh with sweeping vocal warmth.',
  }),
  makeMultiLanguageTrack({
    id: 'ml-hindi-chaleya',
    title: 'Chaleya',
    artist: 'Arijit Singh',
    artistId: 'arijit-singh',
    albumTitle: 'Jawan',
    releaseYear: '2023',
    language: 'Hindi',
    genre: 'Hindi Pop Romance',
    youtubeId: 'VAdGW7QDJiU',
    youtubeSearchQuery: 'Arijit Singh Shilpa Rao Chaleya Jawan official audio',
    durationSeconds: 200,
    bpm: 114,
    culturalNote:
      'Breezy, rhythm-forward modern Hindi pop hit composed by Anirudh Ravichander.',
  }),
  makeMultiLanguageTrack({
    id: 'ml-hindi-apna-bana-le',
    title: 'Apna Bana Le',
    artist: 'Arijit Singh',
    artistId: 'arijit-singh',
    albumTitle: 'Bhediya',
    releaseYear: '2022',
    language: 'Hindi',
    genre: 'Hindi Romantic Ballad',
    youtubeId: 'ElZfdU54Cp8',
    youtubeSearchQuery: 'Arijit Singh Apna Bana Le Bhediya official audio',
    durationSeconds: 261,
    bpm: 96,
    culturalNote:
      'Lush Sachin–Jigar melody celebrating unconditional love with soaring chorus harmonies.',
  }),
  makeMultiLanguageTrack({
    id: 'ml-hindi-mangal-rang',
    title: 'Mangal Rang',
    artist: 'Shreya Ghoshal',
    artistId: 'shreya-ghoshal',
    albumTitle: 'Mangal Rang (Single)',
    releaseYear: '2025',
    language: 'Hindi',
    genre: 'Semi-Classical Hindi',
    youtubeId: 'h6lHUn20J5g',
    youtubeSearchQuery: 'Shreya Ghoshal Mangal Rang official audio',
    durationSeconds: 274,
    bpm: 98,
    culturalNote:
      'Festive, classically rooted Hindi showcase highlighting Shreya Ghoshal’s radiant vocal clarity.',
  }),
  makeMultiLanguageTrack({
    id: 'ml-hindi-channa-mereya',
    title: 'Channa Mereya',
    artist: 'Pritam & Arijit Singh',
    artistId: 'pritam',
    albumTitle: 'Ae Dil Hai Mushkil',
    releaseYear: '2016',
    language: 'Hindi',
    genre: 'Hindi Sufi-Pop Ballad',
    youtubeId: '284Ov7ysmfA',
    youtubeSearchQuery: 'Pritam Arijit Singh Channa Mereya official audio',
    durationSeconds: 289,
    bpm: 92,
    culturalNote:
      'Unforgettable Pritam classic blending acoustic strumming, Sufi longing, and Amitabh Bhattacharya’s poetry.',
  }),
  makeMultiLanguageTrack({
    id: 'ml-hindi-hawayein',
    title: 'Hawayein',
    artist: 'Pritam & Arijit Singh',
    artistId: 'pritam',
    albumTitle: 'Jab Harry Met Sejal',
    releaseYear: '2017',
    language: 'Hindi',
    genre: 'Hindi Acoustic Pop',
    youtubeId: 'cYOB941gyXI',
    youtubeSearchQuery: 'Pritam Arijit Singh Hawayein official audio',
    durationSeconds: 290,
    bpm: 96,
    culturalNote:
      'Breezy, golden-hour Pritam melody buoyed by gentle guitars and wistful vocals.',
  }),
  makeMultiLanguageTrack({
    id: 'ml-hindi-raataan-lambiyan',
    title: 'Raataan Lambiyan',
    artist: 'Jubin Nautiyal',
    artistId: 'jubin-nautiyal',
    albumTitle: 'Shershaah',
    releaseYear: '2021',
    language: 'Hindi',
    genre: 'Hindi Romantic Duet',
    youtubeId: 'gvyUuxdRdR4',
    youtubeSearchQuery: 'Jubin Nautiyal Asees Kaur Raataan Lambiyan official audio',
    durationSeconds: 230,
    bpm: 106,
    culturalNote:
      'Chart-topping romantic duet sung by Dehradun’s Jubin Nautiyal and Asees Kaur.',
  }),
  makeMultiLanguageTrack({
    id: 'ml-hindi-tum-hi-aana',
    title: 'Tum Hi Aana',
    artist: 'Jubin Nautiyal',
    artistId: 'jubin-nautiyal',
    albumTitle: 'Marjaavaan',
    releaseYear: '2019',
    language: 'Hindi',
    genre: 'Hindi Soulful Ballad',
    youtubeId: 'tLqtnGLfm4Q',
    youtubeSearchQuery: 'Jubin Nautiyal Tum Hi Aana official audio',
    durationSeconds: 249,
    bpm: 94,
    culturalNote:
      'Haunting bansuri-laced ballad showcasing Jubin Nautiyal’s deeply expressive baritone.',
  }),
  makeMultiLanguageTrack({
    id: 'ml-hindi-pehle-bhi-main',
    title: 'Pehle Bhi Main',
    artist: 'Vishal Mishra',
    artistId: 'vishal-mishra',
    albumTitle: 'Animal',
    releaseYear: '2023',
    language: 'Hindi',
    genre: 'Hindi Piano Ballad',
    youtubeId: 'iAIBF2ngbWY',
    youtubeSearchQuery: 'Vishal Mishra Pehle Bhi Main official audio',
    durationSeconds: 250,
    bpm: 96,
    culturalNote:
      'Modern Hindi anthem built around intimate piano chords and Vishal Mishra’s soaring vocal dynamics.',
  }),
  makeMultiLanguageTrack({
    id: 'ml-hindi-kaise-hua',
    title: 'Kaise Hua',
    artist: 'Vishal Mishra',
    artistId: 'vishal-mishra',
    albumTitle: 'Kabir Singh',
    releaseYear: '2019',
    language: 'Hindi',
    genre: 'Hindi Acoustic Ballad',
    youtubeId: 'WWXm39LEYew',
    youtubeSearchQuery: 'Vishal Mishra Kaise Hua Kabir Singh official audio',
    durationSeconds: 234,
    bpm: 90,
    culturalNote:
      'Tender acoustic love ballad written by Manoj Muntashir and composed and sung by Vishal Mishra.',
  }),
  makeMultiLanguageTrack({
    id: 'ml-hindi-tera-hone-laga-hoon',
    title: 'Tera Hone Laga Hoon',
    artist: 'Atif Aslam',
    artistId: 'atif-aslam',
    albumTitle: 'Ajab Prem Ki Ghazab Kahani',
    releaseYear: '2009',
    language: 'Hindi',
    genre: 'Hindi Evergreen Pop',
    youtubeId: 'rLR37BR88T0',
    youtubeSearchQuery: 'Atif Aslam Tera Hone Laga Hoon Pritam official audio',
    durationSeconds: 299,
    bpm: 104,
    culturalNote:
      'Timeless Pritam-composed romantic classic anchored by Atif Aslam’s unmistakable vocal timbre.',
  }),
  makeMultiLanguageTrack({
    id: 'ml-hindi-jeene-laga-hoon',
    title: 'Jeene Laga Hoon',
    artist: 'Atif Aslam',
    artistId: 'atif-aslam',
    albumTitle: 'Ramaiya Vastavaiya',
    releaseYear: '2013',
    language: 'Hindi',
    genre: 'Hindi Romantic Duet',
    youtubeId: 'qpIdoaaPa6U',
    youtubeSearchQuery: 'Atif Aslam Shreya Ghoshal Jeene Laga Hoon official audio',
    durationSeconds: 237,
    bpm: 98,
    culturalNote:
      'Beloved duet uniting Atif Aslam and Shreya Ghoshal over delicate acoustic guitar melodies.',
  }),
  makeMultiLanguageTrack({
    id: 'ml-hindi-tum-hi-ho',
    title: 'Tum Hi Ho',
    artist: 'Arijit Singh',
    artistId: 'arijit-singh',
    albumTitle: 'Aashiqui 2',
    releaseYear: '2013',
    language: 'Hindi',
    genre: 'Hindi Romantic Ballad',
    youtubeId: 'Umqb9KENgmk',
    youtubeSearchQuery: 'Arijit Singh Tum Hi Ho official audio',
    durationSeconds: 262,
    bpm: 94,
    culturalNote:
      'Iconic piano-led romantic ballad composed by Mithoon that defined a generation of Hindi film music.',
  }),
  makeMultiLanguageTrack({
    id: 'ml-hindi-kesariya',
    title: 'Kesariya',
    artist: 'Arijit Singh',
    artistId: 'arijit-singh',
    albumTitle: 'Brahmāstra',
    releaseYear: '2022',
    language: 'Hindi',
    genre: 'Hindi Contemporary Pop',
    youtubeId: 'BddP6PYo2gs',
    youtubeSearchQuery: 'Arijit Singh Kesariya Brahmastra official',
    durationSeconds: 268,
    bpm: 94,
    culturalNote:
      'Sun-drenched love anthem composed by Pritam with poetic lyrics by Amitabh Bhattacharya.',
  }),
  makeMultiLanguageTrack({
    id: 'ml-hindi-deewani-mastani',
    title: 'Deewani Mastani',
    artist: 'Shreya Ghoshal',
    artistId: 'shreya-ghoshal',
    albumTitle: 'Bajirao Mastani',
    releaseYear: '2015',
    language: 'Hindi',
    genre: 'Semi-Classical Hindi',
    youtubeId: 'h6lHUn20J5g',
    youtubeSearchQuery: 'Shreya Ghoshal Deewani Mastani official',
    durationSeconds: 340,
    bpm: 102,
    culturalNote:
      'Grand orchestral semi-classical showcase highlighting Shreya Ghoshal’s radiant vocal control.',
  }),
  makeMultiLanguageTrack({
    id: 'ml-hindi-husn',
    title: 'Husn',
    artist: 'Anuv Jain',
    artistId: 'anuv-jain',
    albumTitle: 'Husn (Single)',
    releaseYear: '2023',
    language: 'Hindi',
    genre: 'Hindi Acoustic Indie',
    youtubeId: 'gJLVT_TfvDM',
    youtubeSearchQuery: 'Anuv Jain Husn official music video',
    durationSeconds: 217,
    bpm: 96,
    culturalNote:
      'Tender acoustic indie gem built on minimal guitar strumming and heartfelt longing.',
  }),
  makeMultiLanguageTrack({
    id: 'ml-hindi-jo-tum-mere-ho',
    title: 'Jo Tum Mere Ho',
    artist: 'Anuv Jain',
    artistId: 'anuv-jain',
    albumTitle: 'Jo Tum Mere Ho (Single)',
    releaseYear: '2024',
    language: 'Hindi',
    genre: 'Hindi Indie Ballad',
    youtubeId: 'ilNt2bikxDI',
    youtubeSearchQuery: 'Anuv Jain Jo Tum Mere Ho official audio',
    durationSeconds: 251,
    bpm: 92,
    culturalNote:
      'Intimate modern Hindi indie love song celebrated for its warm acoustic arrangement.',
  }),
  makeMultiLanguageTrack({
    id: 'ml-hindi-ishq',
    title: 'Ishq',
    artist: 'Faheem Abdullah',
    artistId: 'faheem-abdullah',
    albumTitle: 'Lost;Found',
    releaseYear: '2024',
    language: 'Hindi',
    genre: 'Sufi-Indie Ballad',
    youtubeId: 'hHuG7FIKgtc',
    youtubeSearchQuery: 'Faheem Abdullah Ishq official lyrical video',
    durationSeconds: 224,
    bpm: 98,
    culturalNote:
      'Soulful Kashmiri-Hindi indie anthem blending poetic Urdu metaphors with haunting acoustic melody.',
  }),

  // Punjabi Vibes
  makeMultiLanguageTrack({
    id: 'ml-punjabi-wishes',
    title: 'Wishes',
    artist: 'Talwiinder',
    artistId: 'talwiinder',
    albumTitle: 'Wishes (Single)',
    releaseYear: '2023',
    language: 'Punjabi',
    genre: 'Punjabi Alt-R&B',
    youtubeId: 'Gz38Yj09k3A',
    youtubeSearchQuery: 'Talwiinder Wishes Hasan Raheem official',
    durationSeconds: 218,
    bpm: 108,
    culturalNote:
      'Late-night atmospheric Punjabi R&B favorite driven by velvety vocals and hazy synths.',
  }),
  makeMultiLanguageTrack({
    id: 'ml-punjabi-lover',
    title: 'Lover',
    artist: 'Diljit Dosanjh',
    artistId: 'diljit-dosanjh',
    albumTitle: 'MoonChild Era',
    releaseYear: '2021',
    language: 'Punjabi',
    genre: 'Punjabi Synth-Pop',
    youtubeId: 'mH_LFkWxpI0',
    youtubeSearchQuery: 'Diljit Dosanjh Lover official music video',
    durationSeconds: 190,
    bpm: 112,
    culturalNote:
      'Breezy, joyful Punjabi pop track from the landmark MoonChild Era album.',
  }),
  makeMultiLanguageTrack({
    id: 'ml-punjabi-hass-hass',
    title: 'Hass Hass',
    artist: 'Diljit Dosanjh',
    artistId: 'diljit-dosanjh',
    albumTitle: 'Hass Hass (Single)',
    releaseYear: '2023',
    language: 'Punjabi',
    genre: 'Global Punjabi Pop',
    youtubeId: 'jADTdg-o8i0',
    youtubeSearchQuery: 'Diljit Dosanjh Sia Hass Hass official',
    durationSeconds: 154,
    bpm: 118,
    culturalNote:
      'Infectious cross-cultural Punjabi pop collaboration uniting buoyant bhangra rhythm with global hooks.',
  }),
  makeMultiLanguageTrack({
    id: 'ml-punjabi-softly',
    title: 'Softly',
    artist: 'Karan Aujla',
    artistId: 'karan-aujla',
    albumTitle: 'Making Memories',
    releaseYear: '2023',
    language: 'Punjabi',
    genre: 'Punjabi Pop Groove',
    youtubeId: 'cWMxCE2HTag',
    youtubeSearchQuery: 'Karan Aujla Softly Ikky official music video',
    durationSeconds: 155,
    bpm: 116,
    culturalNote:
      'Silky, groove-forward Punjabi hit produced with Ikky that became a worldwide staple.',
  }),
  makeMultiLanguageTrack({
    id: 'ml-punjabi-excuses',
    title: 'Excuses',
    artist: 'AP Dhillon',
    artistId: 'ap-dhillon',
    albumTitle: 'Excuses (Single)',
    releaseYear: '2020',
    language: 'Punjabi',
    genre: 'Punjabi Synth-Wave',
    youtubeId: 'vX2cDW8LUWk',
    youtubeSearchQuery: 'AP Dhillon Gurinder Gill Excuses official',
    durationSeconds: 176,
    bpm: 100,
    culturalNote:
      'Defining Punjabi-Canadian midnight drive anthem anchored by moody synth basslines.',
  }),

  // English Essentials
  makeMultiLanguageTrack({
    id: 'ml-english-blinding-lights',
    title: 'Blinding Lights',
    artist: 'The Weeknd',
    artistId: 'the-weeknd',
    albumTitle: 'After Hours',
    releaseYear: '2019',
    language: 'English',
    genre: 'Synth-Pop Anthem',
    youtubeId: '4NRXx6U8ABQ',
    youtubeSearchQuery: 'The Weeknd Blinding Lights official audio',
    durationSeconds: 200,
    bpm: 171,
    culturalNote:
      'Neon-lit 80s synthwave powerhouse and one of the most streamed songs in modern history.',
  }),
  makeMultiLanguageTrack({
    id: 'ml-english-yellow',
    title: 'Yellow',
    artist: 'Coldplay',
    artistId: 'coldplay',
    albumTitle: 'Parachutes',
    releaseYear: '2000',
    language: 'English',
    genre: 'Alternative Rock Ballad',
    youtubeId: 'yKNxeF4KMsY',
    youtubeSearchQuery: 'Coldplay Yellow official video',
    durationSeconds: 269,
    bpm: 87,
    culturalNote:
      'Luminous guitar-driven classic full of warmth, devotion, and starlight imagery.',
  }),
  makeMultiLanguageTrack({
    id: 'ml-english-apocalypse',
    title: 'Apocalypse',
    artist: 'Cigarettes After Sex',
    artistId: 'cigarettes-after-sex',
    albumTitle: 'Cigarettes After Sex',
    releaseYear: '2017',
    language: 'English',
    genre: 'Dream-Pop / Ambient',
    youtubeId: 'sElE_BfQ67s',
    youtubeSearchQuery: 'Cigarettes After Sex Apocalypse official',
    durationSeconds: 290,
    bpm: 94,
    culturalNote:
      'Hypnotic reverb-washed dream-pop classic tailor-made for late-night drives.',
  }),
  makeMultiLanguageTrack({
    id: 'ml-english-perfect',
    title: 'Perfect',
    artist: 'Ed Sheeran',
    artistId: 'ed-sheeran',
    albumTitle: '÷ (Divide)',
    releaseYear: '2017',
    language: 'English',
    genre: 'Acoustic Pop Ballad',
    youtubeId: '2Vv-BfVoq4g',
    youtubeSearchQuery: 'Ed Sheeran Perfect official music video',
    durationSeconds: 263,
    bpm: 95,
    culturalNote: 'Warm 6/8 waltz-tempo acoustic love ballad by Ed Sheeran.',
  }),
  makeMultiLanguageTrack({
    id: 'ml-english-viva-la-vida',
    title: 'Viva La Vida',
    artist: 'Coldplay',
    artistId: 'coldplay',
    albumTitle: 'Viva La Vida or Death and All His Friends',
    releaseYear: '2008',
    language: 'English',
    genre: 'Baroque Pop',
    youtubeId: 'dvgZkm1xWPE',
    youtubeSearchQuery: 'Coldplay Viva La Vida official video',
    durationSeconds: 242,
    bpm: 138,
    culturalNote:
      'Sweeping orchestral string anthem celebrating history, memory, and renewal.',
  }),
];

export interface MultiLanguagePlaylist extends CuratedPlaylist {
  languageLabel: 'Multi-Language' | 'Hindi' | 'Punjabi' | 'English';
  subtitle: string;
}

export const OTHER_LANGUAGE_PLAYLISTS: MultiLanguagePlaylist[] = [
  {
    id: 'pl-other-hindi-arijit-essentials',
    title: 'Arijit Singh & Modern Hindi Essentials',
    devanagariTitle: '',
    subtitle: 'Sajni, O Maahi, Chaleya, Apna Bana Le, Gehra Hua & more',
    description: 'Clean single tracks from Arijit Singh, Pritam, Shreya Ghoshal, Vishal Mishra, and Jubin Nautiyal.',
    category: 'Trending',
    region: 'All',
    languageLabel: 'Hindi',
    coverVideoId: 'k3g_WjLCsXM',
    accentColor: 'from-amber-700 to-orange-500',
    trackIds: [
      'ml-hindi-tu-mil-jaaye',
      'ml-hindi-gehra-hua',
      'ml-hindi-sajni',
      'ml-hindi-o-maahi',
      'ml-hindi-chaleya',
      'ml-hindi-apna-bana-le',
      'ml-hindi-mangal-rang',
      'ml-hindi-pehle-bhi-main',
      'ml-hindi-raataan-lambiyan',
    ],
  },
  {
    id: 'pl-other-all-essentials',
    title: 'All-Language Essentials Mix',
    devanagariTitle: '',
    subtitle: 'Hindi, Punjabi & English favorites in one continuous queue',
    description: 'Hindi, Punjabi & English favorites curated in one seamless listening queue.',
    category: 'Trending',
    region: 'All',
    languageLabel: 'Multi-Language',
    coverVideoId: 'Etkd-07gnxM',
    accentColor: 'from-cyan-700 to-sky-500',
    trackIds: [
      'ml-hindi-sajni',
      'ml-punjabi-softly',
      'ml-english-blinding-lights',
      'ml-hindi-pehle-bhi-main',
      'ml-punjabi-wishes',
      'ml-english-yellow',
      'ml-hindi-tera-hone-laga-hoon',
    ],
  },
  {
    id: 'pl-other-hindi-indie',
    title: 'Hindi Romance & Acoustic Indie',
    devanagariTitle: '',
    subtitle: 'Pritam, Atif Aslam, Vishal Mishra, Anuv Jain & Shreya Ghoshal',
    description: 'Soulful Hindi playback ballads and intimate indie acoustic storytelling.',
    category: 'Romantic',
    region: 'All',
    languageLabel: 'Hindi',
    coverVideoId: '284Ov7ysmfA',
    accentColor: 'from-rose-700 to-amber-500',
    trackIds: [
      'ml-hindi-channa-mereya',
      'ml-hindi-hawayein',
      'ml-hindi-tera-hone-laga-hoon',
      'ml-hindi-jeene-laga-hoon',
      'ml-hindi-kaise-hua',
      'ml-hindi-tum-hi-aana',
      'ml-hindi-husn',
      'ml-hindi-ishq',
    ],
  },
  {
    id: 'pl-other-punjabi-vibes',
    title: 'Punjabi Vibes & Night Drives',
    devanagariTitle: '',
    subtitle: 'Velvety synth grooves, alt-R&B & modern bhangra pop',
    description: 'Velvety Punjabi synth grooves, alt-R&B, and modern bhangra pop for night drives.',
    category: 'Roadtrip',
    region: 'All',
    languageLabel: 'Punjabi',
    coverVideoId: 'cWMxCE2HTag',
    accentColor: 'from-orange-600 to-amber-500',
    trackIds: [
      'ml-punjabi-softly',
      'ml-punjabi-wishes',
      'ml-punjabi-lover',
      'ml-punjabi-hass-hass',
      'ml-punjabi-excuses',
    ],
  },
  {
    id: 'pl-other-english-essentials',
    title: 'English Essentials & Dream-Pop',
    devanagariTitle: '',
    subtitle: 'Synthwave anthems, stadium rock & acoustic classics',
    description: 'Global synthwave anthems, stadium rock, and late-night dream-pop essentials.',
    category: 'Trending',
    region: 'All',
    languageLabel: 'English',
    coverVideoId: '4NRXx6U8ABQ',
    accentColor: 'from-sky-700 to-cyan-500',
    trackIds: [
      'ml-english-blinding-lights',
      'ml-english-yellow',
      'ml-english-apocalypse',
      'ml-english-perfect',
      'ml-english-viva-la-vida',
    ],
  },
  {
    id: 'pl-other-midnight-acoustic',
    title: 'Late-Night Acoustic & Slowcore',
    devanagariTitle: '',
    subtitle: 'Quiet guitar ballads and hazy midnight textures',
    description: 'Quiet guitar ballads and hazy midnight textures across Hindi, Punjabi, and English.',
    category: 'Romantic',
    region: 'All',
    languageLabel: 'Multi-Language',
    coverVideoId: 'sElE_BfQ67s',
    accentColor: 'from-slate-800 to-teal-700',
    trackIds: [
      'ml-hindi-jo-tum-mere-ho',
      'ml-english-apocalypse',
      'ml-punjabi-wishes',
      'ml-hindi-husn',
      'ml-english-perfect',
    ],
  },
];

export const MULTI_LANGUAGE_PODCASTS: (PodcastEpisode & {
  language: 'Hindi' | 'English';
  languageGroup: 'other';
  languageLabel: 'Hindi' | 'English';
})[] = [
  {
    id: 'pod-ml-hindi-neelesh-misra',
    title: 'Yaadon Ka Idiot Box — Slow Storytelling & Mountain Letters',
    devanagariTitle: 'Yaadon Ka Idiot Box — Slow Storytelling & Mountain Letters',
    host: 'Neelesh Misra',
    channelName: 'Slow Interview & Stories',
    guest: 'Neelesh Misra',
    category: 'Cultural Storytelling',
    region: 'All',
    language: 'Hindi',
    languageGroup: 'other',
    languageLabel: 'Hindi',
    durationText: '36:20',
    durationSeconds: 2180,
    publishedDate: '2025',
    youtubeId: 'JnLqkI-88Qo',
    searchQuery: 'Neelesh Misra Hindi storytelling podcast Slow Interview',
    summary:
      'Heartfelt Hindi audio storytelling exploring small-town nostalgia, Indian cinema lyrics, and unhurried conversations.',
    fullDescription:
      'An intimate Hindi storytelling session celebrating nostalgia, handwritten letters, and timeless Indian music.\n\nChapters:\n00:00 Opening Note & Acoustic Prelude\n07:40 Stories from Small-Town India\n18:15 Behind Iconic Hindi Song Lyrics\n29:00 Listener Reflections & Closing Poem',
    chapters: [],
  },
  {
    id: 'pod-ml-hindi-indie-music',
    title:
      'Inside India’s New Indie Wave: Anuv Jain, Faheem Abdullah & Acoustic Writing',
    devanagariTitle:
      'Inside India’s New Indie Wave: Anuv Jain, Faheem Abdullah & Acoustic Writing',
    host: 'Hindi Music Collective',
    channelName: 'Indie Notes India',
    guest: 'Indian Indie Songwriters',
    category: 'Artist Interview',
    region: 'All',
    language: 'Hindi',
    languageGroup: 'other',
    languageLabel: 'Hindi',
    durationText: '44:10',
    durationSeconds: 2650,
    publishedDate: '2026',
    youtubeId: 'gJLVT_TfvDM',
    searchQuery: 'Anuv Jain Hindi indie music podcast interview',
    summary:
      'A deep dive into how bedroom acoustic recordings, Urdu-Hindi poetry, and independent artists reshaped Indian streaming.',
    fullDescription:
      'Exploring how stripped-back songwriting and independent Hindi-Punjabi voices captured millions of listeners.\n\nChapters:\n00:00 Rise of Bedroom Acoustic Pop\n11:20 Crafting Simple, Memorable Melodies\n24:45 Blending Folk & Indie Aesthetics\n36:30 Advice for Emerging Songwriters',
    chapters: [],
  },
  {
    id: 'pod-ml-english-song-exploder',
    title: 'Deconstructing Modern Pop & Atmospheric Soundscapes',
    devanagariTitle: 'Deconstructing Modern Pop & Atmospheric Soundscapes',
    host: 'Studio Craft Sessions',
    channelName: 'Global Music Lab',
    guest: 'Producers & Songwriters',
    category: 'Podcast',
    region: 'All',
    language: 'English',
    languageGroup: 'other',
    languageLabel: 'English',
    durationText: '38:45',
    durationSeconds: 2325,
    publishedDate: '2026',
    youtubeId: '4NRXx6U8ABQ',
    searchQuery: 'Song Exploder Coldplay The Weeknd music production podcast',
    summary:
      'English-language breakdown of synth-pop arrangement, dream-pop reverb design, and unforgettable chorus hooks.',
    fullDescription:
      'Step inside the studio to hear how iconic English pop, dream-pop, and acoustic tracks evolve from voice memos to stadium anthems.\n\nChapters:\n00:00 From Voice Memo to Hook\n09:50 Analog Synths & Dream-Pop Reverb\n21:15 Layering Emotional Vocals\n32:00 Final Mix & Mastering Secrets',
    chapters: [],
  },
];
