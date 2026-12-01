import { useCallback, useEffect, useMemo, useState } from 'react';
import {
  ArtistProfile,
  LanguageGroup,
  LanguageId,
  LanguageMode,
  LanguageType,
  RadioStation,
  RegionType,
  Track,
} from './tracks';
import {
  ArtistExtendedMeta,
  CuratedPlaylist,
  PodcastEpisode,
} from './cultureAndMediaData';
import { getDialectBadgeClasses } from '../utils/dialectBadge';

// Re-export extensible LanguageId so callers can import directly from multiLanguageCatalog
export type { LanguageId };

// ============================================================================
// 1. STORAGE KEYS & EXTENSIBLE REGIONAL LANGUAGE REGISTRY
// ============================================================================

export const LANGUAGE_MODE_STORAGE_KEY = 'kafal_fm_language_mode_v2';
export const MULTI_LANGUAGE_STORAGE_KEY = 'kafal_fm_all_languages_v1';
export const ONBOARDING_COMPLETED_STORAGE_KEY = 'kafal_onboarding_completed';
export const USER_LANGUAGES_STORAGE_KEY = 'kafal_user_languages';
export const SELECTED_LANGUAGES_STORAGE_KEY = 'kafal_selected_languages';
export const CUSTOM_LANGUAGES_STORAGE_KEY = 'kafal_custom_languages';
export const LANGUAGES_CHANGED_EVENT = 'kafal:languages-changed';

// Universal multi-language app: no hardcoded Pahadi-first default lock-in.
export const DEFAULT_SELECTED_LANGUAGES: LanguageId[] = [];

export type LanguageCategory =
  | 'himalayan'
  | 'indian-regional'
  | 'global'
  | 'custom';

export type LanguageQuickFilterTab =
  | 'himalayan'
  | 'north-west'
  | 'south-east'
  | 'global'
  | 'selected';

export interface LanguageRegistryEntry {
  id: LanguageId;
  name: string;
  shortLabel: string;
  nativeName?: string;
  category: LanguageCategory;
  filterGroup: Exclude<LanguageQuickFilterTab, 'selected'>;
  languageGroup: LanguageGroup;
  originRegion: string;
  dialects?: string[];
  accentHex: string;
  badgeClasses: string;
  searchKeywords: string[];
  defaultCoverVideoId: string;
  isCustom?: boolean;
}

export interface CustomLanguageEntry {
  id: LanguageId;
  name: string;
  shortLabel?: string;
  nativeName?: string;
  originRegion?: string;
  dialect?: string;
  createdAt: number;
}

export type OtherLanguageFilterOption = 'All' | LanguageId;
export type LanguageFilterOption = 'All' | LanguageId;

export const OTHER_LANGUAGE_FILTER_OPTIONS: OtherLanguageFilterOption[] = [
  'All',
  'Pahadi',
  'Hindi',
  'Punjabi',
  'English',
];

export const LANGUAGE_FILTER_OPTIONS: LanguageFilterOption[] = [
  'All',
  'Uttarakhandi',
  'Hindi',
  'Punjabi',
  'English',
];

const CORE_PAHADI_IDS = new Set<string>([
  'pahadi',
  'uttarakhandi',
  'garhwali',
  'kumaoni',
  'jaunsari',
]);

export const PAHADI_SUB_LANGUAGE_IDS = new Set<string>([
  'garhwali',
  'kumaoni',
  'jaunsari',
]);

const PAHADI_DIALECTS = new Set<string>(['Garhwali', 'Kumaoni', 'Jaunsari']);

export const LANGUAGE_REGISTRY: LanguageRegistryEntry[] = [
  // --------------------------------------------------------------------------
  // HIMALAYAN & PAHADI (8)
  // --------------------------------------------------------------------------
  {
    id: 'pahadi',
    name: 'Pahadi (All)',
    shortLabel: 'Pahadi',
    nativeName: 'पहाड़ी',
    category: 'himalayan',
    filterGroup: 'himalayan',
    languageGroup: 'pahadi',
    originRegion: 'Uttarakhand & Central Himalayas',
    dialects: ['Garhwali', 'Kumaoni', 'Jaunsari'],
    accentHex: '#0284C7',
    badgeClasses:
      'bg-teal-600/12 text-teal-800 dark:bg-teal-400/15 dark:text-teal-300 border border-teal-600/25',
    searchKeywords: [
      'pahadi',
      'pahari',
      'uttarakhand',
      'uttarakhandi',
      'devbhoomi',
      'himalayan',
      'central himalayas',
      'garhwali',
      'kumaoni',
      'jaunsari',
      'पहाड़ी',
      'पहाडी',
      'उत्तराखंड',
      'उत्तराखंडी',
      'गढ़वाली',
      'कुमाऊँनी',
      'कुमाऊनी',
      'जौनसारी',
    ],
    defaultCoverVideoId: 'JnLqkI-88Qo',
  },
  {
    id: 'garhwali',
    name: 'Garhwali',
    shortLabel: 'Garhwali',
    nativeName: 'गढ़वाली',
    category: 'himalayan',
    filterGroup: 'himalayan',
    languageGroup: 'pahadi',
    originRegion: 'Garhwal Division, Uttarakhand',
    dialects: ['Srinagaria', 'Tehriyali', 'Badhani', 'Salani'],
    accentHex: '#C2592B',
    badgeClasses:
      'bg-amber-600/12 text-amber-800 dark:bg-amber-400/15 dark:text-amber-300 border border-amber-600/25',
    searchKeywords: [
      'garhwali',
      'garhwal',
      'uttarakhand',
      'pauri',
      'tehri',
      'chamoli',
      'rudraprayag',
      'uttarkashi',
      'dehradun',
      'narendra singh negi',
      'pritam bhartwan',
      'गढ़वाली',
      'गढवाली',
      'गढ़वाल',
      'उत्तराखंड',
    ],
    defaultCoverVideoId: 'JnLqkI-88Qo',
  },
  {
    id: 'kumaoni',
    name: 'Kumaoni',
    shortLabel: 'Kumaoni',
    nativeName: 'कुमाऊँनी',
    category: 'himalayan',
    filterGroup: 'himalayan',
    languageGroup: 'pahadi',
    originRegion: 'Kumaon Division, Uttarakhand',
    dialects: ['Almora', 'Pithoragarh', 'Soriyali', 'Danpuriya'],
    accentHex: '#0F4C5C',
    badgeClasses:
      'bg-cyan-600/12 text-cyan-800 dark:bg-cyan-400/15 dark:text-cyan-300 border border-cyan-600/25',
    searchKeywords: [
      'kumaoni',
      'kumaon',
      'uttarakhand',
      'almora',
      'nainital',
      'pithoragarh',
      'bageshwar',
      'champawat',
      'mohan upreti',
      'pappu karki',
      'inder arya',
      'jhora',
      'chanchari',
      'nyoli',
      'कुमाऊँनी',
      'कुमाऊनी',
      'कुमाउनी',
      'कुमाऊँ',
      'कुमाऊं',
      'उत्तराखंड',
    ],
    defaultCoverVideoId: 'qJO9LL_KofY',
  },
  {
    id: 'jaunsari',
    name: 'Jaunsari',
    shortLabel: 'Jaunsari',
    nativeName: 'जौनसारी',
    category: 'himalayan',
    filterGroup: 'himalayan',
    languageGroup: 'pahadi',
    originRegion: 'Jaunsar-Bawar, Uttarakhand',
    dialects: ['Jaunsari', 'Bawari', 'Rawain'],
    accentHex: '#6B4E9B',
    badgeClasses:
      'bg-violet-600/12 text-violet-800 dark:bg-violet-400/15 dark:text-violet-300 border border-violet-600/25',
    searchKeywords: [
      'jaunsari',
      'jaunsar',
      'bawar',
      'uttarakhand',
      'chakrata',
      'hanol',
      'mahasu',
      'harul',
      'taandi',
      'nandlal bharti',
      'जौनसारी',
      'जौनसार',
      'उत्तराखंड',
    ],
    defaultCoverVideoId: 'dTFiRCnj2Sc',
  },
  {
    id: 'himachali',
    name: 'Himachali (Mandeali / Kangri)',
    shortLabel: 'Himachali',
    nativeName: 'हिमाचली',
    category: 'himalayan',
    filterGroup: 'himalayan',
    languageGroup: 'other',
    originRegion: 'Himachal Pradesh, Western Himalayas',
    dialects: ['Mandeali', 'Kangri', 'Kulluvi', 'Mahasuvi', 'Kinnauri'],
    accentHex: '#0E7490',
    badgeClasses:
      'bg-sky-600/12 text-sky-800 dark:bg-sky-400/15 dark:text-sky-300 border border-sky-600/25',
    searchKeywords: [
      'himachali',
      'himachal',
      'himachal pradesh',
      'western himalayas',
      'mandeali',
      'kangri',
      'kulluvi',
      'kinnauri',
      'shimla',
      'mandi',
      'kullu',
      'kangra',
      'nati',
      'kuldeep sharma',
      'हिमाचली',
      'हिमाचल',
      'मंडयाली',
      'कांगड़ी',
      'कुल्लुवी',
    ],
    defaultCoverVideoId: 'Q2qgdDjxCcA',
  },
  {
    id: 'dogri',
    name: 'Dogri',
    shortLabel: 'Dogri',
    nativeName: 'डोगरी',
    category: 'himalayan',
    filterGroup: 'himalayan',
    languageGroup: 'other',
    originRegion: 'Jammu & Shivalik Foothills',
    dialects: ['Jammu Dogri', 'Kandi', 'Pahari-Dogri'],
    accentHex: '#B45309',
    badgeClasses:
      'bg-amber-600/12 text-amber-800 dark:bg-amber-400/15 dark:text-amber-300 border border-amber-600/25',
    searchKeywords: ['dogri', 'jammu', 'duggar', 'shivalik', 'sonali dogra'],
    defaultCoverVideoId: 'JnLqkI-88Qo',
  },
  {
    id: 'nepali',
    name: 'Nepali',
    shortLabel: 'Nepali',
    nativeName: 'नेपाली',
    category: 'himalayan',
    filterGroup: 'himalayan',
    languageGroup: 'other',
    originRegion: 'Nepal, Darjeeling & Sikkim',
    dialects: ['Kathmandu', 'Darjeeling', 'Sikkimese Nepali'],
    accentHex: '#DC2626',
    badgeClasses:
      'bg-rose-600/12 text-rose-800 dark:bg-rose-400/15 dark:text-rose-300 border border-rose-600/25',
    searchKeywords: [
      'nepali',
      'nepal',
      'kathmandu',
      'darjeeling',
      'sikkim',
      'bipul chettri',
      'swoopna suman',
      'lok dohori',
    ],
    defaultCoverVideoId: 'Q2qgdDjxCcA',
  },
  {
    id: 'ladakhi',
    name: 'Ladakhi',
    shortLabel: 'Ladakhi',
    nativeName: 'ལ་དྭགས་སྐད',
    category: 'himalayan',
    filterGroup: 'himalayan',
    languageGroup: 'other',
    originRegion: 'Ladakh & Trans-Himalayas',
    dialects: ['Leh', 'Zanskari', 'Nubra', 'Purgi'],
    accentHex: '#0369A1',
    badgeClasses:
      'bg-blue-600/12 text-blue-800 dark:bg-blue-400/15 dark:text-blue-300 border border-blue-600/25',
    searchKeywords: [
      'ladakhi',
      'ladakh',
      'leh',
      'zanskar',
      'kargil',
      'trans-himalayan',
      'faisal ashoor',
    ],
    defaultCoverVideoId: 'm2E_0XLNLLw',
  },

  // --------------------------------------------------------------------------
  // INDIAN REGIONAL — NORTH & WEST (9)
  // --------------------------------------------------------------------------
  {
    id: 'hindi',
    name: 'Hindi',
    shortLabel: 'Hindi',
    nativeName: 'हिन्दी',
    category: 'indian-regional',
    filterGroup: 'north-west',
    languageGroup: 'other',
    originRegion: 'Pan-India & Hindi Heartland',
    dialects: ['Khari Boli', 'Awadhi', 'Braj'],
    accentHex: '#D97706',
    badgeClasses:
      'bg-amber-500/12 text-amber-800 dark:bg-amber-400/15 dark:text-amber-300 border border-amber-500/25',
    searchKeywords: [
      'hindi',
      'bollywood',
      'hindustani',
      'arijit singh',
      'shreya ghoshal',
      'anuv jain',
      'pritam',
      'jubin nautiyal',
    ],
    defaultCoverVideoId: 'k3g_WjLCsXM',
  },
  {
    id: 'punjabi',
    name: 'Punjabi',
    shortLabel: 'Punjabi',
    nativeName: 'ਪੰਜਾਬੀ',
    category: 'indian-regional',
    filterGroup: 'north-west',
    languageGroup: 'other',
    originRegion: 'Punjab, Chandigarh & Global Diaspora',
    dialects: ['Majhi', 'Malwai', 'Doabi'],
    accentHex: '#EA580C',
    badgeClasses:
      'bg-orange-500/12 text-orange-800 dark:bg-orange-400/15 dark:text-orange-300 border border-orange-500/25',
    searchKeywords: [
      'punjabi',
      'punjab',
      'bhangra',
      'diljit dosanjh',
      'karan aujla',
      'talwiinder',
      'ap dhillon',
    ],
    defaultCoverVideoId: 'cWMxCE2HTag',
  },
  {
    id: 'bhojpuri',
    name: 'Bhojpuri',
    shortLabel: 'Bhojpuri',
    nativeName: 'भोजपुरी',
    category: 'indian-regional',
    filterGroup: 'north-west',
    languageGroup: 'other',
    originRegion: 'Purvanchal, Bihar & Jharkhand',
    dialects: ['Purbi', 'Saran', 'Bhojpur'],
    accentHex: '#C2410C',
    badgeClasses:
      'bg-orange-600/12 text-orange-800 dark:bg-orange-400/15 dark:text-orange-300 border border-orange-600/25',
    searchKeywords: ['bhojpuri', 'purvanchal', 'bihar', 'banaras', 'chhath', 'nirgun'],
    defaultCoverVideoId: 'k3g_WjLCsXM',
  },
  {
    id: 'haryanvi',
    name: 'Haryanvi',
    shortLabel: 'Haryanvi',
    nativeName: 'हरियाणवी',
    category: 'indian-regional',
    filterGroup: 'north-west',
    languageGroup: 'other',
    originRegion: 'Haryana & NCR',
    dialects: ['Bangru', 'Deswali'],
    accentHex: '#CA8A04',
    badgeClasses:
      'bg-yellow-600/12 text-yellow-800 dark:bg-yellow-400/15 dark:text-yellow-300 border border-yellow-600/25',
    searchKeywords: ['haryanvi', 'haryana', 'ragni', 'rohtak', 'hisar'],
    defaultCoverVideoId: 'mH_LFkWxpI0',
  },
  {
    id: 'rajasthani',
    name: 'Rajasthani',
    shortLabel: 'Rajasthani',
    nativeName: 'राजस्थानी',
    category: 'indian-regional',
    filterGroup: 'north-west',
    languageGroup: 'other',
    originRegion: 'Rajasthan & Thar Desert',
    dialects: ['Marwari', 'Mewari', 'Shekhawati'],
    accentHex: '#B91C1C',
    badgeClasses:
      'bg-red-600/12 text-red-800 dark:bg-red-400/15 dark:text-red-300 border border-red-600/25',
    searchKeywords: [
      'rajasthani',
      'marwari',
      'rajasthan',
      'manganiyar',
      'mame khan',
      'kesariya balam',
      'ghoomar',
    ],
    defaultCoverVideoId: 'h6lHUn20J5g',
  },
  {
    id: 'marathi',
    name: 'Marathi',
    shortLabel: 'Marathi',
    nativeName: 'मराठी',
    category: 'indian-regional',
    filterGroup: 'north-west',
    languageGroup: 'other',
    originRegion: 'Maharashtra',
    dialects: ['Puneri', 'Varhadi', 'Malvani'],
    accentHex: '#C2592B',
    badgeClasses:
      'bg-orange-600/12 text-orange-800 dark:bg-orange-400/15 dark:text-orange-300 border border-orange-600/25',
    searchKeywords: [
      'marathi',
      'maharashtra',
      'pune',
      'mumbai',
      'lavani',
      'abhang',
      'ajay-atul',
      'sairat',
    ],
    defaultCoverVideoId: 'h6lHUn20J5g',
  },
  {
    id: 'gujarati',
    name: 'Gujarati',
    shortLabel: 'Gujarati',
    nativeName: 'ગુજરાતી',
    category: 'indian-regional',
    filterGroup: 'north-west',
    languageGroup: 'other',
    originRegion: 'Gujarat & Saurashtra',
    dialects: ['Kathiawadi', 'Charotari', 'Kutchi'],
    accentHex: '#D97706',
    badgeClasses:
      'bg-amber-600/12 text-amber-800 dark:bg-amber-400/15 dark:text-amber-300 border border-amber-600/25',
    searchKeywords: [
      'gujarati',
      'gujarat',
      'garba',
      'dayro',
      'sugam sangeet',
      'aditya gadhvi',
      'khalasi',
    ],
    defaultCoverVideoId: 'BddP6PYo2gs',
  },
  {
    id: 'kashmiri',
    name: 'Kashmiri',
    shortLabel: 'Kashmiri',
    nativeName: 'کٲشُر',
    category: 'indian-regional',
    filterGroup: 'north-west',
    languageGroup: 'other',
    originRegion: 'Kashmir Valley, Jammu & Kashmir',
    dialects: ['Srinagar Koshur', 'Kamrazi', 'Marazi'],
    accentHex: '#0F766E',
    badgeClasses:
      'bg-teal-600/12 text-teal-800 dark:bg-teal-400/15 dark:text-teal-300 border border-teal-600/25',
    searchKeywords: [
      'kashmiri',
      'koshur',
      'kashmir',
      'srinagar',
      'sufiana',
      'santoor',
      'rabab',
      'faheem abdullah',
    ],
    defaultCoverVideoId: 'hHuG7FIKgtc',
  },
  {
    id: 'urdu',
    name: 'Urdu',
    shortLabel: 'Urdu',
    nativeName: 'اردو',
    category: 'indian-regional',
    filterGroup: 'north-west',
    languageGroup: 'other',
    originRegion: 'Lucknow, Delhi, Hyderabad & South Asia',
    dialects: ['Dakhini', 'Rekhta'],
    accentHex: '#4338CA',
    badgeClasses:
      'bg-indigo-600/12 text-indigo-800 dark:bg-indigo-400/15 dark:text-indigo-300 border border-indigo-600/25',
    searchKeywords: [
      'urdu',
      'ghazal',
      'qawwali',
      'sufi',
      'ali sethi',
      'rahat fateh ali khan',
      'coke studio',
    ],
    defaultCoverVideoId: 'hHuG7FIKgtc',
  },

  // --------------------------------------------------------------------------
  // INDIAN REGIONAL — SOUTH & EAST (9)
  // --------------------------------------------------------------------------
  {
    id: 'bengali',
    name: 'Bengali',
    shortLabel: 'Bengali',
    nativeName: 'বাংলা',
    category: 'indian-regional',
    filterGroup: 'south-east',
    languageGroup: 'other',
    originRegion: 'West Bengal, Tripura & Bangladesh',
    dialects: ['Rarhi', 'Baul', 'Bhatiali'],
    accentHex: '#BE123C',
    badgeClasses:
      'bg-rose-600/12 text-rose-800 dark:bg-rose-400/15 dark:text-rose-300 border border-rose-600/25',
    searchKeywords: [
      'bengali',
      'bangla',
      'kolkata',
      'rabindra sangeet',
      'baul',
      'anupam roy',
    ],
    defaultCoverVideoId: 'Umqb9KENgmk',
  },
  {
    id: 'assamese',
    name: 'Assamese',
    shortLabel: 'Assamese',
    nativeName: 'অসমীয়া',
    category: 'indian-regional',
    filterGroup: 'south-east',
    languageGroup: 'other',
    originRegion: 'Assam & Brahmaputra Valley',
    dialects: ['Upper Assam', 'Kamrupi', 'Goalpariya'],
    accentHex: '#15803D',
    badgeClasses:
      'bg-emerald-600/12 text-emerald-800 dark:bg-emerald-400/15 dark:text-emerald-300 border border-emerald-600/25',
    searchKeywords: [
      'assamese',
      'assam',
      'bihu',
      'borgeet',
      'zubeen garg',
      'papon',
      'guwahati',
    ],
    defaultCoverVideoId: 'cYOB941gyXI',
  },
  {
    id: 'odia',
    name: 'Odia',
    shortLabel: 'Odia',
    nativeName: 'ଓଡ଼ିଆ',
    category: 'indian-regional',
    filterGroup: 'south-east',
    languageGroup: 'other',
    originRegion: 'Odisha',
    dialects: ['Cuttacki', 'Sambalpuri', 'Kosal'],
    accentHex: '#047857',
    badgeClasses:
      'bg-emerald-600/12 text-emerald-800 dark:bg-emerald-400/15 dark:text-emerald-300 border border-emerald-600/25',
    searchKeywords: ['odia', 'oriya', 'odisha', 'sambalpuri', 'bhubaneswar', 'rangabati'],
    defaultCoverVideoId: 'k3g_WjLCsXM',
  },
  {
    id: 'maithili',
    name: 'Maithili',
    shortLabel: 'Maithili',
    nativeName: 'मैथिली',
    category: 'indian-regional',
    filterGroup: 'south-east',
    languageGroup: 'other',
    originRegion: 'Mithila, North Bihar & Terai',
    dialects: ['Madhubani', 'Darbhanga'],
    accentHex: '#B45309',
    badgeClasses:
      'bg-amber-600/12 text-amber-800 dark:bg-amber-400/15 dark:text-amber-300 border border-amber-600/25',
    searchKeywords: [
      'maithili',
      'mithila',
      'vidyapati',
      'maithili thakur',
      'darbhanga',
      'madhubani',
    ],
    defaultCoverVideoId: 'h6lHUn20J5g',
  },
  {
    id: 'tamil',
    name: 'Tamil',
    shortLabel: 'Tamil',
    nativeName: 'தமிழ்',
    category: 'indian-regional',
    filterGroup: 'south-east',
    languageGroup: 'other',
    originRegion: 'Tamil Nadu, Puducherry & Global',
    dialects: ['Chennai', 'Madurai', 'Kongu'],
    accentHex: '#0284C7',
    badgeClasses:
      'bg-sky-600/12 text-sky-800 dark:bg-sky-400/15 dark:text-sky-300 border border-sky-600/25',
    searchKeywords: [
      'tamil',
      'kollywood',
      'chennai',
      'a.r. rahman',
      'ar rahman',
      'anirudh',
      'ilayaraja',
      'carnatic',
    ],
    defaultCoverVideoId: 'VAdGW7QDJiU',
  },
  {
    id: 'telugu',
    name: 'Telugu',
    shortLabel: 'Telugu',
    nativeName: 'తెలుగు',
    category: 'indian-regional',
    filterGroup: 'south-east',
    languageGroup: 'other',
    originRegion: 'Andhra Pradesh & Telangana',
    dialects: ['Coastal Andhra', 'Telangana', 'Rayalaseema'],
    accentHex: '#7C3AED',
    badgeClasses:
      'bg-purple-600/12 text-purple-800 dark:bg-purple-400/15 dark:text-purple-300 border border-purple-600/25',
    searchKeywords: [
      'telugu',
      'tollywood',
      'hyderabad',
      'sid sriram',
      'mm keeravani',
      'devi sri prasad',
    ],
    defaultCoverVideoId: 'gvyUuxdRdR4',
  },
  {
    id: 'kannada',
    name: 'Kannada',
    shortLabel: 'Kannada',
    nativeName: 'ಕನ್ನಡ',
    category: 'indian-regional',
    filterGroup: 'south-east',
    languageGroup: 'other',
    originRegion: 'Karnataka',
    dialects: ['Bengaluru', 'Mysuru', 'Kundagannada', 'Uttara Karnataka'],
    accentHex: '#CA8A04',
    badgeClasses:
      'bg-amber-600/12 text-amber-800 dark:bg-amber-400/15 dark:text-amber-300 border border-amber-600/25',
    searchKeywords: [
      'kannada',
      'karnataka',
      'bengaluru',
      'sandalwood',
      'vijay prakash',
      'raghu dixit',
      'bhavageete',
    ],
    defaultCoverVideoId: 'Etkd-07gnxM',
  },
  {
    id: 'malayalam',
    name: 'Malayalam',
    shortLabel: 'Malayalam',
    nativeName: 'മലയാളം',
    category: 'indian-regional',
    filterGroup: 'south-east',
    languageGroup: 'other',
    originRegion: 'Kerala & Malabar Coast',
    dialects: ['Malabar', 'Travancore', 'Thrissur'],
    accentHex: '#059669',
    badgeClasses:
      'bg-emerald-600/12 text-emerald-800 dark:bg-emerald-400/15 dark:text-emerald-300 border border-emerald-600/25',
    searchKeywords: [
      'malayalam',
      'kerala',
      'kochi',
      'chithra',
      'yesudas',
      'hesham abdul wahab',
      'thaikkudam bridge',
    ],
    defaultCoverVideoId: 'gJLVT_TfvDM',
  },
  {
    id: 'konkani',
    name: 'Konkani',
    shortLabel: 'Konkani',
    nativeName: 'कोंकणी',
    category: 'indian-regional',
    filterGroup: 'south-east',
    languageGroup: 'other',
    originRegion: 'Goa, Karwar & Coastal Konkan',
    dialects: ['Goan', 'Mangalorean', 'Malvani'],
    accentHex: '#0D9488',
    badgeClasses:
      'bg-teal-600/12 text-teal-800 dark:bg-teal-400/15 dark:text-teal-300 border border-teal-600/25',
    searchKeywords: ['konkani', 'goa', 'goan', 'mando', 'dulpod', 'konkan'],
    defaultCoverVideoId: 'ilNt2bikxDI',
  },

  // --------------------------------------------------------------------------
  // GLOBAL LANGUAGES (6)
  // --------------------------------------------------------------------------
  {
    id: 'english',
    name: 'English',
    shortLabel: 'English',
    nativeName: 'English',
    category: 'global',
    filterGroup: 'global',
    languageGroup: 'other',
    originRegion: 'Global (UK, USA, Canada & Worldwide)',
    accentHex: '#0284C7',
    badgeClasses:
      'bg-sky-500/12 text-sky-800 dark:bg-sky-400/15 dark:text-sky-300 border border-sky-500/25',
    searchKeywords: [
      'english',
      'pop',
      'indie',
      'rock',
      'the weeknd',
      'coldplay',
      'cigarettes after sex',
      'ed sheeran',
    ],
    defaultCoverVideoId: '4NRXx6U8ABQ',
  },
  {
    id: 'spanish',
    name: 'Spanish',
    shortLabel: 'Spanish',
    nativeName: 'Español',
    category: 'global',
    filterGroup: 'global',
    languageGroup: 'other',
    originRegion: 'Spain & Latin America',
    accentHex: '#EA580C',
    badgeClasses:
      'bg-orange-500/12 text-orange-800 dark:bg-orange-400/15 dark:text-orange-300 border border-orange-500/25',
    searchKeywords: ['spanish', 'espanol', 'latin', 'flamenco', 'rosalia', 'reggaeton'],
    defaultCoverVideoId: '2Vv-BfVoq4g',
  },
  {
    id: 'arabic',
    name: 'Arabic',
    shortLabel: 'Arabic',
    nativeName: 'العربية',
    category: 'global',
    filterGroup: 'global',
    languageGroup: 'other',
    originRegion: 'Middle East & North Africa',
    accentHex: '#B45309',
    badgeClasses:
      'bg-amber-600/12 text-amber-800 dark:bg-amber-400/15 dark:text-amber-300 border border-amber-600/25',
    searchKeywords: ['arabic', 'oud', 'levant', 'cairo', 'amr diab', 'fairouz'],
    defaultCoverVideoId: 'sElE_BfQ67s',
  },
  {
    id: 'korean',
    name: 'Korean',
    shortLabel: 'Korean',
    nativeName: '한국어',
    category: 'global',
    filterGroup: 'global',
    languageGroup: 'other',
    originRegion: 'South Korea',
    accentHex: '#7C3AED',
    badgeClasses:
      'bg-violet-500/12 text-violet-800 dark:bg-violet-400/15 dark:text-violet-300 border border-violet-500/25',
    searchKeywords: ['korean', 'k-pop', 'kpop', 'k-indie', 'seoul', 'iu', 'bts'],
    defaultCoverVideoId: '4NRXx6U8ABQ',
  },
  {
    id: 'japanese',
    name: 'Japanese',
    shortLabel: 'Japanese',
    nativeName: '日本語',
    category: 'global',
    filterGroup: 'global',
    languageGroup: 'other',
    originRegion: 'Japan',
    accentHex: '#E11D48',
    badgeClasses:
      'bg-rose-500/12 text-rose-800 dark:bg-rose-400/15 dark:text-rose-300 border border-rose-500/25',
    searchKeywords: ['japanese', 'j-pop', 'jpop', 'city pop', 'tokyo', 'yoasobi', 'anime'],
    defaultCoverVideoId: 'yKNxeF4KMsY',
  },
  {
    id: 'french',
    name: 'French',
    shortLabel: 'French',
    nativeName: 'Français',
    category: 'global',
    filterGroup: 'global',
    languageGroup: 'other',
    originRegion: 'France, Belgium & Francophone World',
    accentHex: '#2563EB',
    badgeClasses:
      'bg-blue-500/12 text-blue-800 dark:bg-blue-400/15 dark:text-blue-300 border border-blue-500/25',
    searchKeywords: ['french', 'francais', 'chanson', 'paris', 'stromae', 'indila'],
    defaultCoverVideoId: 'dvgZkm1xWPE',
  },
];

