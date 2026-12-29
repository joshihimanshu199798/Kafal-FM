import { ArtistProfile, Track } from '../data/tracks';

export interface ParsedTrackMetadata {
  cleanTitle: string;
  primaryArtist: string;
  featuredArtists: string[];
  producersOrComposers: string[];
  labelOrChannel: string;
  displayArtistLine: string;
  versionOrMovieTag?: string;
}

export interface StructuredCreditRow {
  label: string;
  value: string;
}

const KNOWN_LABELS_AND_CHANNELS_RE =
  /\b(collab creations|t-series|t series|t-series apna punjab|speed records|white hill music|white hill|geet mp3|sony music|zee music|tips official|tips music|tips|yrf|yash raj|saregama|saregama music|rehaan records|humble music|saga music|sagahits|desi melodies|desi music factory|dmf|panj-aab records|panj-aab|jass records|brown town music|coke studio|vevo|vyrl originals|vyrl|jjust music|indie music label|drj records|single track studios|crown records|warner music|universal music|rama cassettes|neelam cassettes|records|creations|productions|entertainment|studios|films|pictures|music india|official channel|audio archive|media|tv|network|topic|records official|worldwide records|lokdhun|times music|shemaroo|venus|tseries|kafal fm|\d*\s*music\s+company|(?:haryanvi|punjabi|hindi|pahadi|garhwali|kumaoni|jaunsari|english|tamil|telugu|bhojpuri|marathi|gujarati|rajasthani|bengali|desi|bollywood)\s+(?:hits|club|junction|adda|zone|beats|vibes)|music\s+(?:world|house|label|hub|network|official|studio|studios|records|zone|channel|club|box|point|station|adda|junction|media|entertainment|tv|beats|factory|wala)|official\s+music|\d+\s*music)\b/i;

const KNOWN_PRODUCERS_RE =
  /\b(manni sandhu|intense|desi crew|bygd|byg byrd|snappy|kidd|the kidd|mxrci|mrxci|prodkidd|wazir patar|pritam|a\.?\s*r\.?\s*rahman|amit trivedi|vishal[\s-]*shekhar|sachin[\s-]*jigar|tanishk bagchi|ikky|avvy sra|proof|gminxr|dr zeus|sukshinder shinda|tru skool|jaani|b praak|mixsingh|deep jandu|western penduz|laddi gill|pendu boyz|kahlon|yeah proof|starboy x|jayb singh)\b/i;

const KNOWN_ARTISTS_RE =
  /\b(sukha|tanu grewal|karan aujla|diljit dosanjh|sidhu moose\s*wala|ap dhillon|gurinder gill|shubh|arjan dhillon|navaan sandhu|talwiinder|cheema y|channi nattan|inderpal moga|prem dhillon|preet dhillon|tyson sidhu|nirvair pannu|khan bhaini|jordan sandhu|mankirt aulakh|sunanda sharma|harnoor|prophec|sultaan|gurdas maan|ammy virk|harrdy sandhu|guru randhawa|gippy grewal|parmish verma|satinder sartaaj|babbu maan|nimrat khaira|jass manak|garry sandhu|jassi gill|kulwinder billa|tarsem jassar|ranjit bawa|ninja|sharry mann|dhanda nyoliwala|masoom sharma|ajay hooda|gulzaar chhaniwala|vikram sarkar|renuka panwar|pranjal dahiya|kd desirock|bintu pabra|mitta ror|sapna choudhary|sumit goswami|khasaa aala chahar|raju punjabi|narendra singh negi|pritam bhartwan|pappu karki|priyanka meher|inder arya|pandavaas|meena rana|amit saagar|mohan upreti|chander singh rahi|basanti bisht|hira singh rana|nandlal bharti|bk samant|gajendra rana|manglesh dangwal|arijit singh|shreya ghoshal|sonu nigam|atif aslam|jubin nautiyal|darshan raval|anuv jain|prateek kuhad|badshah|yo yo honey singh|honey singh|divine|raftaar|seedhe maut|vishal mishra|armaan malik|neha kakkar|tony kakkar|bpraak|b praak|sachet tandon|parampara tandon|steven ben|stebin ben|shilpa rao|sunidhi chauhan|kk|mohit chauhan|rahat fateh ali khan|nusrat fateh ali khan|the weeknd|taylor swift|ed sheeran|billie eilish|coldplay|dua lipa|drake|sza|kendrick lamar|bruno mars)\b/i;

const NOISE_BRACKET_RE =
  /\s*[\(\[\{]\s*(?:official(?:\s*(?:music\s*)?(?:video|audio|visuali[sz]er|lyric(?:al)?(?:\s*video)?|teaser|song|track|release|mv|hd|4k|8k))?|visuali[sz]er|full\s*(?:hd\s*)?(?:song|video|audio|music\s*video)|lyric(?:s|al)?(?:\s*video)?|8k(?:\s*(?:uhd|hdr|60\s*fps|30\s*fps|video))?|4k(?:\s*(?:uhd|hdr|60\s*fps|30\s*fps|video))?|2k(?:\s*(?:60\s*fps|video))?|full\s*hd|hd(?:\s*video)?|uhd|1080p|60\s*fps|30\s*fps|hdr|(?:brand\s*)?(?:new|latest|trending|viral|hit|superhit|top|best)\s*(?:punjabi|hindi|pahadi|garhwali|kumaoni|jaunsari|haryanvi|bollywood|indian|desi|romantic|sad|party)?\s*(?:songs?|video|music|track|hits?)?(?:\s*20\d{2})?|audio\s*only|video\s*song|music\s*video|out\s*now|teaser|trailer|promo|jukebox)\s*[\)\]\}]\s*/gi;

const INLINE_NOISE_PHRASE_RE =
  /\b(?:official\s*(?:music\s*)?(?:video|audio|visuali[sz]er|song|track|release|mv|teaser|lyric(?:al)?\s*video)|visuali[sz]er|full\s*(?:hd\s*)?(?:music\s*)?(?:video|song|audio)|lyric(?:s|al)\s*video|8k(?:\s*(?:uhd|hdr|60\s*fps|30\s*fps))?(?:\s*(?:video\s*song|video|song))?|4k(?:\s*(?:uhd|hdr|60\s*fps|30\s*fps))?(?:\s*(?:video\s*song|video|song))?|video\s*song|music\s*video|full\s*hd\s*(?:video\s*song|video)?|hd\s*(?:video\s*song|video)|uhd\s*video|1080p|60\s*fps|30\s*fps|out\s*now)\b/gi;

const SONG_SIDE_UPLOAD_MARKER_RE =
  /(?:\bofficial\s*(?:music\s*)?(?:video|audio|visuali[sz]er|lyric(?:al|s)?)\b|\bvisuali[sz]er\b|\blyric(?:al|s)?\s*video\b|\bwith\s+@|\b(?:feat|ft|with)\b\.?\s+|@[\w.]+)/i;

