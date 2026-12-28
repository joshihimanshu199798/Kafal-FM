import { DiscoveryMood, Track, TrackEnergy } from '../data/tracks';

export const ALL_DISCOVERY_MOODS: DiscoveryMood[] = [
  'Trending',
  'Night Drive',
  'Chill & Soul',
  'Workout & Hype',
  'Romantic',
  'Focus',
];

export const EXPLORE_MOOD_PILLS: Array<'All' | Exclude<DiscoveryMood, 'Focus'>> = [
  'All',
  'Trending',
  'Night Drive',
  'Chill & Soul',
  'Workout & Hype',
  'Romantic',
];

/**
 * Curated same-language peer artist clusters (3–5 peers strictly within the same language)
 * so every artist has rich Spotify/Pandora-style similarity vectors without cross-language bleed.
 */
const LANGUAGE_ARTIST_PEERS: Record<string, Record<string, string[]>> = {
  punjabi: {
    'karan aujla': ['Diljit Dosanjh', 'Shubh', 'Arjan Dhillon', 'Talwiinder', 'Prem Dhillon'],
    'diljit dosanjh': ['Karan Aujla', 'Shubh', 'Nimrat Khaira', 'Arjan Dhillon', 'Talwiinder'],
    'shubh': ['Karan Aujla', 'Gurinder Gill', 'Arjan Dhillon', 'Prem Dhillon', 'Diljit Dosanjh'],
    'arjan dhillon': ['Karan Aujla', 'Prem Dhillon', 'Shubh', 'Diljit Dosanjh', 'Nimrat Khaira'],
    'talwiinder': ['Karan Aujla', 'Gurinder Gill', 'Shubh', 'Diljit Dosanjh'],
    'gurinder gill': ['Shubh', 'Talwiinder', 'Karan Aujla', 'Prem Dhillon'],
    'prem dhillon': ['Arjan Dhillon', 'Shubh', 'Karan Aujla', 'Gurinder Gill'],
    'nimrat khaira': ['Diljit Dosanjh', 'Arjan Dhillon', 'Karan Aujla', 'Talwiinder'],
    'sidhu moose wala': ['Arjan Dhillon', 'Karan Aujla', 'Prem Dhillon', 'Shubh'],
    'ap dhillon': ['Gurinder Gill', 'Shubh', 'Talwiinder', 'Karan Aujla'],
    'harnoor': ['Talwiinder', 'Diljit Dosanjh', 'Nimrat Khaira', 'Arjan Dhillon'],
    'satinder sartaaj': ['Nimrat Khaira', 'Diljit Dosanjh', 'Arjan Dhillon', 'Karan Aujla'],
  },
  hindi: {
    'arijit singh': ['Darshan Raval', 'Pritam', 'Vishal-Shekhar', 'Anuv Jain', 'Aditya Rikhari'],
    'anuv jain': ['Aditya Rikhari', 'Mitraz', 'Arijit Singh', 'Darshan Raval'],
    'aditya rikhari': ['Anuv Jain', 'Mitraz', 'King', 'Arijit Singh'],
    'mitraz': ['Anuv Jain', 'Aditya Rikhari', 'King', 'Darshan Raval'],
    'king': ['Mitraz', 'Darshan Raval', 'Aditya Rikhari', 'Vishal-Shekhar'],
    'darshan raval': ['Arijit Singh', 'King', 'Mitraz', 'Pritam', 'Anuv Jain'],
    'pritam': ['Arijit Singh', 'Vishal-Shekhar', 'Darshan Raval', 'Mitraz'],
    'vishal-shekhar': ['Pritam', 'Arijit Singh', 'King', 'Darshan Raval'],
    'shreya ghoshal': ['Arijit Singh', 'Pritam', 'Vishal-Shekhar', 'Darshan Raval'],
    'jubin nautiyal': ['Arijit Singh', 'Darshan Raval', 'Pritam', 'Aditya Rikhari'],
    'armaan malik': ['Darshan Raval', 'Arijit Singh', 'King', 'Anuv Jain'],
    'prateek kuhad': ['Anuv Jain', 'Aditya Rikhari', 'Mitraz', 'Arijit Singh'],
  },
  uttarakhandi: {
    'inder arya': ['Pawandeep Rajan', 'Priyanka Meher', 'Kishan Mahipal', 'Gajendra Rana', 'B.K. Samant'],
    'pawandeep rajan': ['Priyanka Meher', 'Inder Arya', 'B.K. Samant', 'Kishan Mahipal', 'Meena Rana'],
    'priyanka meher': ['Pawandeep Rajan', 'Inder Arya', 'B.K. Samant', 'Meena Rana', 'Kishan Mahipal'],
    'kishan mahipal': ['Inder Arya', 'Gajendra Rana', 'Narendra Singh Negi', 'B.K. Samant', 'Meena Rana'],
    'gajendra rana': ['Kishan Mahipal', 'Inder Arya', 'Narendra Singh Negi', 'Meena Rana', 'B.K. Samant'],
    'narendra singh negi': ['Meena Rana', 'Gajendra Rana', 'Kishan Mahipal', 'Pritam Bhartwan', 'B.K. Samant'],
    'b.k. samant': ['Priyanka Meher', 'Pawandeep Rajan', 'Inder Arya', 'Kishan Mahipal', 'Narendra Singh Negi'],
    'meena rana': ['Narendra Singh Negi', 'Gajendra Rana', 'Priyanka Meher', 'Pawandeep Rajan', 'Kishan Mahipal'],
    'pandavaas': ['Priyanka Meher', 'Pawandeep Rajan', 'Narendra Singh Negi', 'B.K. Samant'],
    'pritam bhartwan': ['Narendra Singh Negi', 'Meena Rana', 'Gajendra Rana', 'Kishan Mahipal'],
    'late pappu karki': ['Inder Arya', 'B.K. Samant', 'Kishan Mahipal', 'Pawandeep Rajan'],
    'pappu karki': ['Inder Arya', 'B.K. Samant', 'Kishan Mahipal', 'Pawandeep Rajan'],
    'amit saagar': ['Priyanka Meher', 'Pawandeep Rajan', 'Inder Arya', 'B.K. Samant'],
  },
  haryanvi: {
    'dhanda nyoliwala': ['Masoom Sharma', 'Khasa Aala Chahar', 'Gulzaar Chhaniwala', 'KP Kundu'],
    'masoom sharma': ['Dhanda Nyoliwala', 'Khasa Aala Chahar', 'Gulzaar Chhaniwala', 'KP Kundu', 'Sapna Choudhary'],
    'khasa aala chahar': ['Dhanda Nyoliwala', 'Masoom Sharma', 'KP Kundu', 'Gulzaar Chhaniwala'],
    'gulzaar chhaniwala': ['Masoom Sharma', 'Dhanda Nyoliwala', 'Khasa Aala Chahar', 'KP Kundu'],
    'kp kundu': ['Khasa Aala Chahar', 'Dhanda Nyoliwala', 'Masoom Sharma', 'Gulzaar Chhaniwala'],
    'sapna choudhary': ['Masoom Sharma', 'Renuka Panwar', 'Gulzaar Chhaniwala', 'Khasa Aala Chahar'],
    'renuka panwar': ['Sapna Choudhary', 'Masoom Sharma', 'Gulzaar Chhaniwala', 'KP Kundu'],
    'kd desirock': ['Dhanda Nyoliwala', 'Khasa Aala Chahar', 'Masoom Sharma', 'Gulzaar Chhaniwala'],
    'sumit goswami': ['Khasa Aala Chahar', 'Dhanda Nyoliwala', 'Masoom Sharma', 'KP Kundu'],
  },
  english: {
    'the weeknd': ['Post Malone', 'Dua Lipa', 'Billie Eilish', 'Sabrina Carpenter', 'Coldplay'],
    'billie eilish': ['Sabrina Carpenter', 'The Weeknd', 'Coldplay', 'Post Malone'],
    'sabrina carpenter': ['Dua Lipa', 'Billie Eilish', 'The Weeknd', 'Post Malone'],
    'dua lipa': ['Sabrina Carpenter', 'The Weeknd', 'Post Malone', 'Coldplay'],
    'post malone': ['The Weeknd', 'Coldplay', 'Billie Eilish', 'Dua Lipa'],
    'coldplay': ['Post Malone', 'Billie Eilish', 'The Weeknd', 'Dua Lipa'],
    'bruno mars': ['The Weeknd', 'Dua Lipa', 'Sabrina Carpenter', 'Post Malone'],
    'kendrick lamar': ['Post Malone', 'The Weeknd', 'Billie Eilish', 'Dua Lipa'],
    'taylor swift': ['Sabrina Carpenter', 'Billie Eilish', 'Dua Lipa', 'Coldplay'],
    'ed sheeran': ['Coldplay', 'Post Malone', 'Billie Eilish', 'Sabrina Carpenter'],
  },
};

