export type EraType = 'Golden Classics' | '2000s Revival' | 'Modern Indie';
export type RegionType = 'Garhwali' | 'Kumaoni' | 'Jaunsari';
export type LanguageGroup = 'pahadi' | 'other';
export type LanguageMode = 'pahadi' | 'other';
export type LanguageId = string;
export type LanguageType = LanguageId;
export type TrackRegion = RegionType | LanguageId;
export type TrackLicenseType =
  | 'CC0'
  | 'CC-BY'
  | 'CC-BY-NC'
  | 'Artist-Approved'
  | 'YouTube-Stream'
  | 'Unknown';
export type DiscoveryMood =
  | 'Trending'
  | 'Night Drive'
  | 'Chill & Soul'
  | 'Workout & Hype'
  | 'Romantic'
  | 'Focus';

export type TrackEnergy = 'low' | 'medium' | 'high';
export type AlbumKind = 'Album' | 'EP' | 'Single';

export type MoodType =
  | 'wedding'
  | 'khuded'
  | 'roadtrip'
  | 'jagar'
  | 'cassette-90s'
  | DiscoveryMood;

export type RadioStationId = string;

export interface RadioStation {
  id: RadioStationId;
  name: string;
  devanagariName: string;
  subtitle: string;
  frequency: string;
  regionTag: string;
  languageId?: LanguageId;
  languageLabel?: string;
  searchQuery?: string;
  coverVideoId?: string;
  isDynamicFallback?: boolean;
}

export const RADIO_STATIONS: RadioStation[] = [
  {
    id: 'all-devbhoomi',
    name: 'All Devbhoomi 104.8 FM',
    devanagariName: 'संपूर्ण देवभूमि रेडियो',
    subtitle: 'Non-stop curation of Garhwali, Kumaoni & Jaunsari gems',
    frequency: '104.8 FM',
    regionTag: 'Uttarakhand',
  },
  {
    id: 'garhwali-classics',
    name: 'Garhwali सदाबहार Radio',
    devanagariName: 'गढ़वाली सदाबहार',
    subtitle: 'Narendra Singh Negi, Pritam Bhartwan, Meena Rana & 90s Cassettes',
    frequency: '98.4 FM',
    regionTag: 'Garhwal',
  },
  {
    id: 'kumaoni-jhora',
    name: 'Kumaoni Jhora & Chanchari',
    devanagariName: 'कुमाऊँनी झोड़ा व चांचरी',
    subtitle: 'Late Pappu Karki, Mohan Upreti, Inder Arya & Kumaoni Hits',
    frequency: '101.2 FM',
    regionTag: 'Kumaon',
  },
  {
    id: 'modern-indie',
    name: 'Modern Pahadi Indie & 2026 Drops',
    devanagariName: 'आधुनिक पहाड़ी इंडी',
    subtitle: 'Priyanka Meher, Pandavaas, Amit Saagar & 2025–2026 Releases',
    frequency: '106.5 FM',
    regionTag: 'Contemporary',
  },
  {
    id: 'jagar-devotional',
    name: 'Sacred Jagar & Maangal',
    devanagariName: 'जागर एवं मंगल गीत',
    subtitle: 'Dhol Sagar, Jeetu Bagdwal, Maangal & Devotional Folk',
    frequency: '94.3 FM',
    regionTag: 'Spiritual',
  },
];

export interface ArtistProfile {
  id: string;
  name: string;
  devanagariName: string;
  region: TrackRegion;
  language?: LanguageType;
  languageId?: LanguageId;
  languageGroup?: LanguageGroup;
  languageLabel?: string;
  dialect?: string;
  origin?: string;
  roleTitle: string;
  bio: string;
  photoVideoId: string;
  photoUrl?: string;
  monogram: string;
  searchKeywords: string[];
  channelUrl?: string;
}

export const ARTISTS: ArtistProfile[] = [
  {
    id: 'priyanka-meher',
    name: 'Priyanka Meher',
    devanagariName: 'प्रियंका महर',
    region: 'Garhwali',
    roleTitle: 'Contemporary Pahadi Indie & Folk Fusion Icon',
    bio: 'Leading voice of modern Uttarakhandi indie-folk, blending Garhwali and Kumaoni melodies with acoustic guitar, ukulele, and rap collaborations.',
    photoVideoId: 'Q2qgdDjxCcA',
    monogram: 'PM',
    searchKeywords: ['Priyanka Meher', 'UK Rapi Boy', 'Vivek Nautiyal', 'Rongpaz'],
  },
  {
    id: 'narendra-singh-negi',
    name: 'Narendra Singh Negi',
    devanagariName: 'नरेंद्र सिंह नेगी',
    region: 'Garhwali',
    roleTitle: 'Garhwal Ratna • Living Legend of Uttarakhand Folk Poetry',
    bio: 'Revered across Uttarakhand as "Negi Da", his poetic mastery over five decades defined modern Garhwali Lok Geet, Khuded ballads, and cultural consciousness.',
    photoVideoId: 'JnLqkI-88Qo',
    monogram: 'NN',
    searchKeywords: ['Narendra Singh Negi', 'Negi Da'],
  },
  {
    id: 'pappu-karki',
    name: 'Late Pappu Karki',
    devanagariName: 'स्व. पप्पू कार्की',
    region: 'Kumaoni',
    roleTitle: 'Golden Voice of Pithoragarh & Kumaoni Chanchari',
    bio: 'Immortalized Kumaoni Chanchari and Nyoli with electrifying stage presence and soulful classics from Fwa Baga Re to Teri Rangyali Pichhodi.',
    photoVideoId: '6jMJCe2_9Vk',
    monogram: 'PK',
    searchKeywords: ['Pappu Karki', 'Late Pappu Karki'],
  },
  {
    id: 'inder-arya',
    name: 'Inder Arya',
    devanagariName: 'इंदर आर्या',
    region: 'Kumaoni',
    roleTitle: 'Global Kumaoni Dance-Folk Star',
    bio: 'Brought Kumaoni folk beats to hundreds of millions worldwide with viral anthems like Gulabi Sharara, Heera Han Ya Na, and Sawri Sawri.',
    photoVideoId: '4cw3x0tU-pk',
    monogram: 'IA',
    searchKeywords: ['Inder Arya'],
  },
  {
    id: 'pandavaas',
    name: 'Pandavaas',
    devanagariName: 'पांडवास',
    region: 'Garhwali',
    roleTitle: 'Cinematic Uttarakhand Folk Collective',
    bio: 'Founded by the Dobhal brothers in Dehradun, pioneering cinematic 4K folk storytelling and orchestral arrangements of ancient Uttarakhandi oral epics.',
    photoVideoId: 'm2E_0XLNLLw',
    monogram: 'PV',
    searchKeywords: ['Pandavaas', 'Ishan Dobhal'],
  },
  {
    id: 'pritam-bhartwan',
    name: 'Pritam Bhartwan',
    devanagariName: 'प्रीतम भरतवाण',
    region: 'Garhwali',
    roleTitle: 'Padma Shri • Jagar Samrat & Dhol Sagar Custodian',
    bio: 'Awarded the Padma Shri for preserving Uttarakhand’s ancient Jagar ritual chants, Dhol Sagar rhythms, and evergreen Garhwali folk songs.',
    photoVideoId: 'dTFiRCnj2Sc',
    monogram: 'PB',
    searchKeywords: ['Pritam Bhartwan'],
  },
  {
    id: 'meena-rana',
    name: 'Meena Rana',
    devanagariName: 'मीना राणा',
    region: 'Garhwali',
    roleTitle: 'Nightingale of Uttarakhand • 2,000+ Recorded Songs',
    bio: 'The most prolific female vocalist in Uttarakhandi history, cherished across both Garhwal and Kumaon for her crystalline expression.',
    photoVideoId: 'cAwBEaKahQs',
    monogram: 'MR',
    searchKeywords: ['Meena Rana'],
  },
  {
    id: 'amit-saagar',
    name: 'Amit Saagar',
    devanagariName: 'अमित सागर',
    region: 'Garhwali',
    roleTitle: 'Folk-Rock Pioneer & Chaitwal Revivalist',
    bio: 'Fused traditional brass Ransingha and Dhol-Damau with contemporary studio production in anthems like Chaita Ki Chaitwal and Sadi Ko Sapako.',
    photoVideoId: 'qhJ2htuDjlg',
    monogram: 'AS',
    searchKeywords: ['Amit Saagar'],
  },
  {
    id: 'mohan-upreti-kalpana',
    name: 'Mohan Upreti & Kalpana Chauhan',
    devanagariName: 'मोहन उप्रेती एवं कल्पना चौहान',
    region: 'Kumaoni',
    roleTitle: 'Architects of Bedu Pako & Evergreen Heritage',
    bio: 'From Mohan Upreti and Brijendra Lal Sah’s 1952 Almora masterpiece Bedu Pako to Kalpana Chauhan’s iconic stage and studio renditions.',
    photoVideoId: 'qJO9LL_KofY',
    monogram: 'MU',
    searchKeywords: ['Mohan Upreti', 'Brijendra Lal Sah', 'Kalpana Chauhan'],
  },
  {
    id: 'new-wave-2026',
    name: '2026 New Wave Collective',
    devanagariName: '२०२६ नयी पीढ़ी कलाकार',
    region: 'Garhwali',
    roleTitle: 'Mukesh Rawat, Meghna Chandra, Anurag Kant, Pammy Nawal & Suri Sajwan',
    bio: 'Rising creators shaping the 2025–2026 soundscape of Uttarakhand across Dehradun, Almora, Pauri, and Haldwani.',
    photoVideoId: 'A4tzOVhGGpc',
    monogram: '26',
    searchKeywords: [
      'Mukesh Rawat',
      'Meghna Chandra',
      'Himanshu Arya',
      'Bhawana Kandpal',
      'Anurag Kant',
      'Mashakbeen',
      'Pammy Nawal',
      'Suri Sajwan',
      'Mahesh Kumar',
      'Mamta Arya',
    ],
  },
  {
    id: 'hira-singh-rana',
    name: 'Hira Singh Rana',
    devanagariName: 'हीरा सिंह राणा',
    region: 'Garhwali',
    roleTitle: 'Iconic Folk Poet & Social Voice of Garhwal',
    bio: 'Renowned for profound social commentary and melodic Garhwali folk anthems addressing mountain migration, unity, and Uttarakhand culture.',
    photoVideoId: 'Kub8sqAq9FA',
    monogram: 'HR',
    searchKeywords: ['Hira Singh Rana', 'Heera Singh Rana'],
  },
  {
    id: 'chander-singh-rahi',
    name: 'Chander Singh Rahi',
    devanagariName: 'चंदर सिंह राही',
    region: 'Garhwali',
    roleTitle: 'Legendary Archivist & Custodian of Traditional Folk',
    bio: 'Dedicated his entire life to archiving over 500 traditional folk songs, ballads, and folk forms of Garhwal and Kumaon.',
    photoVideoId: 'SyToSKGVo68',
    monogram: 'CR',
    searchKeywords: ['Chander Singh Rahi'],
  },
  {
    id: 'basanti-bisht',
    name: 'Basanti Bisht',
    devanagariName: 'बांती बिष्ट',
    region: 'Garhwali',
    roleTitle: 'Padma Shri • First Female Jagar Singer',
    bio: 'Pioneered female exposition of sacred Jagar ritual chants, earning the Padma Shri for her spiritual dedication to Uttarakhand musical heritage.',
    photoVideoId: 'Ti9klGxvl6A',
    monogram: 'BB',
    searchKeywords: ['Basanti Bisht'],
  },
  {
    id: 'girish-sundriyal',
    name: 'Girish Sundriyal',
    devanagariName: 'गिरीश सुंदरियाल',
    region: 'Garhwali',
    roleTitle: 'Melodic Voice of Garhwali Romantics & Ballads',
    bio: 'Celebrated for emotive vocal renditions and evergreen duet hits that captured the hearts of generations across Uttarakhand.',
    photoVideoId: '',
    monogram: 'GS',
    searchKeywords: ['Girish Sundriyal'],
  },
  {
    id: 'anisha-ranghar',
    name: 'Anisha Ranghar',
    devanagariName: 'अनिषा रंगढ़',
    region: 'Garhwali',
    roleTitle: 'Contemporary Folk Pop & Wedding Anthems Star',
    bio: 'Viral sensation known for high-energy wedding and folk-pop tracks that dominate modern celebrations across Dehradun and Delhi.',
    photoVideoId: 'ekPAcX-QwZA',
    monogram: 'AR',
    searchKeywords: ['Anisha Ranghar'],
  },
  {
    id: 'pawandeep-rajan',
    name: 'Pawandeep Rajan',
    devanagariName: 'पवनदीप राजन',
    region: 'Kumaoni',
    roleTitle: 'Champawat-Born Uttarakhand Cultural Ambassador & Multi-Instrumentalist',
    bio: 'Celebrated vocalist and multi-instrumentalist from Champawat, Kumaon who brought Uttarakhandi folk melodies, Chholiya rhythms, and Pahadi acoustic sessions to national and global stages.',
    photoVideoId: '9C1jDCrULwo',
    monogram: 'PR',
    searchKeywords: ['Pawandeep Rajan', 'Pawandeep Rajan Pahadi', 'Champawat'],
  },
];

