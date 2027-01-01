import { ArtistProfile, Track, TrackLicenseType } from '../data/tracks';

export interface TrackLicenseDisplay {
  license: TrackLicenseType;
  badgeText: string;
  detailText: string;
  isOpenOrIndie: boolean;
}

export interface ArtistChannelLink {
  url: string;
  label: string;
  platform: 'YouTube' | 'Instagram' | 'Official';
}

/**
 * Curated directory of official artist channels (YouTube handles / official profiles)
 * so listeners can directly support and subscribe to the original creators.
 */
export const ARTIST_OFFICIAL_CHANNELS: Record<string, ArtistChannelLink> = {
  // Uttarakhandi / Pahadi Artists
  'priyanka-meher': {
    url: 'https://www.youtube.com/@PriyankaMeherOfficial',
    label: 'YouTube Channel',
    platform: 'YouTube',
  },
  'narendra-singh-negi': {
    url: 'https://www.youtube.com/results?search_query=Narendra+Singh+Negi+official+channel',
    label: 'Official YouTube',
    platform: 'YouTube',
  },
  'pappu-karki': {
    url: 'https://www.youtube.com/results?search_query=Pappu+Karki+official+Kumaoni',
    label: 'Official Archive',
    platform: 'YouTube',
  },
  'inder-arya': {
    url: 'https://www.youtube.com/@InderAryaOfficial',
    label: 'YouTube Channel',
    platform: 'YouTube',
  },
  pandavaas: {
    url: 'https://www.youtube.com/@Pandavaas',
    label: 'YouTube Channel',
    platform: 'YouTube',
  },
  'pritam-bhartwan': {
    url: 'https://www.youtube.com/results?search_query=Pritam+Bhartwan+official+channel',
    label: 'Official YouTube',
    platform: 'YouTube',
  },
  'meena-rana': {
    url: 'https://www.youtube.com/results?search_query=Meena+Rana+Garhwali+official',
    label: 'Official YouTube',
    platform: 'YouTube',
  },
  'pawandeep-rajan': {
    url: 'https://www.youtube.com/@PawandeepRajan',
    label: 'YouTube Channel',
    platform: 'YouTube',
  },
  'bk-samant': {
    url: 'https://www.youtube.com/@BKSamant',
    label: 'YouTube Channel',
    platform: 'YouTube',
  },
  'amit-saagar': {
    url: 'https://www.youtube.com/results?search_query=Amit+Saagar+Uttarakhand+official',
    label: 'Official YouTube',
    platform: 'YouTube',
  },
  'mohan-upreti': {
    url: 'https://www.youtube.com/results?search_query=Mohan+Upreti+Kumaoni+folk+archive',
    label: 'Cultural Archive',
    platform: 'YouTube',
  },
  'gajendra-rana': {
    url: 'https://www.youtube.com/results?search_query=Gajendra+Rana+Garhwali+official',
    label: 'Official YouTube',
    platform: 'YouTube',
  },
  'mangalesh-dangwal': {
    url: 'https://www.youtube.com/results?search_query=Mangalesh+Dangwal+official',
    label: 'Official YouTube',
    platform: 'YouTube',
  },
  'rohit-chauhan': {
    url: 'https://www.youtube.com/results?search_query=Rohit+Chauhan+Garhwali+official',
    label: 'Official YouTube',
    platform: 'YouTube',
  },
  'karishma-shah': {
    url: 'https://www.youtube.com/results?search_query=Karishma+Shah+Uttarakhand+official',
    label: 'Official YouTube',
    platform: 'YouTube',
  },
  'ruhaan-bhardwaj': {
    url: 'https://www.youtube.com/@RuhaanBhardwaj',
    label: 'YouTube Channel',
    platform: 'YouTube',
  },
  'saurabh-maithani': {
    url: 'https://www.youtube.com/results?search_query=Saurabh+Maithani+Garhwali+official',
    label: 'Official YouTube',
    platform: 'YouTube',
  },
  // Hindi Artists
  'arijit-singh': {
    url: 'https://www.youtube.com/channel/UCtFOW7jQbcGuCM8OhfxCiHA',
    label: 'YouTube Channel',
    platform: 'YouTube',
  },
  pritam: {
    url: 'https://www.youtube.com/results?search_query=Pritam+Chakraborty+official+channel',
    label: 'Official YouTube',
    platform: 'YouTube',
  },
  'shreya-ghoshal': {
    url: 'https://www.youtube.com/@shreyaghoshal',
    label: 'YouTube Channel',
    platform: 'YouTube',
  },
  'jubin-nautiyal': {
    url: 'https://www.youtube.com/@JubinNautiyal',
    label: 'YouTube Channel',
    platform: 'YouTube',
  },
  'vishal-mishra': {
    url: 'https://www.youtube.com/@VishalMishraofficial',
    label: 'YouTube Channel',
    platform: 'YouTube',
  },
  'atif-aslam': {
    url: 'https://www.youtube.com/@AtifAslam',
    label: 'YouTube Channel',
    platform: 'YouTube',
  },
  'anuv-jain': {
    url: 'https://www.youtube.com/@AnuvJain',
    label: 'YouTube Channel',
    platform: 'YouTube',
  },
  'faheem-abdullah': {
    url: 'https://www.youtube.com/results?search_query=Faheem+Abdullah+official+channel',
    label: 'Official YouTube',
    platform: 'YouTube',
  },
  // Punjabi Artists
  'diljit-dosanjh': {
    url: 'https://www.youtube.com/@diljitdosanjh',
    label: 'YouTube Channel',
    platform: 'YouTube',
  },
  'karan-aujla': {
    url: 'https://www.youtube.com/@KaranAujlaOfficial',
    label: 'YouTube Channel',
    platform: 'YouTube',
  },
  'ap-dhillon': {
    url: 'https://www.youtube.com/@APDhillon',
    label: 'YouTube Channel',
    platform: 'YouTube',
  },
  'sidhu-moose-wala': {
    url: 'https://www.youtube.com/@SidhuMooseWalaOfficial',
    label: 'YouTube Channel',
    platform: 'YouTube',
  },
  // English Artists
  'ed-sheeran': {
    url: 'https://www.youtube.com/@EdSheeran',
    label: 'YouTube Channel',
    platform: 'YouTube',
  },
  'the-weeknd': {
    url: 'https://www.youtube.com/@TheWeeknd',
    label: 'YouTube Channel',
    platform: 'YouTube',
  },
  coldplay: {
    url: 'https://www.youtube.com/@coldplay',
    label: 'YouTube Channel',
    platform: 'YouTube',
  },
  'billie-eilish': {
    url: 'https://www.youtube.com/@BillieEilish',
    label: 'YouTube Channel',
    platform: 'YouTube',
  },
};

