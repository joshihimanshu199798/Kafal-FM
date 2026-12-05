import type { LanguageId, Track } from '../data/tracks';

export const MAX_MUSIC_TRACK_DURATION_SECONDS = 480; // 8 minutes max
export const MIN_MUSIC_TRACK_DURATION_SECONDS = 35; // reject YouTube Shorts / tiny clips

/**
 * Universal non-music, commercial ad, spam, and compilation blocker regex.
 * Matches explicit spam/non-song tokens across titles, artist names, channel names, and tags.
 */
export const NON_MUSIC_SPAM_KEYWORDS_RE =
  /\b(diwali\s+sale|mobile\s+offers?|fair\s+compare|unboxing|gadgets?|episodes?|trailers?|teasers?|shorts?|status|whatsapp\s+status|jukebox|non[\s-]*stop|mashup|full\s+album|back\s*to\s*back|top\s*(?:10|20|50)|megamix|4k\s*remaster|8k\s*remaster|dialogues?|audiobooks?|ringtones?|news|review|sale)\b|#shorts\b/i;

export const RELAXED_TITLE_SPAM_CHECK_RE =
  /\b(new\s+sale|flash\s+sale|mega\s+sale|sale\s+live|diwali\s+sale|mobile\s+offers?|fair\s+compare|unboxing|gadgets?|episodes?|trailers?|teasers?|shorts?|whatsapp\s+status|status\s+video|jukebox|non[\s-]*stop|mashup|full\s+album|back\s*to\s*back|top\s*(?:10|20|50)|megamix|4k\s*remaster|8k\s*remaster|dialogues?|audiobooks?|ringtones?|breaking\s+news|news\s+update|daily\s+news|tech\s+review|movie\s+review|phone\s+review)\b|#shorts\b/i;

const CORE_PAHADI_IDS = new Set([
  'pahadi',
  'uttarakhandi',
  'garhwali',
  'kumaoni',
  'jaunsari',
]);

const UNKNOWN_TOKENS = new Set([
  '',
  'unmapped',
  'unknown',
  'independent',
  'global',
  'international',
  'world',
  'other',
  'n/a',
  'na',
  'none',
  'null',
  'undefined',
]);

const LANGUAGE_ALIASES: Record<string, string> = {
  uttarakhand: 'pahadi',
  uttarakhandi: 'pahadi',
  pahari: 'pahadi',
  garhwal: 'garhwali',
  kumaun: 'kumaoni',
  kumaon: 'kumaoni',
  kumauni: 'kumaoni',
  jaunsar: 'jaunsari',
  english: 'english',
  hindi: 'hindi',
  punjabi: 'punjabi',
  panjabi: 'punjabi',
  haryanvi: 'haryanvi',
  hariyanvi: 'haryanvi',
  bhojpuri: 'bhojpuri',
  nagpuri: 'nagpuri',
  sadri: 'nagpuri',
  rajasthani: 'rajasthani',
  marwari: 'rajasthani',
  marathi: 'marathi',
  gujarati: 'gujarati',
  bengali: 'bengali',
  bangla: 'bengali',
  assamese: 'assamese',
  odia: 'odia',
  oriya: 'odia',
  maithili: 'maithili',
  tamil: 'tamil',
  telugu: 'telugu',
  kannada: 'kannada',
  malayalam: 'malayalam',
  konkani: 'konkani',
  himachali: 'himachali',
  dogri: 'dogri',
  nepali: 'nepali',
  ladakhi: 'ladakhi',
  kashmiri: 'kashmiri',
  urdu: 'urdu',
  spanish: 'spanish',
  arabic: 'arabic',
  korean: 'korean',
  japanese: 'japanese',
  french: 'french',
};

export function normalizeValidatorLanguageId(raw?: string | null): string {
  const cleaned = (raw || '')
    .trim()
    .toLowerCase()
    .replace(/[^a-z0-9]+/g, '-')
    .replace(/^-+|-+$/g, '');
  if (!cleaned) return '';
  return LANGUAGE_ALIASES[cleaned] || cleaned;
}

/**
 * Expands user-selected languages into the full set of allowed normalized IDs.
 * Selecting "pahadi" includes Garhwali, Kumaoni, and Jaunsari;
 * selecting ONLY "garhwali" restricts strictly to Garhwali (and generic Uttarakhandi/Pahadi).
 */