const REMIX_OR_MOVIE_BRACKET_RE =
  /\s*[\(\[\{]\s*(from\s+["'“][^"'”]+["'”]|from\s+[^\)\]\},]+|(?:original\s+)?motion\s+picture\s+soundtrack|ost|film\s+version|title\s+track|[^)\]}]*\b(?:remix|lo[\s-]?fi|slowed\s*(?:\+|&|and)\s*reverb|reverb|dj\s*mix|club\s*mix|unplugged|acoustic(?:\s+version)?|reprise|mashup|8d\s*audio|sped\s*up|instrumental|karaoke|live\s+version)\b[^)\]}]*)\s*[\)\]\}]\s*/gi;

const REMIX_OR_MOVIE_TOKEN_RE =
  /^(?:from\s+["'“]?.+["'”]?|ost|soundtrack|original\s+motion\s+picture.*|film\s+version|movie\s+version|title\s+track|.*(?:\bremix\b|\blo[\s-]?fi\b|\bslowed\b|\breverb\b|\bdj\s*remix\b|\bclub\s*mix\b|\bunplugged\b|\bacoustic\s+version\b|\breprise\b|\bmashup\b|\b8d\s*audio\b|\bsped\s*up\b|\binstrumental\b|\bkaraoke\b|\blive\s+version\b).*)$/i;

/**
 * Matches standalone promotional upload headers, video quality tags, and generic
 * YouTube filler phrases that must NEVER appear as song titles or artist names.
 */
const PROMO_OR_JUNK_SEGMENT_RE =
  /^(?:official\s*(?:music\s*)?(?:video|audio|song|mv|teaser|trailer|lyric(?:al)?\s*video)|full\s*(?:hd\s*)?(?:music\s*)?(?:song|video|audio)|lyric(?:s|al)?(?:\s*video)?|video\s*song|music\s*video|audio\s*(?:only|song)|(?:(?:brand\s*)?(?:new|latest|trending|viral|superhit|hit|top|best|all\s*time|evergreen|nonstop|non-stop|back\s*to\s*back)\s+)*(?:(?:punjabi|hindi|pahadi|garhwali|kumaoni|jaunsari|haryanvi|bollywood|english|tamil|telugu|marathi|bengali|gujarati|rajasthani|bhojpuri|urdu|indian|desi)\s+)*(?:(?:romantic|sad|love|party|wedding|dj|devotional|bhakti|sufi|folk|pop|rap|hip[\s-]?hop)\s+)*(?:songs?|music|video|hits?|tracks?|mashup|jukebox|playlist|album|status|reels?)(?:\s*(?:20\d{2}|20\d{2}\s*[-–]\s*20\d{2}))?|8k(?:\s*(?:uhd|hdr|60\s*fps|30\s*fps|ultra\s*hd))?(?:\s*(?:video\s*song|video))?|4k(?:\s*(?:uhd|hdr|60\s*fps|30\s*fps|ultra\s*hd))?(?:\s*(?:video\s*song|video))?|2k(?:\s*(?:60\s*fps|video))?|full\s*hd(?:\s*video)?|hd(?:\s*video)?|uhd|1080p|60\s*fps|30\s*fps|hdr|audio|video|teaser|trailer|promo|out\s*now|(?:video|audio)\s+jukebox|jukebox|let['’]?s\s*go|lets\s*go|subscribe|new\s*release(?:\s*20\d{2})?|latest\s*release(?:\s*20\d{2})?|20\d{2}\s*(?:new\s*)?(?:punjabi|hindi|pahadi|garhwali|kumaoni)?\s*(?:songs?|hits?)|20\d{2})$/i;

/**
 * Matches truncated promo/compilation strings persisted previously (e.g., "New Punjabi Songs 20...",
 * "Video Jukebox feat. Hindi...", "Latest Romantic Songs Pl...").
 */
const TRUNCATED_PROMO_RE =
  /^(?:new|latest|trending|viral|top|best)\s+(?:punjabi|hindi|pahadi|garhwali|kumaoni|jaunsari|bollywood|romantic|sad)?\s*(?:songs?|hits?|playlist|pl\b)|^(?:video|audio)\s+jukebox\b|^(?:non[\s-]?stop|back[\s-]?to[\s-]?back|full\s+album|trending\s+songs|latest\s+romantic\s+songs)/i;

const BOILERPLATE_PATTERNS: RegExp[] = [
  /discovered live from/i,
  /open track info to enrich/i,
  /tap\s*["'“]?refresh web dossier["'”]?\s*to fetch/i,
  /streamed directly from/i,
  /ai enrich lyrics/i,
  /^official release$/i,
  /^official channel$/i,
  /^official$/i,
  /^original$/i,
  /^youtube$/i,
  /^live youtube session$/i,
  /^featured artist$/i,
  /^recording artist$/i,
  /^(?:featured\s+|traditional\s+|regional\s+|folk\s+)?ensemble$/i,
  /^(?:[a-z-]+\s+){1,3}ensemble$/i,
  /^(?:[a-z-]+\s+){1,2}(?:folk\s+)?(?:artist|vocalist|singer)$/i,
  /^(?:traditional\s+chorus|featured\s+[a-z-]+\s+artists?)$/i,
  /^unknown$/i,
  /^unknown artist$/i,
  /^n\/a$/i,
  /^none$/i,
  /^featured on kafal fm$/i,
  /is a (celebrated|featured) .+ artist/i,
  /is featured in kafal fm/i,
  /curated and verified by kafal fm/i,
];

export function isBoilerplateText(value?: string | null): boolean {
  const trimmed = (value || '').trim();
  if (!trimmed) return true;
  return BOILERPLATE_PATTERNS.some((re) => re.test(trimmed));
}

export function cleanGenuineText(value?: string | null): string {
  const trimmed = (value || '').trim();
  if (!trimmed || isBoilerplateText(trimmed)) return '';
  return trimmed;
}

export function isPromotionalOrJunkTag(value?: string | null): boolean {
  const trimmed = (value || '')
    .trim()
    .replace(/^[#*\-–—:\s•|]+|[#*\-–—:\s•|]+$/g, '')
    .replace(/\s+/g, ' ');
  if (!trimmed) return true;
  if (PROMO_OR_JUNK_SEGMENT_RE.test(trimmed)) return true;
  if (TRUNCATED_PROMO_RE.test(trimmed)) return true;
  if (
    /\b(?:video\s+jukebox|audio\s+jukebox|non[\s-]?stop|back\s*to\s*back|full\s+album|top\s*\d+\s+songs|latest\s+romantic\s+songs|trending\s+songs\s*20\d{2}|mashup\s+20\d{2})\b/i.test(
      trimmed
    )
  ) {
    return true;
  }
  // Catch strings containing pure promo phrases like "New Punjabi Songs 2026" or "New Hindi Romantic Song"
  if (
    /^(?:new|latest|trending)\s+(?:(?:punjabi|hindi|pahadi|garhwali|kumaoni|bollywood|haryanvi|romantic|sad|love|party)\s+)+songs?\b/i.test(
      trimmed
    ) &&
    trimmed.split(/\s+/).length <= 7
  ) {
    return true;
  }
  if (/^\d{3,4}p$/i.test(trimmed) || /^[248]k\b/i.test(trimmed)) return true;
  return false;
}

export function isInvalidArtistToken(value?: string | null): boolean {
  const trimmed = (value || '').trim();
  if (!trimmed) return true;
  if (isBoilerplateText(trimmed)) return true;
  if (isPromotionalOrJunkTag(trimmed)) return true;
  if (isRemixOrMovieTag(trimmed)) return true;
  if (/^#/.test(trimmed)) return true;
  if (/^\d{4}$/.test(trimmed)) return true;
  return false;
}

export function isLikelyLabelOrChannel(name: string): boolean {
  const trimmed = (name || '').trim();
  if (!trimmed) return false;
  if (/\s*-\s*topic$/i.test(trimmed)) return true;
  return KNOWN_LABELS_AND_CHANNELS_RE.test(trimmed);
}

export function isLikelyProducer(name: string): boolean {
  const trimmed = (name || '').trim();
  if (!trimmed) return false;
  return (
    /^(prod\.?|produced by|music\s*[:-]|beat by)\s+/i.test(trimmed) ||
    KNOWN_PRODUCERS_RE.test(trimmed)
  );
}

export function isLikelyKnownArtist(name: string): boolean {
  const trimmed = (name || '').trim();
  if (!trimmed) return false;
  return KNOWN_ARTISTS_RE.test(trimmed);
}

/**
 * Formats multi-word ALL-CAPS entity names (e.g., "TANU GREWAL" -> "Tanu Grewal",
 * "MANNI SANDHU" -> "Manni Sandhu") while preserving single-word stylized names
 * like "SUKHA" or mixed-case names like "Narendra Singh Negi".
 */
function formatEntityCasing(name: string, preserveSingleWordCaps = true): string {
  const trimmed = (name || '').trim().replace(/\s+/g, ' ');
  if (!trimmed) return '';
  const lettersOnly = trimmed.replace(/[^A-Za-z]/g, '');
  if (!lettersOnly || lettersOnly !== lettersOnly.toUpperCase()) {
    return trimmed;
  }
  const words = trimmed.split(' ');
  if (words.length === 1 && preserveSingleWordCaps && trimmed.length <= 12) {
    return trimmed;
  }
  return words
    .map((word) => {
      if (word.length <= 2 && /^(DJ|MC|AP|UK|JR|SR)$/i.test(word)) {
        return word.toUpperCase();
      }
      return word.charAt(0).toUpperCase() + word.slice(1).toLowerCase();
    })
    .join(' ');
}

function namesMatchLoosely(a: string, b: string): boolean {
  const normA = a.trim().toLowerCase();
  const normB = b.trim().toLowerCase();
  if (!normA || !normB) return false;
  if (normA === normB) return true;
  if (normA.length >= 4 && normB.includes(normA)) return true;
  if (normB.length >= 4 && normA.includes(normB)) return true;
  return false;
}

function stripRolePrefix(value: string): string {
  return value
    .replace(
      /^(feat\.?|ft\.?|featuring|prod\.?|produced by|music\s*[:-]|singer\s*[:-]|vocals?\s*[:-]|starring\s*[:-]|lyrics?\s*[:-]|label\s*[:-]|by)\s+/i,
      ''
    )
    .trim();
}

function isRemixOrMovieTag(value: string): boolean {
  const trimmed = (value || '').trim();
  if (!trimmed) return false;
  return REMIX_OR_MOVIE_TOKEN_RE.test(trimmed);
}

function stripNoiseFromSegment(value: string): string {
  return (value || '')
    .replace(NOISE_BRACKET_RE, ' ')
    .replace(INLINE_NOISE_PHRASE_RE, ' ')
    .replace(/\s*[:\-–—|]?\s*(?:8k|4k|hd|uhd|official\s*(?:video|audio|visuali[sz]er|song|track|release|mv)|full\s*(?:video|audio|song)|lyrical\s*video)\s*$/i, '')
    .replace(/\s+(?:official|lyrical|teaser|promo|visuali[sz]er)\s*$/i, '')
    .replace(/\s+\bwith\s+@[\w.]+/gi, ' ')
    .replace(/@(?=[A-Za-z])/g, '')
    .replace(
      /^(?:new|latest|trending)\s+(?:punjabi|hindi|pahadi|garhwali|kumaoni|jaunsari|bollywood)?\s*songs?(?:\s*20\d{2})?\s*[:\-–—]\s*/i,
      ''
    )
    .replace(/\s{2,}/g, ' ')
    .replace(/^[\s\-–—:|•]+|[\s\-–—:|•]+$/g, '')
    .trim();
}

function dedupeNames(names: string[]): string[] {
  const seen = new Set<string>();
  const out: string[] = [];
  for (const raw of names) {
    const cleaned = stripNoiseFromSegment(
      raw.replace(REMIX_OR_MOVIE_BRACKET_RE, ' ')
    );
    if (!cleaned) continue;
    if (isInvalidArtistToken(cleaned)) continue;
    const key = cleaned.toLowerCase();
    if (!seen.has(key)) {
      seen.add(key);
      out.push(cleaned);
    }
  }
  return out;
}

function splitArtistList(raw: string): string[] {
  if (!raw) return [];
  const preCleaned = stripNoiseFromSegment(
    raw.replace(REMIX_OR_MOVIE_BRACKET_RE, ' ')
  );
  if (!preCleaned || isPromotionalOrJunkTag(preCleaned)) return [];
  return preCleaned
    .split(/\s*(?:,|&|\+|\/|\bx\b|\bfeat\.?\b|\bft\.?\b|\bfeaturing\b|\band\b)\s*/i)
    .map((s) => stripNoiseFromSegment(stripRolePrefix(s)))
    .filter((s) => s.length > 0 && !isInvalidArtistToken(s));
}

/**
 * Parses a track's title, artist string, and credit fields to cleanly separate:
 * - cleanTitle (song title ONLY — promotional/quality YouTube tags stripped, never swapped with artist)
 * - primaryArtist (never a promo tag like "8K Video" / "Let's Go" / "Hindi Song" or label/channel)
 * - featuredArtists (e.g., "Tanu Grewal")
 * - producersOrComposers (e.g., "Manni Sandhu")
 * - labelOrChannel (e.g., "Collab Creations")
 */
export function parseTrackEntities(track: Track): ParsedTrackMetadata {
  const rawTitle = (track.title || '').trim();
  const rawArtist = (track.artist || '').trim();
  const rawChannel =
    cleanGenuineText(track.credits?.label) ||
    cleanGenuineText(track.credits?.studio) ||
    '';

  const featured: string[] = [];
  const producers: string[] = [];
  const labels: string[] = [];
  const vocalCandidates: string[] = [];
  const versionOrMovieTags: string[] = [];

  // 1. Parse pipe-delimited YouTube style titles, skipping leading/trailing promo segments!
  // e.g. "New Punjabi Songs 2026 | Unbreakable | Preet Dhillon | 8K Video"
  //   -> meaningful segments: ["Unbreakable", "Preet Dhillon"] -> Title: Unbreakable, Artist: Preet Dhillon
  // e.g. "WANG - SUKHA | TANU GREWAL | MANNI SANDHU | COLLAB CREATIONS"
  //   -> Title: WANG, Artist: SUKHA, Featured: Tanu Grewal, Producer: Manni Sandhu, Label: Collab Creations
  const rawPipeSegments = rawTitle
    .split(/\s*(?:\||｜|┃)\s*/)
    .map((s) => s.trim())
    .filter(Boolean);
  const hasPipeCredits = rawPipeSegments.length >= 2;

  let cleanTitle = rawTitle;

  if (hasPipeCredits) {
    const meaningfulSegments: string[] = [];
    for (const seg of rawPipeSegments) {
      // Extract any remix/movie tag before stripping noise
      let working = seg.replace(REMIX_OR_MOVIE_BRACKET_RE, (_full, inner: string) => {
        if (inner && inner.trim()) {
          versionOrMovieTags.push(inner.trim());
        }
        return ' ';
      });
      working = stripNoiseFromSegment(working);
      if (!working || isPromotionalOrJunkTag(working)) continue;
      if (isRemixOrMovieTag(working)) {
        versionOrMovieTags.push(working);
        continue;
      }
      meaningfulSegments.push(working);
    }

    if (meaningfulSegments.length > 0) {
      // If segment[0] is a known label/channel and segment[1] is the actual title, skip label to labels
      let titleSegIdx = 0;
      if (
        meaningfulSegments.length >= 2 &&
        isLikelyLabelOrChannel(meaningfulSegments[0]) &&
        !isLikelyLabelOrChannel(meaningfulSegments[1])
      ) {
        labels.push(
          formatEntityCasing(
            meaningfulSegments[0].replace(/\s*-\s*topic$/i, '').trim(),
            false
          )
        );
        titleSegIdx = 1;
      }

      cleanTitle = meaningfulSegments[titleSegIdx];
      const trailingSegments = meaningfulSegments.slice(titleSegIdx + 1);

      for (const seg of trailingSegments) {
        if (!seg || isPromotionalOrJunkTag(seg)) continue;
        if (isRemixOrMovieTag(seg)) {
          versionOrMovieTags.push(seg);
        } else if (isLikelyLabelOrChannel(seg)) {
          labels.push(
            formatEntityCasing(seg.replace(/\s*-\s*topic$/i, '').trim(), false)
          );
        } else if (isLikelyProducer(seg)) {
          producers.push(formatEntityCasing(stripRolePrefix(seg), false));
        } else {
          const featSplit = seg.split(/\s+(?:feat\.?|ft\.?|featuring)\s+/i);
          if (featSplit.length > 1) {
            vocalCandidates.push(...splitArtistList(featSplit[0]));
            featured.push(...splitArtistList(featSplit.slice(1).join(', ')));
          } else {
            vocalCandidates.push(...splitArtistList(seg));
          }
        }
      }
    }
  }

  // 2. Extract inline "(feat. X)" / "ft. X" / "(Prod. Y)" / "(From Movie)" / "(Remix)" from cleanTitle
  const featInTitleMatch = cleanTitle.match(
    /[\(\[]?\s*(?:feat\.?|ft\.?|featuring)\s+([^\)\]\-|]+)\s*[\)\]]?/i
  );
  if (featInTitleMatch && featInTitleMatch[1]) {
    featured.push(...splitArtistList(featInTitleMatch[1]));
    cleanTitle = cleanTitle.replace(featInTitleMatch[0], ' ').trim();
  }

  const prodInTitleMatch = cleanTitle.match(
    /[\(\[]?\s*(?:prod\.?|produced by|music by)\s+([^\)\]\-|]+)\s*[\)\]]?/i
  );
  if (prodInTitleMatch && prodInTitleMatch[1]) {
    producers.push(...splitArtistList(prodInTitleMatch[1]));
    cleanTitle = cleanTitle.replace(prodInTitleMatch[0], ' ').trim();
  }

  cleanTitle = cleanTitle.replace(REMIX_OR_MOVIE_BRACKET_RE, (_full, inner: string) => {
    if (inner && inner.trim()) {
      versionOrMovieTags.push(inner.trim());
    }
    return ' ';
  });

  // Strip "(Official Video)", "8K Video", "New Punjabi Songs 2026 :", etc. from title
  cleanTitle = stripNoiseFromSegment(cleanTitle);

  // 3. Handle "Song Title - Primary Artist" vs "Primary Artist - Song Title" accurately
  const dashSplitMatch = cleanTitle.match(/^(.+?)\s+[-–—:]\s+(.+)$/);
  if (dashSplitMatch) {
    const left = stripNoiseFromSegment(dashSplitMatch[1]);
    const right = stripNoiseFromSegment(dashSplitMatch[2]);
    if (left && !right) {
      cleanTitle = left;
    } else if (!left && right) {
      cleanTitle = right;
    } else if (left && right) {
      if (isPromotionalOrJunkTag(left) && !isPromotionalOrJunkTag(right)) {
        cleanTitle = right;
      } else if (isPromotionalOrJunkTag(right) && !isPromotionalOrJunkTag(left)) {
        cleanTitle = left;
      } else {
        const nonLabelRawArtist =
          rawArtist &&
          !isLikelyLabelOrChannel(rawArtist) &&
          !isInvalidArtistToken(rawArtist)
            ? rawArtist
            : '';
        const nonLabelLeadCredit = cleanGenuineText(track.credits?.leadSingers);
        const artistReference = nonLabelRawArtist || nonLabelLeadCredit;

        if (isLikelyLabelOrChannel(left)) {
          labels.push(formatEntityCasing(left, false));
          cleanTitle = right;
        } else if (isLikelyLabelOrChannel(right)) {
          labels.push(formatEntityCasing(right, false));
          cleanTitle = left;
        } else if (isLikelyProducer(right)) {
          producers.push(formatEntityCasing(stripRolePrefix(right), false));
          cleanTitle = left;
        } else {
          const leftMatchesRef = Boolean(
            artistReference && namesMatchLoosely(left, artistReference)
          );
          const rightMatchesRef = Boolean(
            artistReference && namesMatchLoosely(right, artistReference)
          );
          const leftIsKnownArtist = isLikelyKnownArtist(left);
          const rightIsKnownArtist = isLikelyKnownArtist(right);

          if (rightMatchesRef && !leftMatchesRef) {
            cleanTitle = left;
            vocalCandidates.unshift(...splitArtistList(right));
          } else if (leftMatchesRef && !rightMatchesRef) {
            vocalCandidates.unshift(...splitArtistList(left));
            cleanTitle = right;
          } else if (rightIsKnownArtist && !leftIsKnownArtist) {
            cleanTitle = left;
            vocalCandidates.unshift(...splitArtistList(right));
          } else if (leftIsKnownArtist && !rightIsKnownArtist) {
            vocalCandidates.unshift(...splitArtistList(left));
            cleanTitle = right;
          } else if (hasPipeCredits) {
            cleanTitle = left;
            vocalCandidates.unshift(...splitArtistList(right));
          } else if (!rawArtist || isLikelyLabelOrChannel(rawArtist)) {
            const rawLeft = dashSplitMatch[1] || '';
            const rawRight = dashSplitMatch[2] || '';
            const leftHasSongMarkers = SONG_SIDE_UPLOAD_MARKER_RE.test(rawLeft);
            const rightHasSongMarkers = SONG_SIDE_UPLOAD_MARKER_RE.test(rawRight);
            if (rightHasSongMarkers && !leftHasSongMarkers) {
              // e.g. "Afusic - Pal Pal with @Talwiinder (Official Visualiser)"
              vocalCandidates.unshift(...splitArtistList(left));
              cleanTitle = right;
            } else if (leftHasSongMarkers && !rightHasSongMarkers) {
              // e.g. "Pal Pal (Official Visualiser) - Afusic"
              cleanTitle = left;
              vocalCandidates.unshift(...splitArtistList(right));
            } else {
              // Standard YouTube music upload pattern is "Artist - Title"
              vocalCandidates.unshift(...splitArtistList(left));
              cleanTitle = right;
            }
          }
        }
      }
    }
  }

  // 4. Inspect rawArtist string (skipping promo/junk tags like "8K Video", "Let's Go", "Hindi Song")
  const artistSegments = rawArtist
    .split(/\s*(?:\||｜|┃)\s*/)
    .flatMap((part) => {
      const cleanedPart = stripNoiseFromSegment(part);
      if (!cleanedPart || isInvalidArtistToken(cleanedPart)) return [];
      const featParts = cleanedPart.split(/\s+(?:feat\.?|ft\.?|featuring)\s+/i);
      if (featParts.length > 1) {
        featured.push(...splitArtistList(featParts.slice(1).join(', ')));
        return splitArtistList(featParts[0]);
      }
      return splitArtistList(cleanedPart);
    });

  for (const token of artistSegments) {
    if (!token || isInvalidArtistToken(token)) continue;
    if (isLikelyLabelOrChannel(token)) {
      labels.push(
        formatEntityCasing(token.replace(/\s*-\s*topic$/i, '').trim(), false)
      );
    } else if (isLikelyProducer(token)) {
      producers.push(formatEntityCasing(stripRolePrefix(token), false));
    } else {
      vocalCandidates.push(token);
    }
  }

  // 5. Inspect existing track.credits for coSingers / composer / label
  const leadCredit = cleanGenuineText(track.credits?.leadSingers);
  if (leadCredit) {
    for (const token of splitArtistList(leadCredit)) {
      if (isInvalidArtistToken(token)) continue;
      if (isLikelyLabelOrChannel(token)) {
        labels.push(formatEntityCasing(token, false));
      } else if (isLikelyProducer(token)) {
        producers.push(formatEntityCasing(token, false));
      } else {
        vocalCandidates.push(token);
      }
    }
  }

  const coSingersCredit = cleanGenuineText(track.credits?.coSingers);
  if (coSingersCredit) {
    for (const token of splitArtistList(coSingersCredit)) {
      if (isInvalidArtistToken(token)) continue;
      if (isLikelyLabelOrChannel(token)) {
        labels.push(formatEntityCasing(token, false));
      } else if (isLikelyProducer(token)) {
        producers.push(formatEntityCasing(token, false));
      } else {
        featured.push(token);
      }
    }
  }

  const explicitProducerSet = new Set(
    producers.map((p) => p.trim().toLowerCase())
  );
  const explicitVocalLowerSet = new Set(
    vocalCandidates.map((v) => v.trim().toLowerCase())
  );

  const composerCredit = cleanGenuineText(track.credits?.composer);
  if (composerCredit) {
    for (const token of splitArtistList(composerCredit)) {
      if (isInvalidArtistToken(token)) continue;
      if (isLikelyLabelOrChannel(token)) {
        labels.push(formatEntityCasing(token, false));
      } else {
        const formattedComposer = formatEntityCasing(token, true);
        producers.push(formattedComposer);
        if (
          isLikelyProducer(token) &&
          !explicitVocalLowerSet.has(token.trim().toLowerCase())
        ) {
          explicitProducerSet.add(formattedComposer.toLowerCase());
        }
      }
    }
  }

  if (
    rawChannel &&
    !isPromotionalOrJunkTag(rawChannel) &&
    (isLikelyLabelOrChannel(rawChannel) ||
      !vocalCandidates.some((v) => namesMatchLoosely(v, rawChannel)))
  ) {
    labels.push(
      formatEntityCasing(rawChannel.replace(/\s*-\s*topic$/i, '').trim(), false)
    );
  }

  // Dedupe & resolve Primary Artist vs Featured Artists vs Producers vs Label
  const uniqueLabels = dedupeNames(labels);
  const labelSet = new Set(uniqueLabels.map((l) => l.toLowerCase()));

  const uniqueProducers = dedupeNames(producers).filter(
    (p) => !labelSet.has(p.toLowerCase())
  );

  const cleanVocals = dedupeNames(vocalCandidates)
    .filter(
      (v) =>
        (!labelSet.has(v.toLowerCase()) || !isLikelyLabelOrChannel(v)) &&
        !explicitProducerSet.has(v.toLowerCase()) &&
        !isInvalidArtistToken(v)
    )
    .map((v) => formatEntityCasing(v, true));

  const cleanFeaturedList = dedupeNames(featured)
    .filter(
      (f) =>
        !labelSet.has(f.toLowerCase()) &&
        !explicitProducerSet.has(f.toLowerCase()) &&
        !isInvalidArtistToken(f)
    )
    .map((f) => formatEntityCasing(f, true));

  let resolvedTitle = cleanTitle || stripNoiseFromSegment(rawTitle);
  let primaryArtist = cleanVocals[0] || '';
  let combinedFeatured = dedupeNames([
    ...cleanVocals.slice(1),
    ...cleanFeaturedList,
  ]).filter(
    (f) =>
      f.toLowerCase() !== primaryArtist.toLowerCase() &&
      !labelSet.has(f.toLowerCase()) &&
      !explicitProducerSet.has(f.toLowerCase())
  );

  // 6A. Auto-heal previously persisted promo-title swaps!
  // Example: title="New Punjabi Songs 2026" (or "New Punjabi Songs 20..."), artist="Unbreakable", coSingers="Preet Dhillon"
  // Example: title="New Song 2026", artist="Tere Ishq Ki Kasam", label/coSingers="<Real Artist>"
  if (!resolvedTitle || isPromotionalOrJunkTag(resolvedTitle)) {
    // Check if youtubeSearchQuery has a pipe-delimited raw title we can salvage first
    const fallbackSongTitle =
      primaryArtist && !isInvalidArtistToken(primaryArtist)
        ? primaryArtist
        : stripNoiseFromSegment(rawArtist);

    if (fallbackSongTitle && !isPromotionalOrJunkTag(fallbackSongTitle)) {
      resolvedTitle = fallbackSongTitle;
      const nextArtist =
        combinedFeatured[0] ||
        uniqueProducers[0] ||
        uniqueLabels.find(
          (l) => l.toLowerCase() !== fallbackSongTitle.toLowerCase()
        ) ||
        '';
      primaryArtist = nextArtist;
      combinedFeatured = combinedFeatured.filter(
        (f) =>
          f.toLowerCase() !== fallbackSongTitle.toLowerCase() &&
          f.toLowerCase() !== primaryArtist.toLowerCase()
      );
    }
  }

  // 6B. Auto-heal previously persisted Artist/Title swaps
  // e.g., title="SUKHA", artist="WANG", coSingers="TANU GREWAL, SUKHA"
  // e.g., title="Afusic", artist="Pal Pal with @Talwiinder (Official Visualiser)"
  const rawArtistHasUploadMarkers = SONG_SIDE_UPLOAD_MARKER_RE.test(rawArtist);
  const rawTitleHasUploadMarkers = SONG_SIDE_UPLOAD_MARKER_RE.test(rawTitle);
  const swappedByUploadMarkers =
    Boolean(resolvedTitle) &&
    Boolean(primaryArtist) &&
    resolvedTitle.toLowerCase() !== primaryArtist.toLowerCase() &&
    rawArtistHasUploadMarkers &&
    !rawTitleHasUploadMarkers &&
    resolvedTitle.split(/\s+/).length <= 3;

  const titleInFeatured =
    Boolean(resolvedTitle) &&
    combinedFeatured.some(
      (f) => f.toLowerCase() === resolvedTitle.toLowerCase()
    );
  const swappedByKnownArtist =
    Boolean(resolvedTitle) &&
    Boolean(primaryArtist) &&
    primaryArtist !== 'Unknown Artist' &&
    resolvedTitle.toLowerCase() !== primaryArtist.toLowerCase() &&
    isLikelyKnownArtist(resolvedTitle) &&
    !isLikelyKnownArtist(primaryArtist);

  if (titleInFeatured || swappedByKnownArtist || swappedByUploadMarkers) {
    const healedTitle = swappedByUploadMarkers
      ? stripNoiseFromSegment(rawArtist)
      : primaryArtist;
    const healedPrimary = formatEntityCasing(resolvedTitle, true);
    if (healedTitle) {
      resolvedTitle = healedTitle;
      primaryArtist = healedPrimary;
      // Preserve any "@handle" collaborator found inside the swapped song string
      const atMatches = rawArtist.match(/@([A-Za-z][A-Za-z0-9_]{1,30})/g);
      if (atMatches) {
        for (const m of atMatches) {
          const handleName = m.slice(1).trim();
          if (
            handleName &&
            handleName.toLowerCase() !== healedPrimary.toLowerCase() &&
            !combinedFeatured.some(
              (f) => f.toLowerCase() === handleName.toLowerCase()
            )
          ) {
            combinedFeatured.push(handleName);
          }
        }
      }
      combinedFeatured = combinedFeatured.filter(
        (f) =>
          f.toLowerCase() !== healedPrimary.toLowerCase() &&
          f.toLowerCase() !== healedTitle.toLowerCase()
      );
    }
  }

  // 6C. Final safety checks so artist & title slots NEVER show channel/company names, promo/quality tags, or duplicate each other
  if (
    !resolvedTitle ||
    isPromotionalOrJunkTag(resolvedTitle) ||
    isLikelyLabelOrChannel(resolvedTitle)
  ) {
    const cleanOrig = stripNoiseFromSegment(rawTitle);
    const cleanAlbum = stripNoiseFromSegment(track.albumTitle || '');
    resolvedTitle =
      (cleanOrig &&
      !isPromotionalOrJunkTag(cleanOrig) &&
      !isLikelyLabelOrChannel(cleanOrig)
        ? cleanOrig
        : '') ||
      (cleanAlbum &&
      !isPromotionalOrJunkTag(cleanAlbum) &&
      !isLikelyLabelOrChannel(cleanAlbum)
        ? cleanAlbum
        : '') ||
      'Untitled Track';
  }

  if (
    !primaryArtist ||
    isInvalidArtistToken(primaryArtist) ||
    isLikelyLabelOrChannel(primaryArtist) ||
    primaryArtist.toLowerCase() === resolvedTitle.toLowerCase()
  ) {
    primaryArtist =
      combinedFeatured.find(
        (f) =>
          !isInvalidArtistToken(f) &&
          !isLikelyLabelOrChannel(f) &&
          f.toLowerCase() !== resolvedTitle.toLowerCase()
      ) ||
      uniqueProducers.find(
        (p) =>
          !isInvalidArtistToken(p) &&
          !isLikelyLabelOrChannel(p) &&
          p.toLowerCase() !== resolvedTitle.toLowerCase()
      ) ||
      '';
  }

  if (!primaryArtist) {
    const cleanedRawArtist = stripNoiseFromSegment(
      rawArtist.replace(/\s*-\s*topic$/i, '').trim()
    );
    if (
      cleanedRawArtist &&
      !isInvalidArtistToken(cleanedRawArtist) &&
      !isLikelyLabelOrChannel(cleanedRawArtist) &&
      cleanedRawArtist.toLowerCase() !== resolvedTitle.toLowerCase()
    ) {
      primaryArtist = formatEntityCasing(cleanedRawArtist, true);
    } else {
      primaryArtist = 'Featured Artist';
    }
  }

  const primaryLower = primaryArtist.toLowerCase();
  const titleLower = resolvedTitle.toLowerCase();

  combinedFeatured = combinedFeatured.filter(
    (f) =>
      !isInvalidArtistToken(f) &&
      f.toLowerCase() !== primaryLower &&
      f.toLowerCase() !== titleLower &&
      !labelSet.has(f.toLowerCase()) &&
      !explicitProducerSet.has(f.toLowerCase())
  );

  // Filter producers so label isn't duplicated
  const filteredProducers = uniqueProducers.filter(
    (p) => !labelSet.has(p.toLowerCase()) && !isInvalidArtistToken(p)
  );

  // Label/Channel shouldn't repeat primaryArtist unless it's genuinely an official label
  const primaryLabel =
    uniqueLabels.find((l) => l.toLowerCase() !== primaryLower) ||
    uniqueLabels[0] ||
    '';

  // 6D. Canonical artist-credit guard for widely misattributed tracks (e.g. Ranjha, Raanjhan)
  const normTitleForCredit = resolvedTitle.trim().toLowerCase();
  if (
    /^ranjha(?:\s*\(from\s+["']?shershaah["']?\))?$/i.test(normTitleForCredit) &&
    !/b\s*praak|jasleen\s*royal/i.test(
      `${primaryArtist} ${combinedFeatured.join(' ')}`
    )
  ) {
    primaryArtist = 'B Praak';
    combinedFeatured = ['Jasleen Royal'];
  } else if (
    /^raanjhan(?:\s*\(from\s+["']?do\s+patti["']?\))?$/i.test(normTitleForCredit) &&
    !/sachet|parampara/i.test(`${primaryArtist} ${combinedFeatured.join(' ')}`)
  ) {
    primaryArtist = 'Sachet-Parampara';
    combinedFeatured = ['Parampara Tandon'];
  }

  const displayArtistLine =
    combinedFeatured.length > 0
      ? `${primaryArtist} feat. ${combinedFeatured.join(', ')}`
      : primaryArtist;

  const formattedTitle = formatCleanTrackTitle(resolvedTitle);

  return {
    cleanTitle: formattedTitle,
    primaryArtist,
    featuredArtists: combinedFeatured,
    producersOrComposers: filteredProducers,
    labelOrChannel: primaryLabel,
    displayArtistLine,
    versionOrMovieTag: versionOrMovieTags[0] || undefined,
  };
}

const PRESERVED_TITLE_ACRONYMS = new Set<string>([
  'G.O.A.T.',
  'G.O.A.T',
  'DJ',
  'MC',
  'UK',
  'USA',
  'II',
  'III',
  'IV',
  'EP',
  'FM',
  'OST',
  'VIP',
  'NYC',
  'LA',
  'XO',
  'R&B',
  'GNX',
]);

const MINOR_TITLE_WORDS = new Set<string>([
  'a',
  'an',
  'the',
  'and',
  'or',
  'of',
  'to',
  'in',
  'on',
  'for',
  'with',
  'by',
  'at',
  'from',
  'de',
  'ki',
  'ka',
  'ke',
  'se',
  're',
]);

/**
 * Converts noisy ALL-CAPS track titles (e.g. "GULABI SHARARA", "WAVY", "RUSSIAN BANDANA")
 * into crisp Title Case while preserving intentional acronyms ("G.O.A.T.", "DJ", "UK")
 * and already mixed-case titles.
 */
export function formatCleanTrackTitle(raw: string): string {
  const cleaned = (raw || '')
    .replace(NOISE_BRACKET_RE, ' ')
    .replace(INLINE_NOISE_PHRASE_RE, ' ')
    .replace(/\b(?:60\s*fps|30\s*fps|4k|8k|uhd|1080p)\b/gi, ' ')
    .replace(/\s+/g, ' ')
    .replace(/^[\s\-–—:|•]+|[\s\-–—:|•]+$/g, '')
    .trim();

  if (!cleaned) return '';

  const lettersOnly = cleaned.replace(/[^A-Za-z]/g, '');
  if (!lettersOnly) return cleaned;

  const isAllUpper =
    lettersOnly.length >= 2 && lettersOnly === lettersOnly.toUpperCase();
  const isAllLower =
    lettersOnly.length >= 3 && lettersOnly === lettersOnly.toLowerCase();

  if (!isAllUpper && !isAllLower) {
    return cleaned;
  }

  // Keep short dotted acronyms like "G.O.A.T." intact
  if (PRESERVED_TITLE_ACRONYMS.has(cleaned.toUpperCase())) {
    return cleaned.toUpperCase();
  }

  const words = cleaned.split(' ');
  return words
    .map((word, idx) => {
      const upper = word.toUpperCase();
      if (PRESERVED_TITLE_ACRONYMS.has(upper)) return upper;
      if (/^[0-9]+$/.test(word)) return word;
      // Preserve punctuation wrapper (e.g. "(Pull" or "This)")
      return word.replace(/[A-Za-z]+(?:'[A-Za-z]+)?/g, (token) => {
        const tokenUpper = token.toUpperCase();
        if (PRESERVED_TITLE_ACRONYMS.has(tokenUpper)) return tokenUpper;
        const tokenLower = token.toLowerCase();
        if (idx > 0 && idx < words.length - 1 && MINOR_TITLE_WORDS.has(tokenLower)) {
          return tokenLower;
        }
        return tokenLower.charAt(0).toUpperCase() + tokenLower.slice(1);
      });
    })
    .join(' ');
}

/**
 * Normalizes a Track's display title & artist fields cleanly before rendering
 * or ranking across Explore, Recommendations, Auto-Mix shelves, and Search.
 */
export function sanitizeTrackMetadata(track: Track): Track {
  const parsed = parseTrackEntities(track);
  const rawTitle = (track.title || '').trim();
  const rawArtist = (track.artist || '').trim();
  const rawDev = (track.devanagariTitle || '').trim();

  const rawArtistHasNoise =
    !rawArtist ||
    /[|｜┃]/.test(rawArtist) ||
    INLINE_NOISE_PHRASE_RE.test(rawArtist) ||
    isPromotionalOrJunkTag(rawArtist) ||
    isInvalidArtistToken(rawArtist) ||
    isLikelyLabelOrChannel(rawArtist);
  INLINE_NOISE_PHRASE_RE.lastIndex = 0;

  // Preserve clean multi-artist duet credits (e.g. "Priyanka Meher ft. Rongpaz", "Pritam & Arijit Singh")
  // when rawArtist is clean and already led by parsed.primaryArtist.
  const rawArtistPreservesCleanDuet =
    !rawArtistHasNoise &&
    Boolean(parsed.primaryArtist) &&
    rawArtist.toLowerCase() !== parsed.cleanTitle.toLowerCase() &&
    rawArtist.toLowerCase().includes(parsed.primaryArtist.toLowerCase()) &&
    /(?:\s+(?:&|ft\.?|feat\.?|featuring|x)\s+|,\s*)/i.test(rawArtist);

  const resolvedArtist = rawArtistPreservesCleanDuet
    ? rawArtist
    : parsed.primaryArtist &&
        parsed.primaryArtist !== 'Unknown Artist' &&
        !isLikelyLabelOrChannel(parsed.primaryArtist)
      ? parsed.primaryArtist
      : rawArtistHasNoise
        ? 'Featured Artist'
        : rawArtist;

  const needsTitleUpdate =
    Boolean(parsed.cleanTitle) && parsed.cleanTitle !== rawTitle;
  const needsArtistUpdate =
    Boolean(resolvedArtist) &&
    resolvedArtist !== 'Featured Artist' &&
    resolvedArtist !== rawArtist;
  const rawArtistIsJunk =
    rawArtistHasNoise ||
    rawArtist.toLowerCase() === parsed.cleanTitle.toLowerCase();
  const devIsDirtyCopy =
    !rawDev ||
    rawDev.toLowerCase() === rawTitle.toLowerCase() ||
    isPromotionalOrJunkTag(rawDev) ||
    INLINE_NOISE_PHRASE_RE.test(rawDev);
  // Reset lastIndex on global regex
  INLINE_NOISE_PHRASE_RE.lastIndex = 0;

  if (!needsTitleUpdate && !needsArtistUpdate && !rawArtistIsJunk && !devIsDirtyCopy) {
    return track;
  }

  return {
    ...track,
    title: parsed.cleanTitle || track.title,
    devanagariTitle: devIsDirtyCopy
      ? parsed.cleanTitle || track.title
      : track.devanagariTitle,
    artist: resolvedArtist,
  };
}

/**
 * Verifies a track has a genuine, clean song title and artist name — never a raw
 * upload channel/company name (e.g. "1Music Company"), promotional upload suffix,
 * or empty placeholder.
 */
export function hasCleanTrackIdentity(track: Track | null | undefined): boolean {
  if (!track) return false;
  const parsed = parseTrackEntities(track);
  const title = (parsed.cleanTitle || '').trim();
  const artist = (parsed.primaryArtist || '').trim();
  if (
    !title ||
    title === 'Untitled Track' ||
    isPromotionalOrJunkTag(title) ||
    isLikelyLabelOrChannel(title)
  ) {
    return false;
  }
  if (
    !artist ||
    artist === 'Featured Artist' ||
    artist === 'Unknown Artist' ||
    artist === 'Artist' ||
    isInvalidArtistToken(artist) ||
    isLikelyLabelOrChannel(artist)
  ) {
    return false;
  }
  return true;
}

/**
 * Builds clean, non-duplicated, non-placeholder structured credits for Now Playing.
 */
export function buildStructuredCredits(
  track: Track,
  parsed: ParsedTrackMetadata
): StructuredCreditRow[] {
  const rows: StructuredCreditRow[] = [];

  if (
    parsed.primaryArtist &&
    parsed.primaryArtist !== 'Unknown Artist' &&
    parsed.primaryArtist !== 'Featured Artist' &&
    !isInvalidArtistToken(parsed.primaryArtist)
  ) {
    rows.push({
      label: 'Lead Vocals',
      value: parsed.primaryArtist,
    });
  }

  if (parsed.featuredArtists.length > 0) {
    rows.push({
      label: 'Featured Artists',
      value: parsed.featuredArtists.join(', '),
    });
  }

  const lyricist = cleanGenuineText(track.credits?.lyricist);
  if (
    lyricist &&
    !isLikelyLabelOrChannel(lyricist) &&
    !isInvalidArtistToken(lyricist) &&
    lyricist.toLowerCase() !== 'traditional / original'
  ) {
    rows.push({
      label: 'Lyricist',
      value: lyricist,
    });
  }

  const composers = dedupeNames(parsed.producersOrComposers).filter(
    (c) =>
      c.toLowerCase() !== parsed.labelOrChannel.toLowerCase() &&
      (parsed.producersOrComposers.length > 0 ||
        c.toLowerCase() !== parsed.primaryArtist.toLowerCase())
  );
  // Only show Composer/Producer if distinct from Lead Vocals OR explicitly a producer
  const meaningfulComposers = composers.filter(
    (c) =>
      c.toLowerCase() !== parsed.primaryArtist.toLowerCase() ||
      isLikelyProducer(c)
  );
  if (meaningfulComposers.length > 0) {
    rows.push({
      label: 'Composer / Producer',
      value: meaningfulComposers.join(', '),
    });
  }

  if (parsed.labelOrChannel && !isPromotionalOrJunkTag(parsed.labelOrChannel)) {
    rows.push({
      label: 'Label / Channel',
      value: parsed.labelOrChannel,
    });
  }

  return rows;
}

/**
 * Strict, verified artist matcher — prevents matching unrelated artists via loose substrings
 * or reusing wrong portraits.
 */
export function matchVerifiedCatalogArtist(
  artistName: string,
  trackArtistId: string | undefined,
  artistPool: ArtistProfile[]
): ArtistProfile | null {
  const isGenericId =
    !trackArtistId ||
    trackArtistId === 'new-wave-2026' ||
    trackArtistId.startsWith('artist-') ||
    trackArtistId.startsWith('regional-collective-');

  if (!isGenericId) {
    const byId = artistPool.find((a) => a.id === trackArtistId);
    if (byId) {
      // Double-check the ID actually corresponds to this artist name (prevents stale artistId mismatches)
      const normA = artistName.trim().toLowerCase();
      const normById = byId.name.trim().toLowerCase();
      if (
        !normA ||
        normA === normById ||
        normA.includes(normById) ||
        normById.includes(normA)
      ) {
        return byId;
      }
    }
  }

  const target = (artistName || '').trim().toLowerCase();
  if (
    !target ||
    target === 'unknown artist' ||
    target === 'featured artist' ||
    isInvalidArtistToken(target)
  ) {
    return null;
  }

  // 1. Exact full name match
  const exact = artistPool.find(
    (a) =>
      a.name.trim().toLowerCase() === target ||
      (a.devanagariName && a.devanagariName.trim().toLowerCase() === target)
  );
  if (exact) return exact;

  // 2. Exact keyword match (full word match, min length 4)
  const escaped = target.replace(/[.*+?^${}()|[\]\\]/g, '\\$&');
  const targetBoundaryRe = new RegExp(`\\b${escaped}\\b`, 'i');

  const kwMatch = artistPool.find((a) => {
    const nameLower = a.name.trim().toLowerCase();
    if (nameLower.length >= 4 && targetBoundaryRe.test(nameLower)) {
      return nameLower.split(/\s+/).length === target.split(/\s+/).length;
    }
    return a.searchKeywords.some((kw) => kw.trim().toLowerCase() === target);
  });

  return kwMatch || null;
}

export function getArtistInitials(name: string): string {
  const words = (name || '')
    .trim()
    .split(/\s+/)
    .filter((w) => /[a-zA-Z0-9\u0900-\u0D7F]/.test(w));
  if (words.length === 0) return 'KF';
  if (words.length === 1) return words[0].slice(0, 2).toUpperCase();
  return `${words[0][0]}${words[1][0]}`.toUpperCase();
}
