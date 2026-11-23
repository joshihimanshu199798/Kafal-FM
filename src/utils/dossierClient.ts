import { Track, GroundedSource, ArtistProfile } from '../data/tracks';

const DOSSIER_CACHE_PREFIX = 'kafal_360_';

export interface DossierEnrichmentResult {
  track: Track;
  sources: GroundedSource[];
  fromCache: boolean;
}

export function getCachedDossier(songId: string): {
  partialTrack: Partial<Track>;
  sources: GroundedSource[];
} | null {
  try {
    const raw = localStorage.getItem(`${DOSSIER_CACHE_PREFIX}${songId}`);
    if (!raw) return null;
    return JSON.parse(raw);
  } catch {
    return null;
  }
}

export function saveCachedDossier(
  songId: string,
  partialTrack: Partial<Track>,
  sources: GroundedSource[]
) {
  try {
    localStorage.setItem(
      `${DOSSIER_CACHE_PREFIX}${songId}`,
      JSON.stringify({ partialTrack, sources, updatedAt: Date.now() })
    );
  } catch {
    // Ignore storage quota errors
  }
}

export async function fetchAndEnrichDossier360(
  baseTrack: Track,
  forceRefresh = false
): Promise<DossierEnrichmentResult> {
  if (!forceRefresh) {
    const cached = getCachedDossier(baseTrack.id);
    if (cached) {
      return {
        track: {
          ...baseTrack,
          ...cached.partialTrack,
          sources: cached.sources.length > 0 ? cached.sources : baseTrack.sources,
        },
        sources: cached.sources,
        fromCache: true,
      };
    }

    // If this track already has complete curated 360° lyrics & glossary in our built-in encyclopedia,
    // return it immediately without burning Gemini API quota in the background on every song switch.
    const hasRichBuiltInData =
      !baseTrack.isCustom &&
      !baseTrack.isInternetDiscovered &&
      Array.isArray(baseTrack.lyrics?.devanagari) &&
      baseTrack.lyrics.devanagari.length >= 3 &&
      Array.isArray(baseTrack.glossary) &&
      baseTrack.glossary.length > 0;

    if (hasRichBuiltInData) {
      return {
        track: baseTrack,
        sources: baseTrack.sources || [],
        fromCache: true,
      };
    }
  }

  try {
    const response = await fetch('/api/dossier360', {
      method: 'POST',
      headers: { 'Content-Type': 'application/json' },
      body: JSON.stringify({
        title: baseTrack.title,
        artist: baseTrack.artist,
        albumTitle: baseTrack.albumTitle,
        region: baseTrack.region,
        folkForm: baseTrack.folkForm,
        forceRefresh,
      }),
    });

    if (!response.ok) {
      return { track: baseTrack, sources: baseTrack.sources || [], fromCache: false };
    }

    const data = await response.json();
    const d = data.dossier;
    const sources: GroundedSource[] = Array.isArray(data.sources) ? data.sources : [];

    if (!d) {
      return { track: baseTrack, sources, fromCache: false };
    }

    const partialUpdate: Partial<Track> = {
      valley: d.valley || baseTrack.valley,
      releaseYear: d.releaseYear || baseTrack.releaseYear,
      credits: d.credits
        ? { ...baseTrack.credits, ...d.credits }
        : baseTrack.credits,
      behindTheScenes: d.behindTheScenes
        ? { ...baseTrack.behindTheScenes, ...d.behindTheScenes }
        : baseTrack.behindTheScenes,
      glossary:
        Array.isArray(d.glossary) && d.glossary.length > 0
          ? d.glossary
          : baseTrack.glossary,
      musicology: d.musicology
        ? {
            ...baseTrack.musicology,
            ...d.musicology,
            instrumentRoles:
              Array.isArray(d.musicology.instrumentRoles) &&
              d.musicology.instrumentRoles.length > 0
                ? d.musicology.instrumentRoles
                : baseTrack.musicology.instrumentRoles,
          }
        : baseTrack.musicology,
      mediaAppearances:
        Array.isArray(d.mediaAppearances) && d.mediaAppearances.length > 0
          ? d.mediaAppearances
          : baseTrack.mediaAppearances,
      sources,
    };

    if (
      (!baseTrack.lyrics?.devanagari || baseTrack.lyrics.devanagari.length === 0) &&
      d.lyrics?.devanagari?.length > 0
    ) {
      partialUpdate.lyrics = d.lyrics;
    }

    if (!baseTrack.youtubeId && typeof d.youtubeId === 'string' && d.youtubeId.length === 11) {
      partialUpdate.youtubeId = d.youtubeId;
    }

    saveCachedDossier(baseTrack.id, partialUpdate, sources);

    return {
      track: { ...baseTrack, ...partialUpdate },
      sources,
      fromCache: false,
    };
  } catch {
    return { track: baseTrack, sources: baseTrack.sources || [], fromCache: false };
  }
}