export function expandAllowedLanguageIds(
  selectedLanguages: LanguageId[]
): Set<string> {
  const allowed = new Set<string>();
  for (const lang of selectedLanguages || []) {
    const id = normalizeValidatorLanguageId(lang);
    if (!id || UNKNOWN_TOKENS.has(id)) continue;
    if (id === 'all') {
      allowed.add('all');
      continue;
    }
    allowed.add(id);
    if (id === 'pahadi') {
      allowed.add('uttarakhandi');
      allowed.add('garhwali');
      allowed.add('kumaoni');
      allowed.add('jaunsari');
    } else if (CORE_PAHADI_IDS.has(id)) {
      allowed.add('uttarakhandi');
    }
  }
  return allowed;
}

/**
 * Dictionary of explicit cross-language keyword matchers.
 * Checked against track title, artist, albumTitle, genre/folkForm, and tags.
 */
const LANGUAGE_KEYWORD_RULES: Array<{
  langId: string;
  pattern: RegExp;
}> = [
  { langId: 'hindi', pattern: /\b(hindi|bollywood|hindustani)\b/i },
  { langId: 'punjabi', pattern: /\b(punjabi|panjabi|bhangra|pollywood|sidhu moose\s*wala|karan aujla|diljit dosanjh|ap dhillon|talwiinder|arjan dhillon|ammy virk)\b/i },
  { langId: 'haryanvi', pattern: /\b(haryanvi|hariyanvi|ragni|dhanda nyoliwala|masoom sharma|vikram sarkar|bintu pabra|ajay hooda|kd desirock)\b/i },
  { langId: 'bhojpuri', pattern: /\b(bhojpuri|bhojpuriya|pawan singh|khesari lal|nirahua)\b/i },
  { langId: 'nagpuri', pattern: /\b(nagpuri|sadri|khortha|theth nagpuri)\b/i },
  { langId: 'rajasthani', pattern: /\b(rajasthani|marwari|manganiyar|mewadi|dhani)\b/i },
  { langId: 'garhwali', pattern: /\b(garhwali|garhwal)\b/i },
  { langId: 'kumaoni', pattern: /\b(kumaoni|kumauni|kumaon|kumaun)\b/i },
  { langId: 'jaunsari', pattern: /\b(jaunsari|jaunsar)\b/i },
  { langId: 'pahadi', pattern: /\b(pahadi|pahari|uttarakhandi|uttarakhand|devbhoomi)\b/i },
  { langId: 'himachali', pattern: /\b(himachali|mandeali|kangri|kulluvi|kinnauri)\b/i },
  { langId: 'dogri', pattern: /\b(dogri|duggar)\b/i },
  { langId: 'nepali', pattern: /\b(nepali|lok dohori|nepathya)\b/i },
  { langId: 'ladakhi', pattern: /\b(ladakhi|zanskari)\b/i },
  { langId: 'kashmiri', pattern: /\b(kashmiri|koshur)\b/i },
  { langId: 'urdu', pattern: /\b(urdu|qawwali)\b/i },
  { langId: 'marathi', pattern: /\b(marathi|lavani|abhang)\b/i },
  { langId: 'gujarati', pattern: /\b(gujarati|garba|dayro)\b/i },
  { langId: 'bengali', pattern: /\b(bengali|bangla|rabindra sangeet)\b/i },
  { langId: 'assamese', pattern: /\b(assamese|bihu geet)\b/i },
  { langId: 'odia', pattern: /\b(odia|oriya|sambalpuri)\b/i },
  { langId: 'maithili', pattern: /\b(maithili|mithila)\b/i },
  { langId: 'tamil', pattern: /\b(tamil|kollywood)\b/i },
  { langId: 'telugu', pattern: /\b(telugu|tollywood)\b/i },
  { langId: 'kannada', pattern: /\b(kannada|sandalwood)\b/i },
  { langId: 'malayalam', pattern: /\b(malayalam|mollywood)\b/i },
  { langId: 'konkani', pattern: /\b(konkani|mando)\b/i },
  { langId: 'english', pattern: /\b(english)\b/i },
  { langId: 'spanish', pattern: /\b(spanish|espanol|reggaeton)\b/i },
  { langId: 'arabic', pattern: /\b(arabic)\b/i },
  { langId: 'korean', pattern: /\b(korean|k-pop|kpop|k-indie)\b/i },
  { langId: 'japanese', pattern: /\b(japanese|j-pop|jpop)\b/i },
  { langId: 'french', pattern: /\b(french|francais|chanson)\b/i },
];

