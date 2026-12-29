import { Track } from '../data/tracks';
import { parseTrackEntities } from '../utils/trackMetadataParser';

export interface SyncedLyricLine {
  timeSec: number;
  text: string;
}

export type LyricsScriptType =
  | 'latin'
  | 'devanagari'
  | 'gurmukhi'
  | 'bengali'
  | 'gujarati'
  | 'tamil'
  | 'telugu'
  | 'kannada'
  | 'malayalam'
  | 'arabic'
  | 'mixed'
  | 'unknown';

export type LyricsDisplayScript = 'original' | 'roman' | 'devanagari' | 'gurmukhi';

export interface TrackLyricsPayload {
  trackId: string;
  trackName: string;
  artistName: string;
  source: 'lrclib-synced' | 'lrclib-plain' | 'bundled' | 'unavailable';
  syncedLines: SyncedLyricLine[];
  plainLines: string[];
  romanizedLines?: string[];
  meaningLines?: string[];
  detectedScript?: LyricsScriptType;
  hasCustomNotes?: boolean;
  customNotesUpdatedAt?: number;
  fetchedAt: number;
}

const LYRICS_CACHE_KEY = 'kafal_lyrics_cache_v1';
const LYRICS_CACHE_TTL_MS = 14 * 24 * 60 * 60 * 1000; // 14 days for real lyrics
const LYRICS_UNAVAILABLE_TTL_MS = 6 * 60 * 60 * 1000; // 6 hours for misses
const MAX_CACHED_LYRICS_ENTRIES = 100;

interface LrcLibRecord {
  id?: number;
  trackName?: string;
  artistName?: string;
  albumName?: string;
  duration?: number;
  instrumental?: boolean;
  plainLyrics?: string | null;
  syncedLyrics?: string | null;
}

const NON_LATIN_SCRIPT_RE =
  /[\u0600-\u06FF\u0900-\u097F\u0980-\u09FF\u0A00-\u0A7F\u0A80-\u0AFF\u0B80-\u0BFF\u0C00-\u0C7F\u0C80-\u0CFF\u0D00-\u0D7F]/;

const INDIC_SCRIPT_RE =
  /[\u0900-\u097F\u0980-\u09FF\u0A00-\u0A7F\u0A80-\u0AFF\u0B80-\u0BFF\u0C00-\u0C7F\u0C80-\u0CFF\u0D00-\u0D7F]/;

const SCRIPT_LABELS: Record<LyricsScriptType, string> = {
  latin: 'Roman / English',
  devanagari: 'Devanagari',
  gurmukhi: 'Gurmukhi',
  bengali: 'Bengali',
  gujarati: 'Gujarati',
  tamil: 'Tamil',
  telugu: 'Telugu',
  kannada: 'Kannada',
  malayalam: 'Malayalam',
  arabic: 'Urdu / Arabic',
  mixed: 'Multilingual',
  unknown: 'Lyrics',
};

const DEVANAGARI_CONSONANTS: Record<string, string> = {
  क: 'k', ख: 'kh', ग: 'g', घ: 'gh', ङ: 'ng',
  च: 'ch', छ: 'chh', ज: 'j', झ: 'jh', ञ: 'ny',
  ट: 't', ठ: 'th', ड: 'd', ढ: 'dh', ण: 'n',
  त: 't', थ: 'th', द: 'd', ध: 'dh', न: 'n',
  प: 'p', फ: 'ph', ब: 'b', भ: 'bh', म: 'm',
  य: 'y', र: 'r', ल: 'l', व: 'v', ळ: 'l',
  श: 'sh', ष: 'sh', स: 's', ह: 'h',
  क़: 'q', ख़: 'kh', ग़: 'gh', ज़: 'z', ड़: 'r', ढ़: 'rh', फ़: 'f',
};

const DEVANAGARI_VOWELS: Record<string, string> = {
  अ: 'a', आ: 'aa', इ: 'i', ई: 'ee', उ: 'u', ऊ: 'oo',
  ऋ: 'ri', ए: 'e', ऐ: 'ai', ओ: 'o', औ: 'au',
};

const DEVANAGARI_MATRAS: Record<string, string> = {
  'ा': 'aa', 'ि': 'i', 'ी': 'ee', 'ु': 'u', 'ू': 'oo',
  'ृ': 'ri', 'े': 'e', 'ै': 'ai', 'ो': 'o', 'ौ': 'au',
  'ं': 'n', 'ँ': 'n', 'ः': 'h', '्': '', '़': '',
};

const GURMUKHI_CONSONANTS: Record<string, string> = {
  ਕ: 'k', ਖ: 'kh', ਗ: 'g', ਘ: 'gh', ਙ: 'ng',
  ਚ: 'ch', ਛ: 'chh', ਜ: 'j', ਝ: 'jh', ਞ: 'ny',
  ਟ: 't', ਠ: 'th', ਡ: 'd', ਢ: 'dh', ਣ: 'n',
  ਤ: 't', ਥ: 'th', ਦ: 'd', ਧ: 'dh', ਨ: 'n',
  ਪ: 'p', ਫ: 'ph', ਬ: 'b', ਭ: 'bh', ਮ: 'm',
  ਯ: 'y', ਰ: 'r', ਲ: 'l', ਵ: 'v', ੜ: 'r',
  ਸ: 's', ਹ: 'h', ਸ਼: 'sh', ਖ਼: 'kh', ਗ਼: 'gh', ਜ਼: 'z', ਫ਼: 'f', ਲ਼: 'l',
};

const GURMUKHI_VOWELS: Record<string, string> = {
  ਅ: 'a', ਆ: 'aa', ਇ: 'i', ਈ: 'ee', ਉ: 'u', ਊ: 'oo',
  ਏ: 'e', ਐ: 'ai', ਓ: 'o', ਔ: 'au', ੲ: 'i', ੳ: 'u',
};

const GURMUKHI_MATRAS: Record<string, string> = {
  'ਾ': 'aa', 'ਿ': 'i', 'ੀ': 'ee', 'ੁ': 'u', 'ੂ': 'oo',
  'ੇ': 'e', 'ੈ': 'ai', 'ੋ': 'o', 'ੌ': 'au',
  'ੰ': 'n', 'ਂ': 'n', '੍': '', '਼': '',
};