// ============================================================================
// 2. LANGUAGE NORMALIZATION, REGISTRY LOOKUP & SEARCH HELPERS
// ============================================================================

export function normalizeLanguageId(input: string): LanguageId {
  const cleaned = (input || '').trim().toLowerCase();
  if (!cleaned) return 'pahadi';

  if (
    cleaned === 'pahadi' ||
    cleaned === 'pahari' ||
    cleaned === 'pahadi (all)' ||
    cleaned === 'uttarakhandi' ||
    cleaned === 'uttarakhand'
  ) {
    return 'pahadi';
  }
  if (
    cleaned === 'himachali' ||
    cleaned === 'mandeali' ||
    cleaned === 'kangri' ||
    cleaned.startsWith('himachali')
  ) {
    return 'himachali';
  }

  // Exact match by id, shortLabel, or name in built-in registry
  const builtIn = LANGUAGE_REGISTRY.find(
    (entry) =>
      entry.id === cleaned ||
      entry.shortLabel.toLowerCase() === cleaned ||
      entry.name.toLowerCase() === cleaned
  );
  if (builtIn) return builtIn.id;

  // Slugify custom language name
  return (
    cleaned
      .replace(/[^a-z0-9\u0900-\u097f]+/gi, '-')
      .replace(/^-+|-+$/g, '') || 'custom-language'
  );
}

export function customEntryToRegistryEntry(
  custom: CustomLanguageEntry
): LanguageRegistryEntry {
  const shortLabel = custom.shortLabel?.trim() || custom.name.trim();
  return {
    id: normalizeLanguageId(custom.id || custom.name),
    name: custom.name.trim(),
    shortLabel,
    nativeName: custom.nativeName?.trim() || undefined,
    category: 'custom',
    filterGroup: 'global',
    languageGroup: 'other',
    originRegion: custom.originRegion?.trim() || `${shortLabel} Regional Heritage`,
    dialects: custom.dialect ? [custom.dialect.trim()] : undefined,
    accentHex: '#C2592B',
    badgeClasses:
      'bg-teal-600/12 text-teal-800 dark:bg-teal-400/15 dark:text-teal-300 border border-teal-600/25',
    searchKeywords: [
      custom.name.trim().toLowerCase(),
      shortLabel.toLowerCase(),
      ...(custom.dialect ? [custom.dialect.trim().toLowerCase()] : []),
      ...(custom.originRegion ? [custom.originRegion.trim().toLowerCase()] : []),
    ],
    defaultCoverVideoId: 'JnLqkI-88Qo',
    isCustom: true,
  };
}

export function getAllLanguages(
  customLanguages: CustomLanguageEntry[] = []
): LanguageRegistryEntry[] {
  const seen = new Set<string>();
  const combined: LanguageRegistryEntry[] = [];

  for (const entry of LANGUAGE_REGISTRY) {
    seen.add(entry.id);
    combined.push(entry);
  }

  for (const custom of customLanguages) {
    const converted = customEntryToRegistryEntry(custom);
    if (!seen.has(converted.id)) {
      seen.add(converted.id);
      combined.push(converted);
    }
  }

  return combined;
}

export function getLanguageEntry(
  idOrName: string,
  customLanguages: CustomLanguageEntry[] = []
): LanguageRegistryEntry | undefined {
  if (!idOrName) return undefined;
  const normalized = normalizeLanguageId(idOrName);
  const lower = idOrName.trim().toLowerCase();
  const pool = getAllLanguages(customLanguages);
  return (
    pool.find((e) => e.id === normalized) ||
    pool.find(
      (e) =>
        e.name.toLowerCase() === lower ||
        e.shortLabel.toLowerCase() === lower ||
        (e.nativeName && e.nativeName.toLowerCase() === lower)
    )
  );
}

/**
 * Normalizes multilingual search text (Latin + Devanagari/Indic scripts) so
 * users typing with or without nukta, chandrabindu, or vowel-length variations
 * (e.g. गढ़वाली / गढवाली, कुमाऊँनी / कुमाऊनी / कुमाउनी, हिन्दी / हिंदी) get instant matches.
 */
function normalizeLanguageSearchText(value: string): string {
  return (value || '')
    .normalize('NFC')
    .toLowerCase()
    .replace(/\u095c/g, '\u0921') // ड़ -> ड
    .replace(/\u095d/g, '\u0922') // ढ़ -> ढ
    .replace(/[\u093c\u0901\u0902]/g, '') // strip nukta, chandrabindu, anusvara for tolerant matching
    .replace(/\u0928\u094d\u0926/g, '\u0926') // हिन्दी / हिंदी tolerance
    .replace(/\s+/g, ' ')
    .trim();
}

export function searchLanguages(
  query: string,
  options?: {
    filterGroup?: LanguageQuickFilterTab;
    selectedIds?: LanguageId[];
    customLanguages?: CustomLanguageEntry[];
  }
): LanguageRegistryEntry[] {
  const all = getAllLanguages(options?.customLanguages || []);
  const selectedSet = new Set(
    (options?.selectedIds || []).map((id) => normalizeLanguageId(id))
  );
  const rawQuery = (query || '').normalize('NFC').trim().toLowerCase();
  const normQuery = normalizeLanguageSearchText(rawQuery);

  let list = all;
  if (options?.filterGroup === 'selected') {
    list = list.filter((entry) => selectedSet.has(entry.id));
  } else if (options?.filterGroup) {
    list = list.filter(
      (entry) =>
        entry.filterGroup === options.filterGroup ||
        (options.filterGroup === 'global' && entry.isCustom)
    );
  }

  if (!rawQuery) return list;

  const rawTokens = rawQuery.split(/\s+/).filter(Boolean);
  const normTokens = normQuery.split(/\s+/).filter(Boolean);

  return list.filter((entry) => {
    const rawHay = [
      entry.id,
      entry.name,
      entry.shortLabel,
      entry.nativeName || '',
      entry.originRegion,
      entry.category,
      entry.filterGroup,
      ...(entry.dialects || []),
      ...entry.searchKeywords,
    ]
      .join(' ')
      .normalize('NFC')
      .toLowerCase();

    if (rawTokens.every((tok) => rawHay.includes(tok))) {
      return true;
    }

    const normHay = normalizeLanguageSearchText(rawHay);
    return (
      normTokens.length > 0 && normTokens.every((tok) => normHay.includes(tok))
    );
  });
}

export function formatActiveLanguagesSummary(
  selectedIds: LanguageId[],
  customLanguages: CustomLanguageEntry[] = []
): string {
  const cleanIds = Array.from(
    new Set(
      (selectedIds || [])
        .filter((id): id is string => typeof id === 'string' && id.trim().length > 0)
        .map(normalizeLanguageId)
    )
  );
  const labels = cleanIds.map((id) => {
    const entry = getLanguageEntry(id, customLanguages);
    if (entry) return entry.shortLabel;
    return id
      .split('-')
      .map((w) => (w ? w[0].toUpperCase() + w.slice(1) : ''))
      .join(' ');
  });

  if (labels.length === 0) return 'All Languages';
  if (labels.length === 1) return labels[0];
  if (labels.length === 2) return `${labels[0]} & ${labels[1]}`;
  return `${labels.slice(0, -1).join(', ')} & ${labels[labels.length - 1]}`;
}

/**
 * Formats active languages into a compact pill label for Explore
 * (e.g. "Hindi · Edit", "Hindi, Punjabi · Edit", "Hindi, Punjabi +1 · Edit").
 */
export function formatCompactActiveLanguagesPill(
  selectedIds: LanguageId[],
  customLanguages: CustomLanguageEntry[] = []
): string {
  const cleanIds = Array.from(
    new Set(
      (selectedIds || [])
        .filter((id): id is string => typeof id === 'string' && id.trim().length > 0)
        .map(normalizeLanguageId)
    )
  );
  const labels = cleanIds.map((id) => {
    const entry = getLanguageEntry(id, customLanguages);
    if (entry) return entry.shortLabel;
    return id
      .split('-')
      .map((w) => (w ? w[0].toUpperCase() + w.slice(1) : ''))
      .join(' ');
  });

  if (labels.length === 0) return 'All Languages · Edit';
  if (labels.length === 1) return `${labels[0]} · Edit`;
  if (labels.length === 2) return `${labels[0]}, ${labels[1]} · Edit`;
  return `${labels[0]}, ${labels[1]} +${labels.length - 2} · Edit`;
}

export function hasPahadiLanguageSelected(selectedIds: LanguageId[]): boolean {
  return selectedIds.some((id) => CORE_PAHADI_IDS.has(normalizeLanguageId(id)));
}

export function getLanguageAccentHex(
  languageId: LanguageId,
  customLanguages: CustomLanguageEntry[] = []
): string {
  return getLanguageEntry(languageId, customLanguages)?.accentHex || '#0284C7';
}

// ============================================================================
// 3. LOCALSTORAGE UTILITIES, SYNC BOOT CHECK & REACT HOOK
//    (kafal_onboarding_completed / kafal_user_languages / kafal_custom_languages)
// ============================================================================

export interface OnboardingBootState {
  onboardingCompleted: boolean;
  userLanguages: LanguageId[];
  showWelcomeScreen: boolean;
}

export function readInitialLanguageMode(): LanguageMode {
  try {
    const saved = localStorage.getItem(LANGUAGE_MODE_STORAGE_KEY);
    if (saved === 'pahadi' || saved === 'other') return saved;
    const legacy = localStorage.getItem(MULTI_LANGUAGE_STORAGE_KEY);
    if (legacy === 'true') return 'other';
  } catch {
    // ignore storage failures
  }
  return 'other';
}

/**
 * Synchronously reads and validates the saved `kafal_user_languages` array
 * from localStorage without applying any hardcoded Pahadi-first fallback.
 */
export function readStoredUserLanguages(): LanguageId[] {
  if (typeof window === 'undefined') return [];
  try {
    const raw =
      localStorage.getItem(USER_LANGUAGES_STORAGE_KEY) ||
      localStorage.getItem(SELECTED_LANGUAGES_STORAGE_KEY) ||
      localStorage.getItem('selectedLanguages');
    if (!raw) return [];
    const parsed = JSON.parse(raw);
    if (!Array.isArray(parsed)) return [];
    return Array.from(
      new Set(
        parsed
          .filter(
            (item): item is string =>
              typeof item === 'string' && item.trim().length > 0
          )
          .map((item) => normalizeLanguageId(item))
          .filter(Boolean)
      )
    );
  } catch {
    return [];
  }
}

/**
 * Synchronous boot check executed on initial mount before rendering the main UI shell.
 * - First-Time Visit Only: `showWelcomeScreen = true` ONLY when
 *   `kafal_onboarding_completed !== 'true'` OR `kafal_user_languages` is missing/empty.
 * - Subsequent Reloads: skips the welcome screen completely and boots straight into
 *   Explore with the saved `kafal_user_languages` active.
 */