export interface GlossaryItem {
  word: string;
  devanagari: string;
  dialect: string;
  literal: string;
  culturalContext: string;
}

export interface InstrumentRole {
  instrument: string;
  role: string;
}

export interface MediaAppearance {
  category:
    | 'Artist Interviews & Podcasts'
    | 'Live Stage & Kautik Performances'
    | 'Making-Of & Covers';
  title: string;
  channel: string;
  contextNote: string;
  youtubeId?: string;
  searchQuery: string;
}

export interface GroundedSource {
  title: string;
  uri: string;
}

export interface Album {
  id: string;
  title: string;
  devanagariTitle: string;
  artist: string;
  releaseYear: string;
  era: EraType;
  region: RegionType;
  label: string;
  coverYoutubeId: string;
  linerNotes: string;
  culturalLegacy: string;
}

export interface Track {
  id: string;
  title: string;
  devanagariTitle: string;
  artist: string;
  artistId: string;
  albumId: string;
  albumTitle: string;
  album?: string;
  albumType?: AlbumKind;
  trackNumber?: number;
  releaseYear: string;
  releaseYearNumber?: number;
  releaseDate?: string;
  publishedAt?: number;
  releaseDateTag?: string;
  isLatestRelease?: boolean;
  addedAt?: number;
  valley: string;
  era: EraType;
  region: TrackRegion;
  language?: LanguageType;
  languageId?: LanguageId;
  languageGroup?: LanguageGroup;
  languageLabel?: string;
  dialect?: string;
  folkForm: string;
  instruments: string[];
  youtubeId: string;
  /** Optional official music video YouTube ID shown via Now Playing Audio/Video switch */
  youtubeVideoId?: string;
  /** Optional start offset in seconds aligning the music video with the audio track */
  videoOffset?: number;
  audioUrl?: string;
  audioSource?: 'cc0-starter' | 'audius' | 'archive' | 'stream';
  license?: TrackLicenseType | string;
  licenseUrl?: string;
  artistChannelUrl?: string;
  allowOffline?: boolean;
  sourceName?: string;
  sourceUrl?: string;
  thumbnailUrl?: string;
  durationSeconds: number;
  subgenre?: string;
  moods: MoodType[];
  discoveryMoods?: DiscoveryMood[];
  energy?: TrackEnergy;
  isTrending?: boolean;
  similarArtists?: string[];
  culturalNote: string;
  lyrics: {
    devanagari: string[];
    romanized: string[];
    meaning: string[];
  };
  credits: {
    leadSingers: string;
    coSingers: string;
    lyricist: string;
    composer: string;
    arranger: string;
    studio: string;
    label: string;
    director: string;
    cast: string;
  };
  behindTheScenes: {
    originAndInspiration: string;
    makingAndAnecdotes: string;
  };
  glossary: GlossaryItem[];
  musicology: {
    folkFormDescription: string;
    bpm: number;
    taal: string;
    raagInfluence: string;
    instrumentRoles: InstrumentRole[];
  };
  mediaAppearances: MediaAppearance[];
  sources?: GroundedSource[];
  isCustom?: boolean;
  isInternetDiscovered?: boolean;
  previewUrl?: string;
  youtubeSearchQuery?: string;
  itunesTrackId?: number;
  isPodcast?: boolean;
  podcastShowId?: string;
  showTitle?: string;
  showNotes?: string;
  pubDate?: string;
  episodeUrl?: string;
}

export const QUICK_PHONETIC_CHIPS = [
  'Hey Darji Dida',
  'Roop Ku Mantar',
  'Bedu Pako',
  'Gulabi Sharara',
  'Chaita Ki Chaitwal',
  'Fwa Baga Re',
  'Thando Re Thando',
];

export const ALBUMS: Album[] = [
  {
    id: 'album-2026-drops',
    title: '2025–2026 Fresh Pahadi Drops',
    devanagariTitle: '२०२५–२०२६ नए पहाड़ी गीत',
    artist: 'Priyanka Meher, Mukesh Rawat, Meghna Chandra & Anurag Kant',
    releaseYear: '2025–2026',
    era: 'Modern Indie',
    region: 'Garhwali',
    label: 'Contemporary Uttarakhand Collective',
    coverYoutubeId: 'A4tzOVhGGpc',
    linerNotes:
      'The newest wave of Garhwali and Kumaoni releases from 2025–2026, blending authentic Masakbeen, Hurka, and Bansuri with modern indie production.',
    culturalLegacy:
      'Defines the sound of young Uttarakhand across streaming platforms and mountain road trips.',
  },
  {
    id: 'album-negi-cassettes',
    title: 'Narendra Singh Negi — Golden Cassettes',
    devanagariTitle: 'नेगी दा सदाबहार कैसेट संग्रह',
    artist: 'Narendra Singh Negi',
    releaseYear: '1986–2005',
    era: 'Golden Classics',
    region: 'Garhwali',
    label: 'Rama Cassettes & T-Series Regional',
    coverYoutubeId: 'JnLqkI-88Qo',
    linerNotes:
      'Poetic realism, nature ballads, and Khuded melodies from Garhwal Ratna Narendra Singh Negi.',
    culturalLegacy:
      'Played in every home and bus route from Rishikesh to Badrinath and Pauri.',
  },
  {
    id: 'album-pappu-karki-gold',
    title: 'Pappu Karki — Kumaoni Gems',
    devanagariTitle: 'पप्पू कार्की — कुमाऊँनी धरोहर',
    artist: 'Late Pappu Karki',
    releaseYear: '2006–2018',
    era: '2000s Revival',
    region: 'Kumaoni',
    label: 'PK Music & Neelam Cassettes',
    coverYoutubeId: '6jMJCe2_9Vk',
    linerNotes:
      'Soul-stirring Kumaoni Chanchari, Kautik fair anthems, and romantic ballads by the late legend Pappu Karki.',
    culturalLegacy:
      'Forever etched in the hearts of Kumaon and the entire Uttarakhandi diaspora.',
  },
  {
    id: 'album-inder-arya-hits',
    title: 'Inder Arya — Kumaoni Celebrations',
    devanagariTitle: 'इंदर आर्या — कुमाऊँनी उत्सव',
    artist: 'Inder Arya',
    releaseYear: '2021–2025',
    era: 'Modern Indie',
    region: 'Kumaoni',
    label: 'Kumaon Records',
    coverYoutubeId: '4cw3x0tU-pk',
    linerNotes:
      'High-energy wedding and festival dance hits powered by Hurka and Dholak rhythms.',
    culturalLegacy:
      'Propelled Kumaoni dance music onto global charts and international reels.',
  },
  {
    id: 'album-pandavaas-time',
    title: 'Pandavaas — Time Machine & Epics',
    devanagariTitle: 'पांडवास — लोक गाथा एवं समय चक्र',
    artist: 'Pandavaas',
    releaseYear: '2017–2025',
    era: 'Modern Indie',
    region: 'Garhwali',
    label: 'Pandavaas Creations',
    coverYoutubeId: 'm2E_0XLNLLw',
    linerNotes:
      'Cinematic folk-symphonic works honoring Ghughuti Basuti, Rādhā, Jeetu Bagdwal, Myoladi, and Maangal.',
    culturalLegacy:
      'Elevated Uttarakhand regional music to international film-score standards.',
  },
  {
    id: 'album-heritage-legends',
    title: 'Pritam Bhartwan, Meena Rana & Heritage',
    devanagariTitle: 'प्रीतम भरतवाण, मीना राणा एवं विरासत',
    artist: 'Pritam Bhartwan, Meena Rana, Amit Saagar & Mohan Upreti',
    releaseYear: '1952–2024',
    era: 'Golden Classics',
    region: 'Garhwali',
    label: 'Devbhoomi Archival Treasury',
    coverYoutubeId: 'dTFiRCnj2Sc',
    linerNotes:
      'Foundational recordings spanning Bedu Pako, Laadi Betuli, O Sahiba, and Chaita Ki Chaitwal.',
    culturalLegacy:
      'The pillars of Uttarakhand’s musical identity.',
  },
];

function createRichTrack(params: {
  id: string;
  title: string;
  devanagariTitle: string;
  artist: string;
  artistId: string;
  albumId: string;
  albumTitle: string;
  releaseYear: string;
  releaseDateTag?: string;
  isLatestRelease?: boolean;
  valley: string;
  era: EraType;
  region: RegionType;
  folkForm: string;
  instruments: string[];
  youtubeId: string;
  durationSeconds: number;
  moods: MoodType[];
  culturalNote: string;
  lyrics: {
    devanagari: string[];
    romanized: string[];
    meaning: string[];
  };
  bpm?: number;
  taal?: string;
  raagInfluence?: string;
  glossary?: GlossaryItem[];
  license?: TrackLicenseType;
  artistChannelUrl?: string;
  allowOffline?: boolean;
}): Track {
  return {
    ...params,
    license: params.license ?? 'YouTube-Stream',
    allowOffline: params.allowOffline ?? false,
    credits: {
      leadSingers: params.artist,
      coSingers: '',
      lyricist: 'Traditional & Original Pahadi Verse',
      composer: params.artist,
      arranger: 'Uttarakhand Studio Collective',
      studio: 'Dehradun / Haldwani / New Delhi',
      label: params.albumTitle,
      director: 'Official Uttarakhandi Production',
      cast: params.artist,
    },
    behindTheScenes: {
      originAndInspiration: params.culturalNote,
      makingAndAnecdotes: `Recorded and filmed across ${params.valley}, showcasing authentic ${params.region} ${params.folkForm} traditions and instrumentation (${params.instruments.join(', ')}).`,
    },
    glossary:
      params.glossary && params.glossary.length > 0
        ? params.glossary
        : [
            {
              word: 'Dandi-Kanthi',
              devanagari: 'डांडी-काँठी',
              dialect: params.region,
              literal: 'Forested mountain ridges and high passes',
              culturalContext: 'Poetic phrase describing the Uttarakhand landscape of Uttarakhand.',
            },
            {
              word: 'Dagadiya',
              devanagari: 'दगड़िया',
              dialect: params.region,
              literal: 'Dear companion / lifelong friend',
              culturalContext: 'Warm term of companionship along mountain trails.',
            },
          ],
    musicology: {
      folkFormDescription: `Authentic ${params.region} ${params.folkForm} featuring ${params.instruments.join(', ')}.`,
      bpm: params.bpm || 112,
      taal: params.taal || 'Pahadi Dadra (6/8)',
      raagInfluence: params.raagInfluence || 'Raag Pahadi',
      instrumentRoles: params.instruments.slice(0, 2).map((inst) => ({
        instrument: inst,
        role: `Provides signature ${params.region} melodic and rhythmic phrasing.`,
      })),
    },
    mediaAppearances: [
      {
        category: 'Live Stage & Kautik Performances',
        title: `${params.title} — ${params.artist} Official & Live Sessions`,
        channel: 'Uttarakhand Music Archives',
        contextNote: `Watch performances and sessions of ${params.title}.`,
        searchQuery: `${params.title} ${params.artist} Pahadi song`,
      },
    ],
  };
}