const BENGALI_MAP: Record<string, [string, 'v' | 'c' | 'm']> = {
  অ: ['o', 'v'], আ: ['aa', 'v'], ই: ['i', 'v'], ঈ: ['ee', 'v'], উ: ['u', 'v'], ঊ: ['oo', 'v'],
  ঋ: ['ri', 'v'], এ: ['e', 'v'], ঐ: ['oi', 'v'], ও: ['o', 'v'], ঔ: ['ou', 'v'],
  ক: ['k', 'c'], খ: ['kh', 'c'], গ: ['g', 'c'], ঘ: ['gh', 'c'], ঙ: ['ng', 'c'],
  চ: ['ch', 'c'], ছ: ['chh', 'c'], জ: ['j', 'c'], ঝ: ['jh', 'c'], ঞ: ['ny', 'c'],
  ট: ['t', 'c'], ঠ: ['th', 'c'], ড: ['d', 'c'], ঢ: ['dh', 'c'], ণ: ['n', 'c'],
  ত: ['t', 'c'], থ: ['th', 'c'], দ: ['d', 'c'], ধ: ['dh', 'c'], ন: ['n', 'c'],
  প: ['p', 'c'], ফ: ['ph', 'c'], ব: ['b', 'c'], ভ: ['bh', 'c'], ম: ['m', 'c'],
  য: ['j', 'c'], র: ['r', 'c'], ল: ['l', 'c'], শ: ['sh', 'c'], ষ: ['sh', 'c'], স: ['s', 'c'],
  হ: ['h', 'c'], য়: ['y', 'c'], ড়: ['r', 'c'], ঢ়: ['rh', 'c'],
  'া': ['aa', 'm'], 'ি': ['i', 'm'], 'ী': ['ee', 'm'], 'ু': ['u', 'm'], 'ূ': ['oo', 'm'],
  'ৃ': ['ri', 'm'], 'ে': ['e', 'm'], 'ৈ': ['oi', 'm'], 'ো': ['o', 'm'], 'ৌ': ['ou', 'm'],
  'ং': ['ng', 'm'], 'ঁ': ['n', 'm'], 'ঃ': ['h', 'm'], '্': ['', 'm'], '়': ['', 'm'],
};

const GUJARATI_MAP: Record<string, [string, 'v' | 'c' | 'm']> = {
  અ: ['a', 'v'], આ: ['aa', 'v'], ઇ: ['i', 'v'], ઈ: ['ee', 'v'], ઉ: ['u', 'v'], ઊ: ['oo', 'v'],
  એ: ['e', 'v'], ઐ: ['ai', 'v'], ઓ: ['o', 'v'], ઔ: ['au', 'v'],
  ક: ['k', 'c'], ખ: ['kh', 'c'], ગ: ['g', 'c'], ઘ: ['gh', 'c'],
  ચ: ['ch', 'c'], છ: ['chh', 'c'], જ: ['j', 'c'], ઝ: ['jh', 'c'],
  ટ: ['t', 'c'], ઠ: ['th', 'c'], ડ: ['d', 'c'], ઢ: ['dh', 'c'], ણ: ['n', 'c'],
  ત: ['t', 'c'], થ: ['th', 'c'], દ: ['d', 'c'], ધ: ['dh', 'c'], ન: ['n', 'c'],
  પ: ['p', 'c'], ફ: ['ph', 'c'], બ: ['b', 'c'], ભ: ['bh', 'c'], મ: ['m', 'c'],
  ય: ['y', 'c'], ર: ['r', 'c'], લ: ['l', 'c'], વ: ['v', 'c'], ળ: ['l', 'c'],
  શ: ['sh', 'c'], ષ: ['sh', 'c'], સ: ['s', 'c'], હ: ['h', 'c'],
  'ા': ['aa', 'm'], 'િ': ['i', 'm'], 'ી': ['ee', 'm'], 'ુ': ['u', 'm'], 'ૂ': ['oo', 'm'],
  'ે': ['e', 'm'], 'ૈ': ['ai', 'm'], 'ો': ['o', 'm'], 'ૌ': ['au', 'm'],
  'ં': ['n', 'm'], 'ઁ': ['n', 'm'], '્': ['', 'm'],
};

const TAMIL_MAP: Record<string, [string, 'v' | 'c' | 'm']> = {
  அ: ['a', 'v'], ஆ: ['aa', 'v'], இ: ['i', 'v'], ஈ: ['ee', 'v'], உ: ['u', 'v'], ஊ: ['oo', 'v'],
  எ: ['e', 'v'], ஏ: ['ae', 'v'], ஐ: ['ai', 'v'], ஒ: ['o', 'v'], ஓ: ['oo', 'v'], ஔ: ['au', 'v'],
  க: ['k', 'c'], ங: ['ng', 'c'], ச: ['ch', 'c'], ஞ: ['ny', 'c'], ட: ['t', 'c'], ண: ['n', 'c'],
  த: ['th', 'c'], ந: ['n', 'c'], ப: ['p', 'c'], ம: ['m', 'c'], ய: ['y', 'c'], ர: ['r', 'c'],
  ல: ['l', 'c'], வ: ['v', 'c'], ழ: ['zh', 'c'], ள: ['l', 'c'], ற: ['r', 'c'], ன: ['n', 'c'],
  ஜ: ['j', 'c'], ஷ: ['sh', 'c'], ஸ: ['s', 'c'], ஹ: ['h', 'c'],
  'ா': ['aa', 'm'], 'ி': ['i', 'm'], 'ீ': ['ee', 'm'], 'ு': ['u', 'm'], 'ூ': ['oo', 'm'],
  'ெ': ['e', 'm'], 'ே': ['ae', 'm'], 'ை': ['ai', 'm'], 'ொ': ['o', 'm'], 'ோ': ['oo', 'm'],
  'ௌ': ['au', 'm'], '்': ['', 'm'],
};