/**
 * Strictly enforces YouTube ToS compliance:
 * Only tracks explicitly flagged with `allowOffline: true` (Creative Commons or
 * direct indie-licensed audio files) are eligible for Offline Vault saving.
 * YouTube-embedded streams NEVER expose download / offline save controls.
 */
export function canSaveTrackOffline(track?: Track | null): boolean {
  if (!track || track.allowOffline !== true) return false;
  const license = resolveTrackLicense(track);
  return license !== 'Unknown' && license !== 'YouTube-Stream' && Boolean(track.licenseUrl);
}

/**
 * Resolves a track's canonical license category.
 */
export function resolveTrackLicense(track: Track): TrackLicenseType {
  const raw = (track.license || '').trim();
  if (
    raw === 'CC0' ||
    raw === 'CC-BY' ||
    raw === 'CC-BY-NC' ||
    raw === 'Artist-Approved' ||
    raw === 'YouTube-Stream' ||
    raw === 'Unknown'
  ) {
    return raw;
  }

  const lower = raw.toLowerCase();
  if (lower.includes('cc0') || lower.includes('public domain')) return 'CC0';
  if (lower.includes('cc-by-nc') || lower.includes('by-nc')) return 'CC-BY-NC';
  if (lower.includes('cc-by') || lower.includes('creative commons')) return 'CC-BY';
  if (
    lower.includes('artist-approved') ||
    lower.includes('artist approved') ||
    lower.includes('indie') ||
    lower.includes('local file')
  ) {
    return 'Artist-Approved';
  }
  return 'Unknown';
}