const DEFAULT_LANGUAGE_ROSTER: Record<string, string[]> = {
  punjabi: ['Karan Aujla', 'Diljit Dosanjh', 'Shubh', 'Arjan Dhillon', 'Talwiinder', 'Nimrat Khaira'],
  hindi: ['Arijit Singh', 'Anuv Jain', 'Aditya Rikhari', 'Mitraz', 'King', 'Darshan Raval'],
  uttarakhandi: ['Inder Arya', 'Pawandeep Rajan', 'Priyanka Meher', 'Kishan Mahipal', 'Gajendra Rana', 'Narendra Singh Negi'],
  haryanvi: ['Dhanda Nyoliwala', 'Masoom Sharma', 'Khasa Aala Chahar', 'Gulzaar Chhaniwala', 'KP Kundu', 'Sapna Choudhary'],
  english: ['The Weeknd', 'Billie Eilish', 'Sabrina Carpenter', 'Dua Lipa', 'Post Malone', 'Coldplay'],
};

function resolveCanonicalLangKey(track: Track): string {
  const raw = (
    track.languageId ||
    track.language ||
    track.languageLabel ||
    track.region ||
    ''
  )
    .toString()
    .trim()
    .toLowerCase();

  if (
    raw === 'uttarakhandi' ||
    raw === 'pahadi' ||
    raw === 'garhwali' ||
    raw === 'kumaoni' ||
    raw === 'jaunsari'
  ) {
    return 'uttarakhandi';
  }
  if (raw.includes('punjab')) return 'punjabi';
  if (raw.includes('haryan')) return 'haryanvi';
  if (raw.includes('hindi')) return 'hindi';
  if (raw.includes('english')) return 'english';
  return raw || 'uttarakhandi';
}