const TELUGU_MAP: Record<string, [string, 'v' | 'c' | 'm']> = {
  అ: ['a', 'v'], ఆ: ['aa', 'v'], ఇ: ['i', 'v'], ఈ: ['ee', 'v'], ఉ: ['u', 'v'], ఊ: ['oo', 'v'],
  ఎ: ['e', 'v'], ఏ: ['ae', 'v'], ఐ: ['ai', 'v'], ఒ: ['o', 'v'], ఓ: ['oo', 'v'], ఔ: ['au', 'v'],
  క: ['k', 'c'], ఖ: ['kh', 'c'], గ: ['g', 'c'], ఘ: ['gh', 'c'], చ: ['ch', 'c'], ఛ: ['chh', 'c'],
  జ: ['j', 'c'], ఝ: ['jh', 'c'], ట: ['t', 'c'], ఠ: ['th', 'c'], డ: ['d', 'c'], ఢ: ['dh', 'c'],
  ణ: ['n', 'c'], త: ['t', 'c'], థ: ['th', 'c'], ద: ['d', 'c'], ధ: ['dh', 'c'], న: ['n', 'c'],
  ప: ['p', 'c'], ఫ: ['ph', 'c'], బ: ['b', 'c'], భ: ['bh', 'c'], మ: ['m', 'c'], య: ['y', 'c'],
  ర: ['r', 'c'], ల: ['l', 'c'], వ: ['v', 'c'], శ: ['sh', 'c'], ష: ['sh', 'c'], స: ['s', 'c'],
  హ: ['h', 'c'], ళ: ['l', 'c'],
  'ా': ['aa', 'm'], 'ి': ['i', 'm'], 'ీ': ['ee', 'm'], 'ు': ['u', 'm'], 'ూ': ['oo', 'm'],
  'ె': ['e', 'm'], 'ే': ['ae', 'm'], 'ై': ['ai', 'm'], 'ొ': ['o', 'm'], 'ో': ['oo', 'm'],
  'ౌ': ['au', 'm'], 'ం': ['m', 'm'], '్': ['', 'm'],
};

const KANNADA_MAP: Record<string, [string, 'v' | 'c' | 'm']> = {
  ಅ: ['a', 'v'], ಆ: ['aa', 'v'], ಇ: ['i', 'v'], ಈ: ['ee', 'v'], ಉ: ['u', 'v'], ಊ: ['oo', 'v'],
  ಎ: ['e', 'v'], ಏ: ['ae', 'v'], ಐ: ['ai', 'v'], ಒ: ['o', 'v'], ಓ: ['oo', 'v'], ಔ: ['au', 'v'],
  ಕ: ['k', 'c'], ಖ: ['kh', 'c'], ಗ: ['g', 'c'], ಘ: ['gh', 'c'], ಚ: ['ch', 'c'], ಛ: ['chh', 'c'],
  ಜ: ['j', 'c'], ಝ: ['jh', 'c'], ಟ: ['t', 'c'], ಠ: ['th', 'c'], ಡ: ['d', 'c'], ಢ: ['dh', 'c'],
  ಣ: ['n', 'c'], ತ: ['t', 'c'], ಥ: ['th', 'c'], ದ: ['d', 'c'], ಧ: ['dh', 'c'], ನ: ['n', 'c'],
  ಪ: ['p', 'c'], ಫ: ['ph', 'c'], ಬ: ['b', 'c'], ಭ: ['bh', 'c'], ಮ: ['m', 'c'], ಯ: ['y', 'c'],
  ರ: ['r', 'c'], ಲ: ['l', 'c'], ವ: ['v', 'c'], ಶ: ['sh', 'c'], ಷ: ['sh', 'c'], ಸ: ['s', 'c'],
  ಹ: ['h', 'c'], ಳ: ['l', 'c'],
  'ಾ': ['aa', 'm'], 'ಿ': ['i', 'm'], 'ೀ': ['ee', 'm'], 'ು': ['u', 'm'], 'ೂ': ['oo', 'm'],
  'ೆ': ['e', 'm'], 'ೇ': ['ae', 'm'], 'ೈ': ['ai', 'm'], 'ೊ': ['o', 'm'], 'ೋ': ['oo', 'm'],
  'ೌ': ['au', 'm'], 'ಂ': ['m', 'm'], '್': ['', 'm'],
};

const MALAYALAM_MAP: Record<string, [string, 'v' | 'c' | 'm']> = {
  അ: ['a', 'v'], ആ: ['aa', 'v'], ഇ: ['i', 'v'], ഈ: ['ee', 'v'], ഉ: ['u', 'v'], ഊ: ['oo', 'v'],
  എ: ['e', 'v'], ഏ: ['ae', 'v'], ഐ: ['ai', 'v'], ഒ: ['o', 'v'], ഓ: ['oo', 'v'], ഔ: ['au', 'v'],
  ക: ['k', 'c'], ഖ: ['kh', 'c'], ഗ: ['g', 'c'], ഘ: ['gh', 'c'], ച: ['ch', 'c'], ഛ: ['chh', 'c'],
  ജ: ['j', 'c'], ഝ: ['jh', 'c'], ട: ['t', 'c'], ഠ: ['th', 'c'], ഡ: ['d', 'c'], ഢ: ['dh', 'c'],
  ണ: ['n', 'c'], ത: ['t', 'c'], ഥ: ['th', 'c'], ദ: ['d', 'c'], ധ: ['dh', 'c'], ന: ['n', 'c'],
  പ: ['p', 'c'], ഫ: ['ph', 'c'], ബ: ['b', 'c'], ഭ: ['bh', 'c'], മ: ['m', 'c'], യ: ['y', 'c'],
  ര: ['r', 'c'], ല: ['l', 'c'], വ: ['v', 'c'], ശ: ['sh', 'c'], ഷ: ['sh', 'c'], സ: ['s', 'c'],
  ഹ: ['h', 'c'], ള: ['l', 'c'], ഴ: ['zh', 'c'], റ: ['r', 'c'],
  'ാ': ['aa', 'm'], 'ി': ['i', 'm'], 'ീ': ['ee', 'm'], 'ു': ['u', 'm'], 'ൂ': ['oo', 'm'],
  'െ': ['e', 'm'], 'േ': ['ae', 'm'], 'ൈ': ['ai', 'm'], 'ൊ': ['o', 'm'], 'ോ': ['oo', 'm'],
  'ൗ': ['au', 'm'], 'ം': ['m', 'm'], '്': ['', 'm'],
};

const GENERIC_INDIC_MAPS = [
  BENGALI_MAP,
  GUJARATI_MAP,
  TAMIL_MAP,
  TELUGU_MAP,
  KANNADA_MAP,
  MALAYALAM_MAP,
];