export function readOnboardingBootState(): OnboardingBootState {
  if (typeof window === 'undefined') {
    return {
      onboardingCompleted: false,
      userLanguages: [],
      showWelcomeScreen: true,
    };
  }
  try {
    const completedFlag =
      localStorage.getItem(ONBOARDING_COMPLETED_STORAGE_KEY) === 'true';
    const userLanguages = readStoredUserLanguages();
    const hasValidLanguages = userLanguages.length > 0;
    const showWelcomeScreen = !completedFlag || !hasValidLanguages;
    return {
      onboardingCompleted: completedFlag && hasValidLanguages,
      userLanguages,
      showWelcomeScreen,
    };
  } catch {
    return {
      onboardingCompleted: false,
      userLanguages: [],
      showWelcomeScreen: true,
    };
  }
}

export function readSelectedLanguages(): LanguageId[] {
  return readStoredUserLanguages();
}

export function saveSelectedLanguages(
  languages: LanguageId[],
  options?: { markOnboardingCompleted?: boolean }
): LanguageId[] {
  const normalized = Array.from(
    new Set(
      (languages || [])
        .filter(
          (item): item is string =>
            typeof item === 'string' && item.trim().length > 0
        )
        .map((item) => normalizeLanguageId(item))
        .filter(Boolean)
    )
  );

  try {
    if (normalized.length > 0) {
      const serialized = JSON.stringify(normalized);
      localStorage.setItem(USER_LANGUAGES_STORAGE_KEY, serialized);
      localStorage.setItem(SELECTED_LANGUAGES_STORAGE_KEY, serialized);
      localStorage.setItem('selectedLanguages', serialized);
      if (options?.markOnboardingCompleted !== false) {
        localStorage.setItem(ONBOARDING_COMPLETED_STORAGE_KEY, 'true');
      }
    } else {
      localStorage.removeItem(USER_LANGUAGES_STORAGE_KEY);
      localStorage.removeItem(SELECTED_LANGUAGES_STORAGE_KEY);
      localStorage.removeItem('selectedLanguages');
      localStorage.removeItem(ONBOARDING_COMPLETED_STORAGE_KEY);
    }
    if (typeof window !== 'undefined') {
      window.dispatchEvent(
        new CustomEvent(LANGUAGES_CHANGED_EVENT, {
          detail: {
            selectedLanguages: normalized,
            onboardingCompleted:
              normalized.length > 0 &&
              options?.markOnboardingCompleted !== false,
          },
        })
      );
    }
  } catch {
    // ignore quota / private mode failures
  }
  return normalized;
}

export function completeOnboardingWithLanguages(
  languages: LanguageId[]
): LanguageId[] {
  return saveSelectedLanguages(languages, { markOnboardingCompleted: true });
}

export function clearOnboardingAndLanguages(): void {
  saveSelectedLanguages([], { markOnboardingCompleted: false });
  try {
    if (typeof window !== 'undefined') {
      window.dispatchEvent(
        new CustomEvent(LANGUAGES_CHANGED_EVENT, {
          detail: {
            selectedLanguages: [],
            onboardingCompleted: false,
            reopenWelcome: true,
          },
        })
      );
    }
  } catch {
    // ignore
  }
}

export function readCustomLanguages(): CustomLanguageEntry[] {
  try {
    const raw = localStorage.getItem(CUSTOM_LANGUAGES_STORAGE_KEY);
    if (!raw) return [];
    const parsed = JSON.parse(raw);
    if (!Array.isArray(parsed)) return [];
    const seen = new Set<string>();
    const result: CustomLanguageEntry[] = [];
    for (const item of parsed) {
      if (typeof item === 'string' && item.trim()) {
        const id = normalizeLanguageId(item);
        if (!seen.has(id)) {
          seen.add(id);
          result.push({
            id,
            name: item.trim(),
            shortLabel: item.trim(),
            createdAt: Date.now(),
          });
        }
      } else if (item && typeof item === 'object' && typeof item.name === 'string' && item.name.trim()) {
        const id = normalizeLanguageId(item.id || item.name);
        if (!seen.has(id)) {
          seen.add(id);
          result.push({
            id,
            name: item.name.trim(),
            shortLabel:
              typeof item.shortLabel === 'string' && item.shortLabel.trim()
                ? item.shortLabel.trim()
                : item.name.trim(),
            nativeName:
              typeof item.nativeName === 'string' ? item.nativeName.trim() : undefined,
            originRegion:
              typeof item.originRegion === 'string'
                ? item.originRegion.trim()
                : undefined,
            dialect:
              typeof item.dialect === 'string' ? item.dialect.trim() : undefined,
            createdAt:
              typeof item.createdAt === 'number' ? item.createdAt : Date.now(),
          });
        }
      }
    }
    return result;
  } catch {
    return [];
  }
}

export function saveCustomLanguages(
  customLanguages: CustomLanguageEntry[]
): CustomLanguageEntry[] {
  const dedupedMap = new Map<string, CustomLanguageEntry>();
  for (const item of customLanguages || []) {
    if (!item?.name?.trim()) continue;
    const id = normalizeLanguageId(item.id || item.name);
    dedupedMap.set(id, {
      ...item,
      id,
      name: item.name.trim(),
      shortLabel: item.shortLabel?.trim() || item.name.trim(),
      createdAt: item.createdAt || Date.now(),
    });
  }
  const safeList = Array.from(dedupedMap.values());
  try {
    localStorage.setItem(
      CUSTOM_LANGUAGES_STORAGE_KEY,
      JSON.stringify(safeList)
    );
    if (typeof window !== 'undefined') {
      window.dispatchEvent(
        new CustomEvent(LANGUAGES_CHANGED_EVENT, {
          detail: { customLanguages: safeList },
        })
      );
    }
  } catch {
    // ignore storage errors
  }
  return safeList;
}

export function addCustomLanguageToStorage(
  name: string,
  options?: {
    nativeName?: string;
    originRegion?: string;
    dialect?: string;
    autoSelect?: boolean;
  }
): {
  entry: CustomLanguageEntry;
  customLanguages: CustomLanguageEntry[];
  selectedLanguages: LanguageId[];
} {
  const cleanName = name.trim();
  const id = normalizeLanguageId(cleanName);
  const existingBuiltIn = LANGUAGE_REGISTRY.find((item) => item.id === id);

  let customList = readCustomLanguages();
  const entry: CustomLanguageEntry = {
    id,
    name: existingBuiltIn ? existingBuiltIn.name : cleanName,
    shortLabel: existingBuiltIn ? existingBuiltIn.shortLabel : cleanName,
    nativeName: options?.nativeName?.trim() || existingBuiltIn?.nativeName,
    originRegion: options?.originRegion?.trim() || existingBuiltIn?.originRegion,
    dialect: options?.dialect?.trim(),
    createdAt: Date.now(),
  };

  if (!existingBuiltIn) {
    customList = saveCustomLanguages([
      ...customList.filter((item) => item.id !== id),
      entry,
    ]);
  }

  let selected = readSelectedLanguages();
  if (options?.autoSelect !== false && !selected.includes(id)) {
    selected = saveSelectedLanguages([...selected, id]);
  }

  return { entry, customLanguages: customList, selectedLanguages: selected };
}

export function removeCustomLanguageFromStorage(
  languageId: LanguageId
): {
  customLanguages: CustomLanguageEntry[];
  selectedLanguages: LanguageId[];
} {
  const normalized = normalizeLanguageId(languageId);
  const nextCustom = saveCustomLanguages(
    readCustomLanguages().filter((item) => item.id !== normalized)
  );
  const currentSelected = readSelectedLanguages();
  const nextSelected = currentSelected.includes(normalized)
    ? saveSelectedLanguages(
        currentSelected.filter((id) => id !== normalized)
      )
    : currentSelected;
  return { customLanguages: nextCustom, selectedLanguages: nextSelected };
}

export function resetSelectedLanguagesToDefault(): LanguageId[] {
  clearOnboardingAndLanguages();
  return [];
}

export interface UseSelectedLanguagesResult {
  selectedLanguages: LanguageId[];
  customLanguages: CustomLanguageEntry[];
  allLanguages: LanguageRegistryEntry[];
  activeLanguageEntries: LanguageRegistryEntry[];
  activeSummary: string;
  hasPahadiSelected: boolean;
  showWelcomeScreen: boolean;
  onboardingCompleted: boolean;
  completeOnboarding: (languages: LanguageId[]) => LanguageId[];
  reopenWelcomeScreen: () => void;
  setSelectedLanguages: (next: LanguageId[]) => LanguageId[];
  toggleLanguage: (languageId: LanguageId) => {
    ok: boolean;
    selectedLanguages: LanguageId[];
    notice?: string;
  };
  addCustomLanguage: (
    name: string,
    options?: {
      nativeName?: string;
      originRegion?: string;
      dialect?: string;
      autoSelect?: boolean;
    }
  ) => CustomLanguageEntry | null;
  removeCustomLanguage: (languageId: LanguageId) => void;
  resetToPahadiDefault: () => LanguageId[];
}

export function useSelectedLanguages(): UseSelectedLanguagesResult {
  // Synchronous boot read before first UI shell render (prevents welcome-screen flicker)
  const [bootState, setBootState] = useState<OnboardingBootState>(() =>
    readOnboardingBootState()
  );
  const [customLanguages, setCustomLanguagesState] = useState<
    CustomLanguageEntry[]
  >(() => readCustomLanguages());

  const selectedLanguages = bootState.userLanguages;
  const showWelcomeScreen = bootState.showWelcomeScreen;
  const onboardingCompleted = bootState.onboardingCompleted;

  useEffect(() => {
    const syncFromStorage = (ev?: Event) => {
      const nextBoot = readOnboardingBootState();
      const detail = (ev as CustomEvent | undefined)?.detail as
        | { reopenWelcome?: boolean }
        | undefined;
      const explicitReopen = Boolean(detail?.reopenWelcome);
      setBootState((prev) => ({
        onboardingCompleted: nextBoot.onboardingCompleted,
        userLanguages: nextBoot.userLanguages,
        showWelcomeScreen: explicitReopen
          ? true
          : nextBoot.userLanguages.length > 0
            ? false
            : prev.showWelcomeScreen,
      }));
      setCustomLanguagesState(readCustomLanguages());
    };
    const onStorage = (e: StorageEvent) => {
      if (
        e.key === USER_LANGUAGES_STORAGE_KEY ||
        e.key === ONBOARDING_COMPLETED_STORAGE_KEY ||
        e.key === SELECTED_LANGUAGES_STORAGE_KEY ||
        e.key === CUSTOM_LANGUAGES_STORAGE_KEY ||
        e.key === null
      ) {
        syncFromStorage();
      }
    };
    window.addEventListener(LANGUAGES_CHANGED_EVENT, syncFromStorage);
    window.addEventListener('storage', onStorage);
    return () => {
      window.removeEventListener(LANGUAGES_CHANGED_EVENT, syncFromStorage);
      window.removeEventListener('storage', onStorage);
    };
  }, []);

  const setSelectedLanguages = useCallback((next: LanguageId[]) => {
    const saved = saveSelectedLanguages(next, {
      markOnboardingCompleted: next.length > 0,
    });
    setBootState((prev) => ({
      onboardingCompleted: saved.length > 0,
      userLanguages: saved,
      showWelcomeScreen: saved.length > 0 ? false : prev.showWelcomeScreen,
    }));
    return saved;
  }, []);

  const completeOnboarding = useCallback((languages: LanguageId[]) => {
    const saved = completeOnboardingWithLanguages(languages);
    setBootState({
      onboardingCompleted: saved.length > 0,
      userLanguages: saved,
      showWelcomeScreen: saved.length === 0,
    });
    return saved;
  }, []);

  const reopenWelcomeScreen = useCallback(() => {
    setBootState((prev) => ({
      ...prev,
      showWelcomeScreen: true,
    }));
  }, []);

  const toggleLanguage = useCallback(
    (languageId: LanguageId) => {
      const normalized = normalizeLanguageId(languageId);
      const exists = selectedLanguages.includes(normalized);
      const next = exists
        ? selectedLanguages.filter((id) => id !== normalized)
        : [...selectedLanguages, normalized];
      const saved = saveSelectedLanguages(next, {
        markOnboardingCompleted: savedLengthCheck(next),
      });
      setBootState((prev) => ({
        onboardingCompleted: saved.length > 0,
        userLanguages: saved,
        showWelcomeScreen: saved.length > 0 ? false : prev.showWelcomeScreen,
      }));
      return { ok: true, selectedLanguages: saved };
    },
    [selectedLanguages]
  );

  const addCustomLanguage = useCallback(
    (
      name: string,
      options?: {
        nativeName?: string;
        originRegion?: string;
        dialect?: string;
        autoSelect?: boolean;
      }
    ) => {
      if (!name.trim()) return null;
      const res = addCustomLanguageToStorage(name, options);
      setCustomLanguagesState(res.customLanguages);
      setBootState((prev) => ({
        onboardingCompleted: res.selectedLanguages.length > 0,
        userLanguages: res.selectedLanguages,
        showWelcomeScreen:
          res.selectedLanguages.length > 0 ? false : prev.showWelcomeScreen,
      }));
      return res.entry;
    },
    []
  );

  const removeCustomLanguage = useCallback((languageId: LanguageId) => {
    const res = removeCustomLanguageFromStorage(languageId);
    setCustomLanguagesState(res.customLanguages);
    setBootState((prev) => ({
      onboardingCompleted: res.selectedLanguages.length > 0,
      userLanguages: res.selectedLanguages,
      showWelcomeScreen:
        res.selectedLanguages.length > 0 ? false : prev.showWelcomeScreen,
    }));
  }, []);

  const resetToPahadiDefault = useCallback(() => {
    const saved = saveSelectedLanguages(['pahadi'], {
      markOnboardingCompleted: true,
    });
    setBootState({
      onboardingCompleted: true,
      userLanguages: saved,
      showWelcomeScreen: false,
    });
    return saved;
  }, []);

  const allLanguages = useMemo(
    () => getAllLanguages(customLanguages),
    [customLanguages]
  );

  const activeLanguageEntries = useMemo(
    () =>
      selectedLanguages
        .map((id) => getLanguageEntry(id, customLanguages))
        .filter((entry): entry is LanguageRegistryEntry => Boolean(entry)),
    [selectedLanguages, customLanguages]
  );

  const activeSummary = useMemo(
    () => formatActiveLanguagesSummary(selectedLanguages, customLanguages),
    [selectedLanguages, customLanguages]
  );

  const hasPahadiSelected = useMemo(
    () => hasPahadiLanguageSelected(selectedLanguages),
    [selectedLanguages]
  );

  return {
    selectedLanguages,
    customLanguages,
    allLanguages,
    activeLanguageEntries,
    activeSummary,
    hasPahadiSelected,
    showWelcomeScreen,
    onboardingCompleted,
    completeOnboarding,
    reopenWelcomeScreen,
    setSelectedLanguages,
    toggleLanguage,
    addCustomLanguage,
    removeCustomLanguage,
    resetToPahadiDefault,
  };
}

function savedLengthCheck(list: LanguageId[]): boolean {
  return Array.isArray(list) && list.length > 0;
}

// ============================================================================
// 4. TRACK & ARTIST LANGUAGE ACCESSORS + TEXT INFERENCE
// ============================================================================

export function getTrackLanguageGroup(track?: Track | null): LanguageGroup {
  if (!track) return 'pahadi';
  if (track.languageGroup) return track.languageGroup;
  if (track.languageId && CORE_PAHADI_IDS.has(normalizeLanguageId(track.languageId))) {
    return 'pahadi';
  }
  if (track.language && track.language !== 'Uttarakhandi' && !CORE_PAHADI_IDS.has(normalizeLanguageId(track.language))) {
    return 'other';
  }
  if (track.region && !PAHADI_DIALECTS.has(track.region)) return 'other';
  return 'pahadi';
}

export function getTrackLanguageLabel(track?: Track | null): string {
  if (!track) return 'Garhwali';
  if (track.languageLabel) return track.languageLabel;
  if (track.dialect) return track.dialect;
  if (track.language && track.language !== 'Uttarakhandi') return track.language;
  if (track.region) return track.region;
  return 'Garhwali';
}

export function getTrackLanguage(track?: Track | null): LanguageType {
  if (!track) return 'Uttarakhandi';
  if (track.language) return track.language;
  if (track.languageGroup === 'other') {
    return track.languageLabel || track.region || 'Hindi';
  }
  return 'Uttarakhandi';
}