function getPrimaryArtistName(artistRaw: string): string {
  return (artistRaw || '')
    .split(/[,&]|(?:\s+(?:ft\.?|feat\.?|featuring|x|with)\s+)/i)[0]
    .trim();
}

export function resolveSimilarArtistsForTrack(track: Track): string[] {
  if (Array.isArray(track.similarArtists) && track.similarArtists.length >= 3) {
    return track.similarArtists.slice(0, 5);
  }
  const langKey = resolveCanonicalLangKey(track);
  const primaryArtist = getPrimaryArtistName(track.artist);
  const primaryLower = primaryArtist.toLowerCase();

  const langPeerMap = LANGUAGE_ARTIST_PEERS[langKey];
  if (langPeerMap) {
    if (langPeerMap[primaryLower]) {
      return langPeerMap[primaryLower];
    }
    // Partial name match for collaborations or alternate spellings
    for (const [knownName, peers] of Object.entries(langPeerMap)) {
      if (primaryLower.includes(knownName) || knownName.includes(primaryLower)) {
        return peers.filter((p) => p.toLowerCase() !== primaryLower).slice(0, 5);
      }
    }
  }

  const roster = DEFAULT_LANGUAGE_ROSTER[langKey] || [];
  return roster
    .filter((name) => name.toLowerCase() !== primaryLower)
    .slice(0, 4);
}

export function deriveTrackEnergy(track: Track): TrackEnergy {
  if (track.energy === 'low' || track.energy === 'medium' || track.energy === 'high') {
    return track.energy;
  }
  const bpm = Number(track.musicology?.bpm) || 0;
  const hay = `${track.folkForm || ''} ${track.subgenre || ''} ${track.title || ''} ${track.culturalNote || ''}`.toLowerCase();

  if (
    bpm >= 122 ||
    /\b(trap|drill|hip-hop|rap|bhangra|dance|anthem|synthwave|club|hype|workout|dj|wedding|jhora|chanchari|powerhouse|high-energy|upbeat|bass)\b/i.test(
      hay
    )
  ) {
    return 'high';
  }
  if (
    (bpm > 0 && bpm <= 92) ||
    /\b(acoustic|ballad|lullaby|lo-fi|lofi|ambient|slow|soft|khuded|soul|sufi|unplugged|piano|melancholic|nocturnal|chill|devotional|jagar)\b/i.test(
      hay
    )
  ) {
    return 'low';
  }
  return 'medium';
}

