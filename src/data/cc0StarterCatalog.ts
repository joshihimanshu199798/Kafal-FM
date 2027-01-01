import { Track } from './tracks';
import rawStarterCatalog from './cc0StarterCatalog.json';

interface RawStarterEntry {
  id: string;
  title: string;
  artist: string;
  albumTitle: string;
  folkForm: string;
  moods: Track['moods'];
  durationSeconds: number;
  audioUrl: string;
  thumbnailUrl?: string;
  sourceName: string;
  sourceUrl: string;
  license: 'CC0' | 'CC-BY' | 'Unknown';
  licenseUrl?: string;
  releaseYear: string;
  bpm: number;
  culturalNote: string;
  instruments: string[];
}

function makeStarterTrack(params: RawStarterEntry): Track {
  return {
    id: params.id,
    title: params.title,
    devanagariTitle: params.title,
    artist: params.artist,
    artistId: `cc0-${params.artist.toLowerCase().replace(/[^a-z0-9]+/g, '-')}`,
    albumId: `cc0-album-${params.id}`,
    albumTitle: params.albumTitle,
    releaseYear: params.releaseYear,
    releaseDateTag: 'CC0 Direct MP3',
    valley: 'Open Commons',
    era: 'Modern Indie',
    region: 'English',
    language: 'English',
    languageId: 'english',
    languageGroup: 'other',
    languageLabel: 'Instrumental',
    dialect: params.folkForm,
    folkForm: params.folkForm,
    instruments: params.instruments,
    youtubeId: '',
    audioUrl: params.audioUrl,
    audioSource: 'cc0-starter',
    license: params.license,
    licenseUrl: params.licenseUrl,
    allowOffline: params.license !== 'Unknown' && Boolean(params.licenseUrl),
    sourceName: params.sourceName,
    sourceUrl: params.sourceUrl,
    thumbnailUrl: params.thumbnailUrl,
    durationSeconds: params.durationSeconds,
    moods: params.moods,
    culturalNote: params.culturalNote,
    lyrics: { devanagari: [], romanized: [], meaning: [] },
    credits: {
      leadSingers: params.artist,
      coSingers: '',
      lyricist: '',
      composer: params.artist,
      arranger: '',
      studio: params.sourceName,
      label: `${params.license} Commons`,
      director: '',
      cast: '',
    },
    behindTheScenes: {
      originAndInspiration: params.culturalNote,
      makingAndAnecdotes: `Licensed under ${params.license} for direct HTML5 audio streaming and offline listening.`,
    },
    glossary: [],
    musicology: {
      folkFormDescription: params.folkForm,
      bpm: params.bpm,
      taal: '4/4',
      raagInfluence: 'Ambient / Acoustic',
      instrumentRoles: [],
    },
    mediaAppearances: [],
    isInternetDiscovered: false,
  };
}

/**
 * Built-in Instant CC0 / Royalty-Free Starter Catalog:
 * Loaded directly from the bundled cc0StarterCatalog.json so copyright-free direct MP3
 * playback starts instantaneously on cold launch before Audius or Internet Archive fetches return.
 */
export const CC0_STARTER_TRACKS: Track[] = (
  rawStarterCatalog as RawStarterEntry[]
).map(makeStarterTrack);