export interface ValidatableTrackLike {
  id?: string;
  title?: string;
  devanagariTitle?: string;
  artist?: string;
  albumTitle?: string;
  folkForm?: string;
  genre?: string;
  language?: string;
  languageId?: string;
  languageGroup?: string;
  languageLabel?: string;
  dialect?: string;
  region?: string;
  durationSeconds?: number;
  tags?: string[];
  channelTitle?: string;
  isLiveClip?: boolean;
  isMashup?: boolean;
  isCompilation?: boolean;
  isSyntheticPlaceholder?: boolean;
}

/**
 * Checks whether an item is non-music content, commercial/ad spam, compilation,
 * or exceeds the 8-minute (480s) single-song ceiling.
 */
export function isNonMusicOrSpamTrack(item?: ValidatableTrackLike | null): boolean {
  if (!item) return true;
  if (item.isMashup || item.isCompilation || item.isSyntheticPlaceholder) {
    return true;
  }
  const duration = Number(item.durationSeconds);
  if (Number.isFinite(duration) && duration > 0) {
    if (duration > MAX_MUSIC_TRACK_DURATION_SECONDS) return true;
    if (duration < MIN_MUSIC_TRACK_DURATION_SECONDS) return true;
  }

  const combinedText = [
    item.title || '',
    item.artist || '',
    item.albumTitle || '',
    item.channelTitle || '',
    Array.isArray(item.tags) ? item.tags.join(' ') : '',
  ]
    .filter(Boolean)
    .join(' ');

  if (!combinedText.trim()) return true;
  if (NON_MUSIC_SPAM_KEYWORDS_RE.test(combinedText)) {
    // Verify we don't reject a valid song only because an innocent word like "sale" appeared in e.g. "Sailing"
    // NON_MUSIC_SPAM_KEYWORDS_RE already uses strict word boundaries `\b`.
    return true;
  }

  // Explicitly block synthetic placeholder IDs from earlier versions
  if (typeof item.id === 'string' && /^dyn-[a-z0-9-]+-(essentials|indie)-\d+$/i.test(item.id)) {
    return true;
  }

  return false;
}

/**
 * Strips harmless subtitle/caption phrases like "English Subtitles" or "English Lyrics"
 * before checking for explicit foreign language markers.
 */
function sanitizeTextForLanguageScan(text: string): string {
  return (text || '')
    .replace(/\bwith\s+english\s+(?:subtitles|subs|translation|lyrics|captions)\b/gi, ' ')
    .replace(/\benglish\s+(?:subtitles|subs|translation|captions)\b/gi, ' ');
}

/**
 * Returns the first disallowed explicit language keyword found in `text`,
 * or null if all explicit language cues inside `text` are compatible with `selectedLanguages`.
 */
export function findDisallowedLanguageKeyword(
  text: string,
  selectedLanguages: LanguageId[]
): string | null {
  const allowed = expandAllowedLanguageIds(selectedLanguages);
  if (allowed.size === 0 || allowed.has('all')) return null;

  const cleaned = sanitizeTextForLanguageScan(text);
  if (!cleaned.trim()) return null;

  for (const rule of LANGUAGE_KEYWORD_RULES) {
    if (rule.pattern.test(cleaned)) {
      if (allowed.has(rule.langId)) continue;

      // If user picked pahadi, garhwali/kumaoni/jaunsari are already in `allowed`.
      // If user picked e.g. garhwali only, generic 'pahadi'/'uttarakhandi' mentions are compatible,
      // while 'kumaoni' / 'jaunsari' remain disallowed.
      if (
        rule.langId === 'pahadi' &&
        (allowed.has('garhwali') ||
          allowed.has('kumaoni') ||
          allowed.has('jaunsari'))
      ) {
        continue;
      }
      return rule.langId;
    }
  }

  return null;
}

/**
 * Resolves the canonical normalized language ID of a track-like item.
 */
export function resolveTrackLanguageId(item: ValidatableTrackLike): string {
  const candidate =
    item.languageId ||
    item.dialect ||
    item.languageLabel ||
    (item.language && normalizeValidatorLanguageId(item.language) !== 'uttarakhandi'
      ? item.language
      : '') ||
    item.region ||
    item.language ||
    '';
  const norm = normalizeValidatorLanguageId(candidate);
  if (!norm || UNKNOWN_TOKENS.has(norm)) return 'unmapped';
  return norm;
}