export function deriveTrackSubgenre(track: Track): string {
  if (track.subgenre && track.subgenre.trim()) {
    return track.subgenre.trim();
  }
  const cleanFolkForm = (track.folkForm || '').trim();
  if (cleanFolkForm && !/^(unknown|other|general|stream)$/i.test(cleanFolkForm)) {
    return cleanFolkForm;
  }
  const langKey = resolveCanonicalLangKey(track);
  if (langKey === 'punjabi') return 'Punjabi Contemporary Pop';
  if (langKey === 'hindi') return 'Modern Hindi Indie & Pop';
  if (langKey === 'haryanvi') return 'Haryanvi Urban Bass & Folk';
  if (langKey === 'english') return 'Modern Alt-Pop';
  return 'Uttarakhandi Folk Fusion';
}

export function deriveTrackIsTrending(track: Track): boolean {
  if (typeof track.isTrending === 'boolean') return track.isTrending;
  const yr = Number(track.releaseYear) || 0;
  if (yr >= 2026) return true;
  if (yr === 2025 && (track.isLatestRelease || track.id.startsWith('cur26-'))) {
    return true;
  }
  return Boolean(track.isLatestRelease);
}

export function deriveDiscoveryMoods(
  track: Track,
  energy: TrackEnergy,
  isTrending: boolean
): DiscoveryMood[] {
  const moods = new Set<DiscoveryMood>();
  const existing = [...(track.discoveryMoods || []), ...(track.moods || [])];
  for (const m of existing) {
    if ((ALL_DISCOVERY_MOODS as string[]).includes(m)) {
      moods.add(m as DiscoveryMood);
    }
  }

  const hay = `${track.title || ''} ${track.folkForm || ''} ${track.subgenre || ''} ${track.culturalNote || ''}`.toLowerCase();
  const legacyMoods = new Set((track.moods || []).map((m) => String(m).toLowerCase()));
  const bpm = Number(track.musicology?.bpm) || 105;

  if (isTrending) {
    moods.add('Trending');
  }

  if (
    legacyMoods.has('roadtrip') ||
    /\b(drive|night|highway|neon|midnight|nocturnal|synth|cruise|city|trap|drill|dark|after hours|moody|groove)\b/i.test(
      hay
    ) ||
    (energy === 'medium' && bpm >= 94 && bpm <= 122)
  ) {
    moods.add('Night Drive');
  }

  if (
    energy === 'high' ||
    legacyMoods.has('wedding') ||
    /\b(hype|workout|bass|bhangra|anthem|rap|hip-hop|trap|drill|power|dance|party|rock|club|energy|floor|beat)\b/i.test(
      hay
    ) ||
    bpm >= 118
  ) {
    moods.add('Workout & Hype');
  }

  if (
    legacyMoods.has('khuded') ||
    /\b(love|romantic|ishq|pyaar|dil|husn|sajni|sahiba|naina|gulabi|heart|ballad|melod|softly|sweet|affection|duet)\b/i.test(
      hay
    )
  ) {
    moods.add('Romantic');
  }

  if (
    energy === 'low' ||
    legacyMoods.has('khuded') ||
    legacyMoods.has('cassette-90s') ||
    /\b(chill|soul|acoustic|indie|unplugged|folk|sufi|melodic|warm|lo-fi|lofi|sunset|mountain|valley|soft|calm)\b/i.test(
      hay
    )
  ) {
    moods.add('Chill & Soul');
  }

  if (
    energy === 'low' ||
    legacyMoods.has('jagar') ||
    /\b(acoustic|instrumental|ambient|lo-fi|lofi|piano|focus|study|classical|minimal|meditative|calm|guitar|flute)\b/i.test(
      hay
    )
  ) {
    moods.add('Focus');
  }

  // Ensure every track belongs to at least 2 discovery moods so mood filters feel rich
  if (moods.size === 0) {
    moods.add(energy === 'high' ? 'Workout & Hype' : 'Chill & Soul');
  }
  if (moods.size === 1) {
    if (energy === 'low') moods.add('Focus');
    else if (energy === 'high') moods.add('Night Drive');
    else moods.add('Chill & Soul');
  }

  return Array.from(moods);
}

const ARTIST_SIGNATURE_ALBUMS: Record<
  string,
  { album: string; albumType: 'Album' | 'EP'; releaseYear: number }