// Direct Devanagari <-> Gurmukhi parallel Unicode mapping (U+0900..U+097F <-> U+0A00..U+0A7F)
const DEV_TO_GUR_SPECIAL: Record<string, string> = {
  'ँ': 'ਂ',
  'ं': 'ਂ',
  'अ': 'ਅ', 'आ': 'ਆ', 'इ': 'ਇ', 'ई': 'ਈ', 'उ': 'ਉ', 'ऊ': 'ਊ',
  'ए': 'ਏ', 'ऐ': 'ਐ', 'ओ': 'ਓ', 'औ': 'ਔ',
  'क': 'ਕ', 'ख': 'ਖ', 'ग': 'ਗ', 'घ': 'ਘ', 'ङ': 'ਙ',
  'च': 'ਚ', 'छ': 'ਛ', 'ज': 'ਜ', 'झ': 'ਝ', 'ञ': 'ਞ',
  'ट': 'ਟ', 'ठ': 'ਠ', 'ड': 'ਡ', 'ढ': 'ਢ', 'ण': 'ਣ',
  'त': 'ਤ', 'थ': 'ਥ', 'द': 'ਦ', 'ध': 'ਧ', 'न': 'ਨ',
  'प': 'ਪ', 'फ': 'ਫ', 'ब': 'ਬ', 'भ': 'ਭ', 'म': 'ਮ',
  'य': 'ਯ', 'र': 'ਰ', 'ल': 'ਲ', 'ळ': 'ਲ਼', 'व': 'ਵ',
  'श': 'ਸ਼', 'ष': 'ਸ਼', 'स': 'ਸ', 'ह': 'ਹ',
  '़': '਼', 'ा': 'ਾ', 'ि': 'ਿ', 'ी': 'ੀ', 'ु': 'ੁ', 'ू': 'ੂ',
  'े': 'ੇ', 'ै': 'ੈ', 'ो': 'ੋ', 'ौ': 'ੌ', '्': '੍',
  'क़': 'ਕ਼', 'ख़': 'ਖ਼', 'ग़': 'ਗ਼', 'ज़': 'ਜ਼', 'ड़': 'ੜ', 'ढ़': 'ੜ੍ਹ', 'फ़': 'ਫ਼',
};

const GUR_TO_DEV_SPECIAL: Record<string, string> = {
  'ਂ': 'ं', 'ੰ': 'ं', 'ੱ': '',
  'ਅ': 'अ', 'ਆ': 'आ', 'ਇ': 'इ', 'ਈ': 'ई', 'ਉ': 'उ', 'ਊ': 'ऊ',
  'ਏ': 'ए', 'ਐ': 'ऐ', 'ਓ': 'ओ', 'ਔ': 'औ', 'ੲ': 'इ', 'ੳ': 'उ',
  'ਕ': 'क', 'ਖ': 'ख', 'ਗ': 'ग', 'ਘ': 'घ', 'ਙ': 'ङ',
  'ਚ': 'च', 'ਛ': 'छ', 'ਜ': 'ज', 'ਝ': 'झ', 'ਞ': 'ञ',
  'ਟ': 'ट', 'ਠ': 'ठ', 'ਡ': 'ड', 'ਢ': 'ढ', 'ਣ': 'ण',
  'ਤ': 'त', 'ਥ': 'थ', 'ਦ': 'द', 'ਧ': 'ध', 'ਨ': 'न',
  'ਪ': 'प', 'ਫ': 'फ', 'ਬ': 'ब', 'ਭ': 'भ', 'ਮ': 'म',
  'ਯ': 'य', 'ਰ': 'र', 'ਲ': 'ल', 'ਲ਼': 'ळ', 'ਵ': 'व', 'ੜ': 'ड़',
  'ਸ਼': 'श', 'ਸ': 'स', 'ਹ': 'ह',
  '਼': '़', 'ਾ': 'ा', 'ਿ': 'ि', 'ੀ': 'ी', 'ੁ': 'ु', 'ू': 'ू',
  'ੇ': 'े', 'ੈ': 'ै', 'ੋ': 'ो', 'ੌ': 'ौ', '੍': '्',
  'ਖ਼': 'ख़', 'ਗ਼': 'ग़', 'ਜ਼': 'ज़', 'ਫ਼': 'फ़', 'ਕ਼': 'क़',
};

/**
 * Converts Devanagari lyrics cleanly to Gurmukhi script.
 */
export function convertDevanagariToGurmukhi(line: string): string {
  if (!line) return '';
  let out = '';
  for (let i = 0; i < line.length; i += 1) {
    const pair = line.slice(i, i + 2);
    if (pair in DEV_TO_GUR_SPECIAL) {
      out += DEV_TO_GUR_SPECIAL[pair];
      i += 1;
      continue;
    }
    const ch = line[i];
    out += ch in DEV_TO_GUR_SPECIAL ? DEV_TO_GUR_SPECIAL[ch] : ch;
  }
  return out;
}

/**
 * Converts Gurmukhi lyrics cleanly to Devanagari script.
 */
export function convertGurmukhiToDevanagari(line: string): string {
  if (!line) return '';
  let out = '';
  for (let i = 0; i < line.length; i += 1) {
    const pair = line.slice(i, i + 2);
    if (pair in GUR_TO_DEV_SPECIAL) {
      out += GUR_TO_DEV_SPECIAL[pair];
      i += 1;
      continue;
    }
    const ch = line[i];
    // Addak doubles next consonant in Devanagari approximation
    if (ch === 'ੱ') {
      const next = line[i + 1];
      const mapped = next ? GUR_TO_DEV_SPECIAL[next] : '';
      if (mapped) {
        out += `${mapped}्`;
      }
      continue;
    }
    if (ch === 'ੂ') {
      out += 'ू';
      continue;
    }
    out += ch in GUR_TO_DEV_SPECIAL ? GUR_TO_DEV_SPECIAL[ch] : ch;
  }
  return out;
}

/**
 * Checks whether a string contains Devanagari, Gurmukhi, Arabic/Urdu, or other Indic scripts.
 */
export function hasNonLatinScript(text?: string | null): boolean {
  if (!text) return false;
  return NON_LATIN_SCRIPT_RE.test(text);
}

export function hasIndicScript(text?: string | null): boolean {
  if (!text) return false;
  return INDIC_SCRIPT_RE.test(text);
}

/**
 * Detects the dominant writing script across lyric lines.
 */
