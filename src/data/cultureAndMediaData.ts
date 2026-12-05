import { RegionType } from './tracks';

export interface ArtistExtendedMeta {
  artistId: string;
  verified: boolean;
  followersCount: number;
  monthlyListeners: string;
  coverImageUrl: string;
  languages: string[];
  originDistrict: string;
  awards: string[];
  relatedArtistIds: string[];
}

export const ARTIST_EXTENDED_META: Record<string, ArtistExtendedMeta> = {
  'narendra-singh-negi': {
    artistId: 'narendra-singh-negi',
    verified: true,
    followersCount: 482900,
    monthlyListeners: '1.2M',
    coverImageUrl: 'https://i.ytimg.com/vi/JnLqkI-88Qo/hqdefault.jpg',
    languages: ['Garhwali', 'Hindi'],
    originDistrict: 'Pauri Garhwal, Uttarakhand',
    awards: ['Garhwal Ratna', 'Sangeet Natak Akademi Award', 'Kedar Singh Rawat Environment Award'],
    relatedArtistIds: ['pritam-bhartwan', 'meena-rana', 'chander-singh-rahi', 'hira-singh-rana'],
  },
  'priyanka-meher': {
    artistId: 'priyanka-meher',
    verified: true,
    followersCount: 319400,
    monthlyListeners: '940K',
    coverImageUrl: 'https://i.ytimg.com/vi/Q2qgdDjxCcA/hqdefault.jpg',
    languages: ['Kumaoni', 'Garhwali', 'Jaunsari'],
    originDistrict: 'Dehradun & Nainital, Uttarakhand',
    awards: ['Young Uttarakhand Folk Icon 2025', 'Best Indie Folk Collaboration'],
    relatedArtistIds: ['pandavaas', 'inder-arya', 'amit-saagar', 'new-wave-2026'],
  },
  'pappu-karki': {
    artistId: 'pappu-karki',
    verified: true,
    followersCount: 510200,
    monthlyListeners: '1.4M',
    coverImageUrl: 'https://i.ytimg.com/vi/6jMJCe2_9Vk/hqdefault.jpg',
    languages: ['Kumaoni', 'Garhwali'],
    originDistrict: 'Pithoragarh, Kumaon',
    awards: ['Kumaon Kokil Tribute Award', 'Immortal Folk Heritage Honour'],
    relatedArtistIds: ['inder-arya', 'mohan-upreti-kalpana', 'meena-rana', 'hira-singh-rana'],
  },
  'inder-arya': {
    artistId: 'inder-arya',
    verified: true,
    followersCount: 645000,
    monthlyListeners: '2.1M',
    coverImageUrl: 'https://i.ytimg.com/vi/4cw3x0tU-pk/hqdefault.jpg',
    languages: ['Kumaoni', 'Garhwali'],
    originDistrict: 'Almora & Haldwani, Kumaon',
    awards: ['Global Viral Folk Anthem Award (Gulabi Sharara)', 'Uttarakhand Music Icon'],
    relatedArtistIds: ['pappu-karki', 'priyanka-meher', 'anisha-ranghar', 'new-wave-2026'],
  },
  'pandavaas': {
    artistId: 'pandavaas',
    verified: true,
    followersCount: 390500,
    monthlyListeners: '880K',
    coverImageUrl: 'https://i.ytimg.com/vi/m2E_0XLNLLw/hqdefault.jpg',
    languages: ['Garhwali', 'Kumaoni', 'Sanskrit'],
    originDistrict: 'Dehradun & Rudraprayag, Garhwal',
    awards: ['Best Cinematic Folk Collective', 'Uttarakhand Cultural Preservation Award'],
    relatedArtistIds: ['narendra-singh-negi', 'priyanka-meher', 'amit-saagar', 'basanti-bisht'],
  },
  'pritam-bhartwan': {
    artistId: 'pritam-bhartwan',
    verified: true,
    followersCount: 412000,
    monthlyListeners: '960K',
    coverImageUrl: 'https://i.ytimg.com/vi/dTFiRCnj2Sc/hqdefault.jpg',
    languages: ['Garhwali', 'Jaunsari'],
    originDistrict: 'Raipur, Dehradun, Garhwal',
    awards: ['Padma Shri (2019)', 'Jagar Samrat Title', 'International Folk Envoy'],
    relatedArtistIds: ['narendra-singh-negi', 'basanti-bisht', 'meena-rana', 'chander-singh-rahi'],
  },
  'meena-rana': {
    artistId: 'meena-rana',
    verified: true,
    followersCount: 378000,
    monthlyListeners: '890K',
    coverImageUrl: 'https://i.ytimg.com/vi/cAwBEaKahQs/hqdefault.jpg',
    languages: ['Garhwali', 'Kumaoni', 'Jaunsari'],
    originDistrict: 'Uttarakhand',
    awards: ['Nightingale of Uttarakhand', 'Best Female Folk Vocalist (10x)'],
    relatedArtistIds: ['narendra-singh-negi', 'pritam-bhartwan', 'girish-sundriyal', 'pappu-karki'],
  },
  'amit-saagar': {
    artistId: 'amit-saagar',
    verified: true,
    followersCount: 289000,
    monthlyListeners: '740K',
    coverImageUrl: 'https://i.ytimg.com/vi/qhJ2htuDjlg/hqdefault.jpg',
    languages: ['Garhwali', 'Kumaoni'],
    originDistrict: 'Dehradun & Tehri Garhwal',
    awards: ['Chaitwal Revival Award', 'Best Folk Fusion Producer'],
    relatedArtistIds: ['pandavaas', 'priyanka-meher', 'inder-arya', 'new-wave-2026'],
  },
  'mohan-upreti-kalpana': {
    artistId: 'mohan-upreti-kalpana',
    verified: true,
    followersCount: 264000,
    monthlyListeners: '620K',
    coverImageUrl: 'https://i.ytimg.com/vi/qJO9LL_KofY/hqdefault.jpg',
    languages: ['Kumaoni', 'Garhwali'],
    originDistrict: 'Almora, Kumaon',
    awards: ['Architects of Bedu Pako', 'National Theatre & Folk Heritage Honour'],
    relatedArtistIds: ['pappu-karki', 'chander-singh-rahi', 'hira-singh-rana', 'basanti-bisht'],
  },
  'basanti-bisht': {
    artistId: 'basanti-bisht',
    verified: true,
    followersCount: 245000,
    monthlyListeners: '510K',
    coverImageUrl: 'https://i.ytimg.com/vi/m2E_0XLNLLw/hqdefault.jpg',
    languages: ['Garhwali', 'Kumaoni'],
    originDistrict: 'Dewal, Chamoli Garhwal',
    awards: ['Padma Shri (2017)', 'First Female Jagar Custodian', 'Ahilya Devi Samman'],
    relatedArtistIds: ['pritam-bhartwan', 'narendra-singh-negi', 'chander-singh-rahi', 'pandavaas'],
  },
};