> = {
  'karan aujla': { album: 'Making Memories', albumType: 'Album', releaseYear: 2024 },
  'diljit dosanjh': { album: 'Ghost', albumType: 'Album', releaseYear: 2024 },
  'shubh': { album: 'Still Rollin', albumType: 'Album', releaseYear: 2024 },
  'arjan dhillon': { album: 'Patandar', albumType: 'Album', releaseYear: 2024 },
  'talwiinder': { album: 'Late Night Sessions (Essentials)', albumType: 'Album', releaseYear: 2025 },
  'gurinder gill': { album: 'Hard Choices', albumType: 'Album', releaseYear: 2025 },
  'prem dhillon': { album: 'Ambarsariya', albumType: 'Album', releaseYear: 2025 },
  'nimrat khaira': { album: 'Nimmo Essentials', albumType: 'Album', releaseYear: 2025 },
  'arijit singh': { album: 'Modern Classics Vol. 1', albumType: 'Album', releaseYear: 2025 },
  'anuv jain': { album: 'Guldasta (Complete Collection)', albumType: 'Album', releaseYear: 2025 },
  'aditya rikhari': { album: 'Sahiba & Unplugged Stories', albumType: 'Album', releaseYear: 2025 },
  'mitraz': { album: 'Gulaab Sessions', albumType: 'Album', releaseYear: 2025 },
  'king': { album: 'Champagne Talk', albumType: 'Album', releaseYear: 2024 },
  'darshan raval': { album: 'Dard & Melodies', albumType: 'Album', releaseYear: 2025 },
  'pritam': { album: 'Cinema Soundtracks', albumType: 'Album', releaseYear: 2025 },
  'vishal-shekhar': { album: 'Bollywood Anthems', albumType: 'Album', releaseYear: 2025 },
  'inder arya': { album: 'Kumaoni Beats', albumType: 'Album', releaseYear: 2025 },
  'pawandeep rajan': { album: 'Himalayan Unplugged', albumType: 'Album', releaseYear: 2025 },
  'priyanka meher': { album: 'Pahadi Indie Collective', albumType: 'Album', releaseYear: 2025 },
  'kishan mahipal': { album: 'Devbhoomi Lok Geet', albumType: 'Album', releaseYear: 2025 },
  'gajendra rana': { album: 'Garhwal Utsav', albumType: 'Album', releaseYear: 2025 },
  'narendra singh negi': { album: 'Garhwal Ratna Anthology', albumType: 'Album', releaseYear: 2024 },
  'pandavaas': { album: 'Himalayan Folk Sessions', albumType: 'Album', releaseYear: 2025 },
  'b.k. samant': { album: 'Pahadi Soul & Valleys', albumType: 'Album', releaseYear: 2025 },
  'meena rana': { album: 'Evergreen Pahadi Duets', albumType: 'Album', releaseYear: 2025 },
  'dhanda nyoliwala': { album: 'Russian Bandana', albumType: 'Album', releaseYear: 2025 },
  'masoom sharma': { album: 'Haryana Anthem Chronicles', albumType: 'Album', releaseYear: 2025 },
  'khasa aala chahar': { album: 'Choudhar Chronicles', albumType: 'Album', releaseYear: 2025 },
  'gulzaar chhaniwala': { album: 'Chhaniwala Chronicles', albumType: 'Album', releaseYear: 2025 },
  'kp kundu': { album: 'Haryana Midnight', albumType: 'Album', releaseYear: 2025 },
  'sapna choudhary': { album: 'Desi Beat Anthology', albumType: 'Album', releaseYear: 2025 },
  'the weeknd': { album: 'After Hours', albumType: 'Album', releaseYear: 2024 },
  'billie eilish': { album: 'HIT ME HARD AND SOFT', albumType: 'Album', releaseYear: 2024 },
  'sabrina carpenter': { album: "Short n' Sweet", albumType: 'Album', releaseYear: 2024 },
  'dua lipa': { album: 'Radical Optimism', albumType: 'Album', releaseYear: 2024 },
  'post malone': { album: "Hollywood's Bleeding", albumType: 'Album', releaseYear: 2024 },
  'coldplay': { album: 'Moon Music', albumType: 'Album', releaseYear: 2024 },
};

const TALWIINDER_MISFIT_TITLES = new Set([
  'dil wich',
  'tera chera',
  'mera',
  'say something',
  'dil di gall',
  'lukake',
  'kashni',
  'akhiyan',
  'sajjna',
  'tere bin',
  'need',
  'kehri duniya',
  'tunnel vision',
]);