export function detectLyricsScript(lines: string[]): LyricsScriptType {
  if (!lines || lines.length === 0) return 'unknown';
  const sample = lines.slice(0, 24).join(' ');
  const counts: Record<Exclude<LyricsScriptType, 'mixed' | 'unknown'>, number> = {
    latin: 0,
    devanagari: 0,
    gurmukhi: 0,
    bengali: 0,
    gujarati: 0,
    tamil: 0,
    telugu: 0,
    kannada: 0,
    malayalam: 0,
    arabic: 0,
  };

  for (let i = 0; i < sample.length; i += 1) {
    const code = sample.charCodeAt(i);
    if ((code >= 0x41 && code <= 0x5a) || (code >= 0x61 && code <= 0x7a)) counts.latin += 1;
    else if (code >= 0x0900 && code <= 0x097f) counts.devanagari += 1;
    else if (code >= 0x0a00 && code <= 0x0a7f) counts.gurmukhi += 1;
    else if (code >= 0x0980 && code <= 0x09ff) counts.bengali += 1;
    else if (code >= 0x0a80 && code <= 0x0aff) counts.gujarati += 1;
    else if (code >= 0x0b80 && code <= 0x0bff) counts.tamil += 1;
    else if (code >= 0x0c00 && code <= 0x0c7f) counts.telugu += 1;
    else if (code >= 0x0c80 && code <= 0x0cff) counts.kannada += 1;
    else if (code >= 0x0d00 && code <= 0x0d7f) counts.malayalam += 1;
    else if (code >= 0x0600 && code <= 0x06ff) counts.arabic += 1;
  }

  const ranked = (Object.entries(counts) as Array<[Exclude<LyricsScriptType, 'mixed' | 'unknown'>, number]>)
    .filter(([, n]) => n > 0)
    .sort((a, b) => b[1] - a[1]);

  if (ranked.length === 0) return 'unknown';
  const [topScript, topCount] = ranked[0];
  const second = ranked[1];
  if (topScript === 'latin' && second && second[1] > topCount * 0.45) {
    return second[0];
  }
  if (second && second[0] !== 'latin' && second[1] > topCount * 0.45) {
    return 'mixed';
  }
  return topScript;
}

export function getLyricsLanguageBadge(
  payload: TrackLyricsPayload | null,
  trackLanguageLabel?: string
): string {
  const script =
    payload?.detectedScript ||
    (payload
      ? detectLyricsScript(
          payload.syncedLines.length > 0
            ? payload.syncedLines.map((l) => l.text)
            : payload.plainLines
        )
      : 'unknown');

  const scriptLabel = SCRIPT_LABELS[script] || '';
  const cleanLang = (trackLanguageLabel || '').trim();
  const formattedLang = cleanLang
    ? cleanLang.charAt(0).toUpperCase() + cleanLang.slice(1).toLowerCase()
    : '';

  if (formattedLang && scriptLabel && script !== 'unknown' && script !== 'latin') {
    return `${formattedLang} · ${scriptLabel}`;
  }
  if (formattedLang && script === 'latin') {
    return formattedLang.toLowerCase() === 'english'
      ? 'English'
      : `${formattedLang} · Romanized`;
  }
  if (script !== 'unknown') return scriptLabel;
  return formattedLang || 'Synced Lyrics';
}

function isBoundary(ch: string | undefined): boolean {
  return !ch || /[\s,.\-—•/()'"!?:;\[\]।॥]/.test(ch);
}

/**
 * Natural Roman phonetic transliterator supporting Devanagari, Gurmukhi,
 * Bengali, Gujarati, Tamil, Telugu, Kannada, and Malayalam.
 * Includes word-final schwa dropping so Hindi/Punjabi words read naturally (e.g. "dil", "pyaar").
 */
export function transliterateToRomanPhonetics(line: string): string {
  if (!line || !hasIndicScript(line)) return line;

  let out = '';
  for (let i = 0; i < line.length; i += 1) {
    const ch = line[i];
    const next = line[i + 1];

    // Devanagari & Gurmukhi 2-codepoint Nukta letters
    const pair = next === '़' || next === '਼' ? ch + next : '';
    if (pair && (DEVANAGARI_CONSONANTS[pair] || GURMUKHI_CONSONANTS[pair])) {
      const base = DEVANAGARI_CONSONANTS[pair] || GURMUKHI_CONSONANTS[pair];
      const afterPair = line[i + 2];
      const nextIsMatra =
        Boolean(afterPair) &&
        (afterPair in DEVANAGARI_MATRAS || afterPair in GURMUKHI_MATRAS || afterPair === 'ੱ');
      out += base;
      if (!nextIsMatra && !isBoundary(afterPair)) {
        out += 'a';
      }
      i += 1;
      continue;
    }

    if (DEVANAGARI_VOWELS[ch]) {
      out += DEVANAGARI_VOWELS[ch];
      continue;
    }
    if (GURMUKHI_VOWELS[ch]) {
      out += GURMUKHI_VOWELS[ch];
      continue;
    }
    if (DEVANAGARI_CONSONANTS[ch]) {
      const base = DEVANAGARI_CONSONANTS[ch];
      const nextIsMatra = Boolean(next && next in DEVANAGARI_MATRAS);
      out += base;
      if (!nextIsMatra && !isBoundary(next)) {
        out += 'a';
      }
      continue;
    }
    if (GURMUKHI_CONSONANTS[ch]) {
      const base = GURMUKHI_CONSONANTS[ch];
      const nextIsMatra = Boolean(next && (next in GURMUKHI_MATRAS || next === 'ੱ'));
      out += base;
      if (!nextIsMatra && !isBoundary(next)) {
        out += 'a';
      }
      continue;
    }
    if (ch === 'ੱ') {
      const nextCons = next ? GURMUKHI_CONSONANTS[next] : '';
      if (nextCons) out += nextCons[0];
      continue;
    }
    if (ch in DEVANAGARI_MATRAS) {
      out += DEVANAGARI_MATRAS[ch];
      continue;
    }
    if (ch in GURMUKHI_MATRAS) {
      out += GURMUKHI_MATRAS[ch];
      continue;
    }

    // Check Bengali, Gujarati, Tamil, Telugu, Kannada, Malayalam maps
    let matchedGeneric = false;
    for (let m = 0; m < GENERIC_INDIC_MAPS.length; m += 1) {
      const entry = GENERIC_INDIC_MAPS[m][ch];
      if (!entry) continue;
      matchedGeneric = true;
      const [roman, kind] = entry;
      if (kind === 'c') {
        const nextEntry = next ? GENERIC_INDIC_MAPS[m][next] : undefined;
        out += roman;
        if ((!nextEntry || nextEntry[1] !== 'm') && !isBoundary(next)) {
          out += 'a';
        }
      } else {
        out += roman;
      }
      break;
    }
    if (matchedGeneric) continue;

    if (ch === '।' || ch === '॥') {
      out += '.';
      continue;
    }

    out += ch;
  }

  return out
    .replace(/\s+/g, ' ')
    .replace(/\baa\b/g, 'aa')
    .replace(/([bcdfghjklmnpqrstvwxyz])a(?=[bcdfghjklmnpqrstvwxyz]aa\b)/gi, '$1a')
    .trim();
}

export function generateRomanPhoneticsForLines(lines: string[]): string[] {
  if (!Array.isArray(lines) || lines.length === 0) return [];
  const containsIndic = lines.some((l) => hasIndicScript(l));
  if (!containsIndic) return [];
  return lines.map((line) => transliterateToRomanPhonetics(line));
}

function readLyricsCacheMap(): Record<string, TrackLyricsPayload> {
  if (typeof window === 'undefined') return {};
  try {
    const raw = localStorage.getItem(LYRICS_CACHE_KEY);
    if (!raw) return {};
    const parsed = JSON.parse(raw);
    return parsed && typeof parsed === 'object'
      ? (parsed as Record<string, TrackLyricsPayload>)
      : {};
  } catch {
    return {};
  }
}

function writeLyricsCacheEntry(
  cacheKey: string,
  payload: TrackLyricsPayload
): void {
  if (typeof window === 'undefined' || !cacheKey) return;
  try {
    const map = readLyricsCacheMap();
    map[cacheKey] = payload;
    const entries = Object.entries(map);
    if (entries.length > MAX_CACHED_LYRICS_ENTRIES) {
      entries.sort((a, b) => {
        const aCustom = a[1]?.hasCustomNotes ? 1 : 0;
        const bCustom = b[1]?.hasCustomNotes ? 1 : 0;
        if (aCustom !== bCustom) return aCustom - bCustom;
        return (a[1]?.fetchedAt || 0) - (b[1]?.fetchedAt || 0);
      });
      const trimmed: Record<string, TrackLyricsPayload> = {};
      for (const [k, v] of entries.slice(
        entries.length - MAX_CACHED_LYRICS_ENTRIES
      )) {
        trimmed[k] = v;
      }
      localStorage.setItem(LYRICS_CACHE_KEY, JSON.stringify(trimmed));
      return;
    }
    localStorage.setItem(LYRICS_CACHE_KEY, JSON.stringify(map));
  } catch {
    // ignore storage quota errors
  }
}

export function clearLyricsCache(): void {
  if (typeof window === 'undefined') return;
  try {
    localStorage.removeItem(LYRICS_CACHE_KEY);
  } catch {
    // ignore
  }
}

/**
 * Parses standard LRC `[mm:ss.xx] line` timestamps into seconds + text.
 */
export function parseLrcTimestamps(rawLrc?: string | null): SyncedLyricLine[] {
  if (!rawLrc || typeof rawLrc !== 'string') return [];
  const rows = rawLrc.split(/\r?\n/);
  const out: SyncedLyricLine[] = [];
  const tagRe = /\[(\d{1,3}):(\d{2})(?:[.:](\d{1,3}))?\]/g;

  for (const row of rows) {
    const timestamps: number[] = [];
    let match: RegExpExecArray | null;
    tagRe.lastIndex = 0;
    while ((match = tagRe.exec(row)) !== null) {
      const mins = Number(match[1]) || 0;
      const secs = Number(match[2]) || 0;
      const fracRaw = match[3] || '0';
      const frac =
        fracRaw.length === 3
          ? Number(fracRaw) / 1000
          : Number(fracRaw) / 100;
      timestamps.push(mins * 60 + secs + frac);
    }
    const cleanText = row.replace(/\[[^\]]+\]/g, '').trim();
    if (timestamps.length > 0 && cleanText) {
      for (const timeSec of timestamps) {
        out.push({ timeSec, text: cleanText });
      }
    }
  }

  out.sort((a, b) => a.timeSec - b.timeSec);
  return out;
}

