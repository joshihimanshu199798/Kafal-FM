# Kafal FM

**Your music. Your mood. Your moment.**

Kafal FM is a general-purpose music discovery and listening app. It brings together music across genres, languages and eras, with tools to explore artists and albums, build a personal library, discover recommendations and control playback from a responsive web experience and Android app.

> **Important:** Feature availability depends on the configured services, source-provider terms, track rights, device capabilities and network conditions. A feature appearing in the code does not mean every catalogue item is licensed for every use or that every integration is enabled in every deployment.

## Feature overview

### Discover and explore
- Browse a multi-genre, multi-language music catalogue.
- Explore artists, artist profiles, discographies, albums and curated playlists.
- Discover music by release year and decade, including classic and recent releases.
- Browse latest releases, throwbacks, recently added and recently played sections.
- Explore genre, mood, activity and time-of-day discovery shelves.
- View radio-style stations and language/mood-based mixes.
- Find tracks and artists through catalogue search and supported live discovery sources.
- Open track and album details, including available metadata and artwork.

### Personalised recommendations and mixes
- Personalised discovery based on listening, likes, skips and completion signals.
- Recommended-for-you and similar-track suggestions.
- Daily mixes, artist-cluster mixes and generated playlist shelves.
- Smart shuffle, song radio queues and anti-repeat discovery behaviour.
- Mood-based and cross-language vibe mixes.
- AI-assisted music curation and mood playlist generation where Gemini/API configuration is available.
- Taste-profile and recommendation history controls where provided in the app.

### Personal music library
- Save favourite tracks.
- Create and manage custom playlists.
- Create local albums and organise tracks in the personal library.
- Import supported public Spotify playlist links and sync a connected Spotify account where OAuth/API configuration permits.
- Review recently played and saved content.
- Import/export or restore supported personal data backups where available in profile tools.

### Playback and listening controls
- In-app audio playback with queue and track selection controls.
- Mini-player and expanded/full-screen player experiences.
- Shuffle, repeat and playback queue controls.
- Audio quality preferences where supported by the selected source.
- Equalizer presets and custom equalizer bands.
- Crossfade and sleep-timer options where supported by the playback engine.
- Music-video player for supported video sources.
- Lyrics display and synchronisation when an appropriate lyrics source is available.
- Playback issue handling and alternate-source recovery where supported.
- Background playback, Android media-session/lock-screen controls and wake-lock behaviour on compatible devices.

### Offline and local-first capabilities
- Cache eligible tracks and supported media for offline access.
- Local artwork and metadata caching to improve repeat visits and browsing.
- Local library storage using browser/device storage.
- Offline availability is controlled by track eligibility, source permissions, storage limits and device support. Kafal FM does not grant a right to download or redistribute a track merely because a cache control is visible.

### Personalisation and app experience
- Multi-language and artist preference selection.
- Theme and appearance preferences.
- Accent, navigation, corner-radius and stream-quality settings where exposed.
- Progressive Web App installation support.
- Android packaging through Capacitor.
- Responsive layouts for mobile and desktop.
- Onboarding and profile/settings experiences.

### Technology
- React 19 and TypeScript
- Vite
- Tailwind CSS
- Capacitor for Android
- Express server
- Google Gemini API integration (optional/configuration-dependent)

## Copyright, licensing and content-use guidelines

Kafal FM must only make music and media available through sources and uses that are authorised. These guidelines are project rules, not a legal opinion or a substitute for obtaining the licences required in each territory.

### 1. Audio and music recordings
- Do not upload, host, cache for redistribution, mirror, rip or stream commercial recordings unless Kafal FM or the relevant operator has the necessary rights and permissions.
- Prefer official provider APIs, authorised embeds, licensed catalogues, creator-authorised uploads and public-domain or genuinely royalty-free recordings whose licence permits the intended use.
- Follow each provider's developer terms, playback restrictions, attribution rules, geographic limits, advertising requirements and download/offline restrictions.
- Do not bypass paywalls, DRM, access controls, subscription checks, regional restrictions or technical protections.
- Do not assume that a publicly accessible URL, YouTube video, Spotify playlist or social-media post is free to reuse.
- Spotify playlist import/sync should import playlist references and metadata only as permitted by Spotify's terms; it must not extract or copy Spotify audio.