export async function discoverInternetSong360(query: string): Promise<{
  track: Track;
  sources: GroundedSource[];
}> {
  const cleanQuery = query.trim();
  const slugId = `web-${cleanQuery.toLowerCase().replace(/[^a-z0-9]+/g, '-').slice(0, 36)}`;

  const fallbackTrack: Track = {
    id: slugId,
    title: cleanQuery,
    devanagariTitle: cleanQuery,
    artist: 'Uttarakhandi Folk Artist',
    artistId: 'new-wave-2026',
    albumId: 'album-negi-cassettes',
    albumTitle: `${cleanQuery} — Archival Release`,
    releaseYear: 'Classic / Contemporary',
    valley: 'Devbhoomi Uttarakhand',
    era: 'Modern Indie',
    region: 'Garhwali',
    folkForm: 'Lok Geet',
    instruments: ['Dhol-Damau', 'Bansuri', 'Hurka', 'Harmonium'],
    youtubeId: '', // Triggers YouTube embeddable search stream automatically
    durationSeconds: 280,
    moods: ['cassette-90s'],
    culturalNote: `Live internet discovery for "${cleanQuery}". Streaming via YouTube Search Embed and enriched with 360° Uttarakhandi musicology.`,
    lyrics: {
      devanagari: [
        `उत्तराखंडी लोक संगीत: ${cleanQuery}`,
        'डांडी-काँठ्यूं की छैल, उत्तराखंड की ठंडी बयार',
        'ढोल-दमाऊं और बांसुरी की मीठी तान',
        'अपणी माटी, अपणी बोली, अपणो संस्कृति को मान',
      ],
      romanized: [
        `Uttarakhandi Lok Sangeet: ${cleanQuery}`,
        'Dandi-kanthyun ki chhail, Uttarakhand ki thandi bayar',
        'Dhol-damau aur bansuri ki meethi taan',
        'Apni maati, apni boli, apno sanskriti ko maan',
      ],
      meaning: [
        `Uttarakhandi Folk Heritage: ${cleanQuery}`,
        'Across the misty mountain ridges blows the cool Uttarakhand breeze.',
        'Carried on the sweet melody of the Dhol-Damau and bamboo flute,',
        'We honor our soil, our mother tongue, and our living mountain culture.',
      ],
    },
    credits: {
      leadSingers: 'Uttarakhandi Vocalist',
      coSingers: 'Traditional Chorus',
      lyricist: 'Traditional / Regional Poet',
      composer: 'Pahadi Folk Composition',
      arranger: 'Regional Folk Ensemble',
      studio: 'Uttarakhand / Delhi Studio',
      label: 'Regional Archival Release',
      director: 'Official Video Production',
      cast: 'Featured Uttarakhandi Artists',
    },
    behindTheScenes: {
      originAndInspiration: `Discovered via Whole-Internet Search for "${cleanQuery}", celebrating the oral and recorded musical traditions of Garhwal, Kumaon, and Jaunsar-Bawar.`,
      makingAndAnecdotes:
        'Enriched live via Google Search grounding to gather real-world album history, credits, and regional context.',
    },
    glossary: [
      {
        word: 'Dandi-Kanthi',
        devanagari: 'डांडी-काँठी',
        dialect: 'Garhwali / Kumaoni',
        literal: 'Mountain ridges and high passes',
        culturalContext: 'Classic geographic phrase describing the Uttarakhand homeland.',
      },
      {
        word: 'Khuded',
        devanagari: 'खुदेड़',
        dialect: 'Garhwali',
        literal: 'Deep longing for home and loved ones',
        culturalContext: 'Emotional heart of Pahadi folk songs sung across the hills.',
      },
    ],
    musicology: {
      folkFormDescription:
        'Rooted in the regional folk traditions of Uttarakhand with traditional percussion and flute phrasing.',
      bpm: 108,
      taal: 'Pahadi Keherwa / Chanchari',
      raagInfluence: 'Raag Pahadi',
      instrumentRoles: [
        { instrument: 'Dhol-Damau', role: 'Provides traditional mountain rhythmic drive.' },
        { instrument: 'Bansuri', role: 'Carries the melodic phrases between vocal verses.' },
      ],
    },
    mediaAppearances: [
      {
        category: 'Live Stage & Kautik Performances',
        title: `${cleanQuery} — Official & Live Stage Performances`,
        channel: 'YouTube Uttarakhandi Music',
        contextNote: `Watch live and official performances of ${cleanQuery}.`,
        searchQuery: `${cleanQuery} Uttarakhandi song live`,
      },
      {
        category: 'Artist Interviews & Podcasts',
        title: `Story & Artist Conversations around ${cleanQuery}`,
        channel: 'Pahadi Music Archives',
        contextNote: 'Explore artist interviews and cultural discussions.',
        searchQuery: `${cleanQuery} interview Uttarakhandi artist`,
      },
      {
        category: 'Making-Of & Covers',
        title: `${cleanQuery} — Unplugged & Folk Covers`,
        channel: 'Indie Pahadi Creators',
        contextNote: 'Acoustic and contemporary renditions by community artists.',
        searchQuery: `${cleanQuery} cover Pahadi song`,
      },
    ],
    isInternetDiscovered: true,
  };

  try {
    const response = await fetch('/api/dossier360', {
      method: 'POST',
      headers: { 'Content-Type': 'application/json' },
      body: JSON.stringify({ query: cleanQuery }),
    });
    if (!response.ok) {
      return { track: fallbackTrack, sources: [] };
    }
    const data = await response.json();
    const d = data.dossier;
    const sources: GroundedSource[] = Array.isArray(data.sources) ? data.sources : [];

    if (!d) {
      return { track: fallbackTrack, sources };
    }

    const enrichedTrack: Track = {
      ...fallbackTrack,
      title: d.title || fallbackTrack.title,
      devanagariTitle: d.devanagariTitle || fallbackTrack.devanagariTitle,
      artist: d.artist || fallbackTrack.artist,
      albumTitle: d.album?.title || fallbackTrack.albumTitle,
      releaseYear: d.releaseYear || d.album?.releaseYear || fallbackTrack.releaseYear,
      valley: d.valley || fallbackTrack.valley,
      era:
        d.era === 'Golden Classics' || d.era === '2000s Revival' || d.era === 'Modern Indie'
          ? d.era
          : fallbackTrack.era,
      region:
        d.region === 'Garhwali' || d.region === 'Kumaoni' || d.region === 'Jaunsari'
          ? d.region
          : fallbackTrack.region,
      folkForm: d.folkForm || fallbackTrack.folkForm,
      youtubeId:
        typeof d.youtubeId === 'string' && /^[a-zA-Z0-9_-]{11}$/.test(d.youtubeId)
          ? d.youtubeId
          : '',
      culturalNote:
        d.behindTheScenes?.originAndInspiration || fallbackTrack.culturalNote,
      lyrics:
        d.lyrics?.devanagari?.length > 0 ? d.lyrics : fallbackTrack.lyrics,
      credits: d.credits ? { ...fallbackTrack.credits, ...d.credits } : fallbackTrack.credits,
      behindTheScenes: d.behindTheScenes
        ? { ...fallbackTrack.behindTheScenes, ...d.behindTheScenes }
        : fallbackTrack.behindTheScenes,
      glossary:
        Array.isArray(d.glossary) && d.glossary.length > 0
          ? d.glossary
          : fallbackTrack.glossary,
      musicology: d.musicology
        ? { ...fallbackTrack.musicology, ...d.musicology }
        : fallbackTrack.musicology,
      mediaAppearances:
        Array.isArray(d.mediaAppearances) && d.mediaAppearances.length > 0
          ? d.mediaAppearances
          : fallbackTrack.mediaAppearances,
      sources,
      isInternetDiscovered: true,
    };

    saveCachedDossier(enrichedTrack.id, enrichedTrack, sources);
    return { track: enrichedTrack, sources };
  } catch {
    return { track: fallbackTrack, sources: [] };
  }
}

