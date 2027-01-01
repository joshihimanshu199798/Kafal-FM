# Kafal FM — Content Rights Audit

**Audit date:** 2027-01-02  
**Scope:** Static repository review of the current `main` branch. This is a technical risk review, not a legal opinion or proof of ownership.

## Summary

The repository contains a mixture of embedded-platform playback, dynamic third-party catalogues, a bundled starter catalogue, remote artwork, and a lyrics lookup service. The code review found places where a source was being treated as Creative Commons or offline-eligible without retrieving or validating a track-specific licence. Those automatic claims have been removed for dynamically discovered Audius and Internet Archive tracks in the current code changes.

**No track-by-track rights clearance has been completed.** Do not describe the complete catalogue as licensed, copyright-free, or cleared for commercial distribution until the evidence for each item has been reviewed.

## Findings and actions

| Area | Finding | Action / remaining work |
|---|---|---|
| Audius discovery | The mapper assigned `CC-BY` and enabled offline saving without reading a track-specific licence field. | Changed dynamic Audius entries to `Unknown`; disabled offline saving unless a licence and licence URL are explicitly present. Verify Audius terms and individual creator permissions before enabling broader use. |
| Internet Archive discovery | Search results from selected collections were automatically labelled `CC0` and offline-enabled. Collection membership alone does not prove that every item is CC0 or grant redistribution rights. | Changed dynamically discovered Archive entries to `Unknown`; disabled offline saving. Add per-item rights metadata and verify item-level terms before any reclassification. |
| Direct audio URLs | A generic HTTPS audio URL could be inferred to be a CC0 source. | Removed this inference. A direct URL is not evidence of a licence. |
| Bundled starter catalogue | Entries declare CC0 or CC BY and include source and licence URLs, but the source pages and individual recordings have not been independently verified in this repository audit. | Verify every recording, exact licence version, creator attribution, commercial-use permission and offline/cache permission. In particular, check each SoundHelix and Kevin MacLeod/Internet Archive entry against its original rights-holder page. |
| Lyrics | The app queries LRCLIB and may cache returned lyrics. The service's current terms, rights basis, attribution and caching permissions were not verified in this audit. | Review the provider's current terms and obtain required permissions. Do not publish or cache lyrics unless the source permits it. |
| Artwork and artist images | Artwork and thumbnails are obtained from third-party sources including platform/video and archive URLs. | Verify provider terms for display, caching, transformations and attribution. Remove assets without a documented lawful source. |
| Main catalogue metadata | Static track records include third-party titles, artist identities, video IDs, credits and potentially lyrics. The rights status of each record cannot be inferred from metadata. | Build a per-track evidence register. Confirm the video is an authorised platform embed and avoid downloading/extracting its audio. |
| Spotify | OAuth and playlist metadata sync are present. | Keep Spotify audio inside Spotify's authorised playback surface. Do not extract, cache or rehost Spotify audio. Review current Spotify Developer Terms before release. |

## Required release evidence register

Maintain one record per track/media asset with:
- Stable internal track or asset ID.
- Title, creator and rights holder (if known).
- Original source URL and source provider.
- Exact licence name/version and a link to the rights-holder's licence statement or written permission.
- Permitted uses: stream, embed, public performance, commercial use, offline caching, redistribution and territory.
- Required attribution text and placement.
- Verification date, reviewer and evidence location.
- Expiry or revocation conditions, if any.

Do not treat a provider's general terms, collection label, uploader assertion, search result, or public URL as track-specific rights evidence.

## Reporting and contact readiness

The repository's GitHub Issues are enabled and may be used for ordinary technical support. Because GitHub Issues are public, **do not post personal details or confidential copyright evidence there**. A private copyright-notice email/contact address has not been confirmed in the repository. The project owner must supply and publish a dedicated contact address before public release; do not substitute a personal/account email without explicit approval.

## Release blockers

- [ ] Verify each bundled starter audio item and its exact licence.
- [ ] Obtain per-item licence metadata for Audius and Internet Archive tracks before marking them open-licensed or offline-eligible.
- [ ] Review LRCLIB and any bundled lyrics rights, caching and attribution requirements.
- [ ] Review artwork, thumbnails, artist photos and video embed terms.
- [ ] Review YouTube, Spotify, Audius and Internet Archive terms applicable to the actual app behaviour and territories.
- [ ] Publish a dedicated private copyright contact channel.
- [ ] Have an India-qualified copyright lawyer review the final operating model if Kafal FM will be publicly or commercially distributed.

## Current conservative behaviour

Dynamically discovered Audius and Internet Archive tracks are marked `Unknown` and are not eligible for offline saving unless explicit track-specific licence evidence is added. This is a fail-closed technical safeguard, not a determination that those tracks are infringing or that their providers do not permit playback.