export interface CuratedPlaylist {
  id: string;
  title: string;
  devanagariTitle: string;
  subtitle?: string;
  languageLabel?: string;
  category:
    | 'Trending'
    | 'Regional'
    | 'Devotional'
    | 'Traditional Folk'
    | 'Romantic'
    | 'Old Classics'
    | 'Wedding'
    | 'Roadtrip'
    | 'Personalized';
  region: RegionType | 'All';
  description: string;
  coverVideoId: string;
  trackIds: string[];
  accentColor: string;
}

export const CURATED_PLAYLISTS: CuratedPlaylist[] = [
  {
    id: 'pl-trending-devbhoomi',
    title: 'Trending in Devbhoomi 2026',
    devanagariTitle: 'देवभूमि ट्रेंडिंग २०२६',
    category: 'Trending',
    region: 'All',
    description: 'The most streamed Garhwali, Kumaoni & Jaunsari hits across Dehradun, Haldwani, Almora and Pauri.',
    coverVideoId: 'A4tzOVhGGpc',
    trackIds: [
      'hey-darji-dida',
      'dil-wali-dulhaniya',
      'roop-ku-mantar',
      'gulabi-sharara',
      'chaita-ki-chaitwal',
      'jaganto-2026',
      'ghas-kati-2026',
    ],
    accentColor: '#E11D48',
  },
  {
    id: 'pl-sacred-jagar-devotional',
    title: 'Sacred Jagar & Maangal Bhajans',
    devanagariTitle: 'पवित्र जागर एवं मंगल भजन',
    category: 'Devotional',
    region: 'All',
    description: 'Spiritual invocations of Nanda Devi, Golu Devta, Jeetu Bagdwal and auspicious Uttarakhand Maangal chants.',
    coverVideoId: 'dTFiRCnj2Sc',
    trackIds: [
      'chaita-ki-chaitwal',
      'jaganto-2026',
      'ghughuti-basuti-pandavaas',
      'thando-re-thando',
    ],
    accentColor: '#D97706',
  },
  {
    id: 'pl-pahadi-byaav-wedding',
    title: 'Pahadi Byaav & Wedding Barat',
    devanagariTitle: 'पहाड़ी ब्याव एवं बारात धमाल',
    category: 'Wedding',
    region: 'All',
    description: 'High-energy Chholiya, Masakbeen, and Dhol-Damau wedding dance anthems for every Pahadi celebration.',
    coverVideoId: '4cw3x0tU-pk',
    trackIds: [
      'hey-darji-dida',
      'dil-wali-dulhaniya',
      'gulabi-sharara',
      'fwa-baga-re',
      'ramm-jhama-2026',
    ],
    accentColor: '#E11D48',
  },
  {
    id: 'pl-90s-golden-cassettes',
    title: '90s Golden Cassettes & Legends',
    devanagariTitle: '९० का दशक — सदाबहार कैसेट',
    category: 'Old Classics',
    region: 'Garhwali',
    description: 'Original analog warmth from Narendra Singh Negi, Mohan Upreti, Chander Singh Rahi & Pritam Bhartwan.',
    coverVideoId: 'JnLqkI-88Qo',
    trackIds: [
      'thando-re-thando',
      'ghughuti-ghuron-lagi',
      'basant-ritu-maa-jaiyee',
      'mulmul-ke-ko-hesni-che',
      'katha-kathguli',
      'bedu-pako-baro-masa',
    ],
    accentColor: '#B45309',
  },
  {
    id: 'pl-mountain-maya-romance',
    title: 'Mountain Maya — Romantic Duets',
    devanagariTitle: 'पहाड़ी माया — प्रेम गीत',
    category: 'Romantic',
    region: 'All',
    description: 'Acoustic melodies and heartfelt duets celebrating love across misty pine valleys.',
    coverVideoId: 'Q2qgdDjxCcA',
    trackIds: [
      'roop-ku-mantar',
      'ramm-jhama-2026',
      'ghumai-de',
      'dhana-priyanka',
      'mulmul-ke-ko-hesni-che',
    ],
    accentColor: '#EC4899',
  },
  {
    id: 'pl-traditional-lok-folk',
    title: 'Pure Lok Geet, Chanchari & Harul',
    devanagariTitle: 'पारंपरिक लोकगीत, चांचरी व हारुल',
    category: 'Traditional Folk',
    region: 'All',
    description: 'Unadulterated traditional rhythms featuring Hurka, Dhol-Damau, Ransingha and pastoral Bansuri.',
    coverVideoId: '6jMJCe2_9Vk',
    trackIds: [
      'fwa-baga-re',
      'thando-re-thando',
      'ghughuti-ghuron-lagi',
      'jaganto-2026',
      'ghas-kati-2026',
    ],
    accentColor: '#059669',
  },
  {
    id: 'pl-kumaon-highlands',
    title: 'Kumaon Highlands — Almora to Pithoragarh',
    devanagariTitle: 'कुमाऊँ की वादियाँ — अल्मोड़ा से पिथौरागढ़',
    category: 'Regional',
    region: 'Kumaoni',
    description: 'Essential Kumaoni Chanchari, Jhora, and modern hits from Late Pappu Karki, Inder Arya & Mohan Upreti.',
    coverVideoId: '6jMJCe2_9Vk',
    trackIds: [
      'fwa-baga-re',
      'dil-wali-dulhaniya',
      'ghas-kati-2026',
      'ghumai-de',
      'dhana-priyanka',
    ],
    accentColor: '#0284C7',
  },
  {
    id: 'pl-jaunsar-bawar-tribal',
    title: 'Jaunsar-Bawar Harul & Nati',
    devanagariTitle: 'जौनसार-बावर हारुल एवं नाटी',
    category: 'Regional',
    region: 'Jaunsari',
    description: 'Rhythmic tribal folk heritage from Chakrata, Tons Valley, and Jaunsar-Bawar.',
    coverVideoId: 'm2E_0XLNLLw',
    trackIds: [
      'jaganto-2026',
      'hey-darji-dida',
      'roop-ku-mantar',
      'thando-re-thando',
    ],
    accentColor: '#7C3AED',
  },
];