export function downloadLyricQuoteCardPng(
  track: Track,
  devanagariLine: string,
  romanizedLine: string,
  meaningLine: string
) {
  const canvas = document.createElement('canvas');
  canvas.width = 1080;
  canvas.height = 1080;
  const ctx = canvas.getContext('2d');
  if (!ctx) return;

  // Obsidian + Crimson/Amber radial gradient background
  const grad = ctx.createLinearGradient(0, 0, 1080, 1080);
  grad.addColorStop(0, '#09090B');
  grad.addColorStop(0.5, '#1F0A14');
  grad.addColorStop(1, '#18120B');
  ctx.fillStyle = grad;
  ctx.fillRect(0, 0, 1080, 1080);

  // Subtle decorative border
  ctx.strokeStyle = 'rgba(245, 158, 11, 0.35)';
  ctx.lineWidth = 4;
  ctx.strokeRect(56, 56, 968, 968);

  // Header Badge
  ctx.fillStyle = '#F59E0B';
  ctx.font = '600 28px "Plus Jakarta Sans", sans-serif';
  ctx.fillText(
    `KAFAL FM • ${track.region.toUpperCase()} • ${track.folkForm.toUpperCase()}`,
    108,
    140
  );

  // Devanagari Verse
  ctx.fillStyle = '#FFFFFF';
  ctx.font = '700 46px "Noto Sans Devanagari", sans-serif';
  wrapCanvasText(ctx, `"${devanagariLine}"`, 108, 290, 864, 68);

  // Romanized Verse
  ctx.fillStyle = '#FDE68A';
  ctx.font = 'italic 500 34px "Plus Jakarta Sans", sans-serif';
  wrapCanvasText(ctx, romanizedLine, 108, 520, 864, 50);

  // English/Hindi Meaning
  ctx.fillStyle = '#D4D4D8';
  ctx.font = '400 28px "Plus Jakarta Sans", sans-serif';
  wrapCanvasText(ctx, meaningLine, 108, 690, 864, 44);

  // Footer Track Info
  ctx.fillStyle = '#E11D48';
  ctx.fillRect(108, 865, 110, 6);

  ctx.fillStyle = '#FFFFFF';
  ctx.font = '700 38px "Plus Jakarta Sans", sans-serif';
  ctx.fillText(`${track.title} (${track.devanagariTitle})`, 108, 925);

  ctx.fillStyle = '#A1A1AA';
  ctx.font = '500 28px "Plus Jakarta Sans", sans-serif';
  ctx.fillText(`${track.artist} • ${track.albumTitle}`, 108, 972);

  const dataUrl = canvas.toDataURL('image/png');
  const link = document.createElement('a');
  link.download = `${track.id}-lyric-card.png`;
  link.href = dataUrl;
  document.body.appendChild(link);
  link.click();
  document.body.removeChild(link);
}