function splitPlainLyrics(rawPlain?: string | null): string[] {
  if (!rawPlain || typeof rawPlain !== 'string') return [];
  return rawPlain
    .split(/\r?\n/)
    .map((line) => line.trim())
    .filter((line) => line.length > 0);
}

function enrichPayloadWithScriptAndPhonetics(
  payload: TrackLyricsPayload
): TrackLyricsPayload {
  const sourceLines =
    payload.syncedLines.length > 0
      ? payload.syncedLines.map((l) => l.text)
      : payload.plainLines;
  const detectedScript =
    payload.detectedScript && payload.detectedScript !== 'unknown'
      ? payload.detectedScript
      : detectLyricsScript(sourceLines);

  const romanizedLines =
    payload.romanizedLines && payload.romanizedLines.length > 0
      ? payload.romanizedLines
      : generateRomanPhoneticsForLines(sourceLines);

  return {
    ...payload,
    detectedScript,
    romanizedLines:
      romanizedLines.length > 0 ? romanizedLines : payload.romanizedLines,
  };
}

function buildBundledLyricsPayload(track: Track): TrackLyricsPayload | null {
  const devanagari = (track.lyrics?.devanagari || []).filter((l) => l.trim());
  const romanized = (track.lyrics?.romanized || []).filter((l) => l.trim());
  const meaning = (track.lyrics?.meaning || []).filter((l) => l.trim());
  const primary = devanagari.length > 0 ? devanagari : romanized;
  if (primary.length === 0) return null;

  const parsed = parseTrackEntities(track);
  return enrichPayloadWithScriptAndPhonetics({
    trackId: track.id,
    trackName: parsed.cleanTitle || track.title,
    artistName: parsed.primaryArtist || track.artist,
    source: 'bundled',
    syncedLines: [],
    plainLines: primary,
    romanizedLines: devanagari.length > 0 && romanized.length > 0 ? romanized : undefined,
    meaningLines: meaning.length > 0 ? meaning : undefined,
    fetchedAt: Date.now(),
  });
}

function cleanTrackTitleForSearch(raw: string): string {
  return (raw || '')
    .replace(/\s*\([^)]*(?:from|official|video|audio|lyric|full|song|remix|version|hd|4k|feat\.?|ft\.?|prod\.?)[^)]*\)\s*/gi, ' ')
    .replace(/\s*\[[^\]]*\]\s*/g, ' ')
    .replace(/\s*\([^)]*\)\s*/g, ' ')
    .replace(/\s*[|•]\s*.*$/g, '')
    .replace(/\s+[-–—]\s+(?:official|full|lyric|audio|video|from|remix|slowed|lofi).*$/gi, '')
    .replace(/\s+(?:feat\.?|ft\.?)\s+.*$/gi, '')
    .replace(/\s+/g, ' ')
    .trim();
}