export interface PodcastChapter {
  id: string;
  timestamp: string;
  speaker: string;
  devanagari: string;
  roman: string;
  english: string;
  durationSec: number;
}

export interface PodcastEpisode {
  id: string;
  title: string;
  devanagariTitle: string;
  host: string;
  guest: string;
  channelName?: string;
  artistId?: string;
  category:
    | 'Podcast'
    | 'Artist Interview'
    | 'Cultural Storytelling'
    | 'Folklore / Jagar'
    | 'Recorded Radio';
  region: RegionType | 'All';
  durationText: string;
  durationSeconds: number;
  summary: string;
  fullDescription?: string;
  youtubeId: string;
  searchQuery: string;
  publishedDate: string;
  chapters: PodcastChapter[];
}

export const PODCASTS_AND_SHOWS: PodcastEpisode[] = [
  {
    id: 'pod-negi-da-poetry',
    title: '50 Years of Garhwal Ratna Narendra Singh Negi: Poetry, Satire & Khuded',
    devanagariTitle: 'नरेंद्र सिंह नेगी: ५० वर्षों की लोक-काव्य यात्रा',
    host: 'Devbhoomi Dialogue',
    channelName: 'Devbhoomi Dialogue',
    guest: 'Narendra Singh Negi',
    artistId: 'narendra-singh-negi',
    category: 'Artist Interview',
    region: 'Garhwali',
    durationText: '28:40',
    durationSeconds: 1720,
    summary:
      'An intimate studio conversation with Garhwal Ratna Narendra Singh Negi on five decades of chronicling mountain migration, Tehri displacement, and Chaitra longing.',
    fullDescription: `In this landmark studio episode of Devbhoomi Dialogue, Garhwal Ratna Narendra Singh Negi reflects on 50 years of composing Garhwali poetry, political satire, and timeless Khuded ballads.

From recording Garhwali Geet-Mala in the 1970s to writing "Thando Re Thando" and "Nauchhami Naraina", Negi Da shares unheard stories from Pauri Garhwal and his advice to young Uttarakhand musicians.

Chapters:
00:00 Welcome & 50 Years of Garhwali Folk Poetry
04:15 Early 1970s Days & Garhwali Geet-Mala
11:30 The Craft of Khuded & Mountain Longing
18:05 Village Springs, Kafal Season & Homeland Memory
24:20 Message to the New Generation of Pahadi Artists`,
    youtubeId: 'JnLqkI-88Qo',
    searchQuery: 'Narendra Singh Negi interview Garhwali folk music journey',
    publishedDate: 'Oct 2026',
    chapters: [
      {
        id: 'ch-negi-1',
        timestamp: '00:00',
        speaker: 'Host (Devbhoomi Dialogue)',
        devanagari: 'स्यामे स्यामे दगड़ियों! काफल एफएम की इस विशेष भेंटवार्ता में आज हमारे साथ हैं गढ़रत्न नरेंद्र सिंह नेगी जी।',
        roman: 'Syame Syame Dagadiyo! Aaj hamare saath hain Garhwal Ratna Narendra Singh Negi ji.',
        english: 'Welcome & 50 Years of Garhwali Folk Poetry',
        durationSec: 14,
      },
      {
        id: 'ch-negi-2',
        timestamp: '04:15',
        speaker: 'Narendra Singh Negi',
        devanagari: 'जब मैंने १९७० के दशक में गढ़वाली गीत-माला से शुरुआत की, तब मेरा एक ही सपना था कि हमारे डांडी-काँठ्यूं का सुख-दुख गूंजे।',
        roman: 'Jab maine 1970 ke dashak mein Garhwali Geet-Mala se shuruat ki.',
        english: 'Early 1970s Days & Garhwali Geet-Mala',
        durationSec: 16,
      },
      {
        id: 'ch-negi-3',
        timestamp: '11:30',
        speaker: 'Host (Devbhoomi Dialogue)',
        devanagari: 'नेगी दा, आपके खुदेड़ गीत जैसे "ठंडो रे ठंडो" आज भी प्रवासी पहाड़ियों की आंखों में आंसू ले आते हैं।',
        roman: 'Negi Da, aapke Khuded geet aaj bhi pravasi pahadiyon ki aankhon mein aansu le aate hain.',
        english: 'The Craft of Khuded & Mountain Longing',
        durationSec: 13,
      },
      {
        id: 'ch-negi-4',
        timestamp: '18:05',
        speaker: 'Narendra Singh Negi',
        devanagari: 'खुदेड़ केवल विरह नहीं है, वह अपनी जड़ों से जुड़े रहने की पुकार है।',
        roman: 'Khuded kewal virah nahi hai, wah apni jadon se jude rehne ki pukar hai.',
        english: 'Village Springs, Kafal Season & Homeland Memory',
        durationSec: 16,
      },
      {
        id: 'ch-negi-5',
        timestamp: '24:20',
        speaker: 'Narendra Singh Negi',
        devanagari: 'आधुनिक वाद्ययंत्र ज़रूर बजाएं, लेकिन अपनी बोली और ढोल-दमाऊं कभी न छोड़ें।',
        roman: 'Aadhunik vadyayantra zaroor bajayein, lekin apni boli aur dhol-damau kabhi na chhodein.',
        english: 'Message to the New Generation of Pahadi Artists',
        durationSec: 14,
      },
    ],
  },
  {
    id: 'pod-dhol-sagar-mystery',
    title: 'Secrets of Dhol Sagar: The Ancient Oral Scripture of Uttarakhand Drummers',
    devanagariTitle: 'ढोल सागर का रहस्य और नाद विज्ञान',
    host: 'Kafal Originals',
    channelName: 'Kafal Originals',
    guest: 'Padma Shri Pritam Bhartwan',
    artistId: 'pritam-bhartwan',
    category: 'Folklore / Jagar',
    region: 'Garhwali',
    durationText: '34:15',
    durationSeconds: 2055,
    summary:
      'Decoding the sacred talas, Badhai, Dhuinyel, and Nauakari rhythms of the Garhwali Dhol-Damau tradition with Padma Shri Pritam Bhartwan.',
    fullDescription: `Padma Shri Pritam Bhartwan joins Kafal Originals to unpack Dhol Sagar — the ancient unwritten treatise of Himalayan drumming passed down by Auji and Bajgi custodians across Garhwal.

Explore how wedding Badhai talas differ from dusk Dhuinyel invocations during sacred village Jagar ceremonies.

Chapters:
00:00 Introduction to Dhol Sagar & Naad Parampara
07:40 Oral Lineages of Auji & Bajgi Master Drummers
16:10 Wedding Badhai Taal vs Sacred Dhuinyel Taal
23:50 Spiritual Resonance of Evening Jagar Invocations`,
    youtubeId: 'dTFiRCnj2Sc',
    searchQuery: 'Pritam Bhartwan Dhol Sagar Jagar interview Uttarakhand',
    publishedDate: 'Nov 2026',
    chapters: [
      {
        id: 'ch-dhol-1',
        timestamp: '00:00',
        speaker: 'Kafal Originals',
        devanagari: 'आज के पॉडकास्ट में हम पद्मश्री प्रीतम भरतवाण जी के साथ "ढोल सागर" के प्राचीन रहस्य पर चर्चा कर रहे हैं।',
        roman: 'Aaj hum Padma Shri Pritam Bhartwan ji ke saath Dhol Sagar par charcha kar rahe hain.',
        english: 'Introduction to Dhol Sagar & Naad Parampara',
        durationSec: 14,
      },
      {
        id: 'ch-dhol-2',
        timestamp: '07:40',
        speaker: 'Padma Shri Pritam Bhartwan',
        devanagari: 'ढोल सागर शिव के डमरू से निकला नाद-वेद है। हमारे औजी गुरुओं ने सैकड़ों तालों को कंठस्थ रखा।',
        roman: 'Dhol Sagar Shiv ke damru se nikla Naad-Ved hai.',
        english: 'Oral Lineages of Auji & Bajgi Master Drummers',
        durationSec: 15,
      },
      {
        id: 'ch-dhol-3',
        timestamp: '16:10',
        speaker: 'Kafal Originals',
        devanagari: 'बारात के समय बजने वाली "बधाई ताल" और देव-आह्वान की "धुंयाल ताल" में क्या अंतर होता है?',
        roman: 'Badhai Taal aur Dhuinyel Taal mein kya antar hota hai?',
        english: 'Wedding Badhai Taal vs Sacred Dhuinyel Taal',
        durationSec: 12,
      },
      {
        id: 'ch-dhol-4',
        timestamp: '23:50',
        speaker: 'Padma Shri Pritam Bhartwan',
        devanagari: 'जब संध्या काल में धुंयाल बजती है तो संपूर्ण घाटी में आध्यात्मिक कंपन जाग उठता है।',
        roman: 'Jab sandhya kaal mein Dhuinyel bajti hai to ghati mein aadhyatmik kampan jaag uthta hai.',
        english: 'Spiritual Resonance of Evening Jagar Invocations',
        durationSec: 15,
      },
    ],
  },
  {
    id: 'pod-jeetu-bagdwal-epic',
    title: 'The Legend of Jeetu Bagdwal & the Enchanted Bansuri of Khait Parvat',
    devanagariTitle: 'जीतू बगड्वाल और खैट पर्वत की आछरियां',
    host: 'Curious Corner by Ankita',
    channelName: 'Curious Corner by Ankita',
    guest: 'Ishan Dobhal & Tehri Oral Bards',
    artistId: 'pandavaas',
    category: 'Cultural Storytelling',
    region: 'Garhwali',
    durationText: '22:10',
    durationSeconds: 1330,
    summary:
      'Immersive storytelling recounting how young flutist Jeetu Bagdwal of Bagudi village mesmerized the Nine Sister Aachharis of Khait Parvat.',
    fullDescription: `Step into the misty meadows of Tehri Garhwal on Curious Corner by Ankita as we retell the unforgettable folklore of Jeetu Bagdwal — the nobleman whose bamboo flute charmed the mountain fairies of Khait Parvat.

Featuring insights from Ishan Dobhal on how monsoon Ropani paddy fields preserve the memory of Jeetu's vow.

Chapters:
00:00 Bagudi Village & the Enchanted Flute of Jeetu
06:30 Asarh Monsoon & the Journey Across Khait Parvat
13:45 Encounter with the Nine Sister Aachharis
19:10 The Ropani Vow & Immortal Jagar Legacy`,
    youtubeId: 'm2E_0XLNLLw',
    searchQuery: 'Jeetu Bagdwal Pandavaas Garhwali folk story',
    publishedDate: 'Sep 2026',
    chapters: [
      {
        id: 'ch-jeetu-1',
        timestamp: '00:00',
        speaker: 'Ankita',
        devanagari: 'यह कथा है टिहरी गढ़वाल के बगुड़ी गांव के उस बांके नौजवान जीतू बगड्वाल की।',
        roman: 'Yah katha hai Tehri Garhwal ke Bagudi gaon ke Jeetu Bagdwal ki.',
        english: 'Bagudi Village & the Enchanted Flute of Jeetu',
        durationSec: 15,
      },
      {
        id: 'ch-jeetu-2',
        timestamp: '06:30',
        speaker: 'Ankita',
        devanagari: 'आषाढ़ का महीना था। अपनी बहन सोभनी को लिवाने जीतू खैट पर्वत से गुज़रा।',
        roman: 'Asarh ka mahina tha. Jeetu Khait Parvat se guzra.',
        english: 'Asarh Monsoon & the Journey Across Khait Parvat',
        durationSec: 16,
      },
      {
        id: 'ch-jeetu-3',
        timestamp: '13:45',
        speaker: 'Ankita',
        devanagari: 'मुरली की मधुर तान सुनकर खैट पर्वत की नौ बैणी आछरियां मोहित हो गईं।',
        roman: 'Murali ki taan sunkar Khait Parvat ki Nau Baini Aachhariyan mohit ho gayin.',
        english: 'Encounter with the Nine Sister Aachharis',
        durationSec: 16,
      },
      {
        id: 'ch-jeetu-4',
        timestamp: '19:10',
        speaker: 'Ankita',
        devanagari: 'रोपणी के दिन जीतू अदृश्य आछरियों के संग सदा के लिए अमर हो गया।',
        roman: 'Ropani ke din Jeetu Aachhariyon ke sang amar ho gaya.',
        english: 'The Ropani Vow & Immortal Jagar Legacy',
        durationSec: 15,
      },
    ],
  },
  {
    id: 'pod-pappu-karki-tribute',
    title: 'Remembering Late Pappu Karki: The Golden Voice of Pithoragarh',
    devanagariTitle: 'स्व. पप्पू कार्की: कुमाऊँनी संगीत का ध्रुवतारा',
    host: 'Devbhoomi Dialogue',
    channelName: 'Devbhoomi Dialogue',
    guest: 'Kumaon Cultural Circle',
    artistId: 'pappu-karki',
    category: 'Podcast',
    region: 'Kumaoni',
    durationText: '41:00',
    durationSeconds: 2460,
    summary:
      'Archival tribute celebrating Late Pappu Karki’s journey from Selawan village in Pithoragarh to becoming Kumaon’s most beloved folk voice.',
    fullDescription: `A heartfelt Devbhoomi Dialogue audio documentary remembering Kumaon Kokil Late Pappu Karki. Fellow musicians and cultural archivists trace his humble beginnings near Thal in Pithoragarh and the making of "Fwa Baga Re" and "Teri Rangyali Pichhodi".

Chapters:
00:00 Remembering Kumaon's Beloved Voice
10:20 Selawan Village Roots & Early Delhi Struggles
24:00 Making of Fwa Baga Re & Stage Kautik Magic`,
    youtubeId: '6jMJCe2_9Vk',
    searchQuery: 'Pappu Karki Kumaoni singer tribute interview documentary',
    publishedDate: 'Aug 2026',
    chapters: [
      {
        id: 'ch-pk-1',
        timestamp: '00:00',
        speaker: 'Devbhoomi Dialogue',
        devanagari: 'आप सुन रहे हैं विशेष प्रस्तुति—"स्व. पप्पू कार्की: पिथौरागढ़ की अमर आवाज़"।',
        roman: 'Aap sun rahe hain vishesh prastuti—Swargiya Pappu Karki.',
        english: "Remembering Kumaon's Beloved Voice",
        durationSec: 14,
      },
      {
        id: 'ch-pk-2',
        timestamp: '10:20',
        speaker: 'Devbhoomi Dialogue',
        devanagari: 'पिथौरागढ़ के सेलावन गांव में जन्मे पप्पू कार्की ने कुमाऊँ की चांचरी और न्योली को अमर किया।',
        roman: 'Pithoragarh ke Selawan gaon mein janme Pappu Karki.',
        english: 'Selawan Village Roots & Early Delhi Struggles',
        durationSec: 15,
      },
      {
        id: 'ch-pk-3',
        timestamp: '24:00',
        speaker: 'Devbhoomi Dialogue',
        devanagari: '"फ्वा बागा रे" और "तेरी रंग्याली पिछौड़ी" जैसे गीतों ने उन्हें हर घर का लाडला बना दिया।',
        roman: 'Fwa Baga Re aur Teri Rangyali Pichhodi ne unhein har ghar ka laadla bana diya.',
        english: 'Making of Fwa Baga Re & Stage Kautik Magic',
        durationSec: 15,
      },
    ],
  },
  {
    id: 'pod-rajula-malushahi',
    title: 'Rajula-Malushahi: The Immortal Kumaoni Love Ballad of Bairath & Johar',
    devanagariTitle: 'राजुला-मालूशाही: हिमालयी प्रेम महाकाव्य',
    host: 'Curious Corner by Ankita',
    channelName: 'Curious Corner by Ankita',
    guest: 'Kumaoni Hurkiya Bards',
    artistId: 'mohan-upreti-kalpana',
    category: 'Cultural Storytelling',
    region: 'Kumaoni',
    durationText: '36:50',
    durationSeconds: 2210,
    summary:
      'Explore the medieval Kumaoni bardic epic of Katyuri King Malushahi and Shauka princess Rajula, sung through winter nights to the Hurka drum.',
    fullDescription: `On Curious Corner by Ankita, journey back to medieval Kumaon and the high-altitude Johar valley trade routes to explore the epic romance of Katyuri Prince Malushahi and fearless Rajula Shauka.

Chapters:
00:00 Winter Mist Over Almora & the Hurka Invocation
12:15 Auspicious Births at Bagnath Temple
25:40 Prophetic Dreams & Crossing the Snowy Passes`,
    youtubeId: 'qJO9LL_KofY',
    searchQuery: 'Rajula Malushahi Kumaoni folk ballad story Mohan Upreti',
    publishedDate: 'Oct 2026',
    chapters: [
      {
        id: 'ch-rm-1',
        timestamp: '00:00',
        speaker: 'Ankita',
        devanagari: 'सर्दियों की लंबी रातों में हुड़के की थाप पर गूंजती है राजुला और मालूशाही की प्रेम गाथा।',
        roman: 'Hurke ki thaap par goonjti hai Rajula aur Malushahi ki prem gatha.',
        english: 'Winter Mist Over Almora & the Hurka Invocation',
        durationSec: 15,
      },
      {
        id: 'ch-rm-2',
        timestamp: '12:15',
        speaker: 'Ankita',
        devanagari: 'राजकुमार मालूशाही और सुनपति शौका की पुत्री राजुला का जन्म एक ही मुहूर्त में हुआ था।',
        roman: 'Malushahi aur Rajula ka janm Bagnath mandir ke aashirwad se hua tha.',
        english: 'Auspicious Births at Bagnath Temple',
        durationSec: 15,
      },
      {
        id: 'ch-rm-3',
        timestamp: '25:40',
        speaker: 'Ankita',
        devanagari: 'राजुला ने बर्फीले दर्रों को पार कर बैराठ की राह पकड़ी और मालूशाही ने जोगी का भेष धरा।',
        roman: 'Rajula ne barfeele darron ko paar kar Bairath ki raah pakdi.',
        english: 'Prophetic Dreams & Crossing the Snowy Passes',
        durationSec: 15,
      },
    ],
  },
  {
    id: 'pod-new-wave-indie',
    title: 'How Priyanka Meher & Inder Arya Took Pahadi Folk Global',
    devanagariTitle: 'नई पीढ़ी और वैश्विक मंच पर पहाड़ी संगीत',
    host: 'Kafal Originals',
    channelName: 'Kafal Originals',
    guest: 'Priyanka Meher & Inder Arya',
    artistId: 'priyanka-meher',
    category: 'Artist Interview',
    region: 'All',
    durationText: '19:45',
    durationSeconds: 1185,
    summary:
      'From acoustic ukulele mashups to global dance anthems—how young Uttarakhand creators bridge ancestral folk melodies and modern studio production.',
    fullDescription: `Priyanka Meher and Inder Arya sit down with Kafal Originals in Dehradun to break down how "Gulabi Sharara" and acoustic Pahadi medleys sparked a worldwide youth revival of Kumaoni and Garhwali music.

Chapters:
00:00 Dehradun Studio Intro & Global Streaming Boom
06:20 Priyanka Meher on Ukulele Folk Arrangements
13:10 Inder Arya on Keeping Traditional Hurka Grooves Alive`,
    youtubeId: 'Q2qgdDjxCcA',
    searchQuery: 'Priyanka Meher interview Pahadi folk singer Uttarakhand',
    publishedDate: 'Nov 2026',
    chapters: [
      {
        id: 'ch-nw-1',
        timestamp: '00:00',
        speaker: 'Kafal Originals',
        devanagari: 'आज हमारे साथ हैं आधुनिक पहाड़ी इंडी संगीत की दो लोकप्रिय आवाज़ें—प्रियंका महर और इंदर आर्या।',
        roman: 'Aaj hamare saath hain Priyanka Meher aur Inder Arya.',
        english: 'Dehradun Studio Intro & Global Streaming Boom',
        durationSec: 14,
      },
      {
        id: 'ch-nw-2',
        timestamp: '06:20',
        speaker: 'Priyanka Meher',
        devanagari: 'जब हमने लोकगीतों को अकूस्टिक गिटार और यूकुलेले के साथ गाना शुरू किया, तो युवाओं को अपनी भाषा पर गर्व हुआ।',
        roman: 'Jab humne lokgeeton ko ukulele ke saath gana shuru kiya.',
        english: 'Priyanka Meher on Ukulele Folk Arrangements',
        durationSec: 15,
      },
      {
        id: 'ch-nw-3',
        timestamp: '13:10',
        speaker: 'Inder Arya',
        devanagari: '"गुलाबी शरारा" में हमने हुड़का और ढोलक की पारंपरिक पहाड़ी बीट को तेज़ और साफ रखा।',
        roman: 'Gulabi Sharara mein humne Hurka aur Dholak ki beat ko saaf rakha.',
        english: 'Inder Arya on Keeping Traditional Hurka Grooves Alive',
        durationSec: 15,
      },
    ],
  },
  {
    id: 'pod-basanti-bisht-jagar',
    title: 'Padma Shri Basanti Bisht: Breaking Barriers as the First Female Jagar Custodian',
    devanagariTitle: 'पद्मश्री बांती बिष्ट: नारी कंठ से पवित्र नंदा जागर',
    host: 'Kafal Originals',
    channelName: 'Kafal Originals',
    guest: 'Padma Shri Basanti Bisht',
    artistId: 'basanti-bisht',
    category: 'Folklore / Jagar',
    region: 'Garhwali',
    durationText: '26:30',
    durationSeconds: 1590,
    summary:
      'How Padma Shri Basanti Bisht preserved the ancient Nanda Devi Raj Jat ballad and opened the sacred Jagar tradition for women across Uttarakhand.',
    fullDescription: `From Dewal village in Chamoli to receiving the Padma Shri at Rashtrapati Bhavan, Basanti Bisht recounts learning Maa Nanda's sacred chants by her mother's hearth and pioneering women's voices in formal Himalayan Jagar singing.

Chapters:
00:00 From Dewal Village in Chamoli to the Padma Shri
09:15 Learning Sacred Maa Nanda Chants by the Hearth`,
    youtubeId: 'm2E_0XLNLLw',
    searchQuery: 'Basanti Bisht Padma Shri Jagar singer interview Uttarakhand',
    publishedDate: 'Nov 2026',
    chapters: [
      {
        id: 'ch-bb-1',
        timestamp: '00:00',
        speaker: 'Kafal Originals',
        devanagari: 'चमोली के देवाल गांव से राष्ट्रपति भवन तक पहुंचने वाली पद्मश्री बांती बिष्ट जी का हार्दिक अभिनंदन है।',
        roman: 'Chamoli ke Dewal gaon se Rashtrapati Bhavan tak ka safar.',
        english: 'From Dewal Village in Chamoli to the Padma Shri',
        durationSec: 14,
      },
      {
        id: 'ch-bb-2',
        timestamp: '09:15',
        speaker: 'Padma Shri Basanti Bisht',
        devanagari: 'मां नंदा के जागर मैंने अपनी मां से चूल्हे के पास बैठकर सीखे थे।',
        roman: 'Maa Nanda ke Jagar maine apni maa se seekhe the.',
        english: 'Learning Sacred Maa Nanda Chants by the Hearth',
        durationSec: 16,
      },
    ],
  },
  {
    id: 'pod-jaunsar-bissu-radio',
    title: 'Echoes of Chakrata: Jaunsar-Bawar Harul, Mahasu Devta & Bissu Mela',
    devanagariTitle: 'जौनसार-बावर की धरोहर: महासू देवता, हारुल व बिस्सू मेला',
    host: 'Devbhoomi Dialogue',
    channelName: 'Devbhoomi Dialogue',
    guest: 'Jaunsar-Bawar Cultural Ensemble',
    category: 'Folklore / Jagar',
    region: 'Jaunsari',
    durationText: '29:15',
    durationSeconds: 1755,
    summary:
      'Special field broadcast from Chakrata exploring ancient Harul line dances, Ransingha fanfare, and Hanol temple traditions of Jaunsar-Bawar.',
    fullDescription: `Recorded in the pine ridges of Chakrata and the Tons Valley, this Devbhoomi Dialogue field feature brings you inside the sacred Hanol Mahasu Devta temple celebrations and the thrilling Bissu Mela Harul circle dances.

Chapters:
00:00 Hanol Temple & Sacred Traditions of Mahasu Devta
14:00 Ransingha Fanfare, Harul & Nati Line Dances of Bissu Mela`,
    youtubeId: 'A4tzOVhGGpc',
    searchQuery: 'Jaunsari culture Harul dance Bissu Mela Chakrata',
    publishedDate: 'Oct 2026',
    chapters: [
      {
        id: 'ch-jb-1',
        timestamp: '00:00',
        speaker: 'Devbhoomi Dialogue',
        devanagari: 'आज के कार्यक्रम में हम चल रहे हैं हनोल के पवित्र महासू देवता मंदिर और चकराता के बिस्सू मेले में।',
        roman: 'Aaj hum chal rahe hain Hanol ke Mahasu Devta mandir aur Chakrata ke Bissu Mele mein.',
        english: 'Hanol Temple & Sacred Traditions of Mahasu Devta',
        durationSec: 15,
      },
      {
        id: 'ch-jb-2',
        timestamp: '14:00',
        speaker: 'Devbhoomi Dialogue',
        devanagari: 'जब रणसिंघा और ढोल-दमाऊं की गूंज के साथ नर्तक "हारुल" और "नाटी" की प्रस्तुति देते हैं।',
        roman: 'Jab Ransingha aur Dhol-Damau ke saath Harul aur Nati ki prastuti hoti hai.',
        english: 'Ransingha Fanfare, Harul & Nati Line Dances of Bissu Mela',
        durationSec: 15,
      },
    ],
  },
];

