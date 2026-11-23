# Kafal FM source audit and remediation status

Date: 2026-11-24

## Changes in this branch
- Added a Capacitor Android wrapper configuration and repeatable Windows build instructions.
- Added GitHub Actions checks for TypeScript and the production web build.
- Added API rate limiting and baseline response security headers.
- Restricted the image proxy to known public artwork CDNs, HTTPS only, default port only, no credentials, and no redirects. Response size is bounded while streaming.
- Removed the localStorage-based Admin role switch and the hardcoded personal identity. A browser profile can no longer grant itself the Admin CMS role.

## Confirmed design risks
- The prior Admin CMS role was a client-side toggle persisted in localStorage. This was not authentication. The CMS remains unavailable until server-verified authentication and authorization are implemented.
- Favorites, listening history, playlists, and other user preferences are currently browser-local. This branch does not claim multi-device cloud synchronization.
- YouTube page scraping depends on undocumented HTML structures and may break when YouTube changes its page.
- The image proxy now uses an allowlist and refuses redirects. If new artwork providers are required, add only reviewed CDN hostnames; do not restore arbitrary URL fetching.

## Not yet verified
- No dependency install, TypeScript check, production build, Android Gradle build, APK/AAB generation, emulator test, or physical-device test has been executed in this environment.
- Full admin authentication, secure shared CMS APIs, cloud sync, backup conflict resolution, audio lifecycle, and offline media licensing still require implementation and validation.
- Review the exact license and permission for every audio asset before enabling offline downloads or redistribution.

## Release decision
This branch is a security and platform hardening pass, not a production release. Keep the pull request in draft until CI is green and the remaining release gates are completed.