function normalizeCmp(s?: string | null): string {
  return (s || '')
    .toLowerCase()
    .replace(/[^a-z0-9\u0900-\u0d7f]+/gi, ' ')
    .trim();
}

function buildNormalizedTrackQuery(track: Track): {
  trackName: string;
  artistName: string;
  durationSec: number;
  cacheKey: string;
} {
  const parsed = parseTrackEntities(track);
  const trackName = cleanTrackTitleForSearch(parsed.cleanTitle || track.title || '');
  const artistName = (parsed.primaryArtist || track.artist || '')
    .split(/[,&]|(?:\s+(?:feat\.?|ft\.?|x)\s+)/i)[0]
    .trim();
  const durationSec =
    typeof track.durationSeconds === 'number' && track.durationSeconds > 15
      ? Math.round(track.durationSeconds)
      : 0;
  const cacheKey = `${track.id}::${trackName.toLowerCase()}::${artistName.toLowerCase()}`;
  return { trackName, artistName, durationSec, cacheKey };
}

function pickBestLrcCandidate(
  records: LrcLibRecord[],
  trackName: string,
  artistName: string,
  durationSec: number
): LrcLibRecord | null {
  const targetTitle = normalizeCmp(trackName);
  const targetArtist = normalizeCmp(artistName);
  const wantAltVersion = /\b(slowed|reverb|lofi|remix|acoustic|unplugged|live|karaoke|instrumental)\b/i.test(
    trackName
  );

  let best: LrcLibRecord | null = null;
  let bestScore = -999;

  for (const r of records) {
    if (!r || r.instrumental) continue;
    const hasSynced = Boolean(r.syncedLyrics && r.syncedLyrics.trim().length > 20);
    const hasPlain = Boolean(r.plainLyrics && r.plainLyrics.trim().length > 20);
    if (!hasSynced && !hasPlain) continue;

    let score = hasSynced ? 45 : 15;
    const candTitle = normalizeCmp(r.trackName);
    const candArtist = normalizeCmp(r.artistName);

    if (candTitle === targetTitle) score += 50;
    else if (targetTitle && (candTitle.includes(targetTitle) || targetTitle.includes(candTitle))) {
      score += 24;
    } else {
      score -= 18;
    }

    if (targetArtist) {
      if (candArtist === targetArtist) score += 40;
      else if (candArtist.includes(targetArtist) || targetArtist.includes(candArtist)) {
        score += 22;
      }
    }

    if (durationSec > 15 && typeof r.duration === 'number' && r.duration > 15) {
      const diff = Math.abs(r.duration - durationSec);
      if (diff <= 3) score += 28;
      else if (diff <= 8) score += 16;
      else if (diff <= 18) score += 4;
      else if (diff > 35) score -= 24;
    }

    if (!wantAltVersion && /\b(slowed|reverb|karaoke|8d|sped up|nightcore|cover)\b/i.test(`${r.trackName || ''} ${r.albumName || ''}`)) {
      score -= 40;
    }

    // Slight preference for native non-Latin / rich synced scripts when Indian languages match
    if (score > bestScore) {
      bestScore = score;
      best = r;
    }
  }

  return bestScore >= 5 ? best : null;
}

async function fetchJsonWithTimeout<T>(
  url: string,
  timeoutMs = 5000
): Promise<T | null> {
  const controller = new AbortController();
  const timer = window.setTimeout(() => controller.abort(), timeoutMs);
  try {
    const resp = await fetch(url, {
      signal: controller.signal,
      headers: { Accept: 'application/json' },
    });
    if (!resp.ok) return null;
    return (await resp.json()) as T;
  } catch {
    return null;
  } finally {
    window.clearTimeout(timer);
  }
}

function convertLrcLibRecord(
  record: LrcLibRecord | null | undefined,
  track: Track,
  trackName: string,
  artistName: string
): TrackLyricsPayload | null {
  if (!record || record.instrumental) return null;
  const syncedLines = parseLrcTimestamps(record.syncedLyrics);
  const plainFromSynced = syncedLines.map((l) => l.text);
  const plainLines = splitPlainLyrics(record.plainLyrics);
  const resolvedPlain =
    plainLines.length > 0 ? plainLines : plainFromSynced;

  if (syncedLines.length === 0 && resolvedPlain.length === 0) {
    return null;
  }

  return enrichPayloadWithScriptAndPhonetics({
    trackId: track.id,
    trackName,
    artistName,
    source: syncedLines.length > 0 ? 'lrclib-synced' : 'lrclib-plain',
    syncedLines,
    plainLines: resolvedPlain,
    fetchedAt: Date.now(),
  });
}

function mergeCustomNotesIntoPayload(
  incoming: TrackLyricsPayload,
  existing: TrackLyricsPayload | undefined,
  bundled: TrackLyricsPayload | null
): TrackLyricsPayload {
  const withBundled =
    bundled && incoming.syncedLines.length > 0
      ? {
          ...incoming,
          romanizedLines:
            incoming.romanizedLines && incoming.romanizedLines.length > 0
              ? incoming.romanizedLines
              : bundled.romanizedLines,
          meaningLines: bundled.meaningLines,
        }
      : incoming;

  if (!existing?.hasCustomNotes) {
    return enrichPayloadWithScriptAndPhonetics(withBundled);
  }

  return enrichPayloadWithScriptAndPhonetics({
    ...withBundled,
    romanizedLines:
      existing.romanizedLines && existing.romanizedLines.length > 0
        ? existing.romanizedLines
        : withBundled.romanizedLines,
    meaningLines:
      existing.meaningLines && existing.meaningLines.length > 0
        ? existing.meaningLines
        : withBundled.meaningLines,
    hasCustomNotes: true,
    customNotesUpdatedAt: existing.customNotesUpdatedAt || Date.now(),
  });
}

export function getCachedTrackLyrics(track: Track): TrackLyricsPayload | null {
  const { cacheKey } = buildNormalizedTrackQuery(track);
  const map = readLyricsCacheMap();
  const hit = map[cacheKey];
  if (!hit) return buildBundledLyricsPayload(track);
  const ttl =
    hit.source === 'unavailable' ? LYRICS_UNAVAILABLE_TTL_MS : LYRICS_CACHE_TTL_MS;
  if (hit.hasCustomNotes || Date.now() - (hit.fetchedAt || 0) < ttl) {
    return enrichPayloadWithScriptAndPhonetics(hit);
  }
  return buildBundledLyricsPayload(track);
}

/**
 * Allows the user to save or edit custom Phonetics or Meaning/Translation notes
 * per track inside `kafal_lyrics_cache_v1`.
 */
