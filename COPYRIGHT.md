# Kafal FM — Copyright and Content Guidelines

These guidelines apply to contributors, maintainers and operators of Kafal FM. They are operational rules for responsible content handling, not legal advice. Requirements vary by country, provider and type of content. Obtain legal review and the required licences before public or commercial distribution.

## Core rule

Only make music and media available through sources and uses that are authorised. A public URL, searchable result, embedded player, playlist link or available API does not by itself grant copyright permission.

## Audio recordings and compositions

- Do not upload, host, mirror, rip, redistribute or stream commercial recordings without the required rights.
- Use authorised provider APIs/embeds, licensed catalogues, creator-authorised material, or public-domain/royalty-free recordings whose terms permit the intended use.
- Follow provider rules for playback, territory, attribution, caching, advertising, subscriptions and offline access.
- Never bypass DRM, paywalls, subscription checks, access controls or regional restrictions.
- Do not extract or copy audio from Spotify, YouTube or other services unless their terms and the relevant rights expressly permit it.
- Playlist import should handle references and metadata only as permitted by the source provider. It must not be used to copy protected audio.

## Lyrics

- Display lyrics only from a licensed provider, authorised API, direct permission or another lawful basis.
- Do not scrape or republish lyrics from search engines or lyric websites without permission.
- Follow attribution, territory, display, caching and synchronisation conditions.
- If permission cannot be confirmed, do not display the lyrics.

## Artwork, photographs and video

- Use authorised API assets, licensed media, or original/commissioned assets.
- Follow source restrictions on hotlinking, caching, cropping, attribution and display.
- Do not remove watermarks, credits or copyright notices.
- Do not assume that album covers, artist photographs, thumbnails, logos or videos found online are free to use.
- Do not imply an artist, label or platform endorses Kafal FM without written permission.

## Metadata and attribution

- Keep track, artist, album, release-year and source information accurate.
- Preserve required credits and source links.
- Metadata does not grant rights to the recording, composition, lyrics or artwork.
- Do not call content “official”, “verified” or “licensed” unless verified.

## User-provided content

- Users must submit only material they own, have permission to use, or are otherwise legally entitled to access.
- Local files and playlist references remain the user's responsibility; their presence in a personal library does not make them Kafal FM-owned.
- Do not expose local/private files to other users without an explicit lawful sharing feature and permission.
- Provide a reporting route for suspected infringement and review credible complaints promptly.

## Copyright complaint workflow

Send private copyright notices to **[kafalfm.contact@gmail.com](mailto:kafalfm.contact@gmail.com)**. A written complaint should identify:
1. The copyrighted work.
2. The exact app URL, track ID or location of the allegedly infringing material.
3. The complainant's contact details and authority to act for the rights holder.
4. Why the use is believed to be unauthorised.
5. A good-faith statement that the notice is accurate and the complainant is authorised.

The project operator should acknowledge and assess the report, restrict access where appropriate, preserve relevant records, contact the uploader/provider if applicable, and document the outcome. Handle counter-notices or restoration only where legally appropriate and after qualified review. Do not promise a response deadline unless it is operationally supported.

## Dependencies, APIs and secrets

- Preserve third-party licence files and notices.
- Review dependency licences before distributing web or Android builds.
- Follow API terms, attribution and privacy requirements.
- Keep credentials in environment variables or deployment secrets; never commit API keys.
- API access is not automatically a licence to use content returned by that API.

## Ownership notice

Original Kafal FM code and project-created materials are governed by the applicable project licence and notices. Third-party recordings, compositions, lyrics, artwork, videos, names, logos and trademarks remain the property of their respective owners. This repository does not grant a blanket licence to use third-party media.

## Before release checklist

- [ ] Every audio source is authorised for the intended playback and territory.
- [ ] Offline caching is enabled only where the source licence permits it.
- [ ] Lyrics come from a licensed or otherwise authorised source.
- [ ] Artwork, photos and video have appropriate permissions and attribution.
- [ ] Provider API and branding rules are followed.
- [ ] Third-party software licences and notices are included.
- [ ] Private copyright notices can be sent to kafalfm.contact@gmail.com.
- [ ] No API keys or private credentials are included in the build or repository.