/**
 * Returns clean, transparent display strings for the license/source pill and details panel.
 */
export function getTrackLicenseDisplay(track: Track): TrackLicenseDisplay {
  const license = resolveTrackLicense(track);
  switch (license) {
    case 'CC0':
      return {
        license,
        badgeText: 'CC0 • Public Domain',
        detailText: 'Creative Commons CC0 · Free & open cultural audio',
        isOpenOrIndie: true,
      };
    case 'CC-BY':
      return {
        license,
        badgeText: 'CC BY • Artist Approved',
        detailText: 'Creative Commons Attribution · Direct artist credit',
        isOpenOrIndie: true,
      };
    case 'CC-BY-NC':
      return {
        license,
        badgeText: 'CC BY-NC • Artist Approved',
        detailText: 'Creative Commons Non-Commercial · Artist credited',
        isOpenOrIndie: true,
      };
    case 'Artist-Approved':
      return {
        license,
        badgeText: 'Artist Approved',
        detailText: 'Shared directly with artist permission · 100% non-commercial',
        isOpenOrIndie: true,
      };
    case 'YouTube-Stream':
      return {
        license,
        badgeText: 'Platform Stream',
        detailText: 'Playback is provided by the linked platform; this label does not grant reuse or download rights.',
        isOpenOrIndie: false,
      };
    case 'Unknown':
    default:
      return {
        license: 'Unknown',
        badgeText: 'Licence not verified',
        detailText: 'The source is identified, but the rights for this track have not been verified. Offline saving and redistribution are disabled.',
        isOpenOrIndie: false,
      };
  }
}

function detectPlatformFromUrl(url: string): 'YouTube' | 'Instagram' | 'Official' {
  const lower = url.toLowerCase();
  if (lower.includes('instagram.com')) return 'Instagram';
  if (lower.includes('youtube.com') || lower.includes('youtu.be')) return 'YouTube';
  return 'Official';
}

/**
 * Resolves the clickable official channel link for a track's artist.
 */
export function resolveArtistChannelUrl(track: Track): ArtistChannelLink {
  if (track.artistChannelUrl && /^https?:\/\//i.test(track.artistChannelUrl.trim())) {
    const url = track.artistChannelUrl.trim();
    const platform = detectPlatformFromUrl(url);
    return {
      url,
      label:
        platform === 'Instagram'
          ? 'Instagram'
          : platform === 'YouTube'
          ? 'YouTube Channel'
          : 'Official Artist Page',
      platform,
    };
  }

  if (track.artistId && ARTIST_OFFICIAL_CHANNELS[track.artistId]) {
    return ARTIST_OFFICIAL_CHANNELS[track.artistId];
  }

  const normalizedArtist = track.artist.toLowerCase();
  for (const [key, entry] of Object.entries(ARTIST_OFFICIAL_CHANNELS)) {
    const keyWords = key.replace(/-/g, ' ');
    if (normalizedArtist.includes(keyWords)) {
      return entry;
    }
  }

  return {
    url: `https://www.youtube.com/results?search_query=${encodeURIComponent(
      `${track.artist} official channel`
    )}`,
    label: 'Official YouTube',
    platform: 'YouTube',
  };
}

/**
 * Resolves the clickable official channel link for an ArtistProfile.
 */
export function resolveArtistProfileChannelUrl(
  artist: ArtistProfile
): ArtistChannelLink {
  if (artist.channelUrl && /^https?:\/\//i.test(artist.channelUrl.trim())) {
    const url = artist.channelUrl.trim();
    const platform = detectPlatformFromUrl(url);
    return {
      url,
      label:
        platform === 'Instagram'
          ? 'Official Instagram'
          : platform === 'YouTube'
          ? 'Official YouTube'
          : 'Official Page',
      platform,
    };
  }

  if (ARTIST_OFFICIAL_CHANNELS[artist.id]) {
    return ARTIST_OFFICIAL_CHANNELS[artist.id];
  }

  return {
    url: `https://www.youtube.com/results?search_query=${encodeURIComponent(
      `${artist.name} official channel`
    )}`,
    label: 'Official YouTube',
    platform: 'YouTube',
  };
}