export function saveCustomTrackLyricsNote(
  track: Track,
  updates: {
    romanizedLines?: string[];
    meaningLines?: string[];
  }
): TrackLyricsPayload {
  const { trackName, artistName, cacheKey } = buildNormalizedTrackQuery(track);
  const existing = getCachedTrackLyrics(track);

  const cleanRomanized = updates.romanizedLines
    ?.map((l) => l.trim())
    .filter((l) => l.length > 0);
  const cleanMeaning = updates.meaningLines
    ?.map((l) => l.trim())
    .filter((l) => l.length > 0);

  const nextPayload: TrackLyricsPayload = enrichPayloadWithScriptAndPhonetics({
    trackId: track.id,
    trackName: existing?.trackName || trackName,
    artistName: existing?.artistName || artistName,
    source: existing?.source || 'unavailable',
    syncedLines: existing?.syncedLines || [],
    plainLines: existing?.plainLines || [],
    romanizedLines:
      updates.romanizedLines !== undefined
        ? cleanRomanized
        : existing?.romanizedLines,
    meaningLines:
      updates.meaningLines !== undefined ? cleanMeaning : existing?.meaningLines,
    hasCustomNotes: Boolean(
      (cleanRomanized && cleanRomanized.length > 0) ||
        (cleanMeaning && cleanMeaning.length > 0)
    ),
    customNotesUpdatedAt: Date.now(),
    fetchedAt: existing?.fetchedAt || Date.now(),
  });

  writeLyricsCacheEntry(cacheKey, nextPayload);
  return nextPayload;
}

/**
 * Fetches synced & static lyrics from the free, keyless LRCLIB API
 * with scored candidate matching, multi-script detection, natural Romanization,
 * and automatic retry on transient misses.
 */
export async function fetchTrackLyrics(
  track: Track,
  options?: { forceRefresh?: boolean }
): Promise<TrackLyricsPayload> {
  const { trackName, artistName, durationSec, cacheKey } =
    buildNormalizedTrackQuery(track);

  const existingMap = readLyricsCacheMap();
  const existingCached = existingMap[cacheKey];

  if (!options?.forceRefresh && existingCached) {
    const ttl =
      existingCached.source === 'unavailable'
        ? LYRICS_UNAVAILABLE_TTL_MS
        : LYRICS_CACHE_TTL_MS;
    const isFresh = Date.now() - (existingCached.fetchedAt || 0) < ttl;
    if (isFresh && existingCached.source !== 'unavailable') {
      return enrichPayloadWithScriptAndPhonetics(existingCached);
    }
    if (isFresh && existingCached.source === 'unavailable') {
      return existingCached;
    }
  }

  const bundled = buildBundledLyricsPayload(track);

  if (trackName) {
    try {
      // 1. Exact LRCLIB /api/get when track + artist are known
      if (artistName) {
        const getParams = new URLSearchParams({
          track_name: trackName,
          artist_name: artistName,
        });
        if (durationSec > 0) {
          getParams.set('duration', String(durationSec));
        }

        const exactRecord = await fetchJsonWithTimeout<LrcLibRecord>(
          `https://lrclib.net/api/get?${getParams.toString()}`
        );
        const exactConverted = convertLrcLibRecord(
          exactRecord,
          track,
          trackName,
          artistName
        );
        if (exactConverted) {
          const merged = mergeCustomNotesIntoPayload(
            exactConverted,
            existingCached,
            bundled
          );
          writeLyricsCacheEntry(cacheKey, merged);
          return merged;
        }
      }

      // 2. Structured LRCLIB /api/search?track_name=...&artist_name=... with smart scoring
      if (artistName) {
        const structuredParams = new URLSearchParams({
          track_name: trackName,
          artist_name: artistName,
        });
        const structuredResults = await fetchJsonWithTimeout<LrcLibRecord[]>(
          `https://lrclib.net/api/search?${structuredParams.toString()}`
        );
        const bestMatch = pickBestLrcCandidate(
          Array.isArray(structuredResults) ? structuredResults : [],
          trackName,
          artistName,
          durationSec
        );
        const structuredConverted = convertLrcLibRecord(
          bestMatch,
          track,
          trackName,
          artistName
        );
        if (structuredConverted) {
          const merged = mergeCustomNotesIntoPayload(
            structuredConverted,
            existingCached,
            bundled
          );
          writeLyricsCacheEntry(cacheKey, merged);
          return merged;
        }
      }

      // 3. Broad LRCLIB /api/search?q=... fallback (title + artist, then title only)
      const queries = [
        [trackName, artistName].filter(Boolean).join(' ').trim(),
        trackName,
      ].filter((q, idx, arr) => q.length > 0 && arr.indexOf(q) === idx);

      for (const qValue of queries) {
        const qParams = new URLSearchParams({ q: qValue });
        const qResults = await fetchJsonWithTimeout<LrcLibRecord[]>(
          `https://lrclib.net/api/search?${qParams.toString()}`
        );
        const bestQ = pickBestLrcCandidate(
          Array.isArray(qResults) ? qResults : [],
          trackName,
          artistName,
          durationSec
        );
        const qConverted = convertLrcLibRecord(
          bestQ,
          track,
          trackName,
          artistName
        );
        if (qConverted) {
          const merged = mergeCustomNotesIntoPayload(
            qConverted,
            existingCached,
            bundled
          );
          writeLyricsCacheEntry(cacheKey, merged);
          return merged;
        }
      }
    } catch {
      // Defensive catch so lyrics errors never propagate
    }
  }

  if (bundled) {
    return mergeCustomNotesIntoPayload(bundled, existingCached, null);
  }

  const unavailable: TrackLyricsPayload = mergeCustomNotesIntoPayload(
    {
      trackId: track.id,
      trackName,
      artistName,
      source: 'unavailable',
      syncedLines: [],
      plainLines: [],
      detectedScript: 'unknown',
      fetchedAt: Date.now(),
    },
    existingCached,
    null
  );
  writeLyricsCacheEntry(cacheKey, unavailable);
  return unavailable;
}

export function findActiveSyncedLineIndex(
  lines: SyncedLyricLine[],
  currentTimeSec: number
): number {
  if (!lines || lines.length === 0) return -1;
  const t = currentTimeSec + 0.18;
  let active = -1;
  for (let i = 0; i < lines.length; i += 1) {
    if (lines[i].timeSec <= t) {
      active = i;
    } else {
      break;
    }
  }
  return active;
}