const STRICT_UNKNOWN_LANGUAGE_TOKENS = new Set([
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

export function isUnmappedOrUnknownLanguage(value?: string | null): boolean {
  if (!value) return true;
  const trimmed = value.trim().toLowerCase();
  if (!trimmed) return true;
  if (STRICT_UNKNOWN_LANGUAGE_TOKENS.has(trimmed)) return true;
  const normalized = normalizeLanguageId(trimmed);
  return !normalized || STRICT_UNKNOWN_LANGUAGE_TOKENS.has(normalized);
}

export function getTrackLanguageId(track?: Track | null): LanguageId {
  if (!track) return 'unmapped';
  if (track.languageId && !isUnmappedOrUnknownLanguage(track.languageId)) {
    return normalizeLanguageId(track.languageId);
  }
  if (
    track.languageId &&
    STRICT_UNKNOWN_LANGUAGE_TOKENS.has(track.languageId.trim().toLowerCase())
  ) {
    return 'unmapped';
  }
  if (getTrackLanguageGroup(track) === 'pahadi') {
    const dialect = track.dialect || track.languageLabel || track.region;
    if (dialect && !isUnmappedOrUnknownLanguage(dialect)) {
      return normalizeLanguageId(dialect);
    }
    return track.language && normalizeLanguageId(track.language) === 'pahadi'
      ? 'pahadi'
      : 'unmapped';
  }
  const candidate = track.languageLabel || track.language || track.region;
  if (!candidate || isUnmappedOrUnknownLanguage(candidate)) {
    return 'unmapped';
  }
  return normalizeLanguageId(candidate);
}

export function getArtistLanguageGroup(
  artist?: ArtistProfile | null
): LanguageGroup {
  if (!artist) return 'pahadi';
  if (artist.languageGroup) return artist.languageGroup;
  if (artist.languageId && CORE_PAHADI_IDS.has(normalizeLanguageId(artist.languageId))) {
    return 'pahadi';
  }
  if (
    artist.language &&
    artist.language !== 'Uttarakhandi' &&
    !CORE_PAHADI_IDS.has(normalizeLanguageId(artist.language))
  ) {
    return 'other';
  }
  if (artist.region && !PAHADI_DIALECTS.has(artist.region)) return 'other';
  return 'pahadi';
}

export function getArtistLanguageLabel(artist?: ArtistProfile | null): string {
  if (!artist) return 'Garhwali';
  if (artist.languageLabel) return artist.languageLabel;
  if (artist.dialect) return artist.dialect;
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
    return artist.languageLabel || artist.region || 'Hindi';
  }
  return 'Uttarakhandi';
}

export function getArtistLanguageId(artist?: ArtistProfile | null): LanguageId {
  if (!artist) return 'garhwali';
  if (artist.languageId) return normalizeLanguageId(artist.languageId);
  if (getArtistLanguageGroup(artist) === 'pahadi') {
    const dialect = artist.dialect || artist.languageLabel || artist.region;
    if (dialect) return normalizeLanguageId(dialect);
    return 'pahadi';
  }
  return normalizeLanguageId(
    artist.languageLabel || artist.language || artist.region || 'hindi'
  );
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

export function detectExplicitLanguageFromText(
  text: string
): LanguageType | null {
  const lower = (text || '').toLowerCase();
  if (!lower.trim()) return null;

  // 1. Check Pahadi / Uttarakhandi dialects & legends first
  if (
    /\b(garhwali|kumaoni|jaunsari|uttarakhand|uttarakhandi|pahadi|pahari|devbhoomi|narendra singh negi|pritam bhartwan|mohan upreti|nandlal bharti|pappu karki|inder arya|priyanka meher|pandavaas|amit saagar|meena rana|bk samant|manglesh dangwal|gajendra rana|kishan mahipal|ruhaan bhardwaj|karishma shah|bedu pako|gulabi sharara|chaita ki chaitwal|fwa baga|tharu|jagar|chanchari|nyoli|harul|chholiya|khuded)\b/.test(
      lower
    )
  ) {
    return 'Uttarakhandi';
  }

  // 2. Check other Himalayan languages
  if (/\b(himachali|mandeali|kangri|kulluvi|kinnauri|kuldeep sharma|nati king)\b/.test(lower)) {
    return 'Himachali';
  }
  if (/\b(dogri|duggar|jammu folk|sonali dogra)\b/.test(lower)) {
    return 'Dogri';
  }
  if (/\b(nepali|lok dohori|bipul chettri|swoopna suman|darjeeling folk)\b/.test(lower)) {
    return 'Nepali';
  }
  if (/\b(ladakhi|zanskari|leh folk|faisal ashoor)\b/.test(lower)) {
    return 'Ladakhi';
  }

  // 3. Check Punjabi before Hindi
  if (
    /\b(punjabi|sukha|tanu grewal|manni sandhu|collab creations|arjan dhillon|navaan sandhu|cheema y|channi nattan|inderpal moga|prem dhillon|wazir patar|tyson sidhu|nirvair pannu|khan bhaini|jordan sandhu|mankirt aulakh|sunanda sharma|harnoor|prophec|sultaan|talwiinder|diljit dosanjh|karan aujla|ap dhillon|sidhu moose\s*wala|shubh|gurdas maan|ammy virk|harrdy sandhu|guru randhawa|gippy grewal|parmish verma|b praak|satinder sartaaj|babbu maan|nimrat khaira|jass manak|bhangra|chandigarh|punjab|jatt|mutiyaar|gabru|tauba tauba|softly|brown munde|hass hass|wishes talwiinder|lover diljit|geet mp3|white hill music|jattlife|speed records|rehaan records|brown town music|humble music|jass records|panj-aab records|desi crew|byg byrd|the kidd|prodkidd|mxrci|mrxci|grewal|sandhu|dhillon|aujla|bajwa|cheema|pannu|aulakh|bains|brar|virk)\b/.test(
      lower
    )
  ) {
    return 'Punjabi';
  }

  // 4. Check distinct Indian regional languages
  if (/\b(tamil|kollywood|anirudh ravichander|ilayaraja|chennai|kuthu)\b/.test(lower)) return 'Tamil';
  if (/\b(telugu|tollywood|sid sriram|keeravani|hyderabad)\b/.test(lower)) return 'Telugu';
  if (/\b(kannada|sandalwood|vijay prakash|raghu dixit|bhavageete)\b/.test(lower)) return 'Kannada';
  if (/\b(malayalam|kerala|hesham abdul wahab|thaikkudam|chithra)\b/.test(lower)) return 'Malayalam';
  if (/\b(marathi|lavani|abhang|ajay[\s-]*atul|sairat|zingaat)\b/.test(lower)) return 'Marathi';
  if (/\b(gujarati|garba|dayro|aditya gadhvi|khalasi)\b/.test(lower)) return 'Gujarati';
  if (/\b(bengali|bangla|rabindra sangeet|baul|anupam roy)\b/.test(lower)) return 'Bengali';
  if (/\b(assamese|bihu|borgeet|zubeen garg|papon)\b/.test(lower)) return 'Assamese';
  if (/\b(odia|oriya|sambalpuri|rangabati)\b/.test(lower)) return 'Odia';
  if (/\b(rajasthani|marwari|manganiyar|mame khan|kesariya balam)\b/.test(lower)) return 'Rajasthani';
  if (/\b(bhojpuri|purvanchal|chhath geet)\b/.test(lower)) return 'Bhojpuri';
  if (/\b(haryanvi|ragni)\b/.test(lower)) return 'Haryanvi';
  if (/\b(konkani|mando|goan folk)\b/.test(lower)) return 'Konkani';
  if (/\b(kashmiri|koshur|sufiana kalam)\b/.test(lower)) return 'Kashmiri';
  if (/\b(maithili|mithila|maithili thakur)\b/.test(lower)) return 'Maithili';
  if (/\b(urdu|ghazal|qawwali|ali sethi|pasoori|rahat fateh ali khan)\b/.test(lower)) return 'Urdu';

  // 5. Check Hindi / Bollywood artists, labels & songs
  if (
    /\b(hindi|bollywood|arijit singh|shreya ghoshal|anuv jain|faheem abdullah|pritam|a\.?\s*r\.?\s*rahman|atif aslam|jubin nautiyal|vishal mishra|darshan raval|sonu nigam|sunidhi chauhan|kk\b|mohit chauhan|armaan malik|shaan|udit narayan|alka yagnik|kumar sanu|lata mangeshkar|kishore kumar|amit trivedi|sachin[\s-]*jigar|mithoon|sachet[\s-]*parampara|neha kakkar|badshah|honey singh|kesariya|tum hi ho|husn|ishq|jo tum mere ho|t-series|sony music india|zee music|tips official|yrf|saregama|agar tum saath ho|deewani mastani|tu mil jaaye|gehra hua|sajni|o maahi|chaleya|apna bana le|mangal rang|pehle bhi main|kaise hua|raataan lambiyan|tum hi aana|channa mereya|hawayein|tera hone laga hoon|jeene laga hoon)\b/.test(
      lower
    )
  ) {
    return 'Hindi';
  }

  // 6. Check Global languages
  if (/\b(spanish|espanol|flamenco|rosalia|bad bunny|reggaeton)\b/.test(lower)) return 'Spanish';
  if (/\b(arabic|amr diab|fairouz|oud)\b/.test(lower)) return 'Arabic';
  if (/\b(korean|k-pop|kpop|k-indie|bts|blackpink)\b/.test(lower)) return 'Korean';
  if (/\b(japanese|j-pop|jpop|city pop|yoasobi|kenshi yonezu)\b/.test(lower)) return 'Japanese';
  if (/\b(french|francais|chanson|stromae|indila)\b/.test(lower)) return 'French';
  if (
    /\b(the weeknd|coldplay|cigarettes after sex|ed sheeran|taylor swift|billie eilish|bruno mars|adele|arctic monkeys|imagine dragons|dua lipa|sabrina carpenter|olivia rodrigo|harry styles|shawn mendes|justin bieber|lana del rey|charlie puth|maroon 5|one direction|blinding lights|starboy|viva la vida|apocalypse|yellow coldplay|perfect ed sheeran|english pop|english song|english indie)\b/.test(
      lower
    )
  ) {
    return 'English';
  }

  // 7. Unicode script fallbacks
  if (/[\u0A00-\u0A7F]/.test(text)) return 'Punjabi';
  if (/[\u0B80-\u0BFF]/.test(text)) return 'Tamil';
  if (/[\u0C00-\u0C7F]/.test(text)) return 'Telugu';
  if (/[\u0C80-\u0CFF]/.test(text)) return 'Kannada';
  if (/[\u0D00-\u0D7F]/.test(text)) return 'Malayalam';
  if (/[\u0980-\u09FF]/.test(text)) return 'Bengali';
  if (/[\u0A80-\u0AFF]/.test(text)) return 'Gujarati';
  if (/[\u0B00-\u0B7F]/.test(text)) return 'Odia';
  if (/[\u0600-\u06FF]/.test(text)) return 'Arabic';
  if (/[\uAC00-\uD7AF]/.test(text)) return 'Korean';
  if (/[\u3040-\u30FF]/.test(text)) return 'Japanese';
  if (/[\u0900-\u097F]/.test(text)) return 'Hindi';

  return null;
}

export function inferLanguageFromText(text: string): LanguageType {
  return detectExplicitLanguageFromText(text) || 'Independent';
}

export function inferLanguageMetaFromText(
  text: string,
  fallbackDialect: RegionType = 'Garhwali'
): {
  language: LanguageType;
  languageId: LanguageId;
  languageGroup: LanguageGroup;
  languageLabel: string;
  region: RegionType | LanguageId;
  dialect?: string;
} {
  const detected = detectExplicitLanguageFromText(text);
  if (!detected) {
    return {
      language: 'Independent',
      languageId: 'unmapped',
      languageGroup: 'other',
      languageLabel: 'Independent',
      region: 'Global',
    };
  }
  if (detected === 'Uttarakhandi') {
    const lower = (text || '').toLowerCase();
    const dialect: RegionType =
      /kumaon|kumauni|chholiya|nyoli|jhora|pappu|bk samant|fwa baga|mohan upreti/.test(lower)
        ? 'Kumaoni'
        : /jaunsar|jaunsari|harul|taandi|mahasu|ajju|nandlal bharti/.test(lower)
          ? 'Jaunsari'
          : fallbackDialect;
    return {
      language: 'Uttarakhandi',
      languageId: normalizeLanguageId(dialect),
      languageGroup: 'pahadi',
      languageLabel: dialect,
      region: dialect,
      dialect,
    };
  }
  const entry = getLanguageEntry(detected);
  const label = entry?.shortLabel || detected;
  const id = entry?.id || normalizeLanguageId(detected);
  return {
    language: label,
    languageId: id,
    languageGroup: 'other',
    languageLabel: label,
    region: label,
  };
}

const NEUTRAL_UNMAPPED_IDS = new Set([
  'unmapped',
  'unknown',
  'independent',
  'global',
  'international',
  'world',
]);

/**
 * Normalizes a track's language metadata so `language`, `languageId`, `languageGroup`,
 * `languageLabel`, and `region` stay 100% consistent across ALL built-in and custom languages.
 * Never forces unmapped or non-Pahadi tracks into "Garhwali".
 */
export function normalizeTrackLanguageMetadata(track: Track): Track {
  const rawLabel = (track.languageLabel || '').trim();
  const rawLang = (track.language || '').trim();
  const rawRegion = (track.region || '').trim();
  const rawId = (track.languageId || '').trim();

  // For live/internet-discovered tracks, ALWAYS re-check explicit cues across title, artist, album, and credits
  // so tracks previously mis-tagged as Garhwali resolve to their true language (e.g., Punjabi, Hindi, English).
  if (track.isInternetDiscovered) {
    const cueText = [
      track.title,
      track.artist,
      track.albumTitle || '',
      track.folkForm || '',
      track.credits?.leadSingers || '',
      track.credits?.coSingers || '',
      track.credits?.composer || '',
      track.credits?.label || '',
      track.credits?.studio || '',
    ]
      .filter(Boolean)
      .join(' ');
    const explicit = detectExplicitLanguageFromText(cueText);
    if (explicit && explicit !== 'Uttarakhandi') {
      const entry = getLanguageEntry(explicit);
      const label = entry?.shortLabel || explicit;
      const id = entry?.id || normalizeLanguageId(explicit);
      return {
        ...track,
        language: label,
        languageId: id,
        languageGroup: 'other',
        languageLabel: label,
        region: label,
        dialect: undefined,
      };
    }
    if (!explicit) {
      // Do NOT default unmapped internet-discovered tracks to Garhwali
      const existingNonPahadi = [rawId, rawLang, rawLabel, rawRegion].find((val) => {
        if (!val) return false;
        const norm = normalizeLanguageId(val);
        return (
          !CORE_PAHADI_IDS.has(norm) &&
          !NEUTRAL_UNMAPPED_IDS.has(norm) &&
          norm !== 'all' &&
          norm !== 'other'
        );
      });
      if (!existingNonPahadi) {
        return {
          ...track,
          language: 'Independent',
          languageId: 'unmapped',
          languageGroup: 'other',
          languageLabel: 'Independent',
          region: 'Global',
          dialect: undefined,
        };
      }
    }
  }

  // Preserve neutral/unmapped tracks without forcing Garhwali
  if (
    NEUTRAL_UNMAPPED_IDS.has(normalizeLanguageId(rawId)) ||
    NEUTRAL_UNMAPPED_IDS.has(normalizeLanguageId(rawLang)) ||
    NEUTRAL_UNMAPPED_IDS.has(normalizeLanguageId(rawLabel))
  ) {
    return {
      ...track,
      language: rawLang || 'Independent',
      languageId: rawId || 'unmapped',
      languageGroup: 'other',
      languageLabel: rawLabel || 'Independent',
      region: rawRegion || 'Global',
    };
  }

  // Check if track explicitly belongs to a non-Pahadi language (built-in OR custom)
  const candidateNonPahadi = [rawId, rawLang, rawLabel, rawRegion].find((val) => {
    if (!val) return false;
    const norm = normalizeLanguageId(val);
    if (CORE_PAHADI_IDS.has(norm)) return false;
    if (norm === 'all' || norm === 'other' || NEUTRAL_UNMAPPED_IDS.has(norm)) {
      return false;
    }
    return true;
  });

  if (candidateNonPahadi) {
    const entry = getLanguageEntry(candidateNonPahadi);
    const id = entry?.id || normalizeLanguageId(candidateNonPahadi);
    const label = entry?.shortLabel || rawLabel || rawLang || rawRegion || candidateNonPahadi;
    if (
      track.language === label &&
      track.languageId === id &&
      track.languageGroup === 'other' &&
      track.languageLabel === label &&
      track.region === label
    ) {
      return track;
    }
    return {
      ...track,
      language: label,
      languageId: id,
      languageGroup: 'other',
      languageLabel: label,
      region: label,
    };
  }

  // Core Pahadi / Uttarakhandi dialect check (Garhwali / Kumaoni / Jaunsari)
  const dialect: RegionType =
    rawLabel === 'Kumaoni' || rawRegion === 'Kumaoni' || rawId === 'kumaoni'
      ? 'Kumaoni'
      : rawLabel === 'Jaunsari' || rawRegion === 'Jaunsari' || rawId === 'jaunsari'
        ? 'Jaunsari'
        : 'Garhwali';
  const dialectId = normalizeLanguageId(dialect);

  if (
    track.language === 'Uttarakhandi' &&
    track.languageId === dialectId &&
    track.languageGroup === 'pahadi' &&
    track.languageLabel === dialect &&
    track.region === dialect &&
    track.dialect === dialect
  ) {
    return track;
  }

  return {
    ...track,
    language: 'Uttarakhandi',
    languageId: dialectId,
    languageGroup: 'pahadi',
    languageLabel: dialect,
    region: dialect,
    dialect,
  };
}

export function getLanguageBadgeClasses(lang: string): string {
  const entry = getLanguageEntry(lang);
  if (entry) return entry.badgeClasses;
  return 'bg-teal-600/12 text-teal-800 dark:bg-teal-400/15 dark:text-teal-300 border border-teal-600/25';
}

export function getLanguageOrDialectBadgeClasses(label: string): string {
  if (PAHADI_DIALECTS.has(label)) {
    return getDialectBadgeClasses(label);
  }
  return getLanguageBadgeClasses(label);
}

// ============================================================================
// 5. LANGUAGE MATCHING PREDICATES (MULTI-SELECT SCOPING)
// ============================================================================

export function trackMatchesLanguageId(
  track: Track,
  languageId: LanguageId
): boolean {
  if (!track) return false;
  const rawTarget = (languageId || '').trim().toLowerCase();
  const target = normalizeLanguageId(rawTarget);
  if (!target || STRICT_UNKNOWN_LANGUAGE_TOKENS.has(target)) return false;
  if (target === 'all') return true;

  // Strictly reject tracks with missing, "unknown", or unmapped language tags
  const trackId = getTrackLanguageId(track);
  if (!trackId || isUnmappedOrUnknownLanguage(trackId)) {
    return false;
  }

  if (target === 'pahadi') {
    return isPahadiTrack(track) && CORE_PAHADI_IDS.has(trackId);
  }

  if (trackId === target) return true;
  if (
    track.language &&
    !isUnmappedOrUnknownLanguage(track.language) &&
    normalizeLanguageId(track.language) === target
  ) {
    return true;
  }
  if (
    track.dialect &&
    !isUnmappedOrUnknownLanguage(track.dialect) &&
    normalizeLanguageId(track.dialect) === target
  ) {
    return true;
  }
  if (
    track.region &&
    !isUnmappedOrUnknownLanguage(track.region) &&
    normalizeLanguageId(track.region) === target
  ) {
    return true;
  }
  return false;
}

export function artistMatchesLanguageId(
  artist: ArtistProfile,
  languageId: LanguageId
): boolean {
  const target = normalizeLanguageId((languageId || '').trim().toLowerCase());
  if (!target || STRICT_UNKNOWN_LANGUAGE_TOKENS.has(target)) return false;
  if (target === 'all') return true;
  if (target === 'pahadi') {
    return isPahadiArtist(artist);
  }
  const artistId = getArtistLanguageId(artist);
  if (artistId === target) return true;
  if (artist.dialect && normalizeLanguageId(artist.dialect) === target) {
    return true;
  }
  if (artist.region && normalizeLanguageId(artist.region) === target) {
    return true;
  }
  return false;
}

export function trackMatchesSelectedLanguages(
  track: Track,
  selectedLanguages: LanguageId[]
): boolean {
  const normalizedSelected = (selectedLanguages || [])
    .map((id) => normalizeLanguageId((id || '').trim().toLowerCase()))
    .filter((id) => Boolean(id) && !STRICT_UNKNOWN_LANGUAGE_TOKENS.has(id));
  if (normalizedSelected.length === 0) return true;
  return normalizedSelected.some((langId) =>
    trackMatchesLanguageId(track, langId)
  );
}

/**
 * Strict master catalog pre-filter:
 * Normalizes `track.language` / `languageId` and `selectedLanguages` (trimmed, lowercase)
 * and keeps ONLY tracks whose language matches `selectedLanguages`.
 * Excludes tracks with missing, "unknown", or unmapped language tags whenever
 * `selectedLanguages` is non-empty. Never falls back to unfiltered catalog songs.
 */
export function filterTracksBySelectedLanguagesStrict(
  tracks: Track[],
  selectedLanguages: LanguageId[]
): Track[] {
  const normalizedSelected = (selectedLanguages || [])
    .map((id) => normalizeLanguageId((id || '').trim().toLowerCase()))
    .filter((id) => Boolean(id) && !STRICT_UNKNOWN_LANGUAGE_TOKENS.has(id));
  if (normalizedSelected.length === 0) return tracks;
  return tracks.filter((track) =>
    trackMatchesSelectedLanguages(track, normalizedSelected)
  );
}

export function artistMatchesSelectedLanguages(
  artist: ArtistProfile,
  selectedLanguages: LanguageId[]
): boolean {
  if (!selectedLanguages || selectedLanguages.length === 0) return true;
  return selectedLanguages.some((langId) => artistMatchesLanguageId(artist, langId));
}

export function podcastMatchesSelectedLanguages(
  podcast: PodcastEpisode & {
    languageId?: LanguageId;
    language?: string;
    languageLabel?: string;
  },
  selectedLanguages: LanguageId[]
): boolean {
  if (!selectedLanguages || selectedLanguages.length === 0) return true;
  const podId = normalizeLanguageId(
    podcast.languageId ||
      podcast.languageLabel ||
      podcast.language ||
      (podcast.region === 'All' ? 'pahadi' : podcast.region)
  );
  return selectedLanguages.some((sel) => {
    const normSel = normalizeLanguageId(sel);
    if (normSel === 'all') return true;
    if (normSel === 'pahadi') return CORE_PAHADI_IDS.has(podId);
    if (podId === 'pahadi' && CORE_PAHADI_IDS.has(normSel)) return true;
    return podId === normSel;
  });
}

export function playlistMatchesSelectedLanguages(
  playlist: CuratedPlaylist & { languageId?: LanguageId },
  selectedLanguages: LanguageId[],
  trackLookup?: Map<string, Track>
): boolean {
  if (!selectedLanguages || selectedLanguages.length === 0) return true;

  if (playlist.languageLabel === 'Multi-Language') {
    // Only include a Multi-Language playlist when at least one of its tracks
    // belongs to the user's selected languages (strictly preventing Pahadi/unselected leaks).
    if (trackLookup && playlist.trackIds.length > 0) {
      const resolvedTracks = playlist.trackIds
        .map((id) => trackLookup.get(id))
        .filter((t): t is Track => Boolean(t));
      if (resolvedTracks.length > 0) {
        return resolvedTracks.some((t) =>
          trackMatchesSelectedLanguages(t, selectedLanguages)
        );
      }
    }
    return false;
  }

  const plId = normalizeLanguageId(
    playlist.languageId ||
      (playlist.languageLabel && playlist.languageLabel !== 'Multi-Language'
        ? playlist.languageLabel
        : playlist.region === 'All'
          ? 'pahadi'
          : playlist.region)
  );
  return selectedLanguages.some((sel) => {
    const normSel = normalizeLanguageId(sel);
    if (normSel === 'all') return true;
    if (normSel === 'pahadi') return CORE_PAHADI_IDS.has(plId);
    if (plId === 'pahadi' && CORE_PAHADI_IDS.has(normSel)) return true;
    return plId === normSel;
  });
}

// ============================================================================
// 6. FLAGSHIP PAHADI & MULTI-LANGUAGE STARTER ARTISTS
// ============================================================================

export const FLAGSHIP_PAHADI_ARTISTS: ArtistProfile[] = [
  {
    id: 'narendra-singh-negi',
    name: 'Narendra Singh Negi',
    devanagariName: 'नरेंद्र सिंह नेगी',
    region: 'Garhwali',
    language: 'Uttarakhandi',
    languageId: 'garhwali',
    languageGroup: 'pahadi',
    languageLabel: 'Garhwali',
    dialect: 'Garhwali',
    origin: 'Pauri Garhwal, Uttarakhand',
    roleTitle: 'Garhwal Ratna • Living Legend of Uttarakhand Folk Poetry',
    bio: 'Revered across Uttarakhand as "Negi Da", his five-decade body of work shaped Garhwali Lok Geet, Khuded longing ballads, and sharp social satire.',
    photoVideoId: 'JnLqkI-88Qo',
    monogram: 'NN',
    searchKeywords: ['Narendra Singh Negi', 'Negi Da', 'Garhwali'],
  },
  {
    id: 'pritam-bhartwan',
    name: 'Pritam Bhartwan',
    devanagariName: 'प्रीतम भरतवाण',
    region: 'Garhwali',
    language: 'Uttarakhandi',
    languageId: 'garhwali',
    languageGroup: 'pahadi',
    languageLabel: 'Garhwali',
    dialect: 'Garhwali',
    origin: 'Raipur, Dehradun, Uttarakhand',
    roleTitle: 'Padma Shri • Jagar Samrat & Dhol Sagar Custodian',
    bio: 'Padma Shri laureate celebrated globally as Jagar Samrat for preserving sacred Garhwali Jagar invocations, Dhol Sagar percussion, and timeless folk anthems.',
    photoVideoId: 'dTFiRCnj2Sc',
    monogram: 'PB',
    searchKeywords: ['Pritam Bhartwan', 'Jagar Samrat', 'Garhwali'],
  },
  {
    id: 'mohan-upreti-kalpana',
    name: 'Mohan Upreti',
    devanagariName: 'मोहन उप्रेती',
    region: 'Kumaoni',
    language: 'Uttarakhandi',
    languageId: 'kumaoni',
    languageGroup: 'pahadi',
    languageLabel: 'Kumaoni',
    dialect: 'Kumaoni',
    origin: 'Almora, Kumaon, Uttarakhand',
    roleTitle: 'Architect of Bedu Pako & Pioneer of Kumaoni Folk Theatre',
    bio: 'Visionary composer and playwright from Almora who gifted Uttarakhand its cultural anthem "Bedu Pako Baramasa" and archived classic Kumaoni Jhora and Chanchari.',
    photoVideoId: 'qJO9LL_KofY',
    monogram: 'MU',
    searchKeywords: ['Mohan Upreti', 'Bedu Pako', 'Almora', 'Kumaoni'],
  },
  {
    id: 'priyanka-meher',
    name: 'Priyanka Meher',
    devanagariName: 'प्रियंका महर',
    region: 'Garhwali',
    language: 'Uttarakhandi',
    languageId: 'garhwali',
    languageGroup: 'pahadi',
    languageLabel: 'Garhwali',
    dialect: 'Garhwali & Kumaoni',
    origin: 'Dehradun & Nainital, Uttarakhand',
    roleTitle: 'Contemporary Pahadi Indie & Folk Fusion Icon',
    bio: 'Leading voice of Uttarakhand’s modern indie-folk wave, blending Garhwali, Kumaoni, and Jaunsari hooks with acoustic guitar, ukulele, and fresh rhythms.',
    photoVideoId: 'Q2qgdDjxCcA',
    monogram: 'PM',
    searchKeywords: ['Priyanka Meher', 'Pahadi Indie', 'Garhwali', 'Kumaoni'],
  },
  {
    id: 'nandlal-bharti',
    name: 'Nandlal Bharti',
    devanagariName: 'नंदलाल भारती',
    region: 'Jaunsari',
    language: 'Uttarakhandi',
    languageId: 'jaunsari',
    languageGroup: 'pahadi',
    languageLabel: 'Jaunsari',
    dialect: 'Jaunsari',
    origin: 'Jaunsar-Bawar, Dehradun, Uttarakhand',
    roleTitle: 'Jaunsar Ratna • Master of Jaunsari Harul & Lok Sangeet',
    bio: 'Revered Jaunsari folk vocalist, lyricist, and cultural custodian who carried the celebratory Harul, Taandi, and Mahasu Devta ballads of Jaunsar-Bawar to national stages.',
    photoVideoId: 'dTFiRCnj2Sc',
    monogram: 'NB',
    searchKeywords: ['Nandlal Bharti', 'Jaunsari', 'Harul', 'Jaunsar Bawar'],
  },
];

export const MULTI_LANGUAGE_ARTISTS: ArtistProfile[] = [
  // Flagship Jaunsari / Pahadi Legend (ensures Nandlal Bharti is always in merged catalog)
  {
    id: 'nandlal-bharti',
    name: 'Nandlal Bharti',
    devanagariName: 'नंदलाल भारती',
    region: 'Jaunsari',
    language: 'Uttarakhandi',
    languageId: 'jaunsari',
    languageGroup: 'pahadi',
    languageLabel: 'Jaunsari',
    dialect: 'Jaunsari',
    origin: 'Jaunsar-Bawar, Dehradun, Uttarakhand',
    roleTitle: 'Jaunsar Ratna • Master of Jaunsari Harul & Lok Sangeet',
    bio: 'Iconic custodian of Jaunsari folk heritage from Jaunsar-Bawar, celebrated for timeless Harul, Taandi, and devotional Mahasu Devta ballads.',
    photoVideoId: 'dTFiRCnj2Sc',
    monogram: 'NB',
    searchKeywords: ['Nandlal Bharti', 'Jaunsari', 'Harul', 'Jaunsar Bawar'],
  },

  // Extended Himalayan Voices (Himachali, Dogri, Nepali, Ladakhi)
  {
    id: 'kuldeep-sharma',
    name: 'Kuldeep Sharma (Nati King)',
    devanagariName: 'कुलदीप शर्मा',
    region: 'Himachali',
    language: 'Himachali',
    languageId: 'himachali',
    languageGroup: 'other',
    languageLabel: 'Himachali',
    dialect: 'Mandeali / Mahasuvi',
    origin: 'Shimla & Mandi, Himachal Pradesh',
    roleTitle: 'Nati King • Himachali Pahari Folk Superstar',
    bio: 'Celebrated across Himachal Pradesh for electrifying Kulluvi and Mahasuvi Nati anthems, wedding folk medleys, and mountain melodies.',
    photoVideoId: 'Q2qgdDjxCcA',
    monogram: 'KS',
    searchKeywords: ['Kuldeep Sharma', 'Nati King', 'Himachali', 'Mandeali', 'Kangri'],
  },
  {
    id: 'sonali-dogra',
    name: 'Sonali Dogra',
    devanagariName: 'सोनाली डोगरा',
    region: 'Dogri',
    language: 'Dogri',
    languageId: 'dogri',
    languageGroup: 'other',
    languageLabel: 'Dogri',
    dialect: 'Jammu Dogri',
    origin: 'Jammu, Jammu & Kashmir',
    roleTitle: 'Contemporary Dogri Folk & Shivalik Balladeer',
    bio: 'Dynamic vocalist reviving traditional Dogri folk ballads, Bhaakh chants, and vibrant Duggar melodies for a new generation.',
    photoVideoId: 'JnLqkI-88Qo',
    monogram: 'SD',
    searchKeywords: ['Sonali Dogra', 'Dogri', 'Jammu folk', 'Duggar'],
  },
  {
    id: 'bipul-chettri',
    name: 'Bipul Chettri',
    devanagariName: 'बिपुल छेत्री',
    region: 'Nepali',
    language: 'Nepali',
    languageId: 'nepali',
    languageGroup: 'other',
    languageLabel: 'Nepali',
    dialect: 'Darjeeling Nepali',
    origin: 'Kalimpong & Darjeeling, Eastern Himalayas',
    roleTitle: 'Himalayan Folk-Acoustic Singer-Songwriter',
    bio: 'Beloved Nepali acoustic storyteller weaving sarangi, madal, and warm guitar into nostalgic mountain anthems like Wildfire and Syndicate.',
    photoVideoId: 'Q2qgdDjxCcA',
    monogram: 'BC',
    searchKeywords: ['Bipul Chettri', 'Nepali folk', 'Darjeeling', 'Kalimpong'],
  },
  {
    id: 'faisal-ashoor',
    name: 'Faisal Ashoor',
    devanagariName: 'Faisal Ashoor',
    region: 'Ladakhi',
    language: 'Ladakhi',
    languageId: 'ladakhi',
    languageGroup: 'other',
    languageLabel: 'Ladakhi',
    dialect: 'Leh / Purgi',
    origin: 'Leh & Kargil, Ladakh',
    roleTitle: 'Ladakhi Folk-Fusion Vocalist & Dramyin Storyteller',
    bio: 'Leading contemporary voice from Ladakh blending traditional dramyin lute motifs and mountain poetry with crisp acoustic arrangements.',
    photoVideoId: 'm2E_0XLNLLw',
    monogram: 'FA',
    searchKeywords: ['Faisal Ashoor', 'Ladakhi', 'Leh', 'Ladakh music'],
  },

  // Hindi Hits & Indie
  {
    id: 'arijit-singh',
    name: 'Arijit Singh',
    devanagariName: 'Arijit Singh',
    region: 'Hindi',
    language: 'Hindi',
    languageId: 'hindi',
    languageGroup: 'other',
    languageLabel: 'Hindi',
    origin: 'Jiaganj, West Bengal, India',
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
    languageId: 'hindi',
    languageGroup: 'other',
    languageLabel: 'Hindi',
    origin: 'Kolkata & Mumbai, India',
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
    languageId: 'hindi',
    languageGroup: 'other',
    languageLabel: 'Hindi',
    origin: 'Murshidabad & Mumbai, India',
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
    languageId: 'hindi',
    languageGroup: 'other',
    languageLabel: 'Hindi',
    origin: 'Dehradun, Uttarakhand, India',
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
    languageId: 'hindi',
    languageGroup: 'other',
    languageLabel: 'Hindi',
    origin: 'Unnao, Uttar Pradesh & Mumbai, India',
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
    languageId: 'hindi',
    languageGroup: 'other',
    languageLabel: 'Hindi',
    origin: 'Wazirabad & Lahore',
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
    languageId: 'hindi',
    languageGroup: 'other',
    languageLabel: 'Hindi',
    origin: 'Ludhiana, Punjab, India',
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
    languageId: 'hindi',
    languageGroup: 'other',
    languageLabel: 'Hindi',
    dialect: 'Kashmiri / Urdu',
    origin: 'Srinagar, Jammu & Kashmir, India',
    roleTitle: 'Kashmiri-Hindi Indie Vocalist & Composer',
    bio: 'Rising indie-Sufi artist from Srinagar whose poetic Hindi-Urdu ballad "Ishq" captivated listeners across India.',
    photoVideoId: 'hHuG7FIKgtc',
    monogram: 'FA',
    searchKeywords: ['Faheem Abdullah', 'Faheem Abdullah Ishq', 'Kashmiri'],
  },

  // Punjabi Vibes
  {
    id: 'talwiinder',
    name: 'Talwiinder',
    devanagariName: 'Talwiinder',
    region: 'Punjabi',
    language: 'Punjabi',
    languageId: 'punjabi',
    languageGroup: 'other',
    languageLabel: 'Punjabi',
    origin: 'Tarn Taran, Punjab & San Francisco',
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
    languageId: 'punjabi',
    languageGroup: 'other',
    languageLabel: 'Punjabi',
    origin: 'Dosanjh Kalan, Jalandhar, Punjab',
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
    languageId: 'punjabi',
    languageGroup: 'other',
    languageLabel: 'Punjabi',
    origin: 'Ghurala, Ludhiana, Punjab',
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
    languageId: 'punjabi',
    languageGroup: 'other',
    languageLabel: 'Punjabi',
    origin: 'Gurdaspur, Punjab & Victoria, Canada',
    roleTitle: 'Punjabi-Canadian Synth-Pop & Lo-Fi Groove Pioneer',
    bio: 'Co-founder of Run-Up Records whose nocturnal synth-pop grooves and moody Punjabi hooks reshaped global South Asian music.',
    photoVideoId: 'vX2cDW8LUWk',
    monogram: 'AP',
    searchKeywords: ['AP Dhillon', 'AP Dhillon Excuses Brown Munde'],
  },

  // Indian Regional Masters (Rajasthani, Marathi, Gujarati, Bengali, Assamese, Tamil, Telugu, Kannada, Malayalam, Maithili, Urdu)
  {
    id: 'mame-khan',
    name: 'Mame Khan',
    devanagariName: 'मामे खान',
    region: 'Rajasthani',
    language: 'Rajasthani',
    languageId: 'rajasthani',
    languageGroup: 'other',
    languageLabel: 'Rajasthani',
    dialect: 'Marwari / Manganiyar',
    origin: 'Satto, Jaisalmer, Rajasthan',
    roleTitle: 'Manganiyar Folk Maestro & Global Sufi Ambassador',
    bio: 'Master vocalist from Jaisalmer’s Manganiyar lineage bringing desert folk rhythms, khartal percussion, and soulful Rajasthani ballads to world stages.',
    photoVideoId: 'h6lHUn20J5g',
    monogram: 'MK',
    searchKeywords: ['Mame Khan', 'Rajasthani folk', 'Manganiyar', 'Marwari'],
  },
  {
    id: 'ajay-atul',
    name: 'Ajay-Atul',
    devanagariName: 'अजय-अतुल',
    region: 'Marathi',
    language: 'Marathi',
    languageId: 'marathi',
    languageGroup: 'other',
    languageLabel: 'Marathi',
    dialect: 'Puneri Marathi',
    origin: 'Pune, Maharashtra',
    roleTitle: 'Orchestral Marathi Composer Duo & Folk Innovators',
    bio: 'National Award-winning brothers who elevated Marathi cinema and folk traditions with symphonic grandeur and infectious rhythmic anthems.',
    photoVideoId: 'h6lHUn20J5g',
    monogram: 'AA',
    searchKeywords: ['Ajay Atul', 'Marathi songs', 'Sairat', 'Maharashtra'],
  },
  {
    id: 'aditya-gadhvi',
    name: 'Aditya Gadhvi',
    devanagariName: 'આદિત્ય ગઢવી',
    region: 'Gujarati',
    language: 'Gujarati',
    languageId: 'gujarati',
    languageGroup: 'other',
    languageLabel: 'Gujarati',
    dialect: 'Kathiawadi / Charani',
    origin: 'Ahmedabad & Saurashtra, Gujarat',
    roleTitle: 'Gujarati Folk-Pop Storyteller & Khalasi Voice',
    bio: 'Celebrated Gujarati vocalist carrying Charani folk poetry, festive Garba energy, and coastal storytelling onto global playlists.',
    photoVideoId: 'BddP6PYo2gs',
    monogram: 'AG',
    searchKeywords: ['Aditya Gadhvi', 'Gujarati', 'Khalasi', 'Garba'],
  },
  {
    id: 'anupam-roy',
    name: 'Anupam Roy',
    devanagariName: 'অনুপম রায়',
    region: 'Bengali',
    language: 'Bengali',
    languageId: 'bengali',
    languageGroup: 'other',
    languageLabel: 'Bengali',
    origin: 'Kolkata, West Bengal',
    roleTitle: 'Contemporary Bengali Singer-Songwriter & Lyricist',
    bio: 'National Award-winning Kolkata songwriter celebrated for introspective Bengali rock ballads, poetic lyrics, and acoustic cinema classics.',
    photoVideoId: 'Umqb9KENgmk',
    monogram: 'AR',
    searchKeywords: ['Anupam Roy', 'Bengali', 'Bangla', 'Kolkata'],
  },
  {
    id: 'papon',
    name: 'Papon',
    devanagariName: 'পাপন',
    region: 'Assamese',
    language: 'Assamese',
    languageId: 'assamese',
    languageGroup: 'other',
    languageLabel: 'Assamese',
    dialect: 'Upper Assam / Bihu',
    origin: 'Guwahati, Assam',
    roleTitle: 'Assamese Folk-Fusion & Brahmaputra Acoustic Voice',
    bio: 'Acclaimed Assamese vocalist blending traditional Bihu and Borgeet textures with ambient folk-rock and evocative ghazal phrasing.',
    photoVideoId: 'cYOB941gyXI',
    monogram: 'PP',
    searchKeywords: ['Papon', 'Assamese', 'Bihu', 'Assam'],
  },
  {
    id: 'anirudh-ravichander',
    name: 'Anirudh Ravichander',
    devanagariName: 'அனிருத்',
    region: 'Tamil',
    language: 'Tamil',
    languageId: 'tamil',
    languageGroup: 'other',
    languageLabel: 'Tamil',
    origin: 'Chennai, Tamil Nadu',
    roleTitle: 'Modern Tamil Composer, Vocalist & Arena Hitmaker',
    bio: 'Chart-dominating Chennai composer fusing Tamil kuthu percussion, lush melodies, and sleek contemporary electronic production.',
    photoVideoId: 'VAdGW7QDJiU',
    monogram: 'AR',
    searchKeywords: ['Anirudh', 'Tamil', 'Chennai', 'Kollywood'],
  },
  {
    id: 'sid-sriram',
    name: 'Sid Sriram',
    devanagariName: 'సిద్ శ్రీరామ్',
    region: 'Telugu',
    language: 'Telugu',
    languageId: 'telugu',
    languageGroup: 'other',
    languageLabel: 'Telugu',
    origin: 'Chennai & Hyderabad, South India',
    roleTitle: 'Carnatic-Soul Vocalist across Telugu & Tamil Cinema',
    bio: 'Globally adored vocalist uniting Carnatic gamakas with contemporary R&B soul across iconic Telugu and Tamil romantic anthems.',
    photoVideoId: 'gvyUuxdRdR4',
    monogram: 'SS',
    searchKeywords: ['Sid Sriram', 'Telugu', 'Carnatic soul', 'Hyderabad'],
  },
  {
    id: 'raghu-dixit',
    name: 'Raghu Dixit',
    devanagariName: 'ರಘು ದೀಕ್ಷಿತ್',
    region: 'Kannada',
    language: 'Kannada',
    languageId: 'kannada',
    languageGroup: 'other',
    languageLabel: 'Kannada',
    origin: 'Mysuru & Bengaluru, Karnataka',
    roleTitle: 'Kannada Contemporary Folk-Rock Pioneer',
    bio: 'Vibrant multilingual folk-rock icon bringing centuries-old Kannada poetry by Shishunala Sharif to global acoustic festival stages.',
    photoVideoId: 'Etkd-07gnxM',
    monogram: 'RD',
    searchKeywords: ['Raghu Dixit', 'Kannada', 'Mysuru', 'Bengaluru'],
  },
  {
    id: 'hesham-abdul-wahab',
    name: 'Hesham Abdul Wahab',
    devanagariName: 'ഹെഷാം അബ്ദുൾ വഹാബ്',
    region: 'Malayalam',
    language: 'Malayalam',
    languageId: 'malayalam',
    languageGroup: 'other',
    languageLabel: 'Malayalam',
    origin: 'Kochi & Kozhikode, Kerala',
    roleTitle: 'Malayalam Melody Composer & Acoustic Vocalist',
    bio: 'Soulful Kerala composer-singer celebrated for tender, nostalgia-soaked Malayalam film soundtracks and classical-indie ballads.',
    photoVideoId: 'gJLVT_TfvDM',
    monogram: 'HW',
    searchKeywords: ['Hesham Abdul Wahab', 'Malayalam', 'Kerala', 'Hridayam'],
  },
  {
    id: 'maithili-thakur',
    name: 'Maithili Thakur',
    devanagariName: 'मैथिली ठाकुर',
    region: 'Maithili',
    language: 'Maithili',
    languageId: 'maithili',
    languageGroup: 'other',
    languageLabel: 'Maithili',
    dialect: 'Madhubani Maithili',
    origin: 'Benipatti, Madhubani, Bihar',
    roleTitle: 'Classical & Maithili Lok Geet Cultural Ambassador',
    bio: 'Renowned young vocalist preserving Maithili Vidyapati Geet, Sohar, and Bhojpuri-Awadhi classical folk traditions alongside her brothers.',
    photoVideoId: 'h6lHUn20J5g',
    monogram: 'MT',
    searchKeywords: ['Maithili Thakur', 'Maithili', 'Mithila', 'Vidyapati'],
  },
  {
    id: 'ali-sethi',
    name: 'Ali Sethi',
    devanagariName: 'علی سیٹھی',
    region: 'Urdu',
    language: 'Urdu',
    languageId: 'urdu',
    languageGroup: 'other',
    languageLabel: 'Urdu',
    origin: 'Lahore & Global South Asia',
    roleTitle: 'Modern Urdu Ghazal, Raga & Folk-Pop Vocalist',
    bio: 'Classically trained vocalist reimagining timeless Urdu ghazals and Punjabi-Urdu folk melodies with contemporary indie-electronic flair.',
    photoVideoId: 'hHuG7FIKgtc',
    monogram: 'AS',
    searchKeywords: ['Ali Sethi', 'Urdu', 'Ghazal', 'Pasoori'],
  },

  // Global Voices (English, Spanish, Arabic, Korean, Japanese, French)
  {
    id: 'the-weeknd',
    name: 'The Weeknd',
    devanagariName: 'The Weeknd',
    region: 'English',
    language: 'English',
    languageId: 'english',
    languageGroup: 'other',
    languageLabel: 'English',
    origin: 'Toronto, Canada',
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
    languageId: 'english',
    languageGroup: 'other',
    languageLabel: 'English',
    origin: 'London, United Kingdom',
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
    languageId: 'english',
    languageGroup: 'other',
    languageLabel: 'English',
    origin: 'El Paso, Texas, USA',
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
    languageId: 'english',
    languageGroup: 'other',
    languageLabel: 'English',
    origin: 'Framlingham, Suffolk, United Kingdom',
    roleTitle: 'Acoustic Pop Storyteller & Loop-Pedal Virtuoso',
    bio: 'British singer-songwriter renowned for heartfelt acoustic ballads, clever rhythmic phrasing, and timeless melodies.',
    photoVideoId: '2Vv-BfVoq4g',
    monogram: 'ES',
    searchKeywords: ['Ed Sheeran', 'Ed Sheeran Perfect Photograph'],
  },
  {
    id: 'rosalia',
    name: 'Rosalía',
    devanagariName: 'Rosalía',
    region: 'Spanish',
    language: 'Spanish',
    languageId: 'spanish',
    languageGroup: 'other',
    languageLabel: 'Spanish',
    origin: 'Barcelona, Catalonia, Spain',
    roleTitle: 'Nuevo Flamenco & Avant-Pop Spanish Innovator',
    bio: 'Grammy-winning Spanish vocalist and producer fusing traditional Andalusian flamenco vocal art with sleek global pop.',
    photoVideoId: '2Vv-BfVoq4g',
    monogram: 'RS',
    searchKeywords: ['Rosalia', 'Spanish', 'Flamenco', 'Latin Pop'],
  },
  {
    id: 'amr-diab',
    name: 'Amr Diab',
    devanagariName: 'عمرو دياب',
    region: 'Arabic',
    language: 'Arabic',
    languageId: 'arabic',
    languageGroup: 'other',
    languageLabel: 'Arabic',
    origin: 'Port Said & Cairo, Egypt',
    roleTitle: 'Mediterranean Arabic Pop & Oud Rhythm Icon',
    bio: 'Pioneering Egyptian superstar credited with shaping contemporary Mediterranean Arabic pop across four decades of hits.',
    photoVideoId: 'sElE_BfQ67s',
    monogram: 'AD',
    searchKeywords: ['Amr Diab', 'Arabic', 'Cairo', 'Arabic Pop'],
  },
  {
    id: 'iu-korea',
    name: 'IU (Lee Ji-eun)',
    devanagariName: '아이유',
    region: 'Korean',
    language: 'Korean',
    languageId: 'korean',
    languageGroup: 'other',
    languageLabel: 'Korean',
    origin: 'Seoul, South Korea',
    roleTitle: 'Korean Singer-Songwriter & Acoustic Ballad Icon',
    bio: 'South Korea’s beloved lyricist and vocalist acclaimed for crystalline storytelling across indie-folk, K-ballads, and orchestral pop.',
    photoVideoId: '4NRXx6U8ABQ',
    monogram: 'IU',
    searchKeywords: ['IU', 'Korean', 'K-Pop', 'K-Indie', 'Seoul'],
  },
  {
    id: 'yoasobi',
    name: 'YOASOBI',
    devanagariName: 'YOASOBI',
    region: 'Japanese',
    language: 'Japanese',
    languageId: 'japanese',
    languageGroup: 'other',
    languageLabel: 'Japanese',
    origin: 'Tokyo, Japan',
    roleTitle: 'Japanese Literary Synth-Pop Duo',
    bio: 'Tokyo duo turning short fiction into kinetic piano-driven J-Pop anthems with luminous vocal melodies.',
    photoVideoId: 'yKNxeF4KMsY',
    monogram: 'YO',
    searchKeywords: ['YOASOBI', 'Japanese', 'J-Pop', 'Tokyo'],
  },
  {
    id: 'stromae',
    name: 'Stromae',
    devanagariName: 'Stromae',
    region: 'French',
    language: 'French',
    languageId: 'french',
    languageGroup: 'other',
    languageLabel: 'French',
    origin: 'Brussels & Paris, Francophone Europe',
    roleTitle: 'Contemporary French Chanson & Electronic Poet',
    bio: 'Acclaimed Belgian-French songwriter uniting classic chanson lyricism with hypnotic global electronic grooves.',
    photoVideoId: 'dvgZkm1xWPE',
    monogram: 'ST',
    searchKeywords: ['Stromae', 'French', 'Chanson', 'Alors On Danse'],
  },
];

export const MULTI_LANGUAGE_ARTIST_META: Record<string, ArtistExtendedMeta> = {
  'nandlal-bharti': {
    artistId: 'nandlal-bharti',
    verified: true,
    followersCount: 285000,
    monthlyListeners: '620K',
    coverImageUrl: 'https://i.ytimg.com/vi/dTFiRCnj2Sc/hqdefault.jpg',
    languages: ['Jaunsari', 'Garhwali'],
    originDistrict: 'Jaunsar-Bawar, Dehradun, Uttarakhand',
    awards: ['Jaunsar Ratna Honour', 'Uttarakhand Folk Heritage Award'],
    relatedArtistIds: ['pritam-bhartwan', 'narendra-singh-negi', 'priyanka-meher'],
  },
  'kuldeep-sharma': {
    artistId: 'kuldeep-sharma',
    verified: true,
    followersCount: 610000,
    monthlyListeners: '1.8M',
    coverImageUrl: 'https://i.ytimg.com/vi/Q2qgdDjxCcA/hqdefault.jpg',
    languages: ['Himachali', 'Mandeali', 'Kangri'],
    originDistrict: 'Shimla & Mandi, Himachal Pradesh',
    awards: ['Nati King of Himachal', 'Himachal Folk Excellence Award'],
    relatedArtistIds: ['priyanka-meher', 'nandlal-bharti', 'narendra-singh-negi'],
  },
  'bipul-chettri': {
    artistId: 'bipul-chettri',
    verified: true,
    followersCount: 920000,
    monthlyListeners: '1.5M',
    coverImageUrl: 'https://i.ytimg.com/vi/Q2qgdDjxCcA/hqdefault.jpg',
    languages: ['Nepali', 'Hindi'],
    originDistrict: 'Kalimpong & Darjeeling, India',
    awards: ['Hits FM Best Album', 'Himalayan Indie Acoustic Icon'],
    relatedArtistIds: ['anuv-jain', 'priyanka-meher', 'papon'],
  },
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

// ============================================================================
// 7. STARTER TRACK FACTORY & MULTI-LANGUAGE STARTER CATALOG
// ============================================================================

function makeMultiLanguageTrack(input: {
  id: string;
  title: string;
  devanagariTitle?: string;
  artist: string;
  artistId: string;
  albumTitle: string;
  releaseYear: string;
  language: LanguageId;
  languageId?: LanguageId;
  languageGroup?: LanguageGroup;
  dialect?: string;
  genre: string;
  youtubeId: string;
  youtubeSearchQuery: string;
  durationSeconds: number;
  bpm: number;
  culturalNote: string;
  instruments?: string[];
  moods?: Track['moods'];
}): Track {
  const entry = getLanguageEntry(input.languageId || input.language);
  const resolvedId = entry?.id || normalizeLanguageId(input.languageId || input.language);
  const resolvedGroup: LanguageGroup =
    input.languageGroup || (CORE_PAHADI_IDS.has(resolvedId) ? 'pahadi' : 'other');
  const resolvedLabel =
    resolvedGroup === 'pahadi'
      ? input.dialect || entry?.shortLabel || 'Garhwali'
      : entry?.shortLabel || input.language;

  return {
    id: input.id,
    title: input.title,
    devanagariTitle: input.devanagariTitle || input.title,
    artist: input.artist,
    artistId: input.artistId,
    albumId: `ml-album-${resolvedId}`,
    albumTitle: input.albumTitle,
    releaseYear: input.releaseYear,
    isLatestRelease: Number(input.releaseYear) >= 2022,
    valley:
      resolvedGroup === 'pahadi'
        ? `${resolvedLabel}, Uttarakhand`
        : entry?.originRegion || `${resolvedLabel} Music`,
    era: Number(input.releaseYear) <= 2005 ? 'Golden Classics' : 'Modern Indie',
    region: resolvedLabel,
    language: resolvedGroup === 'pahadi' ? 'Uttarakhandi' : resolvedLabel,
    languageId: resolvedId,
    languageGroup: resolvedGroup,
    languageLabel: resolvedLabel,
    dialect: input.dialect,
    folkForm: input.genre,
    instruments:
      input.instruments ||
      (resolvedGroup === 'pahadi'
        ? ['Dhol-Damau', 'Bansuri', 'Ransingha']
        : ['Vocals', 'Acoustic Guitar', 'Percussion']),
    youtubeId: input.youtubeId,
    youtubeSearchQuery: input.youtubeSearchQuery,
    thumbnailUrl: `https://i.ytimg.com/vi/${input.youtubeId}/hqdefault.jpg`,
    durationSeconds: input.durationSeconds,
    moods: input.moods || ['roadtrip'],
    culturalNote: input.culturalNote,
    lyrics: {
      devanagari: [
        input.devanagariTitle || input.title,
        `${input.artist} — ${input.albumTitle}`,
        input.culturalNote,
      ],
      romanized: [
        input.title,
        `${input.artist} · ${resolvedLabel} (${input.releaseYear})`,
        `Streaming on Kafal FM in ${resolvedLabel}.`,
      ],
      meaning: [
        `${input.title} by ${input.artist}`,
        input.culturalNote,
        `Curated in Kafal FM’s ${resolvedLabel} catalog.`,
      ],
    },
    credits: {
      leadSingers: input.artist,
      coSingers: 'Featured Ensemble',
      lyricist: input.artist,
      composer: input.artist,
      arranger: 'Studio Production',
      studio: resolvedLabel,
      label: input.albumTitle,
      director: 'Official Release',
      cast: input.artist,
    },
    behindTheScenes: {
      originAndInspiration: input.culturalNote,
      makingAndAnecdotes: `Curated highlight in Kafal FM’s ${resolvedLabel} catalog.`,
    },
    glossary: [],
    musicology: {
      folkFormDescription: `${resolvedLabel} ${input.genre}`,
      bpm: input.bpm,
      taal: resolvedGroup === 'pahadi' ? 'Pahadi Dadra / Harul' : '4/4 Contemporary Groove',
      raagInfluence:
        resolvedId === 'english' ||
        resolvedId === 'spanish' ||
        resolvedId === 'french' ||
        resolvedId === 'korean' ||
        resolvedId === 'japanese'
          ? 'Modern Diatonic'
          : 'Regional Folk & Melodic',
      instrumentRoles: [],
    },
    mediaAppearances: [],
  };
}

export const MULTI_LANGUAGE_TRACKS: Track[] = [
  // Flagship Jaunsari / Pahadi Starter Highlight (Nandlal Bharti)
  makeMultiLanguageTrack({
    id: 'ml-jaunsari-nandlal-harul',
    title: 'Harul Jaunsar Bawar (Hanol Mahasu)',
    devanagariTitle: 'हारुल जौनसार बावर (हनोल महासू)',
    artist: 'Nandlal Bharti',
    artistId: 'nandlal-bharti',
    albumTitle: 'Jaunsar Bawar Heritage Sessions',
    releaseYear: '2024',
    language: 'Uttarakhandi',
    languageId: 'jaunsari',
    languageGroup: 'pahadi',
    dialect: 'Jaunsari',
    genre: 'Jaunsari Harul & Lok Geet',
    youtubeId: 'dTFiRCnj2Sc',
    youtubeSearchQuery: 'Nandlal Bharti Jaunsari Harul song official',
    durationSeconds: 268,
    bpm: 118,
    instruments: ['Dhol', 'Damau', 'Ransingha', 'Bansuri'],
    moods: ['wedding', 'jagar'],
    culturalNote:
      'Celebrated Jaunsari Harul led by Nandlal Bharti honoring the communal circle dances and Mahasu Devta heritage of Jaunsar-Bawar.',
  }),

  // Extended Himalayan Starters (Himachali, Dogri, Nepali, Ladakhi)
  makeMultiLanguageTrack({
    id: 'ml-himachali-rohru-jana',
    title: 'Rohru Jana Meri Ammiye (Nati)',
    devanagariTitle: 'रोहड़ू जाना मेरी अमिये',
    artist: 'Kuldeep Sharma (Nati King)',
    artistId: 'kuldeep-sharma',
    albumTitle: 'Himachali Nati Classics',
    releaseYear: '2023',
    language: 'Himachali',
    languageId: 'himachali',
    dialect: 'Mahasuvi / Mandeali',
    genre: 'Himachali Nati Folk',
    youtubeId: 'Q2qgdDjxCcA',
    youtubeSearchQuery: 'Kuldeep Sharma Rohru Jana Meri Ammiye Himachali Nati official',
    durationSeconds: 254,
    bpm: 120,
    instruments: ['Dhol', 'Shehnai', 'Karnal', 'Bansuri'],
    moods: ['wedding', 'roadtrip'],
    culturalNote:
      'Iconic Himachali Nati dance anthem echoing through apple orchards and village fairs from Shimla to Mandi and Kullu.',
  }),
  makeMultiLanguageTrack({
    id: 'ml-dogri-channa-ve',
    title: 'Bhaakh & Duggar Folk Medley',
    devanagariTitle: 'भाख ते डुग्गर लोक गीत',
    artist: 'Sonali Dogra',
    artistId: 'sonali-dogra',
    albumTitle: 'Sounds of Shivalik',
    releaseYear: '2024',
    language: 'Dogri',
    languageId: 'dogri',
    dialect: 'Jammu Dogri',
    genre: 'Dogri Folk Ballad',
    youtubeId: 'JnLqkI-88Qo',
    youtubeSearchQuery: 'Sonali Dogra Dogri folk song official audio',
    durationSeconds: 236,
    bpm: 102,
    instruments: ['Dholki', 'Bansuri', 'Sarangi'],
    culturalNote:
      'Resonant Dogri folk vocal tradition from the Shivalik foothills celebrating Jammu’s harmonic Bhaakh choral melodies.',
  }),
  makeMultiLanguageTrack({
    id: 'ml-nepali-wildfire-dadheli',
    title: 'Wildfire (Dadhelo)',
    devanagariTitle: 'डढेलो (Wildfire)',
    artist: 'Bipul Chettri',
    artistId: 'bipul-chettri',
    albumTitle: 'Sketches of Darjeeling',
    releaseYear: '2014',
    language: 'Nepali',
    languageId: 'nepali',
    dialect: 'Darjeeling Nepali',
    genre: 'Himalayan Folk Acoustic',
    youtubeId: 'Q2qgdDjxCcA',
    youtubeSearchQuery: 'Bipul Chettri Wildfire Dadhelo official audio',
    durationSeconds: 245,
    bpm: 106,
    instruments: ['Acoustic Guitar', 'Sarangi', 'Madal', 'Bansuri'],
    culturalNote:
      'Beloved Nepali acoustic classic from Kalimpong evoking misty Darjeeling hills, pine breezes, and mountain longing.',
  }),
  makeMultiLanguageTrack({
    id: 'ml-ladakhi-julley-leh',
    title: 'Julley — Echoes of Indus Valley',
    devanagariTitle: 'Julley — Echoes of Indus Valley',
    artist: 'Faisal Ashoor',
    artistId: 'faisal-ashoor',
    albumTitle: 'High Pass Sessions (Ladakh)',
    releaseYear: '2024',
    language: 'Ladakhi',
    languageId: 'ladakhi',
    dialect: 'Leh Ladakhi',
    genre: 'Trans-Himalayan Folk Fusion',
    youtubeId: 'm2E_0XLNLLw',
    youtubeSearchQuery: 'Faisal Ashoor Ladakhi folk song Leh official',
    durationSeconds: 242,
    bpm: 98,
    instruments: ['Dramyin', 'Daman', 'Surna', 'Acoustic Guitar'],
    culturalNote:
      'Atmospheric Ladakhi melody intertwining high-altitude dramyin lute phrases with warm modern folk arrangements.',
  }),

  // Hindi Hits, Bollywood Essentials & Indie Singles (Clean Single Tracks Only)
  makeMultiLanguageTrack({
    id: 'ml-hindi-tu-mil-jaaye',
    title: 'Tu Mil Jaaye',
    artist: 'Arijit Singh',
    artistId: 'arijit-singh',
    albumTitle: 'Tu Mil Jaaye (Single)',
    releaseYear: '2025',
    language: 'Hindi',
    languageId: 'hindi',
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
    languageId: 'hindi',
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
    languageId: 'hindi',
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
    languageId: 'hindi',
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
    languageId: 'hindi',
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
    languageId: 'hindi',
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
    languageId: 'hindi',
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
    languageId: 'hindi',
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
    languageId: 'hindi',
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
    languageId: 'hindi',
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
    languageId: 'hindi',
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
    languageId: 'hindi',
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
    languageId: 'hindi',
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
    languageId: 'hindi',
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
    languageId: 'hindi',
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
    languageId: 'hindi',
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
    languageId: 'hindi',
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
    languageId: 'hindi',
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
    languageId: 'hindi',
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
    languageId: 'hindi',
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
    languageId: 'hindi',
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
    languageId: 'punjabi',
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
    languageId: 'punjabi',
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
    languageId: 'punjabi',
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
    languageId: 'punjabi',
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
    languageId: 'punjabi',
    genre: 'Punjabi Synth-Wave',
    youtubeId: 'vX2cDW8LUWk',
    youtubeSearchQuery: 'AP Dhillon Gurinder Gill Excuses official',
    durationSeconds: 176,
    bpm: 100,
    culturalNote:
      'Defining Punjabi-Canadian midnight drive anthem anchored by moody synth basslines.',
  }),

  // Major Indian Regional Starter Tracks
  makeMultiLanguageTrack({
    id: 'ml-rajasthani-chaudhary',
    title: 'Chaudhary (Manganiyar Folk)',
    devanagariTitle: 'चौधरी',
    artist: 'Mame Khan',
    artistId: 'mame-khan',
    albumTitle: 'Desert Folk Sessions',
    releaseYear: '2022',
    language: 'Rajasthani',
    languageId: 'rajasthani',
    dialect: 'Marwari',
    genre: 'Rajasthani Folk Fusion',
    youtubeId: 'h6lHUn20J5g',
    youtubeSearchQuery: 'Mame Khan Chaudhary Rajasthani folk Coke Studio official',
    durationSeconds: 285,
    bpm: 108,
    instruments: ['Khartal', 'Kamaicha', 'Dholak', 'Acoustic Guitar'],
    culturalNote:
      'Joyous Marwari desert folk classic brought to life by Mame Khan’s ringing Manganiyar vocals and khartal rhythms.',
  }),
  makeMultiLanguageTrack({
    id: 'ml-marathi-sairat-zaala-ji',
    title: 'Sairat Zaala Ji',
    devanagariTitle: 'सैराट झालं जी',
    artist: 'Ajay-Atul',
    artistId: 'ajay-atul',
    albumTitle: 'Sairat',
    releaseYear: '2016',
    language: 'Marathi',
    languageId: 'marathi',
    genre: 'Orchestral Marathi Romance',
    youtubeId: 'h6lHUn20J5g',
    youtubeSearchQuery: 'Ajay Atul Sairat Zaala Ji Marathi official audio',
    durationSeconds: 368,
    bpm: 104,
    culturalNote:
      'Sweeping Marathi orchestral romance recorded with the Hollywood Studio Symphony, hailed as a modern regional masterpiece.',
  }),
  makeMultiLanguageTrack({
    id: 'ml-gujarati-khalasi',
    title: 'Khalasi',
    devanagariTitle: 'ખલાસી',
    artist: 'Aditya Gadhvi',
    artistId: 'aditya-gadhvi',
    albumTitle: 'Coke Studio Bharat',
    releaseYear: '2023',
    language: 'Gujarati',
    languageId: 'gujarati',
    dialect: 'Coastal Gujarati',
    genre: 'Gujarati Coastal Folk-Pop',
    youtubeId: 'BddP6PYo2gs',
    youtubeSearchQuery: 'Aditya Gadhvi Khalasi Gujarati Coke Studio Bharat official',
    durationSeconds: 258,
    bpm: 112,
    culturalNote:
      'Infectious maritime Gujarati ballad celebrating the fearless sailor spirit of Gujarat’s historic ports.',
  }),
  makeMultiLanguageTrack({
    id: 'ml-bengali-amake-amar-moto',
    title: 'Amake Amar Moto Thakte Dao',
    devanagariTitle: 'আমাকে আমার মতো থাকতে দাও',
    artist: 'Anupam Roy',
    artistId: 'anupam-roy',
    albumTitle: 'Autograph',
    releaseYear: '2010',
    language: 'Bengali',
    languageId: 'bengali',
    genre: 'Bengali Indie Rock Ballad',
    youtubeId: 'Umqb9KENgmk',
    youtubeSearchQuery: 'Anupam Roy Amake Amar Moto Thakte Dao Bengali official',
    durationSeconds: 298,
    bpm: 94,
    culturalNote:
      'Modern Kolkata anthem whose introspective Bengali lyrics and soaring guitar refrain defined an era of Bangla music.',
  }),
  makeMultiLanguageTrack({
    id: 'ml-assamese-bihu-melody',
    title: 'Bihu & Brahmaputra Acoustic',
    devanagariTitle: 'বিহু সুৰ',
    artist: 'Papon',
    artistId: 'papon',
    albumTitle: 'Bihu & River Folk',
    releaseYear: '2023',
    language: 'Assamese',
    languageId: 'assamese',
    genre: 'Assamese Folk Fusion',
    youtubeId: 'cYOB941gyXI',
    youtubeSearchQuery: 'Papon Assamese Bihu folk song official audio',
    durationSeconds: 244,
    bpm: 110,
    instruments: ['Dhol', 'Pepa', 'Gogona', 'Acoustic Guitar'],
    culturalNote:
      'Vibrant Assamese melody weaving traditional pepa horn phrases with warm Brahmaputra river storytelling.',
  }),
  makeMultiLanguageTrack({
    id: 'ml-tamil-why-this-melody',
    title: 'Kanave Kanave (Tamil Melody)',
    devanagariTitle: 'கனவே கனவே',
    artist: 'Anirudh Ravichander',
    artistId: 'anirudh-ravichander',
    albumTitle: 'Tamil Modern Classics',
    releaseYear: '2023',
    language: 'Tamil',
    languageId: 'tamil',
    genre: 'Contemporary Tamil Soul',
    youtubeId: 'VAdGW7QDJiU',
    youtubeSearchQuery: 'Anirudh Ravichander Tamil melody official audio',
    durationSeconds: 246,
    bpm: 96,
    culturalNote:
      'Expressive contemporary Tamil ballad pairing atmospheric strings with Chennai’s signature melodic phrasing.',
  }),
  makeMultiLanguageTrack({
    id: 'ml-telugu-srivalli-soul',
    title: 'Inkem Inkem Inkem Kaavaale',
    devanagariTitle: 'ఇంకేం ఇంకేం ఇంకేం కావాలే',
    artist: 'Sid Sriram',
    artistId: 'sid-sriram',
    albumTitle: 'Geetha Govindam',
    releaseYear: '2018',
    language: 'Telugu',
    languageId: 'telugu',
    genre: 'Telugu Romantic Soul',
    youtubeId: 'gvyUuxdRdR4',
    youtubeSearchQuery: 'Sid Sriram Inkem Inkem Inkem Kaavaale Telugu official',
    durationSeconds: 267,
    bpm: 98,
    culturalNote:
      'Timeless Telugu romantic hit highlighting Sid Sriram’s Carnatic ornamentations over crisp acoustic guitars.',
  }),
  makeMultiLanguageTrack({
    id: 'ml-kannada-lokada-kalaji',
    title: 'Lokada Kalaji',
    devanagariTitle: 'ಲೋಕದ ಕಾಳಜಿ',
    artist: 'Raghu Dixit',
    artistId: 'raghu-dixit',
    albumTitle: 'Jag Changa',
    releaseYear: '2013',
    language: 'Kannada',
    languageId: 'kannada',
    genre: 'Kannada Folk Rock',
    youtubeId: 'Etkd-07gnxM',
    youtubeSearchQuery: 'Raghu Dixit Lokada Kalaji Kannada folk rock official',
    durationSeconds: 256,
    bpm: 114,
    culturalNote:
      'Uplifting Kannada folk-rock anthem setting mystic poet Shishunala Sharif’s verses to exuberant acoustic rhythms.',
  }),
  makeMultiLanguageTrack({
    id: 'ml-malayalam-darshana',
    title: 'Darshana',
    devanagariTitle: 'ദർശന',
    artist: 'Hesham Abdul Wahab',
    artistId: 'hesham-abdul-wahab',
    albumTitle: 'Hridayam',
    releaseYear: '2021',
    language: 'Malayalam',
    languageId: 'malayalam',
    genre: 'Malayalam Acoustic Melody',
    youtubeId: 'gJLVT_TfvDM',
    youtubeSearchQuery: 'Hesham Abdul Wahab Darshana Hridayam Malayalam official',
    durationSeconds: 233,
    bpm: 95,
    culturalNote:
      'Beloved Kerala anthem fusing nostalgic campus warmth with soaring Malayalam chorus harmonies.',
  }),
  makeMultiLanguageTrack({
    id: 'ml-maithili-vidyapati-geet',
    title: 'Aaj Mithila Nagariya Nihal Sakhiya',
    devanagariTitle: 'आज मिथिला नगरिया निहाल सखिया',
    artist: 'Maithili Thakur',
    artistId: 'maithili-thakur',
    albumTitle: 'Mithila Folk Treasures',
    releaseYear: '2022',
    language: 'Maithili',
    languageId: 'maithili',
    dialect: 'Madhubani Maithili',
    genre: 'Maithili Traditional Folk',
    youtubeId: 'h6lHUn20J5g',
    youtubeSearchQuery: 'Maithili Thakur Aaj Mithila Nagariya Nihal Sakhiya official',
    durationSeconds: 272,
    bpm: 102,
    instruments: ['Harmonium', 'Tabla', 'Dholak'],
    culturalNote:
      'Celebratory Maithili traditional wedding folk song from Mithila cherished for its classical cadence and devotion.',
  }),
  makeMultiLanguageTrack({
    id: 'ml-urdu-pasoori',
    title: 'Chandni Raat (Urdu Ghazal Session)',
    devanagariTitle: 'چاندنی رات',
    artist: 'Ali Sethi',
    artistId: 'ali-sethi',
    albumTitle: 'Modern Ghazal Sessions',
    releaseYear: '2022',
    language: 'Urdu',
    languageId: 'urdu',
    genre: 'Contemporary Urdu Ghazal',
    youtubeId: 'hHuG7FIKgtc',
    youtubeSearchQuery: 'Ali Sethi Chandni Raat Urdu ghazal official audio',
    durationSeconds: 264,
    bpm: 88,
    culturalNote:
      'Luminous nocturnal Urdu ghazal pairing classical raga phrasing with minimalist ambient accompaniment.',
  }),

  // Global Starter Tracks (English, Spanish, Arabic, Korean, Japanese, French)
  makeMultiLanguageTrack({
    id: 'ml-english-blinding-lights',
    title: 'Blinding Lights',
    artist: 'The Weeknd',
    artistId: 'the-weeknd',
    albumTitle: 'After Hours',
    releaseYear: '2019',
    language: 'English',
    languageId: 'english',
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
    languageId: 'english',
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
    languageId: 'english',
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
    languageId: 'english',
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
    languageId: 'english',
    genre: 'Baroque Pop',
    youtubeId: 'dvgZkm1xWPE',
    youtubeSearchQuery: 'Coldplay Viva La Vida official video',
    durationSeconds: 242,
    bpm: 138,
    culturalNote:
      'Sweeping orchestral string anthem celebrating history, memory, and renewal.',
  }),
  makeMultiLanguageTrack({
    id: 'ml-spanish-malamente',
    title: 'Malamente',
    artist: 'Rosalía',
    artistId: 'rosalia',
    albumTitle: 'El Mal Querer',
    releaseYear: '2018',
    language: 'Spanish',
    languageId: 'spanish',
    genre: 'Nuevo Flamenco Pop',
    youtubeId: '2Vv-BfVoq4g',
    youtubeSearchQuery: 'Rosalia Malamente Spanish flamenco pop official',
    durationSeconds: 150,
    bpm: 102,
    culturalNote:
      'Groundbreaking Spanish nuevo flamenco track blending palmas handclaps with hypnotic minimal bass.',
  }),
  makeMultiLanguageTrack({
    id: 'ml-arabic-tamally-maak',
    title: 'Tamally Maak',
    devanagariTitle: 'تملي معاك',
    artist: 'Amr Diab',
    artistId: 'amr-diab',
    albumTitle: 'Tamally Maak',
    releaseYear: '2000',
    language: 'Arabic',
    languageId: 'arabic',
    genre: 'Mediterranean Arabic Pop',
    youtubeId: 'sElE_BfQ67s',
    youtubeSearchQuery: 'Amr Diab Tamally Maak Arabic official audio',
    durationSeconds: 269,
    bpm: 104,
    culturalNote:
      'Iconic Cairo pop-guitar ballad adored across the Arab world for its soaring romantic chorus.',
  }),
  makeMultiLanguageTrack({
    id: 'ml-korean-through-the-night',
    title: 'Through the Night (Bampyeonji)',
    devanagariTitle: '밤편지',
    artist: 'IU (Lee Ji-eun)',
    artistId: 'iu-korea',
    albumTitle: 'Palette',
    releaseYear: '2017',
    language: 'Korean',
    languageId: 'korean',
    genre: 'Korean Acoustic Ballad',
    youtubeId: '4NRXx6U8ABQ',
    youtubeSearchQuery: 'IU Through the Night Bampyeonji Korean official',
    durationSeconds: 253,
    bpm: 84,
    culturalNote:
      'Beloved Seoul folk-acoustic lullaby celebrated for its delicate fingerpicked guitar and poetic lyrics.',
  }),
  makeMultiLanguageTrack({
    id: 'ml-japanese-yoru-ni-kakeru',
    title: 'Into the Night (Yoru ni Kakeru)',
    devanagariTitle: '夜に駆ける',
    artist: 'YOASOBI',
    artistId: 'yoasobi',
    albumTitle: 'THE BOOK',
    releaseYear: '2020',
    language: 'Japanese',
    languageId: 'japanese',
    genre: 'Japanese Synth-Pop',
    youtubeId: 'yKNxeF4KMsY',
    youtubeSearchQuery: 'YOASOBI Yoru ni Kakeru Into the Night Japanese official',
    durationSeconds: 261,
    bpm: 130,
    culturalNote:
      'Kinetic Tokyo literary pop anthem propelled by sparkling piano riffs and driving synth grooves.',
  }),
  makeMultiLanguageTrack({
    id: 'ml-french-papaoutai',
    title: 'Formidable',
    artist: 'Stromae',
    artistId: 'stromae',
    albumTitle: 'Racine Carrée',
    releaseYear: '2013',
    language: 'French',
    languageId: 'french',
    genre: 'Modern French Chanson',
    youtubeId: 'dvgZkm1xWPE',
    youtubeSearchQuery: 'Stromae Formidable French chanson official',
    durationSeconds: 213,
    bpm: 118,
    culturalNote:
      'Theatrical modern French chanson uniting Jacques Brel-inspired vocal drama with crisp electronic minimalism.',
  }),
];

// ============================================================================
// 8. MULTI-LANGUAGE PLAYLISTS & PODCASTS
// ============================================================================

export interface MultiLanguagePlaylist extends CuratedPlaylist {
  languageLabel: string;
  languageId?: LanguageId;
  subtitle: string;
  isDynamicFallback?: boolean;
}

export interface MultiLanguagePodcastEpisode extends PodcastEpisode {
  language: LanguageType;
  languageId: LanguageId;
  languageGroup: LanguageGroup;
  languageLabel: string;
  isDynamicFallback?: boolean;
}

export const OTHER_LANGUAGE_PLAYLISTS: MultiLanguagePlaylist[] = [
  {
    id: 'pl-other-himalayan-crossroads',
    title: 'Himalayan Crossroads: Pahadi, Himachali & Nepali',
    devanagariTitle: 'हिमालयी लोक संगम',
    subtitle: 'Jaunsari Harul, Himachali Nati, Nepali acoustic & Ladakhi folk',
    description:
      'A pan-Himalayan journey uniting Uttarakhandi Jaunsari Harul, Himachali Nati, Dogri Bhaakh, Nepali acoustic, and Ladakhi melodies.',
    category: 'Regional',
    region: 'All',
    languageId: 'himachali',
    languageLabel: 'Himachali',
    coverVideoId: 'Q2qgdDjxCcA',
    accentColor: 'from-cyan-700 to-teal-600',
    trackIds: [
      'ml-jaunsari-nandlal-harul',
      'ml-himachali-rohru-jana',
      'ml-dogri-channa-ve',
      'ml-nepali-wildfire-dadheli',
      'ml-ladakhi-julley-leh',
    ],
  },
  {
    id: 'pl-other-hindi-arijit-essentials',
    title: 'Arijit Singh & Modern Hindi Essentials',
    devanagariTitle: '',
    subtitle: 'Sajni, O Maahi, Chaleya, Apna Bana Le, Gehra Hua & more',
    description:
      'Clean single tracks from Arijit Singh, Pritam, Shreya Ghoshal, Vishal Mishra, and Jubin Nautiyal.',
    category: 'Trending',
    region: 'All',
    languageId: 'hindi',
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
    subtitle: 'Hindi, Punjabi, Regional & Global favorites in one queue',
    description:
      'Hindi, Punjabi, Indian Regional, and Global favorites curated in one seamless listening queue.',
    category: 'Trending',
    region: 'All',
    languageId: 'all',
    languageLabel: 'Multi-Language',
    coverVideoId: 'Etkd-07gnxM',
    accentColor: 'from-cyan-700 to-sky-500',
    trackIds: [
      'ml-hindi-sajni',
      'ml-punjabi-softly',
      'ml-english-blinding-lights',
      'ml-gujarati-khalasi',
      'ml-malayalam-darshana',
      'ml-punjabi-wishes',
      'ml-english-yellow',
    ],
  },
  {
    id: 'pl-other-hindi-indie',
    title: 'Hindi Romance & Acoustic Indie',
    devanagariTitle: '',
    subtitle: 'Pritam, Atif Aslam, Vishal Mishra, Anuv Jain & Shreya Ghoshal',
    description:
      'Soulful Hindi playback ballads and intimate indie acoustic storytelling.',
    category: 'Romantic',
    region: 'All',
    languageId: 'hindi',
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
    description:
      'Velvety Punjabi synth grooves, alt-R&B, and modern bhangra pop for night drives.',
    category: 'Roadtrip',
    region: 'All',
    languageId: 'punjabi',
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
    id: 'pl-other-indian-regional-gems',
    title: 'Incredible India: Regional Soul & Folk',
    devanagariTitle: '',
    subtitle: 'Rajasthani, Marathi, Gujarati, Bengali, Tamil, Telugu & Malayalam',
    description:
      'A celebration of India’s regional musical heritage spanning Manganiyar desert ballads, Gujarati Khalasi, Kannada folk-rock, and South Indian melodies.',
    category: 'Regional',
    region: 'All',
    languageId: 'all',
    languageLabel: 'Multi-Language',
    coverVideoId: 'BddP6PYo2gs',
    accentColor: 'from-orange-700 to-amber-600',
    trackIds: [
      'ml-rajasthani-chaudhary',
      'ml-marathi-sairat-zaala-ji',
      'ml-gujarati-khalasi',
      'ml-bengali-amake-amar-moto',
      'ml-assamese-bihu-melody',
      'ml-tamil-why-this-melody',
      'ml-telugu-srivalli-soul',
      'ml-kannada-lokada-kalaji',
      'ml-malayalam-darshana',
      'ml-maithili-vidyapati-geet',
    ],
  },
  {
    id: 'pl-other-english-essentials',
    title: 'English Essentials & Dream-Pop',
    devanagariTitle: '',
    subtitle: 'Synthwave anthems, stadium rock & acoustic classics',
    description:
      'Global synthwave anthems, stadium rock, and late-night dream-pop essentials.',
    category: 'Trending',
    region: 'All',
    languageId: 'english',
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
    id: 'pl-other-global-horizons',
    title: 'Global Horizons: Spanish, Arabic, Korean, Japanese & French',
    devanagariTitle: '',
    subtitle: 'Nuevo flamenco, Cairo pop, Seoul acoustic, Tokyo J-pop & Paris chanson',
    description:
      'Borderless international highlights handpicked to pair with Kafal FM’s Himalayan and Indian regional collections.',
    category: 'Trending',
    region: 'All',
    languageId: 'all',
    languageLabel: 'Multi-Language',
    coverVideoId: 'yKNxeF4KMsY',
    accentColor: 'from-indigo-700 to-sky-600',
    trackIds: [
      'ml-spanish-malamente',
      'ml-arabic-tamally-maak',
      'ml-korean-through-the-night',
      'ml-japanese-yoru-ni-kakeru',
      'ml-french-papaoutai',
    ],
  },
  {
    id: 'pl-other-midnight-acoustic',
    title: 'Late-Night Acoustic & Slowcore',
    devanagariTitle: '',
    subtitle: 'Quiet guitar ballads and hazy midnight textures',
    description:
      'Quiet guitar ballads and hazy midnight textures across Hindi, Punjabi, Urdu, Korean, and English.',
    category: 'Romantic',
    region: 'All',
    languageId: 'all',
    languageLabel: 'Multi-Language',
    coverVideoId: 'sElE_BfQ67s',
    accentColor: 'from-slate-800 to-teal-700',
    trackIds: [
      'ml-hindi-jo-tum-mere-ho',
      'ml-english-apocalypse',
      'ml-punjabi-wishes',
      'ml-urdu-pasoori',
      'ml-korean-through-the-night',
      'ml-hindi-husn',
      'ml-english-perfect',
    ],
  },
];

export const MULTI_LANGUAGE_PODCASTS: MultiLanguagePodcastEpisode[] = [
  {
    id: 'pod-ml-jaunsari-nandlal-bharti',
    title: 'Jaunsar-Bawar Oral Epics & Harul Rhythms with Nandlal Bharti',
    devanagariTitle: 'नंदलाल भारती: जौनसारी हारुल और लोक परंपरा',
    host: 'Himalayan Sound Archive',
    channelName: 'Kafal FM Heritage',
    guest: 'Nandlal Bharti',
    artistId: 'nandlal-bharti',
    category: 'Folklore / Jagar',
    region: 'Jaunsari',
    language: 'Uttarakhandi',
    languageId: 'jaunsari',
    languageGroup: 'pahadi',
    languageLabel: 'Jaunsari',
    durationText: '31:15',
    durationSeconds: 1875,
    publishedDate: '2025',
    youtubeId: 'dTFiRCnj2Sc',
    searchQuery: 'Nandlal Bharti Jaunsari folk culture interview podcast',
    summary:
      'A rich cultural conversation exploring Jaunsari Harul, Taandi circle dances, and Mahasu Devta folklore across Jaunsar-Bawar.',
    fullDescription:
      'Celebrating the living heritage of Jaunsar-Bawar with Jaunsari folk custodian Nandlal Bharti.\n\nChapters:\n00:00 Roots of Jaunsar-Bawar Folk\n09:15 Anatomy of a Harul Rhythm\n19:40 Mahasu Devta Festival Songs\n26:30 Passing the Torch to Young Artists',
    chapters: [],
  },
  {
    id: 'pod-ml-himachali-nati-stories',
    title: 'Echoes of Himachal: Mandeali, Kangri & Kulluvi Nati Heritage',
    devanagariTitle: 'हिमाचल की लोक धुनें और नाटी परंपरा',
    host: 'Western Himalaya Radio',
    channelName: 'Pahadi Chronicles',
    guest: 'Himachali Folk Archivists',
    category: 'Cultural Storytelling',
    region: 'All',
    language: 'Himachali',
    languageId: 'himachali',
    languageGroup: 'other',
    languageLabel: 'Himachali',
    durationText: '34:50',
    durationSeconds: 2090,
    publishedDate: '2026',
    youtubeId: 'Q2qgdDjxCcA',
    searchQuery: 'Himachali folk music Nati Kangri Mandeali podcast',
    summary:
      'Journey through the valleys of Mandi, Kangra, Kullu, and Shimla to hear how Nati rhythms unite communities across Himachal Pradesh.',
    fullDescription:
      'An immersive audio documentary tracing Mandeali, Kangri, and Kulluvi folk instrumentation across Himachal Pradesh.',
    chapters: [],
  },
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
    languageId: 'hindi',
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
    languageId: 'hindi',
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
    id: 'pod-ml-punjabi-global-wave',
    title: 'From Punjab to Coachella: Inside the Global Punjabi Sound',
    devanagariTitle: 'From Punjab to Coachella: Inside the Global Punjabi Sound',
    host: 'Chandigarh Beat Lab',
    channelName: 'Punjabi Music Journal',
    guest: 'Producers & Lyricists',
    category: 'Podcast',
    region: 'All',
    language: 'Punjabi',
    languageId: 'punjabi',
    languageGroup: 'other',
    languageLabel: 'Punjabi',
    durationText: '39:10',
    durationSeconds: 2350,
    publishedDate: '2026',
    youtubeId: 'cWMxCE2HTag',
    searchQuery: 'Punjabi music podcast Diljit Dosanjh Karan Aujla interview',
    summary:
      'How Punjabi lyricists, folk tumbi motifs, and Toronto-Chandigarh synth producers built a worldwide cultural movement.',
    fullDescription:
      'Tracing the evolution of Punjabi pop, alt-R&B, and bhangra fusion across India, Canada, and the UK.',
    chapters: [],
  },
  {
    id: 'pod-ml-south-india-melody',
    title: 'Ragas & Cinema: The Craft of Tamil, Telugu & Malayalam Soundtracks',
    devanagariTitle: 'Ragas & Cinema: South Indian Musical Craft',
    host: 'Deccan Soundscapes',
    channelName: 'Southern Melody Sessions',
    guest: 'Film Composers & Vocalists',
    category: 'Artist Interview',
    region: 'All',
    language: 'Tamil',
    languageId: 'tamil',
    languageGroup: 'other',
    languageLabel: 'Tamil',
    durationText: '41:30',
    durationSeconds: 2490,
    publishedDate: '2026',
    youtubeId: 'VAdGW7QDJiU',
    searchQuery: 'South Indian music composers Tamil Telugu Malayalam podcast',
    summary:
      'Exploring how Carnatic ragas, orchestral arrangements, and independent vocalists power South India’s iconic cinema scores.',
    fullDescription:
      'A listener-friendly guide to orchestration, raga storytelling, and studio recording across Chennai, Hyderabad, and Kochi.',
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
    languageId: 'english',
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

// ============================================================================
// 9. DYNAMIC FALLBACK GENERATOR (ZERO EMPTY SCREENS FOR ANY LANGUAGE)
// ============================================================================

export interface DynamicLanguageContent {
  languageId: LanguageId;
  languageName: string;
  shortLabel: string;
  radioStations: RadioStation[];
  playlists: MultiLanguagePlaylist[];
  podcasts: MultiLanguagePodcastEpisode[];
  starterTracks: Track[];
  starterArtists: ArtistProfile[];
}

function stableHash(input: string): number {
  let hash = 0;
  for (let i = 0; i < input.length; i += 1) {
    hash = (hash * 31 + input.charCodeAt(i)) >>> 0;
  }
  return hash;
}

function computeRegionalFrequency(languageId: string): string {
  const h = stableHash(languageId);
  const whole = 88 + (h % 20); // 88 .. 107 MHz
  const decimal = (h % 9) + 1; // .1 .. .9
  return `${whole}.${decimal} FM`;
}

function formatFallbackTitleName(raw: string): string {
  return raw
    .trim()
    .split(/[\s_-]+/)
    .filter(Boolean)
    .map((w) => w.charAt(0).toUpperCase() + w.slice(1))
    .join(' ');
}

/**
 * Dynamically generates fallback regional radio streams, curated discovery playlists,
 * auto-synced podcast feeds, starter tracks, and a regional collective artist profile
 * for ANY built-in or user-added custom language so no selected language is ever empty.
 */
export function generateFallbackContentForLanguage(
  languageIdOrName: LanguageId,
  customLanguages: CustomLanguageEntry[] = []
): DynamicLanguageContent {
  const entry = getLanguageEntry(languageIdOrName, customLanguages);
  const id = entry?.id || normalizeLanguageId(languageIdOrName);
  const displayName = entry?.name || formatFallbackTitleName(languageIdOrName);
  const shortLabel = entry?.shortLabel || displayName;
  const nativeName = entry?.nativeName || displayName;
  const originRegion = entry?.originRegion || `${shortLabel} Cultural Region`;
  const languageGroup: LanguageGroup =
    entry?.languageGroup || (CORE_PAHADI_IDS.has(id) ? 'pahadi' : 'other');
  const coverVideoId = entry?.defaultCoverVideoId || 'JnLqkI-88Qo';
  const currentYear = String(new Date().getFullYear());
  const fmFrequency = computeRegionalFrequency(id);
  const monogram =
    shortLabel
      .split(/\s+/)
      .filter(Boolean)
      .map((w) => w[0])
      .join('')
      .slice(0, 2)
      .toUpperCase() || 'KF';

  const collectiveArtistId = `regional-collective-${id}`;
  const collectiveArtist: ArtistProfile = {
    id: collectiveArtistId,
    name: `${shortLabel} Music Collective`,
    devanagariName: nativeName,
    region: shortLabel,
    language: languageGroup === 'pahadi' ? 'Uttarakhandi' : shortLabel,
    languageId: id,
    languageGroup,
    languageLabel: shortLabel,
    dialect: entry?.dialects?.[0],
    origin: originRegion,
    roleTitle: `Curated ${shortLabel} Folk, Indie & Regional Radio Voices`,
    bio: `Dynamic Kafal FM discovery showcase celebrating traditional folk, contemporary indie, and regional storytelling from ${originRegion}.`,
    photoVideoId: coverVideoId,
    monogram,
    searchKeywords: [shortLabel, displayName, `${shortLabel} songs`, originRegion],
  };

  const track1 = makeMultiLanguageTrack({
    id: `dyn-${id}-essentials-1`,
    title: `${shortLabel} Golden Folk & Melody`,
    devanagariTitle: nativeName,
    artist: `${shortLabel} Music Collective`,
    artistId: collectiveArtistId,
    albumTitle: `${shortLabel} Discovery Sessions`,
    releaseYear: currentYear,
    language: languageGroup === 'pahadi' ? 'Uttarakhandi' : shortLabel,
    languageId: id,
    languageGroup,
    dialect: entry?.dialects?.[0],
    genre: `${shortLabel} Folk & Classics`,
    youtubeId: coverVideoId,
    youtubeSearchQuery: `best ${shortLabel} folk classic songs official audio`,
    durationSeconds: 245,
    bpm: 104,
    culturalNote: `Curated ${shortLabel} heritage highlight connecting listeners to the melodies and oral traditions of ${originRegion}.`,
  });

  const track2 = makeMultiLanguageTrack({
    id: `dyn-${id}-indie-2`,
    title: `${shortLabel} Modern Indie & Acoustic Wave`,
    devanagariTitle: `${shortLabel} Indie`,
    artist: `${shortLabel} Contemporary Voices`,
    artistId: collectiveArtistId,
    albumTitle: `Fresh ${shortLabel} ${currentYear}`,
    releaseYear: currentYear,
    language: languageGroup === 'pahadi' ? 'Uttarakhandi' : shortLabel,
    languageId: id,
    languageGroup,
    dialect: entry?.dialects?.[0],
    genre: `${shortLabel} Contemporary Indie`,
    youtubeId: coverVideoId,
    youtubeSearchQuery: `new ${shortLabel} indie acoustic songs ${currentYear} official`,
    durationSeconds: 228,
    bpm: 112,
    culturalNote: `Fresh contemporary ${shortLabel} acoustic and indie sounds from emerging regional artists.`,
  });

  const radioStation: RadioStation = {
    id: `radio-dyn-${id}`,
    name: `${shortLabel} Live ${fmFrequency}`,
    devanagariName: nativeName,
    subtitle: `Non-stop ${shortLabel} folk, indie & regional hits from ${originRegion}`,
    frequency: fmFrequency,
    regionTag: shortLabel,
    languageId: id,
    languageLabel: shortLabel,
    searchQuery: `${shortLabel} popular folk and modern songs audio`,
    coverVideoId,
    isDynamicFallback: true,
  };

  const discoveryPlaylist: MultiLanguagePlaylist = {
    id: `pl-dyn-${id}-discovery`,
    title: `${shortLabel} Discovery & Folk Mix`,
    devanagariTitle: nativeName !== displayName ? nativeName : '',
    subtitle: `Auto-curated ${shortLabel} folk, acoustic & regional essentials`,
    description: `Dynamically curated ${shortLabel} discovery playlist blending regional classics and fresh releases from ${originRegion}.`,
    category: 'Regional',
    region:
      shortLabel === 'Garhwali' ||
      shortLabel === 'Kumaoni' ||
      shortLabel === 'Jaunsari'
        ? shortLabel
        : 'All',
    languageId: id,
    languageLabel: shortLabel,
    coverVideoId,
    accentColor: 'from-sky-700 to-amber-600',
    trackIds: [track1.id, track2.id],
    isDynamicFallback: true,
  };

  const podcastEpisode: MultiLanguagePodcastEpisode = {
    id: `pod-dyn-${id}-stories`,
    title: `${shortLabel} Voices: Music, Stories & Cultural Heritage`,
    devanagariTitle: `${nativeName} · Stories & Folklore`,
    host: `Kafal FM ${shortLabel} Desk`,
    channelName: `${shortLabel} Audio Archive`,
    guest: `${shortLabel} Artists & Storytellers`,
    artistId: collectiveArtistId,
    category: 'Cultural Storytelling',
    region:
      shortLabel === 'Garhwali' ||
      shortLabel === 'Kumaoni' ||
      shortLabel === 'Jaunsari'
        ? shortLabel
        : 'All',
    language: languageGroup === 'pahadi' ? 'Uttarakhandi' : shortLabel,
    languageId: id,
    languageGroup,
    languageLabel: shortLabel,
    durationText: '32:00',
    durationSeconds: 1920,
    publishedDate: currentYear,
    youtubeId: coverVideoId,
    searchQuery: `${shortLabel} music culture storytelling podcast interview`,
    summary: `Auto-synced ${shortLabel} audio session exploring regional instruments, beloved melodies, and artist stories from ${originRegion}.`,
    fullDescription: `An automatically synced Kafal FM cultural podcast spotlighting ${shortLabel} music, folklore, and contemporary voices from ${originRegion}.\n\nChapters:\n00:00 Welcome to ${shortLabel} Soundscapes\n08:30 Traditional Instruments & Rhythms\n18:15 Conversations with Regional Creators\n26:40 Listener Highlights`,
    chapters: [],
    isDynamicFallback: true,
  };

  return {
    languageId: id,
    languageName: displayName,
    shortLabel,
    radioStations: [radioStation],
    playlists: [discoveryPlaylist],
    podcasts: [podcastEpisode],
    starterTracks: [track1, track2],
    starterArtists: [collectiveArtist],
  };
}

export interface ResolveSelectedLanguagesCatalogOptions {
  selectedLanguages: LanguageId[];
  customLanguages?: CustomLanguageEntry[];
  baseTracks?: Track[];
  baseArtists?: ArtistProfile[];
  basePlaylists?: CuratedPlaylist[];
  basePodcasts?: PodcastEpisode[];
  baseRadioStations?: RadioStation[];
  minTracksPerLanguage?: number;
}

export interface ResolvedSelectedLanguagesCatalog {
  tracks: Track[];
  artists: ArtistProfile[];
  playlists: CuratedPlaylist[];
  podcasts: PodcastEpisode[];
  radioStations: RadioStation[];
  byLanguage: Record<LanguageId, DynamicLanguageContent>;
}

/**
 * Resolves a complete, guaranteed non-empty catalog (tracks, artists, playlists,
 * podcasts, and live regional radio streams) scoped to the user's selected languages.
 * Any selected or custom language with sparse local starter data automatically receives
 * dynamically generated fallback radio streams, discovery playlists, tracks, and podcasts.
 */
export function resolveCatalogForSelectedLanguages(
  options: ResolveSelectedLanguagesCatalogOptions
): ResolvedSelectedLanguagesCatalog {
  const {
    selectedLanguages,
    customLanguages = [],
    baseTracks = MULTI_LANGUAGE_TRACKS,
    baseArtists = MULTI_LANGUAGE_ARTISTS,
    basePlaylists = OTHER_LANGUAGE_PLAYLISTS,
    basePodcasts = MULTI_LANGUAGE_PODCASTS,
    baseRadioStations = [],
    minTracksPerLanguage = 2,
  } = options;

  const activeIds = Array.from(
    new Set(
      (selectedLanguages || [])
        .filter((id): id is string => typeof id === 'string' && id.trim().length > 0)
        .map(normalizeLanguageId)
        .filter(Boolean)
    )
  );

  // Pre-onboarding / empty selection: return full universal catalog with zero Pahadi lock-in.
  if (activeIds.length === 0) {
    return {
      tracks: [...baseTracks],
      artists: [...baseArtists],
      playlists: [...basePlaylists],
      podcasts: [...basePodcasts],
      radioStations: [...baseRadioStations],
      byLanguage: {},
    };
  }

  const baseTrackLookup = new Map<string, Track>();
  for (const t of baseTracks) {
    baseTrackLookup.set(t.id, t);
  }

  const trackMap = new Map<string, Track>();
  const artistMap = new Map<string, ArtistProfile>();
  const playlistMap = new Map<string, CuratedPlaylist>();
  const podcastMap = new Map<string, PodcastEpisode>();
  const radioMap = new Map<string, RadioStation>();
  const byLanguage: Record<LanguageId, DynamicLanguageContent> = {};

  // 1. Seed strictly from existing catalog matching selected languages
  for (const t of baseTracks) {
    if (trackMatchesSelectedLanguages(t, activeIds)) {
      trackMap.set(t.id, t);
    }
  }
  for (const a of baseArtists) {
    if (artistMatchesSelectedLanguages(a, activeIds)) {
      artistMap.set(a.id, a);
    }
  }
  for (const pl of basePlaylists) {
    if (playlistMatchesSelectedLanguages(pl, activeIds, baseTrackLookup)) {
      // Scope playlist trackIds strictly to tracks matching the active languages
      const matchingTrackIds = pl.trackIds.filter((tid) => {
        const tr = baseTrackLookup.get(tid);
        return tr ? trackMatchesSelectedLanguages(tr, activeIds) : false;
      });
      if (matchingTrackIds.length > 0 || pl.trackIds.length === 0) {
        playlistMap.set(pl.id, {
          ...pl,
          trackIds: matchingTrackIds.length > 0 ? matchingTrackIds : pl.trackIds,
        });
      }
    }
  }
  for (const pod of basePodcasts) {
    if (podcastMatchesSelectedLanguages(pod, activeIds)) {
      podcastMap.set(pod.id, pod);
    }
  }
  for (const st of baseRadioStations) {
    const stLang = st.languageId
      ? normalizeLanguageId(st.languageId)
      : 'pahadi';
    if (
      activeIds.includes(stLang) ||
      (CORE_PAHADI_IDS.has(stLang) && hasPahadiLanguageSelected(activeIds))
    ) {
      radioMap.set(st.id, st);
    }
  }

  // 2. Ensure EVERY selected language has tracks, artists, playlists, podcasts & a radio stream
  for (const langId of activeIds) {
    const fallback = generateFallbackContentForLanguage(langId, customLanguages);

    const existingTracksForLang = Array.from(trackMap.values()).filter((t) =>
      trackMatchesLanguageId(t, langId)
    );
    const existingArtistsForLang = Array.from(artistMap.values()).filter((a) =>
      artistMatchesLanguageId(a, langId)
    );
    const existingPlaylistsForLang = Array.from(playlistMap.values()).filter((pl) =>
      playlistMatchesSelectedLanguages(pl, [langId], baseTrackLookup)
    );
    const existingPodcastsForLang = Array.from(podcastMap.values()).filter((pod) =>
      podcastMatchesSelectedLanguages(pod, [langId])
    );
    const existingRadiosForLang = Array.from(radioMap.values()).filter((st) => {
      const stId = st.languageId ? normalizeLanguageId(st.languageId) : 'pahadi';
      return (
        stId === langId ||
        (CORE_PAHADI_IDS.has(stId) && CORE_PAHADI_IDS.has(langId))
      );
    });

    const langTracks = [...existingTracksForLang];
    if (langTracks.length < minTracksPerLanguage) {
      for (const ft of fallback.starterTracks) {
        if (!trackMap.has(ft.id)) {
          trackMap.set(ft.id, ft);
          langTracks.push(ft);
        }
      }
    }

    const langArtists = [...existingArtistsForLang];
    if (langArtists.length === 0) {
      for (const fa of fallback.starterArtists) {
        if (!artistMap.has(fa.id)) {
          artistMap.set(fa.id, fa);
          langArtists.push(fa);
        }
      }
    }

    const langPlaylists = [...existingPlaylistsForLang];
    if (langPlaylists.length === 0) {
      for (const fpl of fallback.playlists) {
        const enrichedPlaylist: MultiLanguagePlaylist = {
          ...fpl,
          trackIds:
            langTracks.length > 0
              ? langTracks.slice(0, 12).map((t) => t.id)
              : fpl.trackIds,
        };
        playlistMap.set(enrichedPlaylist.id, enrichedPlaylist);
        langPlaylists.push(enrichedPlaylist);
      }
    }

    const langPodcasts = [...existingPodcastsForLang];
    if (langPodcasts.length === 0) {
      for (const fpod of fallback.podcasts) {
        podcastMap.set(fpod.id, fpod);
        langPodcasts.push(fpod);
      }
    }

    const langRadios = [...existingRadiosForLang];
    if (langRadios.length === 0) {
      for (const fr of fallback.radioStations) {
        radioMap.set(fr.id, fr);
        langRadios.push(fr);
      }
    }

    byLanguage[langId] = {
      languageId: fallback.languageId,
      languageName: fallback.languageName,
      shortLabel: fallback.shortLabel,
      radioStations: langRadios,
      playlists: langPlaylists as MultiLanguagePlaylist[],
      podcasts: langPodcasts as MultiLanguagePodcastEpisode[],
      starterTracks: langTracks,
      starterArtists: langArtists,
    };
  }

  return {
    tracks: Array.from(trackMap.values()),
    artists: Array.from(artistMap.values()),
    playlists: Array.from(playlistMap.values()),
    podcasts: Array.from(podcastMap.values()),
    radioStations: Array.from(radioMap.values()),
    byLanguage,
  };
}