function deriveCohesiveAlbumMetadata(track: Track): {
  album: string;
  albumType: 'Album' | 'EP' | 'Single';
  trackNumber: number;
  releaseYearNumber: number;
} {
  const parsedYear = Number(String(track.releaseYear || '').match(/\d{4}/)?.[0]) || 2025;
  const primaryLower = getPrimaryArtistName(track.artist).toLowerCase();
  const signature = ARTIST_SIGNATURE_ALBUMS[primaryLower];

  const rawAlbum = (track.album || track.albumTitle || '').trim();
  const rawAlbumLower = rawAlbum.toLowerCase();
  const cleanTitleLower = (track.title || '').trim().toLowerCase();
  const isExplicitNamedSingle =
    Boolean(rawAlbum) &&
    Boolean(cleanTitleLower) &&
    rawAlbumLower.includes(cleanTitleLower) &&
    /\bsingle\b/i.test(rawAlbum);
  const isGenericSingleTitle =
    !rawAlbum ||
    (!isExplicitNamedSingle &&
      (rawAlbumLower === cleanTitleLower ||
        /\b(official|audio|video|2025\s*single|2026\s*single|misfit\s*sessions)\b/i.test(rawAlbum) ||
        /^single$/i.test(rawAlbum)));

  let album = rawAlbum;
  let albumType: 'Album' | 'EP' | 'Single' = track.albumType || 'Single';

  if (primaryLower === 'talwiinder') {
    if (TALWIINDER_MISFIT_TITLES.has(cleanTitleLower)) {
      album = 'Misfit';
      albumType = 'Album';
    } else if (isGenericSingleTitle || rawAlbumLower === 'misfit') {
      album = 'Late Night Sessions (Essentials)';
      albumType = 'Album';
    }
  } else if (isExplicitNamedSingle) {
    album = rawAlbum;
    albumType = 'Single';
  } else if (signature && (isGenericSingleTitle || rawAlbum.length < 3)) {
    album = signature.album;
    albumType = signature.albumType;
  } else if (rawAlbum && !isGenericSingleTitle) {
    album = rawAlbum;
    albumType = track.albumType || (signature ? signature.albumType : 'Album');
  } else {
    album = rawAlbum || `${track.title} - Single`;
    albumType = track.albumType || 'Single';
  }

  // Deterministic trackNumber seed (re-indexed cleanly 1..N when grouped into CatalogAlbum)
  const existingNum =
    typeof track.trackNumber === 'number' && track.trackNumber > 0
      ? Math.floor(track.trackNumber)
      : 1;

  return {
    album,
    albumType,
    trackNumber: existingNum,
    releaseYearNumber: parsedYear,
  };
}

/**
 * Enriches any Track object with complete Kafal FM v8 Music DNA + Album metadata:
 * `album`, `albumType`, `trackNumber`, `releaseYearNumber`, `subgenre`,
 * `discoveryMoods`, `energy`, `isTrending`, and same-language `similarArtists` (3–5 peers).
 */
export function enrichTrackWithMusicDna(track: Track): Track {
  const energy = deriveTrackEnergy(track);
  const subgenre = deriveTrackSubgenre(track);
  const isTrending = deriveTrackIsTrending(track);
  const discoveryMoods = deriveDiscoveryMoods(track, energy, isTrending);
  const similarArtists = resolveSimilarArtistsForTrack(track);
  const albumMeta = deriveCohesiveAlbumMetadata(track);

  const combinedMoods = Array.from(
    new Set([...(track.moods || []), ...discoveryMoods])
  );

  return {
    ...track,
    album: albumMeta.album,
    albumTitle: albumMeta.album,
    albumType: albumMeta.albumType,
    trackNumber: albumMeta.trackNumber,
    releaseYearNumber: albumMeta.releaseYearNumber,
    subgenre,
    energy,
    isTrending,
    discoveryMoods,
    moods: combinedMoods,
    similarArtists,
  };
}

export function trackHasDiscoveryMood(
  track: Track,
  mood: 'All' | DiscoveryMood
): boolean {
  if (mood === 'All') return true;
  const enrichedMoods =
    track.discoveryMoods && track.discoveryMoods.length > 0
      ? track.discoveryMoods
      : deriveDiscoveryMoods(
          track,
          deriveTrackEnergy(track),
          deriveTrackIsTrending(track)
        );
  if (mood === 'Trending') {
    return Boolean(track.isTrending) || enrichedMoods.includes('Trending');
  }
  return enrichedMoods.includes(mood);
}