### 2. Lyrics
- Lyrics are copyrighted literary works in many jurisdictions. Display them only through a licensed lyrics provider, an authorised API, direct permission, or another lawful basis.
- Do not scrape, copy or republish lyrics from search results or lyric websites without permission.
- Respect provider attribution, display, caching, territory and synchronisation requirements.
- If rights or source permission cannot be confirmed, hide the lyrics rather than showing copied text.

### 3. Artwork, thumbnails, artist photos and video
- Use artwork and thumbnails supplied through an authorised API or licensed source, or assets created/commissioned by the project.
- Respect hotlinking, caching, resizing, attribution and display requirements of the source.
- Do not remove watermarks, copyright notices or creator credits.
- Do not use artist photographs, album covers, logos, promotional images or music videos merely because they are searchable online.
- Do not imply endorsement, sponsorship or official affiliation with an artist, label, platform or rights holder.

### 4. Metadata, names and attribution
- Use accurate track, artist, album, release-year and source information.
- Preserve required provider credits and links.
- A metadata listing does not itself grant a licence to the underlying recording, composition, lyrics or artwork.
- Avoid misleading labels such as “official”, “verified” or “licensed” unless the claim has been verified.

### 5. User submissions and local files
- Users should add only content they own, have permission to use, or are otherwise legally entitled to access.
- Make clear that a user's local file or playlist reference remains the user's responsibility and does not become Kafal FM-owned content.
- Do not make private/local files public or share them with other users without an explicit, lawful sharing feature and appropriate permission.
- Provide a way to report content that appears unauthorised and promptly review credible reports.

### 6. Copyright complaints and takedown process
A rights holder or authorised representative who believes content in Kafal FM infringes their rights should send a written notice to the project's published support/contact address. The notice should include:
1. Identification of the copyrighted work claimed to be infringed.
2. The exact Kafal FM URL, track identifier or other location of the reported material.
3. The complainant's name and contact details, and their authority to act for the rights holder.
4. A good-faith explanation of why the use is not authorised.
5. A statement that the information in the notice is accurate and that the complainant is authorised to submit it.

The project operator should acknowledge and review the notice, restrict access to material where appropriate, preserve relevant records, contact the uploader/provider when applicable, and document the decision. A counter-notice or restoration process should be used only where legally appropriate and after qualified review. Do not promise a fixed response time unless the project has adopted and can meet one.

### 7. Open-source software and third-party services
- Keep third-party package licences and notices intact.
- Review the licence of each dependency before redistribution, especially in Android builds.
- Keep API keys and service credentials out of source control; use environment variables and deployment secrets.
- Follow each API's terms and privacy requirements. API access is not automatically a content licence.

### 8. Copyright ownership and project branding
Unless a file or asset says otherwise, original Kafal FM source code and original project-created materials remain subject to their applicable project licence and copyright notices. Third-party music, lyrics, artwork, trademarks, logos and other media remain the property of their respective owners. The Kafal FM name and branding do not claim ownership of third-party catalogue content.

**No blanket licence is granted by this repository to use third-party songs, recordings, lyrics, images, videos, artist names or logos.** Check the applicable rights and licence before publishing or distributing a build.

## Development

### Requirements
- A supported Node.js runtime
- Bun (the repository includes `bun.lock`)

### Install and run
```bash
bun install
bun run dev
```

Create a local `.env` file based on `.env.example` and configure only the integrations you intend to use. Never commit secrets.

### Checks
```bash
bun run lint
bun run build
```

### Android
The project uses Capacitor. After building the web app, sync the generated web assets with the Android project using the Capacitor CLI and open the Android project in Android Studio.

## Reporting a copyright concern

Ordinary technical support: [open a GitHub issue](https://github.com/joshihimanshu199798/Kafal-FM/issues). GitHub issues are public; do not include personal details or confidential copyright evidence. A private copyright-notice email address has not yet been confirmed. The project owner must add a dedicated contact address before public release.

## Project
Repository: https://github.com/joshihimanshu199798/Kafal-FM

Rights review: [CONTENT_RIGHTS_AUDIT.md](./CONTENT_RIGHTS_AUDIT.md)