export interface CulturalInstrument {
  id: string;
  name: string;
  devanagariName: string;
  category: 'Percussion' | 'Wind' | 'String';
  region: string;
  description: string;
  musicalRole: string;
  baseFreqHz: number;
}

export const TRADITIONAL_INSTRUMENTS: CulturalInstrument[] = [
  {
    id: 'inst-dhol-damau',
    name: 'Dhol-Damau',
    devanagariName: 'ढोल-दमाऊं',
    category: 'Percussion',
    region: 'Garhwal & Kumaon',
    description: 'Sacred twin drums crafted from copper, brass, and goatskin. The deep Dhol and high-pitched bowl-shaped Damau are played together by Auji/Bajgi masters.',
    musicalRole: 'Governs rituals, weddings (Barat), Pandav Nritya, and Dhol Sagar invocations.',
    baseFreqHz: 110,
  },
  {
    id: 'inst-hurka',
    name: 'Hurka / Hudka',
    devanagariName: 'हुड़का',
    category: 'Percussion',
    region: 'Kumaon & Garhwal',
    description: 'An hourglass-shaped pressure drum slung over the shoulder. By squeezing thecotton straps, the player bends pitch dynamically in real time.',
    musicalRole: 'Essential narrative accompaniment for Jagar, Bair, Chanchari, and Ropani harvest songs.',
    baseFreqHz: 146.83,
  },
  {
    id: 'inst-ransingha',
    name: 'Ransingha',
    devanagariName: 'रणसिंघा',
    category: 'Wind',
    region: 'Garhwal & Kumaon',
    description: 'Two curved copper or brass horns joined in an S-shape or crescent, producing a thrilling, heroic fanfare that echoes across mountain valleys.',
    musicalRole: 'Heralds Chholiya sword dancers, temple processions, and festive arrivals.',
    baseFreqHz: 392.0,
  },
  {
    id: 'inst-masakbeen',
    name: 'Masakbeen',
    devanagariName: 'मसकबीन',
    category: 'Wind',
    region: 'Garhwal & Kumaon',
    description: 'The Uttarakhand folk bagpipe, adopted by Garhwali and Kumaoni regimental bands and transformed into a beloved folk wedding lead instrument.',
    musicalRole: 'Plays continuous drone and lively pentatonic dance melodies in Chaita and wedding processions.',
    baseFreqHz: 329.63,
  },
  {
    id: 'inst-bansuri',
    name: 'Pahadi Bansuri / Murali',
    devanagariName: 'पहाड़ी बांसुरी / मुरली',
    category: 'Wind',
    region: 'All Uttarakhand',
    description: 'Hand-carved ring-bamboo flute tuned to Raag Pahadi scales, played by shepherds and folk virtuosos across high alpine Bugyals.',
    musicalRole: 'Carries soulful Khuded melodies, pastoral interludes, and romantic ballads.',
    baseFreqHz: 523.25,
  },
  {
    id: 'inst-bhankora',
    name: 'Bhankora',
    devanagariName: 'भंकोरा',
    category: 'Wind',
    region: 'Garhwal',
    description: 'Long straight copper trumpet used exclusively in sacred temple ceremonies, Dev Doli processions, and Jagar rituals.',
    musicalRole: 'Produces sacred overtones during deity invocations.',
    baseFreqHz: 293.66,
  },
];