/**
 * Canonical single source of truth validating that a track or live match:
 * 1) Is genuine music (not ad/sale/unboxing/review/episode/news/trailer/shorts/jukebox/mashup/duration > 8m),
 * 2) Matches `selectedLanguages` (when non-empty),
 * 3) Does NOT explicitly mention any disallowed language keyword in title, artist, album, or tags.
 */
export function isValidTrackForLanguages(
  track: ValidatableTrackLike | null | undefined,
  selectedLanguages: LanguageId[]
): boolean {
  if (!track) return false;
  if (isNonMusicOrSpamTrack(track)) return false;

  const allowed = expandAllowedLanguageIds(selectedLanguages);
  if (allowed.size === 0 || allowed.has('all')) {
    return true;
  }

  const trackLangId = resolveTrackLanguageId(track);
  if (!trackLangId || trackLangId === 'unmapped' || UNKNOWN_TOKENS.has(trackLangId)) {
    return false;
  }

  // Exact language check (respecting Pahadi hierarchy)
  let exactMatch = allowed.has(trackLangId);
  if (!exactMatch && track.language) {
    const langNorm = normalizeValidatorLanguageId(track.language);
    if (langNorm && !UNKNOWN_TOKENS.has(langNorm)) {
      exactMatch = allowed.has(langNorm);
    }
  }
  if (!exactMatch && track.dialect) {
    const dialectNorm = normalizeValidatorLanguageId(track.dialect);
    if (dialectNorm && !UNKNOWN_TOKENS.has(dialectNorm)) {
      exactMatch = allowed.has(dialectNorm);
    }
  }
  if (!exactMatch && track.region) {
    const regionNorm = normalizeValidatorLanguageId(track.region);
    if (regionNorm && !UNKNOWN_TOKENS.has(regionNorm)) {
      exactMatch = allowed.has(regionNorm);
    }
  }
  if (!exactMatch) {
    return false;
  }

  // Cross-language keyword exclusion scan on title, artist, album, genre/folkForm, and tags
  const scanText = [
    track.title || '',
    track.devanagariTitle || '',
    track.artist || '',
    track.albumTitle || '',
    track.folkForm || '',
    track.genre || '',
    Array.isArray(track.tags) ? track.tags.join(' ') : '',
  ]
    .filter(Boolean)
    .join(' ');

  if (findDisallowedLanguageKeyword(scanText, selectedLanguages)) {
    return false;
  }

  return true;
}

export function filterValidTracksForLanguages<T extends ValidatableTrackLike>(
  tracks: T[],
  selectedLanguages: LanguageId[]
): T[] {
  if (!Array.isArray(tracks) || tracks.length === 0) return [];
  return tracks.filter((t) => isValidTrackForLanguages(t, selectedLanguages));
}

export interface LiveMatchValidatable {
  videoId?: string;
  youtubeId?: string;
  title?: string;
  artist?: string;
  author?: string;
  channelTitle?: string;
  durationSeconds?: number;
  language?: string;
  languageId?: string;
  languageLabel?: string;
  dialect?: string;
  region?: string;
  genre?: string;
  tags?: string[];
  isLiveClip?: boolean;
  isMashup?: boolean;
  isCompilation?: boolean;
}

/**
 * Validates raw live/remote matches (YouTube search, Artist Fetch, Year Explorer, Auto-Sync)
 * before they can be played, rendered, or persisted into localStorage.
 */
export function isValidLiveMatchForLanguages(
  match: LiveMatchValidatable | null | undefined,
  selectedLanguages: LanguageId[],
  inferredLanguage?: {
    language?: string;
    languageId?: string;
    languageLabel?: string;
    dialect?: string;
    region?: string;
  }
): boolean {
  if (!match) return false;
  const normalizedItem: ValidatableTrackLike = {
    title: match.title,
    artist: match.artist || match.author || match.channelTitle,
    channelTitle: match.channelTitle,
    durationSeconds: match.durationSeconds,
    language: match.language || inferredLanguage?.language,
    languageId: match.languageId || inferredLanguage?.languageId,
    languageLabel: match.languageLabel || inferredLanguage?.languageLabel,
    dialect: match.dialect || inferredLanguage?.dialect,
    region: match.region || inferredLanguage?.region,
    genre: match.genre,
    tags: match.tags,
    isLiveClip: match.isLiveClip,
    isMashup: match.isMashup,
    isCompilation: match.isCompilation,
  };
  return isValidTrackForLanguages(normalizedItem, selectedLanguages);
}