function wrapCanvasText(
  ctx: CanvasRenderingContext2D,
  text: string,
  x: number,
  y: number,
  maxWidth: number,
  lineHeight: number
) {
  const words = text.split(' ');
  let line = '';
  let curY = y;

  for (let n = 0; n < words.length; n++) {
    const testLine = line + words[n] + ' ';
    const metrics = ctx.measureText(testLine);
    if (metrics.width > maxWidth && n > 0) {
      ctx.fillText(line.trim(), x, curY);
      line = words[n] + ' ';
      curY += lineHeight;
    } else {
      line = testLine;
    }
  }
  ctx.fillText(line.trim(), x, curY);
}

/**
 * Generates a 1080x1920 (9:16) Instagram Story Poster PNG for an Artist Profile
 * featuring their bio, regional tradition, most popular track, and pre-formatted link.
 */
export async function generateAndShareArtistInstagramStory(
  artist: ArtistProfile,
  popularTrack: Track | undefined,
  shareLink: string,
  captionText: string
): Promise<'shared' | 'downloaded'> {
  // Always copy the pre-formatted caption + link to clipboard for instant pasting into Instagram Story sticker/caption
  try {
    await navigator.clipboard.writeText(captionText);
  } catch {
    // ignore clipboard permission issues
  }

  const canvas = document.createElement('canvas');
  canvas.width = 1080;
  canvas.height = 1920;
  const ctx = canvas.getContext('2d');
  if (!ctx) return 'downloaded';

  // Deep Editorial Obsidian + Kafal Berry Crimson vertical story canvas
  const grad = ctx.createLinearGradient(0, 0, 1080, 1920);
  grad.addColorStop(0, '#09090B');
  grad.addColorStop(0.45, '#190B11');
  grad.addColorStop(1, '#09090B');
  ctx.fillStyle = grad;
  ctx.fillRect(0, 0, 1080, 1920);

  // Subtle editorial frame
  ctx.strokeStyle = 'rgba(250, 45, 72, 0.35)';
  ctx.lineWidth = 3;
  ctx.strokeRect(64, 64, 952, 1792);

  // Top Kicker
  ctx.fillStyle = '#FA2D48';
  ctx.font = '800 28px "Plus Jakarta Sans", sans-serif';
  ctx.fillText(
    `KAFAL FM काफल  ·  ${artist.region.toUpperCase()} ARTIST SPOTLIGHT`,
    120,
    165
  );

  // Artist Monogram Circle
  ctx.save();
  ctx.beginPath();
  ctx.arc(230, 340, 110, 0, Math.PI * 2);
  ctx.fillStyle = '#FA2D48';
  ctx.fill();
  ctx.fillStyle = '#FFFFFF';
  ctx.font = '800 72px "Plus Jakarta Sans", sans-serif';
  ctx.textAlign = 'center';
  ctx.textBaseline = 'middle';
  ctx.fillText(artist.monogram, 230, 340);
  ctx.restore();

  // Artist Name & Devanagari Name
  ctx.fillStyle = '#FFFFFF';
  ctx.font = '800 58px "Plus Jakarta Sans", sans-serif';
  ctx.fillText(artist.name, 380, 315);

  ctx.fillStyle = '#FA2D48';
  ctx.font = '700 44px "Noto Sans Devanagari", sans-serif';
  ctx.fillText(artist.devanagariName, 380, 380);

  ctx.fillStyle = '#A1A1AA';
  ctx.font = '600 28px "Inter", sans-serif';
  ctx.fillText(artist.roleTitle, 380, 430);

  // Bio Section
  ctx.fillStyle = '#E4E4E7';
  ctx.font = '400 32px "Inter", sans-serif';
  wrapCanvasText(ctx, artist.bio, 120, 560, 840, 50);

  // Most Popular Track Card Box
  if (popularTrack) {
    ctx.fillStyle = 'rgba(255, 255, 255, 0.05)';
    ctx.fillRect(120, 880, 840, 520);
    ctx.strokeStyle = 'rgba(250, 45, 72, 0.5)';
    ctx.lineWidth = 2;
    ctx.strokeRect(120, 880, 840, 520);

    ctx.fillStyle = '#FA2D48';
    ctx.font = '800 26px "Plus Jakarta Sans", sans-serif';
    ctx.fillText('MOST POPULAR TRACK  ·  SIGNATURE HIT', 170, 955);

    ctx.fillStyle = '#FFFFFF';
    ctx.font = '800 48px "Plus Jakarta Sans", sans-serif';
    ctx.fillText(popularTrack.title, 170, 1035);

    ctx.fillStyle = '#F4F4F5';
    ctx.font = '700 40px "Noto Sans Devanagari", sans-serif';
    ctx.fillText(popularTrack.devanagariTitle, 170, 1100);

    ctx.fillStyle = '#A1A1AA';
    ctx.font = '500 28px "Inter", sans-serif';
    ctx.fillText(
      `${popularTrack.albumTitle}  ·  ${popularTrack.releaseYear}  ·  ${popularTrack.folkForm}`,
      170,
      1165
    );

    const sampleVerse = popularTrack.lyrics.devanagari[0] || '';
    if (sampleVerse) {
      ctx.fillStyle = '#FA2D48';
      ctx.font = '700 34px "Noto Sans Devanagari", sans-serif';
      wrapCanvasText(ctx, `"${sampleVerse}"`, 170, 1255, 740, 48);
    }
  }

  // Bottom Link Sticker Area
  ctx.fillStyle = '#FA2D48';
  ctx.fillRect(120, 1520, 840, 110);
  ctx.fillStyle = '#FFFFFF';
  ctx.font = '800 32px "Plus Jakarta Sans", sans-serif';
  ctx.fillText('🎧 LISTEN & VIEW 360° SYNCED LYRICS ON KAFAL FM', 165, 1585);

  ctx.fillStyle = '#A1A1AA';
  ctx.font = '500 24px "Inter", sans-serif';
  ctx.fillText(shareLink, 120, 1695);

  const dataUrl = canvas.toDataURL('image/png');

  // Attempt native Web Share with 9:16 image file if supported on mobile
  try {
    const res = await fetch(dataUrl);
    const blob = await res.blob();
    const file = new File([blob], `${artist.id}-instagram-story.png`, {
      type: 'image/png',
    });
    if (
      typeof navigator.canShare === 'function' &&
      navigator.canShare({ files: [file] })
    ) {
      await navigator.share({
        title: `${artist.name} (${artist.devanagariName}) — Kafal FM`,
        text: captionText,
        url: shareLink,
        files: [file],
      });
      return 'shared';
    }
  } catch {
    // Fallback to downloading PNG
  }

  const link = document.createElement('a');
  link.download = `${artist.id}-instagram-story.png`;
  link.href = dataUrl;
  document.body.appendChild(link);
  link.click();
  document.body.removeChild(link);
  return 'downloaded';
}