export const TRACKS: Track[] = [
  // =====================================================================
  // 1. LATEST RELEASES (2025–2026) — 8 VERIFIED NEW DROPS
  // =====================================================================
  createRichTrack({
    id: 'hey-darji-dida',
    title: 'Hey Darji Dida',
    devanagariTitle: 'हे दर्जी दीदा',
    artist: 'Maya Bits & Yogesh Gusain',
    artistId: 'new-wave-2026',
    albumId: 'album-2026-drops',
    albumTitle: '2025–2026 Fresh Pahadi Drops',
    releaseYear: '2026',
    releaseDateTag: '2026 Drop',
    isLatestRelease: true,
    valley: 'Tehri & Dehradun, Garhwal',
    era: 'Modern Indie',
    region: 'Garhwali',
    folkForm: 'Festive Dance Folk',
    instruments: ['Dhol-Damau', 'Bansuri', 'Masakbeen', 'Folk Synth'],
    youtubeId: 'VsO5D3uSJpI',
    durationSeconds: 242,
    moods: ['wedding', 'roadtrip'],
    culturalNote:
      'A joyful 2026 Garhwali hit where a young bride playfully asks the village tailor ("Darji Dida") to stitch her traditional festive attire in time for the mountain wedding.',
    lyrics: {
      devanagari: [
        'हे दर्जी दीदा, सिली दे मेरी घाघरी चोली',
        'कौतिक मेला जाणो भोल, संग सहेल्यूं की टोली',
        'डांडी-काँठी बाजे ढोल, रचणो छ ब्याव को रंग',
        'पहाड़ी संस्कृति मा झूमो, अपणा दगड़्यूं का संग',
      ],
      romanized: [
        'Hey darji dida, sili de meri ghaghari choli',
        'Kautik mela jaano bhol, sang sahelyun ki toli',
        'Dandi-kanthi baaje dhol, rachno chha byaav ko rang',
        'Pahadi sanskriti ma jhoomo, apna dagadyun ka sang',
      ],
      meaning: [
        'O brother tailor, stitch my traditional festive skirt and blouse with care!',
        'Tomorrow I head to the village fair alongside my circle of friends.',
        'Across the mountain ridges the Dhol resounds as wedding celebrations begin,',
        'Let us dance in the joy of Pahadi culture with our cherished companions.',
      ],
    },
    bpm: 124,
  }),
  createRichTrack({
    id: 'dil-wali-dulhaniya',
    title: 'Dil Wali Dulhaniya',
    devanagariTitle: 'दिल वाली दुल्हनिया',
    artist: 'Meghna Chandra, Himanshu Arya & Bhawana Kandpal',
    artistId: 'new-wave-2026',
    albumId: 'album-2026-drops',
    albumTitle: '2025–2026 Fresh Pahadi Drops',
    releaseYear: '2026',
    releaseDateTag: 'Jan 2026',
    isLatestRelease: true,
    valley: 'Almora & Haldwani, Kumaon',
    era: 'Modern Indie',
    region: 'Kumaoni',
    folkForm: 'Wedding Chanchari Pop',
    instruments: ['Hurka', 'Dholak', 'Bansuri', 'Acoustic Guitar'],
    youtubeId: 'A4tzOVhGGpc',
    durationSeconds: 236,
    moods: ['wedding', 'roadtrip'],
    culturalNote:
      'A vibrant 2026 Kumaoni wedding celebration anthem featuring Meghna Chandra, Himanshu Arya, and Bhawana Kandpal, celebrating the arrival of a bride adorned in traditional Pichhauda.',
    lyrics: {
      devanagari: [
        'पीली पिछौड़ी ओढ़ी बेर, आई दिल वाली दुल्हनिया',
        'अल्मोड़ा की बाटा मा बाजे, छोलिया और रणसिंघा',
        'कुमाऊँ की रीति प्यारी, आंगण मा मंगल गाओ',
        'नथुली को झमको देखो, सब मिलि खुशी मनाओ',
      ],
      romanized: [
        'Peeli pichhaudi odhi ber, aayi dil wali dulhaniya',
        'Almora ki baata ma baaje, Chholiya aur Ransingha',
        'Kumaon ki reeti pyari, aangan ma mangal gaao',
        'Nathuli ko jhamko dekho, sab mili khushi manaao',
      ],
      meaning: [
        'Draped in an auspicious saffron-and-red Pichhauda arrives the beloved bride!',
        'Along the roads of Almora resound the Chholiya dancers and Ransingha horns.',
        'Sing auspicious Mangal songs in the courtyard for our cherished Kumaoni customs,',
        'Behold the sparkle of her golden Nathuli as everyone celebrates together.',
      ],
    },
    bpm: 126,
  }),
  createRichTrack({
    id: 'jaganto-2026',
    title: 'Jaganto',
    devanagariTitle: 'जगन्तो — मसकबीन लोक धुन',
    artist: 'Anurag Kant / Mashakbeen',
    artistId: 'new-wave-2026',
    albumId: 'album-2026-drops',
    albumTitle: '2025–2026 Fresh Pahadi Drops',
    releaseYear: '2026',
    releaseDateTag: 'Jan 2026',
    isLatestRelease: true,
    valley: 'Pauri & Chamoli Garhwal',
    era: 'Modern Indie',
    region: 'Garhwali',
    folkForm: 'Masakbeen & Folk Fusion',
    instruments: ['Masakbeen', 'Dhol-Damau', 'Bansuri', 'Bass'],
    youtubeId: 'sxYBuFzgYqw',
    durationSeconds: 250,
    moods: ['roadtrip', 'jagar'],
    culturalNote:
      '2026 folk-fusion release by Anurag Kant / Mashakbeen blending traditional Garhwali highland bagpipe drones and temple percussion with contemporary arrangement.',
    lyrics: {
      devanagari: [
        'जगन्तो रे भाई जगन्तो, देवभूमि की बाणी जागी',
        'मसकबीन और ढोल दमाऊं, डांड्यूं मा धुन लागी',
        'अपणी जड़ों सूं जुड़्या रवा, हिमालय को आशीष पावा',
        'नई पीढ़ी का नया सुरों मा, पुरखों को गीत गावा',
      ],
      romanized: [
        'Jaganto re bhai jaganto, Devbhoomi ki baani jaagi',
        'Masakbeen aur dhol damau, dandyun ma dhun laagi',
        'Apni jadon soon judya rawa, Uttarakhand ko aashish paawa',
        'Nayi peedhi ka naya suron ma, purkhon ko geet gaawa',
      ],
      meaning: [
        'Awaken in spirit, O brothers—the voice of Devbhoomi calls out!',
        'The Masakbeen and Dhol-Damau echo across the high mountain ridges.',
        'Stay rooted in our heritage and receive the blessings of Uttarakhand,',
        'In the fresh melodies of a new generation, sing the timeless songs of our ancestors.',
      ],
    },
    bpm: 118,
  }),
  createRichTrack({
    id: 'ghas-kati-2026',
    title: 'Ghas Kati',
    devanagariTitle: 'घास काटी',
    artist: 'Priyanka Meher & UK Rapi Boy',
    artistId: 'priyanka-meher',
    albumId: 'album-2026-drops',
    albumTitle: '2025–2026 Fresh Pahadi Drops',
    releaseYear: '2026',
    releaseDateTag: 'Feb 2026',
    isLatestRelease: true,
    valley: 'Dehradun & Nainital',
    era: 'Modern Indie',
    region: 'Kumaoni',
    folkForm: 'Ghasyari Folk Rap Fusion',
    instruments: ['Bansuri', 'Hurka', 'Acoustic Guitar', '808 Beats'],
    youtubeId: 'm87rbITU1No',
    durationSeconds: 218,
    moods: ['roadtrip', 'wedding'],
    culturalNote:
      'Priyanka Meher and UK Rapi Boy reimagine traditional Ghasyari (forage-gathering) pastoral verses with contemporary urban-folk beats in this 2026 smash.',
    lyrics: {
      devanagari: [
        'ऊँची डांडी घास काटी, ठंडी हवा चलनी रौ',
        'दाथुड़ी हाथ मा छैला, मीठी गीत सुणनी रौ',
        'पहाड़ की बेटी स्वाभिमानी, मेहनत को मान छ',
        'हर घाटी हर गांव मा गूंजे, हमरो ही गान छ',
      ],
      romanized: [
        'Oonchi dandi ghas kati, thandi hawa chalni rau',
        'Daathudi haath ma chhaila, meethi geet sunni rau',
        'Pahad ki beti swabhimaani, mehnat ko maan chha',
        'Har ghati har gaon ma goonje, hamro hi gaan chha',
      ],
      meaning: [
        'High on the mountain ridge gathering green forage as the cool breeze blows,',
        'With a sickle in hand, singing sweet folk verses across the valley.',
        'Proud and resilient are the daughters of the hills, honoring hard work,',
        'Across every valley and village echoes our vibrant song.',
      ],
    },
    bpm: 114,
  }),
  createRichTrack({
    id: 'ramm-jhama-2026',
    title: 'Ramm Jhama',
    devanagariTitle: 'रम झमा',
    artist: 'Priyanka Meher & Vivek Nautiyal',
    artistId: 'priyanka-meher',
    albumId: 'album-2026-drops',
    albumTitle: '2025–2026 Fresh Pahadi Drops',
    releaseYear: '2026',
    releaseDateTag: 'Jan 2026',
    isLatestRelease: true,
    valley: 'Mussoorie & Tehri Garhwal',
    era: 'Modern Indie',
    region: 'Garhwali',
    folkForm: 'Romantic Indie Folk',
    instruments: ['Acoustic Guitar', 'Bansuri', 'Dholak', 'Cajon'],
    youtubeId: 'wyxt4Foj9u0',
    durationSeconds: 232,
    moods: ['wedding', 'roadtrip'],
    culturalNote:
      'Following the success of Roop Ku Mantar, Priyanka Meher and Vivek Nautiyal reunite in 2026 for "Ramm Jhama", a joyous Garhwali duet.',
    lyrics: {
      devanagari: [
        'रम झमा बरखा पड़ी, मसूरी की धार मा',
        'तेरी मेरी भेंट ह्वे गे, बसंत बहार मा',
        'हँसदी-खेलदी बथौं मा, मन मेरो रमी ग्यो',
        'पहाड़ी छैला को जादू, हिया मा जमी ग्यो',
      ],
      romanized: [
        'Ramm jhama barkha padi, Mussoorie ki dhaar ma',
        'Teri meri bhent hwe ge, basant bahaar ma',
        'Hansdi-kheldi bathon ma, man mero rami gyo',
        'Pahadi chhaila ko jaadu, hiya ma jami gyo',
      ],
      meaning: [
        'Gentle rain falls pit-a-pat along the ridges of Mussoorie,',
        'Our paths crossed in the blossoming season of spring.',
        'In playful, smiling conversation my heart found its joy,',
        'The charm of mountain romance has settled deep within the soul.',
      ],
    },
    bpm: 110,
  }),
  createRichTrack({
    id: 'roop-ku-mantar',
    title: 'Roop Ku Mantar',
    devanagariTitle: 'रूप कु मंतर',
    artist: 'Priyanka Meher & Vivek Nautiyal',
    artistId: 'priyanka-meher',
    albumId: 'album-2026-drops',
    albumTitle: '2025–2026 Fresh Pahadi Drops',
    releaseYear: '2025',
    releaseDateTag: '2025 Hit',
    isLatestRelease: false,
    valley: 'Dehradun & Pauri Garhwal',
    era: 'Modern Indie',
    region: 'Garhwali',
    folkForm: 'Folk Fusion Duet',
    instruments: ['Acoustic Guitar', 'Bansuri', 'Dhol-Damau', 'Cajon'],
    youtubeId: 'Q2qgdDjxCcA',
    durationSeconds: 238,
    moods: ['roadtrip', 'wedding'],
    culturalNote:
      'Blockbuster modern Garhwali romantic duet celebrating the enchanting spell ("Roop Ku Mantar") of mountain grace, pairing acoustic guitar with bamboo flute.',
    lyrics: {
      devanagari: [
        'तेरी आँख्यूं मा क्या जादू छ, रूप कु मंतर',
        'हिया मा बसी गे तू, लगदी अपणी सी भीतर',
        'डांडी-काँठ्यूं की ठंडी हवा, ले जाणू तेरो रैबार',
        'तेरी मीठी बथौं मा, भुली ग्यों सरी संसार',
      ],
      romanized: [
        'Teri aankhyun ma kya jaadu chha, roop ku mantar',
        'Hiya ma basi ge tu, lagdi apni si bheetar',
        'Dandi-kanthyun ki thandi hawa, le jaanu tero raibaar',
        'Teri meethi bathon ma, bhuli gyon sari sansaar',
      ],
      meaning: [
        'What magic lies in your eyes—it feels like an enchanting spell of beauty.',
        'You have settled deep in my heart, feeling like my very own soul.',
        'The cool breeze of the mountain ridges carries your message afar.',
        'In your sweet conversation, I have forgotten the entire world.',
      ],
    },
    bpm: 106,
  }),
  createRichTrack({
    id: 'ghumai-de',
    title: 'Ghumai De',
    devanagariTitle: 'घुमाई दे',
    artist: 'Priyanka Meher ft. Rongpaz',
    artistId: 'priyanka-meher',
    albumId: 'album-2026-drops',
    albumTitle: '2025–2026 Fresh Pahadi Drops',
    releaseYear: '2025',
    releaseDateTag: '2025 Drop',
    isLatestRelease: false,
    valley: 'Nainital, Almora & Chamoli',
    era: 'Modern Indie',
    region: 'Kumaoni',
    folkForm: 'Roadtrip Indie Pop',
    instruments: ['Ukulele', 'Bansuri', 'Acoustic Guitar', 'Percussion'],
    youtubeId: 'Wgbl6E8zqV8',
    durationSeconds: 225,
    moods: ['roadtrip', 'wedding'],
    culturalNote:
      'Carefree mountain travel anthem by Priyanka Meher and Rongpaz celebrating scenic drives across the valleys of Kumaon and Garhwal.',
    lyrics: {
      devanagari: [
        'घुमाई दे ओ छैला, नैनीताल अल्मोड़ा की धार',
        'ठंडी हवा का झोंकों मा, बसी छ पहाड़ को प्यार',
      ],
      romanized: [
        'Ghumai de O chhaila, Nainital Almora ki dhaar',
        'Thandi hawa ka jhonkon ma, basi chha pahad ko pyaar',
      ],
      meaning: [
        'Take me on a drive across the scenic ridges of Nainital and Almora,',
        'In every gust of cool mountain air lives the love of the hills.',
      ],
    },
    bpm: 112,
  }),
  createRichTrack({
    id: 'dhana-priyanka',
    title: 'Dhana',
    devanagariTitle: 'धना',
    artist: 'Priyanka Meher',
    artistId: 'priyanka-meher',
    albumId: 'album-2026-drops',
    albumTitle: '2025–2026 Fresh Pahadi Drops',
    releaseYear: '2025',
    releaseDateTag: '2025 Drop',
    isLatestRelease: false,
    valley: 'Kumaon & Garhwal',
    era: 'Modern Indie',
    region: 'Kumaoni',
    folkForm: 'Acoustic Folk Fusion',
    instruments: ['Bansuri', 'Acoustic Guitar', 'Hurka'],
    youtubeId: '0hS7ti5PS5A',
    durationSeconds: 220,
    moods: ['roadtrip', 'khuded'],
    culturalNote:
      'Soulful acoustic interpretation of the classic Pahadi folk motif "Dhana" by Priyanka Meher.',
    lyrics: {
      devanagari: [
        'ओ धना मेरी धना, सुण ले पहाड़ की तान',
        'तेरी मीठी यादों मा, बसी छ मेरो परान',
      ],
      romanized: [
        'O Dhana meri Dhana, sun le pahad ki taan',
        'Teri meethi yaadon ma, basi chha mero paraan',
      ],
      meaning: [
        'O dear Dhana, listen to the melody echoing from the hills,',
        'In your sweet memories dwells my very life-breath.',
      ],
    },
    bpm: 102,
  }),

  // =====================================================================
  // 2. NARENDRA SINGH NEGI CLASSICS (5 VERIFIED TRACKS)
  // =====================================================================
  createRichTrack({
    id: 'thando-re-thando',
    title: 'Thando Re Thando',
    devanagariTitle: 'ठंडो रे ठंडो',
    artist: 'Narendra Singh Negi',
    artistId: 'narendra-singh-negi',
    albumId: 'album-negi-cassettes',
    albumTitle: 'Narendra Singh Negi — Golden Cassettes',
    releaseYear: '1991',
    valley: 'Pauri Garhwal',
    era: 'Golden Classics',
    region: 'Garhwali',
    folkForm: 'Lok Geet',
    instruments: ['Dhol-Damau', 'Bansuri', 'Harmonium', 'Dholak'],
    youtubeId: 'JnLqkI-88Qo',
    durationSeconds: 312,
    moods: ['roadtrip', 'cassette-90s', 'wedding'],
    culturalNote:
      'Penned and sung by Garhwal Ratna Narendra Singh Negi, "Thando Re Thando" is the quintessential ode to the cool spring waters and pine-scented breezes of Garhwal.',
    lyrics: {
      devanagari: [
        'ठंडो रे ठंडो, म्यारा पहाड़ै को पाणी ठंडो हवा ठंडी',
        'द्वी घूट पीणा को, म्यारा पहाड़ै को पाणी ठंडो',
        'ऊँची-ऊँची डांडी-काँठी, ह्यूंद मा ह्यूं पड़दो',
        'रंग-बिरंगी फूल खिलदा, बसंत जब औंदो',
      ],
      romanized: [
        'Thando re thando, myara pahadai ko paani thando hawa thandi',
        'Dwi ghoot peena ko, myara pahadai ko paani thando',
        'Oonchi-oonchi dandi-kanthi, hyund ma hyun pardo',
        'Rang-birangi phool khilda, basant jab aundo',
      ],
      meaning: [
        'Cool, O so refreshing! The spring water of my mountains is cool and the breeze is crisp.',
        'Just two sips quench the soul—the pure water of my mountain homeland.',
        'Across lofty ridges and passes, winter blankets the peaks in snow.',
        'Vibrant wildflowers bloom across the meadows when spring arrives.',
      ],
    },
    bpm: 108,
  }),
  createRichTrack({
    id: 'ghughuti-ghuron-lagi',
    title: 'Ghughuti Ghuron Lagi',
    devanagariTitle: 'घुघुती घुरोण लागी',
    artist: 'Narendra Singh Negi',
    artistId: 'narendra-singh-negi',
    albumId: 'album-negi-cassettes',
    albumTitle: 'Narendra Singh Negi — Golden Cassettes',
    releaseYear: '1993',
    valley: 'Pauri & Chamoli Garhwal',
    era: 'Golden Classics',
    region: 'Garhwali',
    folkForm: 'Khuded / Ritu Geet',
    instruments: ['Bansuri', 'Harmonium', 'Dholak'],
    youtubeId: '-qmTTUbuP_w',
    durationSeconds: 325,
    moods: ['khuded', 'cassette-90s'],
    culturalNote:
      'One of Negi Da’s most poignant spring Khuded ballads: when the Uttarakhand Ghughuti dove begins cooing in Chaitra, memories of the maternal village flood the heart.',
    lyrics: {
      devanagari: [
        'घुघुती घुरोण लागी म्यारा मैत की, बौडी-बौडी ऐगे ऋतु चैत की',
        'डांडी-काँठ्यूं कांस फूल्यो, बुरांश लाल ह्वे ग्यायी',
        'मैती देश की खुद मा, आँख्यूं मा पाणी ऐ ग्यायी',
      ],
      romanized: [
        'Ghughuti ghuron laagi myara mait ki, baudi-baudi aige ritu Chait ki',
        'Dandi-kanthyun kaans phoolyo, buransh laal hwe gyayi',
        'Maiti desh ki khud ma, aankhyun ma paani ai gyayi',
      ],
      meaning: [
        'The mountain dove has begun cooing in my maternal hills; the season of Chaitra has returned once more.',
        'Wild blossoms and crimson Rhododendrons have painted the high ridges,',
        'In deep longing (khud) for my natal home, tears well up in my eyes.',
      ],
    },
    bpm: 88,
  }),
  createRichTrack({
    id: 'basant-ritu-maa-jaiyee',
    title: 'Basant Ritu Maa Jaiyee',
    devanagariTitle: 'बसंत ऋतु मा जाई',
    artist: 'Narendra Singh Negi',
    artistId: 'narendra-singh-negi',
    albumId: 'album-negi-cassettes',
    albumTitle: 'Narendra Singh Negi — Golden Cassettes',
    releaseYear: '1995',
    valley: 'Garhwal, Uttarakhand',
    era: 'Golden Classics',
    region: 'Garhwali',
    folkForm: 'Basant Lok Geet',
    instruments: ['Bansuri', 'Dholak', 'Harmonium'],
    youtubeId: 'aU-2XjLTSWw',
    durationSeconds: 298,
    moods: ['cassette-90s', 'roadtrip'],
    culturalNote:
      'Celebrates the arrival of Basant (spring) across the terraced valleys and flowering orchards of Garhwal.',
    lyrics: {
      devanagari: [
        'बसंत ऋतु मा जाई, फूली गे सरी डांडी',
        'भौंरों की गुंजार सुणी, हिया मा खुशी छांडी',
      ],
      romanized: [
        'Basant ritu ma jaiyee, phooli ge sari dandi',
        'Bhauron ki gunjaar suni, hiya ma khushi chhandi',
      ],
      meaning: [
        'In the season of spring, jasmine and wildflowers have bloomed across every ridge,',
        'Hearing the gentle hum of bees, joy overflows within the heart.',
      ],
    },
    bpm: 104,
  }),
  createRichTrack({
    id: 'mulmul-ke-ko-hesni-che',
    title: 'Mulmul Ke Ko Hesni Che',
    devanagariTitle: 'मुलमुल के को हेसनी छे',
    artist: 'Narendra Singh Negi',
    artistId: 'narendra-singh-negi',
    albumId: 'album-negi-cassettes',
    albumTitle: 'Narendra Singh Negi — Golden Cassettes',
    releaseYear: '1994',
    valley: 'Pauri & Tehri Garhwal',
    era: 'Golden Classics',
    region: 'Garhwali',
    folkForm: 'Romantic Lok Geet',
    instruments: ['Bansuri', 'Dholak', 'Mandolin'],
    youtubeId: 'vrFLgKdk7nA',
    durationSeconds: 284,
    moods: ['wedding', 'cassette-90s'],
    culturalNote:
      'Playful and affectionate Garhwali classic asking why the beloved smiles so softly ("Mulmul Hesni") while passing along the village path.',
    lyrics: {
      devanagari: [
        'मुलमुल के को हेसनी छे, बाटा मा हिटदी बेर',
        'हिया को हाल बता दे, आँख्यूं मा देखी बेर',
      ],
      romanized: [
        'Mulmul ke ko hesni chhe, baata ma hitdi ber',
        'Hiya ko haal bata de, aankhyun ma dekhi ber',
      ],
      meaning: [
        'Why do you smile so softly to yourself as you walk along the mountain trail?',
        'Speak the secret of your heart as our eyes meet.',
      ],
    },
    bpm: 112,
  }),
  createRichTrack({
    id: 'katha-kathguli',
    title: 'Katha Kathguli',
    devanagariTitle: 'कथा कठगुली',
    artist: 'Narendra Singh Negi',
    artistId: 'narendra-singh-negi',
    albumId: 'album-negi-cassettes',
    albumTitle: 'Narendra Singh Negi — Golden Cassettes',
    releaseYear: '1996',
    valley: 'Garhwal',
    era: 'Golden Classics',
    region: 'Garhwali',
    folkForm: 'Narrative Lok Geet',
    instruments: ['Harmonium', 'Dholak', 'Bansuri'],
    youtubeId: 'zWNPfPy-Hpo',
    durationSeconds: 310,
    moods: ['cassette-90s', 'khuded'],
    culturalNote:
      'Honors the evening fireside tradition of telling folk tales ("Katha-Kathguli") and riddles ("Aana") in Uttarakhand homes.',
    lyrics: {
      devanagari: [
        'दादी की कथा कठगुली, चुल्हा की आग का पास',
        'पहाड़ की पुरखों की बाणी, जुग-जुग रौली खास',
      ],
      romanized: [
        'Daadi ki katha kathguli, chulha ki aag ka paas',
        'Pahad ki purkhon ki baani, jug-jug rauli khaas',
      ],
      meaning: [
        'Grandmother’s fables and folk stories told beside the warm hearth,',
        'The wisdom of our mountain ancestors will remain precious through the ages.',
      ],
    },
    bpm: 98,
  }),

  // =====================================================================
  // 3. LATE PAPPU KARKI CLASSICS (6 VERIFIED TRACKS)
  // =====================================================================
  createRichTrack({
    id: 'fwa-baga-re',
    title: 'Fwa Baga Re',
    devanagariTitle: 'फ्वा बागा रे',
    artist: 'Late Pappu Karki',
    artistId: 'pappu-karki',
    albumId: 'album-pappu-karki-gold',
    albumTitle: 'Pappu Karki — Kumaoni Gems',
    releaseYear: '2010',
    valley: 'Pithoragarh, Kumaon',
    era: '2000s Revival',
    region: 'Kumaoni',
    folkForm: 'Chanchari / Dance Folk',
    instruments: ['Hurka', 'Dholak', 'Bansuri'],
    youtubeId: '6jMJCe2_9Vk',
    durationSeconds: 320,
    moods: ['wedding', 'roadtrip'],
    culturalNote:
      'Immortalized by the late Kumaoni folk legend Pappu Karki, "Fwa Baga Re" is an electrifying Kumaoni Chanchari anthem.',
    lyrics: {
      devanagari: [
        'फ्वा बागा रे, किलै बागा रे',
        'राती ब्याली हिटे मैं, धारू मा बागा रे',
        'पहाड़ की ठंडी हवा, काफल की डाली मा',
        'तेरी मेरी माया लागी, कुमाऊँ की घाटी मा',
      ],
      romanized: [
        'Fwa baga re, kilai baga re',
        'Raati byali hite main, dhaaru ma baga re',
        'Pahad ki thandi hawa, kafal ki daali ma',
        'Teri meri maya laagi, Kumaon ki ghati ma',
      ],
      meaning: [
        'O leopard of the mountain ridge, why do you prowl across the pass?',
        'Walking through the twilight evening along the high mountain spur.',
        'In the cool mountain breeze among the branches of Kafal trees,',
        'Our bond of affection blossomed across the valleys of Kumaon.',
      ],
    },
    bpm: 124,
  }),
  createRichTrack({
    id: 'basanti-chori',
    title: 'Basanti Chori',
    devanagariTitle: 'बसंती छोरी',
    artist: 'Late Pappu Karki',
    artistId: 'pappu-karki',
    albumId: 'album-pappu-karki-gold',
    albumTitle: 'Pappu Karki — Kumaoni Gems',
    releaseYear: '2014',
    valley: 'Pithoragarh & Almora',
    era: '2000s Revival',
    region: 'Kumaoni',
    folkForm: 'Kumaoni Dance Folk',
    instruments: ['Dholak', 'Hurka', 'Bansuri'],
    youtubeId: '43MGWGyzBlM',
    durationSeconds: 268,
    moods: ['wedding', 'roadtrip'],
    culturalNote:
      'High-spirited Kumaoni dance classic by Pappu Karki celebrating festive village gatherings.',
    lyrics: {
      devanagari: [
        'ओ बसंती छोरी, हिट कौतिक देखण जाँला',
        'कुमाऊँ की डांडी मा, मीठो गीत सुणाँला',
      ],
      romanized: [
        'O Basanti chori, hit kautik dekhan jaanla',
        'Kumaon ki dandi ma, meetho geet sunaanla',
      ],
      meaning: [
        'Come along, O Basanti, let us visit the village cultural fair,',
        'And sing sweet melodies across the ridges of Kumaon.',
      ],
    },
    bpm: 122,
  }),
  createRichTrack({
    id: 'phulo-me-bhoro-me',
    title: 'Phulo Me Bhoro Me',
    devanagariTitle: 'फूलों में भौरों में',
    artist: 'Late Pappu Karki',
    artistId: 'pappu-karki',
    albumId: 'album-pappu-karki-gold',
    albumTitle: 'Pappu Karki — Kumaoni Gems',
    releaseYear: '2015',
    valley: 'Kumaon Hills',
    era: '2000s Revival',
    region: 'Kumaoni',
    folkForm: 'Romantic Chanchari',
    instruments: ['Bansuri', 'Hurka', 'Dholak'],
    youtubeId: 'dbYIn3FuASU',
    durationSeconds: 290,
    moods: ['roadtrip', 'wedding'],
    culturalNote:
      'Melodic Kumaoni ballad likening mountain love to blossoms and humming bees in spring.',
    lyrics: {
      devanagari: [
        'फूलों मा भौरों मा, बसंत की बहार मा',
        'तेरो मेरो साथ रौलो, जनम-जनम प्यार मा',
      ],
      romanized: [
        'Phulo ma bhoro ma, basant ki bahaar ma',
        'Tero mero saath raulo, janam-janam pyaar ma',
      ],
      meaning: [
        'Amidst the wildflowers and humming bees in the bloom of spring,',
        'May our companionship endure in timeless affection.',
      ],
    },
    bpm: 110,
  }),
  createRichTrack({
    id: 'utraini-kautik',
    title: 'Utraini Kautik',
    devanagariTitle: 'उत्तरायणी कौतिक',
    artist: 'Late Pappu Karki',
    artistId: 'pappu-karki',
    albumId: 'album-pappu-karki-gold',
    albumTitle: 'Pappu Karki — Kumaoni Gems',
    releaseYear: '2013',
    valley: 'Bageshwar (Saryu-Gomti Sangam)',
    era: '2000s Revival',
    region: 'Kumaoni',
    folkForm: 'Kautik Jhora & Chanchari',
    instruments: ['Hurka', 'Dhol-Damau', 'Bansuri'],
    youtubeId: '0qsLYSMNV7U',
    durationSeconds: 304,
    moods: ['wedding', 'roadtrip'],
    culturalNote:
      'Celebrates the historic Uttarayani Kautik Mela held every Makar Sankranti at the sacred confluence of the Saryu and Gomti rivers in Bageshwar.',
    lyrics: {
      devanagari: [
        'बागेश्वर सरयू बगड़ मा, लागो उत्तरायणी मेला',
        'झोड़ा चांचरी गाणी सारी रात, हिटो दगड़ियो भेला',
      ],
      romanized: [
        'Bageshwar Saryu bagad ma, laago Uttarayani mela',
        'Jhora Chanchari gaani saari raat, hito dagadiyo bhela',
      ],
      meaning: [
        'On the riverbanks of Saryu in Bageshwar, the grand Uttarayani fair has begun!',
        'Come gather, dear friends, as we sing Jhora and Chanchari through the night.',
      ],
    },
    bpm: 118,
  }),
  createRichTrack({
    id: 'teri-rangyali-pichhodi',
    title: 'Teri Rangyali Pichhodi',
    devanagariTitle: 'तेरी रंग्याली पिछौड़ी',
    artist: 'Late Pappu Karki',
    artistId: 'pappu-karki',
    albumId: 'album-pappu-karki-gold',
    albumTitle: 'Pappu Karki — Kumaoni Gems',
    releaseYear: '2016',
    valley: 'Almora, Nainital & Pithoragarh',
    era: 'Modern Indie',
    region: 'Kumaoni',
    folkForm: 'Wedding Folk',
    instruments: ['Hurka', 'Dholak', 'Bansuri'],
    youtubeId: 'PXD_gXBWxRA',
    durationSeconds: 278,
    moods: ['wedding', 'roadtrip'],
    culturalNote:
      'Pays tribute to the auspicious crimson-and-saffron Kumaoni "Rangyali Pichhodi" ceremonial veil worn during weddings and festivals.',
    lyrics: {
      devanagari: [
        'तेरी रंग्याली पिछौड़ी, कुमाऊँ की शान छ',
        'हवा मा जब लहरावे, हर मन की जान छ',
      ],
      romanized: [
        'Teri rangyali pichhodi, Kumaon ki shaan chha',
        'Hawa ma jab lahrave, har man ki jaan chha',
      ],
      meaning: [
        'Your colorful ceremonial Pichhodi veil is the pride of Kumaon,',
        'When it flutters in the mountain breeze, it captivates every heart.',
      ],
    },
    bpm: 120,
  }),
  createRichTrack({
    id: 'sun-le-dagadiya',
    title: 'Sun Le Dagadiya',
    devanagariTitle: 'सुण ले दगड़िया',
    artist: 'Late Pappu Karki',
    artistId: 'pappu-karki',
    albumId: 'album-pappu-karki-gold',
    albumTitle: 'Pappu Karki — Kumaoni Gems',
    releaseYear: '2017',
    valley: 'Pithoragarh & Haldwani',
    era: 'Modern Indie',
    region: 'Kumaoni',
    folkForm: 'Soulful Folk Ballad',
    instruments: ['Bansuri', 'Acoustic Guitar', 'Hurka'],
    youtubeId: 'oM7PzelwtVE',
    durationSeconds: 286,
    moods: ['khuded', 'roadtrip'],
    culturalNote:
      'Heartfelt Kumaoni song of friendship and remembrance ("Sun Le Dagadiya") by Pappu Karki.',
    lyrics: {
      devanagari: [
        'सुण ले दगड़िया, बात म्यार मन की',
        'भूली न जाया कभी, माया अपणा पन की',
      ],
      romanized: [
        'Sun le dagadiya, baat myar man ki',
        'Bhooli na jaaya kabhi, maya apna pan ki',
      ],
      meaning: [
        'Listen, O dear friend, to the voice of my heart,',
        'Never forget the warmth and bond of our mountain homeland.',
      ],
    },
    bpm: 100,
  }),

  // =====================================================================
  // 4. INDER ARYA HITS (5 VERIFIED TRACKS)
  // =====================================================================
  createRichTrack({
    id: 'gulabi-sharara',
    title: 'Gulabi Sharara',
    devanagariTitle: 'गुलाबी शरारा',
    artist: 'Inder Arya',
    artistId: 'inder-arya',
    albumId: 'album-inder-arya-hits',
    albumTitle: 'Inder Arya — Kumaoni Celebrations',
    releaseYear: '2023',
    valley: 'Haldwani & Almora, Kumaon',
    era: 'Modern Indie',
    region: 'Kumaoni',
    folkForm: 'Kumaoni Dance Pop',
    instruments: ['Hurka', 'Dholak', 'Bansuri'],
    youtubeId: '4cw3x0tU-pk',
    durationSeconds: 224,
    moods: ['wedding', 'roadtrip'],
    culturalNote:
      'The global viral Kumaoni phenomenon by Inder Arya that took Uttarakhandi folk rhythms to hundreds of millions of listeners worldwide.',
    lyrics: {
      devanagari: [
        'ठुमक-ठुमक जब हिटछै तू पहाड़ी बाटा मा',
        'छम-छम पायल बाजे तेरी खुट्यूं मा',
        'लाल चुनरी ओढ़ी बेर, नाचनी छम-छमा',
        'तेरो गुलाबी शरारा, मन ले ग्यो हमारा',
      ],
      romanized: [
        'Thumak-thumak jab hitchhai tu pahadi baata ma',
        'Chham-chham payal baaje teri khutyun ma',
        'Laal chunari odhi ber, naachni chham-chhama',
        'Tero gulabi sharara, man le gyo hamara',
      ],
      meaning: [
        'When you walk with a graceful bounce along the mountain pathway,',
        'Silver anklets chime melodiously upon your feet.',
        'Draped in a crimson veil, dancing in joyous rhythm,',
        'Your pink festive attire has stolen everyone’s heart.',
      ],
    },
    bpm: 128,
  }),
  createRichTrack({
    id: 'heera-han-ya-na',
    title: 'Heera Han Ya Na',
    devanagariTitle: 'हीरा हाँ या ना',
    artist: 'Inder Arya',
    artistId: 'inder-arya',
    albumId: 'album-inder-arya-hits',
    albumTitle: 'Inder Arya — Kumaoni Celebrations',
    releaseYear: '2024',
    valley: 'Almora & Bageshwar',
    era: 'Modern Indie',
    region: 'Kumaoni',
    folkForm: 'Dance Chanchari',
    instruments: ['Dholak', 'Hurka', 'Bansuri'],
    youtubeId: 'TLOHjLtfaD8',
    durationSeconds: 230,
    moods: ['wedding', 'roadtrip'],
    culturalNote:
      'Infectious Kumaoni conversational dance hit by Inder Arya.',
    lyrics: {
      devanagari: [
        'साँची बता दे हीरा, हाँ या ना',
        'तेरी मीठी बथौं मा, रमी ग्यो म्यार जिया',
      ],
      romanized: [
        'Saanchi bata de Heera, han ya na',
        'Teri meethi bathon ma, rami gyo myar jiya',
      ],
      meaning: [
        'Tell me truly, O Heera—yes or no!',
        'My heart is enchanted by your sweet conversation.',
      ],
    },
    bpm: 126,
  }),
  createRichTrack({
    id: 'sawri-sawri',
    title: 'Sawri Sawri',
    devanagariTitle: 'साँवरी साँवरी',
    artist: 'Inder Arya',
    artistId: 'inder-arya',
    albumId: 'album-inder-arya-hits',
    albumTitle: 'Inder Arya — Kumaoni Celebrations',
    releaseYear: '2024',
    valley: 'Haldwani & Nainital',
    era: 'Modern Indie',
    region: 'Kumaoni',
    folkForm: 'Festive Dance',
    instruments: ['Dholak', 'Bansuri', 'Folk Synth'],
    youtubeId: '1vEU8DJp1Wg',
    durationSeconds: 222,
    moods: ['wedding', 'roadtrip'],
    culturalNote:
      'High-energy Kumaoni dance anthem by Inder Arya.',
    lyrics: {
      devanagari: [
        'साँवरी-साँवरी सूरत तेरी, मोहनी मुस्कान',
        'पहाड़ की वादियों मा, तू छै मेरी जान',
      ],
      romanized: [
        'Sawri-sawri soorat teri, mohani muskaan',
        'Pahad ki vaadiyon ma, tu chhai meri jaan',
      ],
      meaning: [
        'Your radiant grace and enchanting smile brighten the hills,',
        'Across the mountain valleys, you are my cherished soul.',
      ],
    },
    bpm: 125,
  }),
  createRichTrack({
    id: 'banarasi-saree',
    title: 'Banarasi Saree',
    devanagariTitle: 'बनारसी साड़ी',
    artist: 'Inder Arya',
    artistId: 'inder-arya',
    albumId: 'album-inder-arya-hits',
    albumTitle: 'Inder Arya — Kumaoni Celebrations',
    releaseYear: '2023',
    valley: 'Kumaon',
    era: 'Modern Indie',
    region: 'Kumaoni',
    folkForm: 'Wedding Dance Folk',
    instruments: ['Dholak', 'Hurka', 'Bansuri'],
    youtubeId: 'NgWN8iLSFbM',
    durationSeconds: 235,
    moods: ['wedding'],
    culturalNote:
      'Popular Kumaoni wedding celebration track by Inder Arya.',
    lyrics: {
      devanagari: [
        'सजी-धजी बरात मा, चमके बनारसी साड़ी',
        'ढोल दमाऊं बाजे आंगण, नाचे कुमाऊँ सारी',
      ],
      romanized: [
        'Saji-dhaji baraat ma, chamke Banarasi saree',
        'Dhol damau baaje aangan, naache Kumaon saari',
      ],
      meaning: [
        'In the festive wedding procession gleams the brocade Banarasi saree,',
        'As Dhol and Damau resound in the courtyard, all of Kumaon dances in joy.',
      ],
    },
    bpm: 128,
  }),
  createRichTrack({
    id: 'gorkha-paltana',
    title: 'Gorkha Paltana',
    devanagariTitle: 'गोरखा पल्टना',
    artist: 'Inder Arya',
    artistId: 'inder-arya',
    albumId: 'album-inder-arya-hits',
    albumTitle: 'Inder Arya — Kumaoni Celebrations',
    releaseYear: '2022',
    valley: 'Pithoragarh & Almora',
    era: 'Modern Indie',
    region: 'Kumaoni',
    folkForm: 'Fauji Folk Song',
    instruments: ['Hurka', 'Dholak', 'Masakbeen'],
    youtubeId: '0e90BLjzzi8',
    durationSeconds: 248,
    moods: ['roadtrip', 'wedding'],
    culturalNote:
      'Salutes the proud military heritage of Uttarakhand soldiers serving in the regiments of Uttarakhand.',
    lyrics: {
      devanagari: [
        'भर्ती ह्वे ग्यो छैला, फौजी पल्टन मा',
        'देश की रक्षा खातिर, हौसला छ मन मा',
      ],
      romanized: [
        'Bharti hwe gyo chhaila, fauji paltan ma',
        'Desh ki raksha khatir, hausla chha man ma',
      ],
      meaning: [
        'The young hero has enlisted in the proud mountain regiment,',
        'With courage in his heart to guard the nation’s frontiers.',
      ],
    },
    bpm: 122,
  }),

  // =====================================================================
  // 5. PRITAM BHARTWAN CLASSICS (4 VERIFIED TRACKS)
  // =====================================================================
  createRichTrack({
    id: 'laadi-betuli',
    title: 'Laadi Betuli',
    devanagariTitle: 'लाडी बेटुली',
    artist: 'Pritam Bhartwan',
    artistId: 'pritam-bhartwan',
    albumId: 'album-heritage-legends',
    albumTitle: 'Pritam Bhartwan, Meena Rana & Heritage',
    releaseYear: '2005',
    valley: 'Raipur & Dehradun, Garhwal',
    era: '2000s Revival',
    region: 'Garhwali',
    folkForm: 'Mangal & Lok Geet',
    instruments: ['Dhol-Damau', 'Bansuri', 'Harmonium'],
    youtubeId: 'dTFiRCnj2Sc',
    durationSeconds: 295,
    moods: ['wedding', 'khuded'],
    culturalNote:
      'Padma Shri Pritam Bhartwan’s deeply emotional Garhwali classic celebrating a beloved daughter ("Laadi Betuli") and the blessings of her parents.',
    lyrics: {
      devanagari: [
        'लाडी बेटुली मेरी, आंगण की रौनक तू',
        'सदा सुखी रया लाडली, देवभूमि को आशीष स्यूं',
      ],
      romanized: [
        'Laadi betuli meri, aangan ki raunak tu',
        'Sada sukhi raya laadli, Devbhoomi ko aashish syun',
      ],
      meaning: [
        'O my cherished daughter, you are the light of our family courtyard,',
        'May you remain forever blessed with the grace of Devbhoomi.',
      ],
    },
    bpm: 104,
  }),
  createRichTrack({
    id: 'camera-pritam',
    title: 'Camera',
    devanagariTitle: 'कैमरा — गढ़वाली लोकगीत',
    artist: 'Pritam Bhartwan',
    artistId: 'pritam-bhartwan',
    albumId: 'album-heritage-legends',
    albumTitle: 'Pritam Bhartwan, Meena Rana & Heritage',
    releaseYear: '2008',
    valley: 'Garhwal',
    era: '2000s Revival',
    region: 'Garhwali',
    folkForm: 'Festive Lok Geet',
    instruments: ['Dholak', 'Bansuri', 'Harmonium'],
    youtubeId: 'Uido828hekQ',
    durationSeconds: 265,
    moods: ['wedding', 'roadtrip'],
    culturalNote:
      'Joyful Garhwali track by Pritam Bhartwan capturing village wedding photography and festive merriment.',
    lyrics: {
      devanagari: [
        'खींची ले फोटो भैजी, कैमरा का लेंस मा',
        'सजी छ बरात आज, पहाड़ी भेष मा',
      ],
      romanized: [
        'Kheenchi le photo bhaiji, camera ka lens ma',
        'Saji chha baraat aaj, pahadi bhesh ma',
      ],
      meaning: [
        'Snap our portrait today through the camera lens, O brother,',
        'As the wedding party gathers in full traditional Pahadi attire!',
      ],
    },
    bpm: 120,
  }),
  createRichTrack({
    id: 'gajna-pritam',
    title: 'Gajna',
    devanagariTitle: 'गजणा',
    artist: 'Pritam Bhartwan',
    artistId: 'pritam-bhartwan',
    albumId: 'album-heritage-legends',
    albumTitle: 'Pritam Bhartwan, Meena Rana & Heritage',
    releaseYear: '2003',
    valley: 'Tehri & Pauri Garhwal',
    era: '2000s Revival',
    region: 'Garhwali',
    folkForm: 'Lok Geet',
    instruments: ['Dhol-Damau', 'Bansuri', 'Dholak'],
    youtubeId: 'SnTFWsquP1o',
    durationSeconds: 288,
    moods: ['wedding', 'cassette-90s'],
    culturalNote:
      'Classic Garhwali folk hit by Padma Shri Pritam Bhartwan.',
    lyrics: {
      devanagari: [
        'गजणा की धार मा, बाजे मुरली की तान',
        'गढ़वाल की संस्कृति, हमरो स्वाभिमान',
      ],
      romanized: [
        'Gajna ki dhaar ma, baaje murali ki taan',
        'Garhwal ki sanskriti, hamro swabhimaan',
      ],
      meaning: [
        'Along the ridge of Gajna echoes the sweet melody of the flute,',
        'The culture of Garhwal is our enduring pride.',
      ],
    },
    bpm: 114,
  }),
  createRichTrack({
    id: 'chal-meri-saruli',
    title: 'Chal Meri Saruli',
    devanagariTitle: 'चल मेरी सरुली',
    artist: 'Pritam Bhartwan',
    artistId: 'pritam-bhartwan',
    albumId: 'album-heritage-legends',
    albumTitle: 'Pritam Bhartwan, Meena Rana & Heritage',
    releaseYear: '2006',
    valley: 'Garhwal',
    era: '2000s Revival',
    region: 'Garhwali',
    folkForm: 'Dance Lok Geet',
    instruments: ['Dholak', 'Bansuri', 'Harmonium'],
    youtubeId: 'NH2U9rR-WeI',
    durationSeconds: 276,
    moods: ['wedding', 'roadtrip'],
    culturalNote:
      'Evergreen Garhwali duet and dance favorite by Pritam Bhartwan.',
    lyrics: {
      devanagari: [
        'चल मेरी सरुली, डांडी-काँठी घूमण जाँला',
        'ठंडो पाणी धारू को, मिलि-जुलि पीण जाँला',
      ],
      romanized: [
        'Chal meri Saruli, dandi-kanthi ghooman jaanla',
        'Thando paani dhaaru ko, mili-juli peen jaanla',
      ],
      meaning: [
        'Come along, dear Saruli, let us stroll across the mountain ridges,',
        'And drink from the cool natural mountain springs together.',
      ],
    },
    bpm: 118,
  }),

  // =====================================================================
  // 6. MEENA RANA CLASSICS (4 VERIFIED TRACKS)
  // =====================================================================
  createRichTrack({
    id: 'o-sahiba-meena-rana',
    title: 'O Sahiba',
    devanagariTitle: 'ओ साहिबा',
    artist: 'Meena Rana',
    artistId: 'meena-rana',
    albumId: 'album-heritage-legends',
    albumTitle: 'Pritam Bhartwan, Meena Rana & Heritage',
    releaseYear: '2007',
    valley: 'Garhwal & Kumaon',
    era: '2000s Revival',
    region: 'Garhwali',
    folkForm: 'Romantic Duet',
    instruments: ['Bansuri', 'Dholak', 'Strings'],
    youtubeId: 'cAwBEaKahQs',
    durationSeconds: 280,
    moods: ['wedding', 'cassette-90s'],
    culturalNote:
      'Signature romantic melody sung by the Nightingale of Uttarakhand, Meena Rana.',
    lyrics: {
      devanagari: [
        'ओ साहिबा, तेरी याद मा जिया बेकरार छ',
        'डांड्यूं का पार बसी, हमरो सच्चो प्यार छ',
      ],
      romanized: [
        'O Sahiba, teri yaad ma jiya bekaraar chha',
        'Dandyun ka paar basi, hamro sacho pyaar chha',
      ],
      meaning: [
        'O beloved, in your remembrance my heart longs endlessly,',
        'Beyond the misty mountain peaks lives our true affection.',
      ],
    },
    bpm: 104,
  }),
  createRichTrack({
    id: 'ghuguti-ghuraona-laigi-meena',
    title: 'Ghuguti Ghuraona Laigi',
    devanagariTitle: 'घुघुती घुरौणा लैगी',
    artist: 'Meena Rana',
    artistId: 'meena-rana',
    albumId: 'album-heritage-legends',
    albumTitle: 'Pritam Bhartwan, Meena Rana & Heritage',
    releaseYear: '2009',
    valley: 'Tehri & Uttarkashi',
    era: '2000s Revival',
    region: 'Garhwali',
    folkForm: 'Khuded Geet',
    instruments: ['Bansuri', 'Harmonium', 'Dholak'],
    youtubeId: 'AwESlAx6py8',
    durationSeconds: 294,
    moods: ['khuded', 'cassette-90s'],
    culturalNote:
      'Meena Rana’s moving rendition of a daughter’s longing when the mountain dove coos in spring.',
    lyrics: {
      devanagari: [
        'घुघुती घुरौणा लैगी, चैत की बयार मा',
        'म्यारा मैत की याद औंदी, हर एक धार मा',
      ],
      romanized: [
        'Ghuguti ghuraona laigi, Chait ki bayar ma',
        'Myara mait ki yaad aundi, har ek dhaar ma',
      ],
      meaning: [
        'The Ghughuti dove has begun cooing in the spring breeze of Chaitra,',
        'Awakening memories of my maternal home across every mountain ridge.',
      ],
    },
    bpm: 92,
  }),
  createRichTrack({
    id: 'palyaa-gaon-ka-mohna',
    title: 'Palyaa Gaon Ka Mohna',
    devanagariTitle: 'पल्या गाँव का मोहना',
    artist: 'Meena Rana',
    artistId: 'meena-rana',
    albumId: 'album-heritage-legends',
    albumTitle: 'Pritam Bhartwan, Meena Rana & Heritage',
    releaseYear: '2004',
    valley: 'Pauri & Chamoli Garhwal',
    era: '2000s Revival',
    region: 'Garhwali',
    folkForm: 'Lok Geet',
    instruments: ['Dholak', 'Bansuri', 'Mandolin'],
    youtubeId: 'BoNjVYMZ1_Y',
    durationSeconds: 270,
    moods: ['wedding', 'cassette-90s'],
    culturalNote:
      'Classic Garhwali village courtship song ("Mohna from the village across the valley") by Meena Rana.',
    lyrics: {
      devanagari: [
        'पल्या गाँव का मोहना, बांसुरी बजांदो जा',
        'अवार-पवार डांडी मा, मीठो गीत सुणांदो जा',
      ],
      romanized: [
        'Palyaa gaon ka Mohna, bansuri bajando ja',
        'Awaar-pawaar dandi ma, meetho geet sunando ja',
      ],
      meaning: [
        'O Mohna from the village across the valley, play your bamboo flute as you pass,',
        'Let your sweet song echo from one hillside ridge to the other.',
      ],
    },
    bpm: 116,
  }),
  createRichTrack({
    id: 'heyji-meena-rana',
    title: 'HeyJi',
    devanagariTitle: 'हेजी — गढ़वाली गीत',
    artist: 'Meena Rana',
    artistId: 'meena-rana',
    albumId: 'album-heritage-legends',
    albumTitle: 'Pritam Bhartwan, Meena Rana & Heritage',
    releaseYear: '2015',
    valley: 'Garhwal',
    era: 'Modern Indie',
    region: 'Garhwali',
    folkForm: 'Conversational Duet',
    instruments: ['Dholak', 'Bansuri', 'Harmonium'],
    youtubeId: '2D5DQlQ6vDE',
    durationSeconds: 256,
    moods: ['wedding', 'roadtrip'],
    culturalNote:
      'Affectionate Garhwali duet capturing respectful and playful conversation ("HeyJi") in mountain households.',
    lyrics: {
      devanagari: [
        'हेजी सुणया बात मेरी, कौतिक मेला जाणा छ',
        'गढ़वाली पहनावा मा, अपणी संस्कृति सजाणा छ',
      ],
      romanized: [
        'HeyJi sunya baat meri, kautik mela jaana chha',
        'Garhwali pahnawa ma, apni sanskriti sajaana chha',
      ],
      meaning: [
        'Listen dear, let us head together to the village cultural fair,',
        'Adorned in traditional Garhwali attire to honor our heritage.',
      ],
    },
    bpm: 114,
  }),

  // =====================================================================
  // 7. AMIT SAAGAR HITS (4 VERIFIED TRACKS)
  // =====================================================================
  createRichTrack({
    id: 'chaita-ki-chaitwal',
    title: 'Chaita Ki Chaitwal',
    devanagariTitle: 'चैता की चैत्वाल',
    artist: 'Amit Saagar',
    artistId: 'amit-saagar',
    albumId: 'album-heritage-legends',
    albumTitle: 'Pritam Bhartwan, Meena Rana & Heritage',
    releaseYear: '2019',
    valley: 'Dehradun & Tehri Garhwal',
    era: 'Modern Indie',
    region: 'Garhwali',
    folkForm: 'Chaitwal / Folk Fusion',
    instruments: ['Ransingha', 'Dhol-Damau', 'Electric Guitar', 'Bansuri'],
    youtubeId: 'qhJ2htuDjlg',
    durationSeconds: 268,
    moods: ['wedding', 'roadtrip'],
    culturalNote:
      'Amit Saagar’s contemporary reimagining of the traditional Chaitra spring anthem honoring sibling kinship and the legendary flutist Jeetu Bagdwal.',
    lyrics: {
      devanagari: [
        'चैता की चैत्वाल, मेरी भैजी को रैबार',
        'फूली गे बुरांश डांडी, आई बसंत बहार',
        'जीतू बगड़वाल की बांसुरी, गूंजे सरी धार',
        'मैती देश की याद मा, छलक्यूं हिया को प्यार',
      ],
      romanized: [
        'Chaita ki Chaitwal, meri bhaiji ko raibaar',
        'Phooli ge buransh dandi, aayi basant bahaar',
        'Jeetu Bagdwal ki bansuri, goonje sari dhaar',
        'Maiti desh ki yaad ma, chhalkyun hiya ko pyaar',
      ],
      meaning: [
        'The spring song of Chaitra brings news and gifts from my dear brother.',
        'Rhododendrons have bloomed across the ridges; spring has arrived in full glory.',
        'The legendary flute of Jeetu Bagdwal echoes across every mountain peak.',
        'In remembrance of my maternal homeland, love overflows from the heart.',
      ],
    },
    bpm: 122,
  }),
  createRichTrack({
    id: 'sadi-ko-sapako',
    title: 'Sadi Ko Sapako',
    devanagariTitle: 'साड़ी को सपको',
    artist: 'Amit Saagar',
    artistId: 'amit-saagar',
    albumId: 'album-heritage-legends',
    albumTitle: 'Pritam Bhartwan, Meena Rana & Heritage',
    releaseYear: '2021',
    valley: 'Dehradun & Pauri Garhwal',
    era: 'Modern Indie',
    region: 'Garhwali',
    folkForm: 'Dance Folk Pop',
    instruments: ['Dhol-Damau', 'Bansuri', 'Synth'],
    youtubeId: '8_2B6MuOsk4',
    durationSeconds: 234,
    moods: ['wedding', 'roadtrip'],
    culturalNote:
      'Upbeat Garhwali wedding dance hit by Amit Saagar.',
    lyrics: {
      devanagari: [
        'साड़ी को सपको तेरो, नथुली को झमको',
        'पहाड़ी बरात मा आज, बाजे ढोल धमको',
      ],
      romanized: [
        'Sadi ko sapako tero, nathuli ko jhamko',
        'Pahadi baraat ma aaj, baaje dhol dhamko',
      ],
      meaning: [
        'The graceful drape of your saree and the sparkle of your golden Nathuli,',
        'Set the stage as the Dhol thunders in today’s mountain wedding!',
      ],
    },
    bpm: 126,
  }),
  createRichTrack({
    id: 'chaitwali-returns',
    title: 'Chaitwali Returns',
    devanagariTitle: 'चैत्वाली रिटर्न्स',
    artist: 'Amit Saagar',
    artistId: 'amit-saagar',
    albumId: 'album-heritage-legends',
    albumTitle: 'Pritam Bhartwan, Meena Rana & Heritage',
    releaseYear: '2022',
    valley: 'Tehri & Dehradun',
    era: 'Modern Indie',
    region: 'Garhwali',
    folkForm: 'Chaitwal Fusion',
    instruments: ['Ransingha', 'Dhol-Damau', 'Guitar'],
    youtubeId: 'NNm2_f941iY',
    durationSeconds: 252,
    moods: ['wedding', 'roadtrip'],
    culturalNote:
      'High-octane sequel to Chaita Ki Chaitwal featuring brass Ransingha and Dhol-Damau.',
    lyrics: {
      devanagari: [
        'फेर आई चैत की ऋतु, गूंजे रणसिंघा नाद',
        'चैत्वाली की मीठी धुन मा, ताजा ह्वे ग्यायी याद',
      ],
      romanized: [
        'Pher aayi Chait ki ritu, goonje Ransingha naad',
        'Chaitwali ki meethi dhun ma, taaza hwe gyayi yaad',
      ],
      meaning: [
        'Once again the spring month of Chaitra has arrived with the call of the Ransingha horn,',
        'Rekindling cherished memories in the sweet melody of Chaitwali.',
      ],
    },
    bpm: 124,
  }),
  createRichTrack({
    id: 'ta-chuma',
    title: 'Ta Chuma',
    devanagariTitle: 'ता छुमा',
    artist: 'Amit Saagar',
    artistId: 'amit-saagar',
    albumId: 'album-heritage-legends',
    albumTitle: 'Pritam Bhartwan, Meena Rana & Heritage',
    releaseYear: '2020',
    valley: 'Chamoli & Niti-Mana Border',
    era: 'Modern Indie',
    region: 'Garhwali',
    folkForm: 'High-Altitude Uttarakhand Folk Fusion',
    instruments: ['Dhol-Damau', 'Bansuri', 'Acoustic Guitar'],
    youtubeId: 'U5V2_OcwQu0',
    durationSeconds: 245,
    moods: ['roadtrip', 'wedding'],
    culturalNote:
      'Celebrates the high-altitude Bhotiya and Marchha folk rhythms of the Chamoli and Uttarkashi valleys.',
    lyrics: {
      devanagari: [
        'ता छुमा ता छुमा, ऊँची हिमालय की छांव मा',
        'रंग-बिरंगी ऊनी पंखी, नीति-माणा गांव मा',
      ],
      romanized: [
        'Ta chuma ta chuma, oonchi Uttarakhand ki chhaon ma',
        'Rang-birangi ooni pankhi, Niti-Mana gaon ma',
      ],
      meaning: [
        'Dancing in rhythm beneath the shadow of the high snow peaks,',
        'Wrapped in handwoven woolen shawls across the villages of Niti and Mana.',
      ],
    },
    bpm: 118,
  }),

  // =====================================================================
  // 8. PANDAVAAS CINEMATIC FOLK (5 VERIFIED TRACKS)
  // =====================================================================
  createRichTrack({
    id: 'ghughuti-basuti',
    title: 'Ghughuti Basuti',
    devanagariTitle: 'घुघुती बसुती',
    artist: 'Pandavaas',
    artistId: 'pandavaas',
    albumId: 'album-pandavaas-time',
    albumTitle: 'Pandavaas — Time Machine & Epics',
    releaseYear: '2018',
    valley: 'Srinagar & Chamoli Garhwal',
    era: 'Modern Indie',
    region: 'Garhwali',
    folkForm: 'Lullaby / Cinematic Folk',
    instruments: ['Bansuri', 'Acoustic Guitar', 'Hudka', 'Cello'],
    youtubeId: 'm2E_0XLNLLw',
    durationSeconds: 318,
    moods: ['khuded', 'roadtrip'],
    culturalNote:
      'Pandavaas transforms a centuries-old Garhwali maternal lullaby ("Ghughuti Basuti, Kya Khani Dudh-Bhati") into a deeply moving cinematic folk masterpiece.',
    lyrics: {
      devanagari: [
        'घुघुती बसुती, क्या खाणी दूध-भाती',
        'कख जाणी बौराणी, मैत की बाटा जाणी',
        'डांड्यूं मा कुयेड़ी लागी, मन मा खुद लागी',
        'निंदरी आ जा लाडला, राती की घड़ी भागी',
      ],
      romanized: [
        'Ghughuti basuti, kya khani doodh-bhati',
        'Kakh jaani baurani, mait ki baata jaani',
        'Dandyun ma kuyedi laagi, man ma khud laagi',
        'Nindari aa ja laadla, raati ki ghadi bhaagi',
      ],
      meaning: [
        'Cooing mountain dove, what will my child eat? Sweet milk and rice.',
        'Where does the wandering heart go? Along the footpath toward my maternal village.',
        'Mist has wrapped the high mountain ridges, and deep longing stirs within.',
        'May gentle sleep come to my beloved child as the quiet night unfolds.',
      ],
    },
    bpm: 88,
  }),
  createRichTrack({
    id: 'radha-pandavaas',
    title: 'Rādhā',
    devanagariTitle: 'राधा — पांडवास',
    artist: 'Pandavaas',
    artistId: 'pandavaas',
    albumId: 'album-pandavaas-time',
    albumTitle: 'Pandavaas — Time Machine & Epics',
    releaseYear: '2021',
    valley: 'Garhwal, Uttarakhand',
    era: 'Modern Indie',
    region: 'Garhwali',
    folkForm: 'Cinematic Folk Ballad',
    instruments: ['Bansuri', 'Strings', 'Acoustic Guitar', 'Dhol-Damau'],
    youtubeId: 'AoCjDPBTLpE',
    durationSeconds: 340,
    moods: ['khuded', 'roadtrip'],
    culturalNote:
      'Poetic and visual masterpiece by Pandavaas exploring devotion, patience, and Uttarakhand pastoral grace.',
    lyrics: {
      devanagari: [
        'राधा तेरी प्रीत मा, बंसी बाजे धार मा',
        'यमुना की लहरों सी, बगे माया संसार मा',
      ],
      romanized: [
        'Radha teri preet ma, bansi baaje dhaar ma',
        'Yamuna ki lahron si, bage maya sansaar ma',
      ],
      meaning: [
        'In devotion to Radha, the bamboo flute echoes across the mountain ridge,',
        'Like the waves of the Yamuna flows eternal love through the world.',
      ],
    },
    bpm: 94,
  }),
  createRichTrack({
    id: 'jeetu-bagdwal-pandavaas',
    title: 'Jeetu Bagdwal',
    devanagariTitle: 'जीतू बगड़वाल — लोक गाथा',
    artist: 'Pandavaas',
    artistId: 'pandavaas',
    albumId: 'album-pandavaas-time',
    albumTitle: 'Pandavaas — Time Machine & Epics',
    releaseYear: '2020',
    valley: 'Bagudi, Tehri Garhwal',
    era: 'Modern Indie',
    region: 'Garhwali',
    folkForm: 'Bagdwal Pawada / Folk Opera',
    instruments: ['Bansuri', 'Dhol-Damau', 'Hurka', 'Strings'],
    youtubeId: '2UpNnx6J1iE',
    durationSeconds: 355,
    moods: ['jagar', 'khuded'],
    culturalNote:
      'Recounts the mystical Garhwali legend of Jeetu Bagdwal, whose bamboo flute playing on the high Khatling Bugyal enchanted the mountain fairies (Aachhri).',
    lyrics: {
      devanagari: [
        'खतलिंग बुग्याल मा, बाजी जीतू की मुरली',
        'आछरीं मोहित ह्वे ग्यायी, सुणी बांसुरी सुरीली',
      ],
      romanized: [
        'Khatling bugyal ma, baaji Jeetu ki murali',
        'Aachhrin mohit hwe gyayi, suni bansuri sureeli',
      ],
      meaning: [
        'Across the high alpine meadow of Khatling echoed Jeetu’s bamboo flute,',
        'Enchanting the celestial mountain nymphs with its divine melody.',
      ],
    },
    bpm: 98,
  }),
  createRichTrack({
    id: 'myoladi-pandavaas',
    title: 'Myoladi',
    devanagariTitle: 'म्योलाड़ी',
    artist: 'Pandavaas',
    artistId: 'pandavaas',
    albumId: 'album-pandavaas-time',
    albumTitle: 'Pandavaas — Time Machine & Epics',
    releaseYear: '2022',
    valley: 'Rudraprayag & Chamoli',
    era: 'Modern Indie',
    region: 'Garhwali',
    folkForm: 'Pastoral Folk Ballad',
    instruments: ['Bansuri', 'Hudka', 'Acoustic Guitar'],
    youtubeId: 'AI9rWoMgs6Q',
    durationSeconds: 302,
    moods: ['khuded', 'roadtrip'],
    culturalNote:
      'Named after the wild Uttarakhand pear tree ("Myol / Mehal") standing solitary on terraced village slopes, symbolizing endurance and memory.',
    lyrics: {
      devanagari: [
        'पुंगड़ी की काँठी मा, ठाड़ी म्योलाड़ी की डाली',
        'बचपन की याद दिलावे, गांव की वा हरियाली',
      ],
      romanized: [
        'Pungdi ki kanthi ma, thaadi myoladi ki daali',
        'Bachpan ki yaad dilave, gaon ki wa hariyali',
      ],
      meaning: [
        'At the edge of the terraced field stands the wild Myoladi tree,',
        'Bringing back fond childhood memories of the village greenery.',
      ],
    },
    bpm: 96,
  }),
  createRichTrack({
    id: 'maangal-pandavaas',
    title: 'Maangal',
    devanagariTitle: 'मंगल — विवाह संस्कार गीत',
    artist: 'Pandavaas',
    artistId: 'pandavaas',
    albumId: 'album-pandavaas-time',
    albumTitle: 'Pandavaas — Time Machine & Epics',
    releaseYear: '2023',
    valley: 'Garhwal & Kumaon',
    era: 'Modern Indie',
    region: 'Garhwali',
    folkForm: 'Ceremonial Maangal Geet',
    instruments: ['Dhol-Damau', 'Shankh', 'Bansuri', 'Chorus'],
    youtubeId: 'W_kM4AZb3RM',
    durationSeconds: 315,
    moods: ['wedding', 'jagar'],
    culturalNote:
      'Preserves the ancient Vedic-folk "Maangal" wedding chants sung by village women ("Mangaleri") during sacred Uttarakhand marriage rituals.',
    lyrics: {
      devanagari: [
        'देवाधिदेव महादेव, गौरा पार्वती को ब्याव',
        'गावा मंगल गीत सुहागिन, शुभ घड़ी को चाव',
      ],
      romanized: [
        'Devadhidev Mahadev, Gaura Parvati ko byaav',
        'Gaawa maangal geet suhaagin, shubh ghadi ko chaav',
      ],
      meaning: [
        'Honoring the sacred union of Lord Shiva and Uttarakhand daughter Parvati,',
        'Sing auspicious Maangal verses in celebration of this blessed hour.',
      ],
    },
    bpm: 100,
  }),

  // =====================================================================
  // 9. BEDU PAKO, KAFAL PAKKO & EVERGREEN LEGENDS (5 VERIFIED TRACKS)
  // =====================================================================
  createRichTrack({
    id: 'bedu-pako-baro-masa',
    title: 'Bedu Pako Baro Masa',
    devanagariTitle: 'बेडू पाको बारो मासा',
    artist: 'Mohan Upreti & Brijendra Lal Sah',
    artistId: 'mohan-upreti-kalpana',
    albumId: 'album-heritage-legends',
    albumTitle: 'Pritam Bhartwan, Meena Rana & Heritage',
    releaseYear: '1952',
    valley: 'Almora, Kumaon',
    era: 'Golden Classics',
    region: 'Kumaoni',
    folkForm: 'Jhora / Chanchari',
    instruments: ['Hurka', 'Bansuri', 'Harmonium', 'Manjeera'],
    youtubeId: 'qJO9LL_KofY',
    durationSeconds: 245,
    moods: ['wedding', 'roadtrip', 'cassette-90s'],
    culturalNote:
      'The unofficial cultural anthem of Uttarakhand, composed in 1952 in Almora by Mohan Upreti and Brijendra Lal Sah.',
    lyrics: {
      devanagari: [
        'बेडू पाको बारो मासा, ओ नरेणा काफल पाको चैत मेरी छैला',
        'रुण भुन दिन आयो, ओ नरेणा पुज्यूं म्यार मैत मेरी छैला',
        'अल्मोड़ा को लाला बाजार, ओ नरेणा लाल माटी को सीड़ो मेरी छैला',
        'तेरी खुटमा काँटो बुड्यो, ओ नरेणा म्यार खुटमा पीड़ो मेरी छैला',
      ],
      romanized: [
        'Bedu pako baro masa, O Narena kafal pako Chait meri chhaila',
        'Run bhun din aayo, O Narena pujyun myar mait meri chhaila',
        'Almora ko Lala Bazaar, O Narena laal maati ko seedo meri chhaila',
        'Teri khutma kanto budyo, O Narena myar khutma peedo meri chhaila',
      ],
      meaning: [
        'Wild figs (Bedu) ripen all twelve months, O dear friend, but Kafal berries ripen only in spring (Chait)!',
        'The pleasant humming season has arrived; let me journey back to my maternal village (Mait).',
        'Through the historic Lala Bazaar of Almora, lined with steps of red mountain earth.',
        'If a thorn pierces your foot, O beloved, the sharp pain is felt in mine.',
      ],
    },
    bpm: 112,
  }),
  createRichTrack({
    id: 'bedu-pako-kalpana-chauhan',
    title: 'Bedu Pako Baro Masa (Evergreen)',
    devanagariTitle: 'बेडू पाको — कल्पना चौहान',
    artist: 'Kalpana Chauhan',
    artistId: 'mohan-upreti-kalpana',
    albumId: 'album-heritage-legends',
    albumTitle: 'Pritam Bhartwan, Meena Rana & Heritage',
    releaseYear: '2004',
    valley: 'Almora & Dehradun',
    era: '2000s Revival',
    region: 'Kumaoni',
    folkForm: 'Chanchari / Stage Anthem',
    instruments: ['Dholak', 'Hurka', 'Bansuri', 'Synthesizer'],
    youtubeId: 'ooDfUyPTmCA',
    durationSeconds: 262,
    moods: ['wedding', 'roadtrip'],
    culturalNote:
      'Kalpana Chauhan’s celebrated studio and stage rendition of Bedu Pako Baro Masa that introduced the classic to a new generation.',
    lyrics: {
      devanagari: [
        'बेडू पाको बारो मासा, ओ नरेणा काफल पाको चैत मेरी छैला',
        'आपणु उत्तराखंड प्यारो, गूंजे देश-विदेश मेरी छैला',
      ],
      romanized: [
        'Bedu pako baro masa, O Narena kafal pako Chait meri chhaila',
        'Aapanu Uttarakhand pyaro, goonje desh-videsh meri chhaila',
      ],
      meaning: [
        'Wild figs ripen all year round, O friend, while Kafal berries ripen in spring!',
        'The melody of our beloved Uttarakhand echoes across India and the world.',
      ],
    },
    bpm: 118,
  }),
  createRichTrack({
    id: 'kafal-pakko-pammy',
    title: 'Kafal Pakko',
    devanagariTitle: 'काफल पाको चैत मेरी छैला',
    artist: 'Pammy Nawal',
    artistId: 'new-wave-2026',
    albumId: 'album-2026-drops',
    albumTitle: '2025–2026 Fresh Pahadi Drops',
    releaseYear: '2019',
    valley: 'Nainital & Almora',
    era: 'Modern Indie',
    region: 'Kumaoni',
    folkForm: 'Chanchari Dance',
    instruments: ['Hurka', 'Bansuri', 'Dholak'],
    youtubeId: 'TbhxB_OeB0E',
    durationSeconds: 254,
    moods: ['wedding', 'roadtrip'],
    culturalNote:
      'Vibrant rendition by Pammy Nawal celebrating the ripening of crimson Kafal berries in spring across Kumaon.',
    lyrics: {
      devanagari: [
        'काफल पाको चैत मेरी छैला, बेडू पाको बारो मासा',
        'ऊँची डांडी बुरांश फूल्यो, मन मा उठी मिठी आसा',
      ],
      romanized: [
        'Kafal pako Chait meri chhaila, bedu pako baro masa',
        'Oonchi dandi buransh phoolyo, man ma uthi meethi aasa',
      ],
      meaning: [
        'The Kafal berries have ripened in spring, O beloved, while wild figs ripen all year.',
        'Rhododendrons bloom on high ridges, awakening sweet hope in the heart.',
      ],
    },
    bpm: 116,
  }),
  createRichTrack({
    id: 'kafal-suri-sajwan',
    title: 'Kafal',
    devanagariTitle: 'काफल — सूरी सजवाण',
    artist: 'Suri Sajwan',
    artistId: 'new-wave-2026',
    albumId: 'album-2026-drops',
    albumTitle: '2025–2026 Fresh Pahadi Drops',
    releaseYear: '2023',
    valley: 'Tehri & Uttarkashi, Garhwal',
    era: 'Modern Indie',
    region: 'Garhwali',
    folkForm: 'Indie Folk Ballad',
    instruments: ['Acoustic Guitar', 'Bansuri', 'Dholak'],
    youtubeId: 'nKjE_RgNipY',
    durationSeconds: 240,
    moods: ['roadtrip', 'khuded'],
    culturalNote:
      'Contemporary Garhwali indie-folk song by Suri Sajwan inspired by the wild Kafal harvest and summer memories in the hills.',
    lyrics: {
      devanagari: [
        'डाल्यूं मा पाकी ग्यायी, मीठा-मीठा काफल',
        'बचपन की दगड़्यूं संग, बणों की वा चहल-पहल',
      ],
      romanized: [
        'Dalyun ma paaki gyayi, meetha-meetha kafal',
        'Bachpan ki dagadyun sang, banon ki wa chahal-pahal',
      ],
      meaning: [
        'Sweet crimson Kafal berries have ripened upon the forest boughs,',
        'Reminding us of childhood laughter with friends in the mountain woods.',
      ],
    },
    bpm: 106,
  }),
  createRichTrack({
    id: 'meri-chit-chor',
    title: 'Meri Chit Chor',
    devanagariTitle: 'मेरी चित चोर',
    artist: 'Mahesh Kumar & Mamta Arya',
    artistId: 'new-wave-2026',
    albumId: 'album-inder-arya-hits',
    albumTitle: 'Inder Arya — Kumaoni Celebrations',
    releaseYear: '2022',
    valley: 'Almora & Haldwani, Kumaon',
    era: 'Modern Indie',
    region: 'Kumaoni',
    folkForm: 'Kumaoni Romantic Duet',
    instruments: ['Hurka', 'Dholak', 'Bansuri'],
    youtubeId: 'gt5kvLtMGNM',
    durationSeconds: 258,
    moods: ['wedding', 'roadtrip'],
    culturalNote:
      'Beloved Kumaoni duet by Mahesh Kumar and Mamta Arya celebrating romantic banter and village festivities.',
    lyrics: {
      devanagari: [
        'ओ मेरी चित चोर, तेरी मीठी मुस्कान',
        'अल्मोड़ा की घाटी मा, बसी छ मेरी जान',
      ],
      romanized: [
        'O meri chit chor, teri meethi muskaan',
        'Almora ki ghati ma, basi chha meri jaan',
      ],
      meaning: [
        'O stealer of my heart, your sweet smile brightens the day,',
        'In the scenic valley of Almora dwells my very soul.',
      ],
    },
    bpm: 120,
  }),
  createRichTrack({
    id: 'pawandeep-rajan-chholiya-dhun',
    title: 'Pyari Janmabhoomi (Mero Pahad)',
    devanagariTitle: 'प्यारी जन्मभूमि (मेरो पहाड़) — पवनदीप राजन',
    artist: 'Pawandeep Rajan',
    artistId: 'pawandeep-rajan',
    albumId: 'album-heritage-legends',
    albumTitle: 'Pritam Bhartwan, Meena Rana & Heritage',
    releaseYear: '2024',
    valley: 'Champawat & Pithoragarh, Kumaon',
    era: 'Modern Indie',
    region: 'Kumaoni',
    folkForm: 'Kumaoni Acoustic Folk & Chholiya',
    instruments: ['Dhol-Damau', 'Acoustic Guitar', 'Bansuri', 'Hurka'],
    youtubeId: '9C1jDCrULwo',
    durationSeconds: 248,
    moods: ['roadtrip', 'wedding'],
    culturalNote:
      'Soulful Kumaoni folk session by Champawat-born vocalist and multi-instrumentalist Pawandeep Rajan honoring the mountain melodies of Uttarakhand.',
    lyrics: {
      devanagari: [
        'ऊँची डांडी काँठी मा, गूंजे पहाड़ी तान',
        'चंपावत की माटी को, अपणो प्यारो मान',
      ],
      romanized: [
        'Oonchi dandi kanthi ma, goonje pahadi taan',
        'Champawat ki maati ko, apno pyaro maan',
      ],
      meaning: [
        'Across the high ridges and mountain passes echoes the Pahadi melody,',
        'Honoring the beloved soil and heritage of Champawat.',
      ],
    },
    bpm: 108,
  }),
];