export interface CulturalPillarItem {
  id: string;
  category: 'Folk Stories' | 'Regional History' | 'Local Festivals' | 'Folk Dances' | 'Famous Poets';
  title: string;
  devanagariTitle: string;
  region: string;
  eraOrSeason: string;
  summary: string;
  deepDetail: string;
  relatedTrackId?: string;
}

export const HIMALAYAN_CULTURE_ITEMS: CulturalPillarItem[] = [
  // Folk Stories
  {
    id: 'cult-story-jeetu',
    category: 'Folk Stories',
    title: 'Jeetu Bagdwal — The Flutist & the Mountain Fairies',
    devanagariTitle: 'जीतू बगड्वाल की अमर लोकगाथा',
    region: 'Tehri Garhwal',
    eraOrSeason: 'Asarh (Monsoon Paddy Planting)',
    summary: 'A legendary Garhwali ballad of a young nobleman whose divine flute playing on Khait Parvat enchanted the Aachharis (mountain fairies).',
    deepDetail: 'During the auspicious Ropani (paddy transplantation) in Bagudi village, Jeetu promised the fairies he would accompany them after finishing his sister Sobhani’s fields. To this day, communities in Tehri honour his spirit through moving Jagar and Bagdwal dance-dramas.',
    relatedTrackId: 'chaita-ki-chaitwal',
  },
  {
    id: 'cult-story-malushahi',
    category: 'Folk Stories',
    title: 'Rajula & Malushahi — Epic of the Katyuri Prince',
    devanagariTitle: 'राजुला-मालूशाही प्रेम गाथा',
    region: 'Kumaon & Johar Valley',
    eraOrSeason: 'Medieval Katyuri Era',
    summary: 'The greatest romantic oral epic of Uttarakhand, celebrating the star-crossed love between Katyuri king Malushahi of Bairath and Rajula of the Shauka trader community.',
    deepDetail: 'Sung by traditional Hurkiya bards across winter nights, the epic blends mysticism, Tibetan borderland trade routes, and the triumph of devotion over royal barriers.',
    relatedTrackId: 'fwa-baga-re',
  },
  // Regional History
  {
    id: 'cult-hist-katyuri-panwar',
    category: 'Regional History',
    title: 'From Katyuri & Chand Kingdoms to Garhwal Panwar Dynasty',
    devanagariTitle: 'कत्यूरी, चंद एवं पंवार राजवंश का इतिहास',
    region: 'Garhwal & Kumaon',
    eraOrSeason: '7th – 19th Century CE',
    summary: 'How court musicians, temple architecture in Jageshwar & Baijnath, and royal patronage shaped Uttarakhand’s classical and folk traditions.',
    deepDetail: 'The Katyuri rulers unified the hills before the Chand dynasty flourished in Champawat and Almora and the Panwar kings established Srinagar and Tehri as vibrant centres of poetry, painting (Mola Ram), and Dhol Sagar.',
  },
  {
    id: 'cult-hist-chipko-andolan',
    category: 'Regional History',
    title: 'Folk Songs of the Chipko & Uttarakhand Statehood Movement',
    devanagariTitle: 'चिपको एवं उत्तराखंड आंदोलन के जनगीत',
    region: 'Chamoli, Pauri & Almora',
    eraOrSeason: '1970s – 2000',
    summary: 'Poets like Ghanshyam Sailani, Girish Tiwari "Girda", and Narendra Singh Negi turned folk melodies into anthems of ecological and cultural resilience.',
    deepDetail: 'From Gaura Devi’s forest embrace in Reni village to the 1994 statehood movement, Dhol-Damau and Hurka songs united every valley in defence of Jal, Jungle, and Zameen.',
    relatedTrackId: 'thando-re-thando',
  },
  // Local Festivals
  {
    id: 'cult-fest-phool-dei',
    category: 'Local Festivals',
    title: 'Phool Dei & Chaitoli — The Spring Blossom Festival',
    devanagariTitle: 'फूल देई, छम्मा देई — बसंत उत्सव',
    region: 'Garhwal & Kumaon',
    eraOrSeason: 'Chaitra Sankranti (March)',
    summary: 'Young children gather fresh crimson Buransh, peach blossoms, and yellow Dei flowers to adorn every village threshold while singing auspicious blessings.',
    deepDetail: 'Celebrated on the first day of the Hindu month of Chaitra, Phool Dei marks the end of winter and the joyful beginning of Chaitwal season when brothers visit their married sisters with Bhitauli gifts.',
    relatedTrackId: 'chaita-ki-chaitwal',
  },
  {
    id: 'cult-fest-harela-bissu',
    category: 'Local Festivals',
    title: 'Harela, Bagwal & Jaunsari Bissu Mela',
    devanagariTitle: 'हरेला, बग्वाल एवं जौनसारी बिस्सू मेला',
    region: 'Kumaon, Garhwal & Jaunsar-Bawar',
    eraOrSeason: 'Monsoon & Harvest Seasons',
    summary: 'Celebrating agricultural prosperity, sacred green shoots (Harela), and vibrant bow-and-arrow Thoda dances at Bissu Mela in Chakrata.',
    deepDetail: 'Elders place freshly sprouted barley blades on family members’ heads with the blessing "Jee Ramo, Jaag Ramo, Yo Din Baramasa Bhetne Ramo" (May you live long, stay awakened, and witness many seasons).',
    relatedTrackId: 'hey-darji-dida',
  },
  // Folk Dances
  {
    id: 'cult-dance-chholiya',
    category: 'Folk Dances',
    title: 'Chholiya & Chanchari — Sword Dance & Circle Harmony',
    devanagariTitle: 'छोलिया एवं चांचरी लोक नृत्य',
    region: 'Kumaon & Danpur',
    eraOrSeason: 'Weddings & Kautik Fairs',
    summary: 'Dating back over a thousand years, Chholiya dancers wield shields and swords in acrobatic synchrony to the pulse of Dhol-Damau and Ransingha.',
    deepDetail: 'Alongside Chholiya, community members join hands in circular Chanchari and Jhora formations during village fairs, singing antiphonal verses led by the Hurkiya.',
    relatedTrackId: 'dil-wali-dulhaniya',
  },
  {
    id: 'cult-dance-pandav-harul',
    category: 'Folk Dances',
    title: 'Pandav Nritya, Chaufala & Jaunsari Harul',
    devanagariTitle: 'पांडव नृत्य, चौंफुला एवं हारुल',
    region: 'Garhwal & Jaunsar-Bawar',
    eraOrSeason: 'Winter & Festive Gatherings',
    summary: 'Ritual re-enactment of the Mahabharata across Garhwal villages, paired with spinning Chaufala claps and Jaunsari Harul line dances.',
    deepDetail: 'In Chamoli and Rudraprayag, the Pandavas are revered as ancestral guardians; their winter Pandav Lila features 36 distinct Dhol Sagar talas.',
    relatedTrackId: 'jaganto-2026',
  },
  // Famous Poets
  {
    id: 'cult-poet-girda-negi',
    category: 'Famous Poets',
    title: 'Girish Tiwari "Girda", Chandra Kunwar Bartwal & Narendra Singh Negi',
    devanagariTitle: 'गिर्दा, चंद्र कुंवर बर्त्वाल एवं नेगी दा',
    region: 'Uttarakhand',
    eraOrSeason: '20th – 21st Century',
    summary: 'The literary titans who elevated Garhwali and Kumaoni oral poetry into timeless literature and socially conscious song.',
    deepDetail: 'From Chandra Kunwar Bartwal’s lyrical nature odes ("Kafal Pako") to Girda’s revolutionary Kumaoni theatre and Negi Da’s 1,000+ recorded folk poems, their words remain the heartbeat of Uttarakhand.',
    relatedTrackId: 'ghughuti-ghuron-lagi',
  },
];
