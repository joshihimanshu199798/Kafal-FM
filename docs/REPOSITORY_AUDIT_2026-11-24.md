# Kafal FM — Repository Audit (baseline)

Audit branch: `codex/kafal-fm-complete-upgrade`  
Baseline reviewed: `main`  
Audit date: 2026-11-24

## Scope and limitations

This is a source-level review of the repository files retrieved through GitHub. No local checkout, dependency installation, browser session, Android emulator, or production environment was available during this review. Therefore no build, lint, unit, integration, playback, or device test is claimed as passing.

## Existing architecture observed

- React 19 + TypeScript + Vite 8 frontend.
- Express/tsx server with Gemini, YouTube, iTunes and image-proxy routes.
- PWA service-worker registration.
- Local persistence through localStorage and IndexedDB.
- YouTube iframe/native audio playback engine and offline-cache metadata.
- Existing catalog, playlists, artist profiles, lyrics, cultural atlas, radio, AI mood discovery and admin/archivist UI.

## Findings

### Critical — client-controlled administrator role

`src/components/AdminAndProfileTab.tsx` initializes the profile with the `Admin Archivist` role and a hardcoded personal name/email. The role switch is performed in the browser and persisted in localStorage. This is not authentication and must not be trusted for any privileged server operation. The current admin content actions also appear to update client state rather than a secured shared catalog.

**Required remediation:** use a server-verified identity/session and enforce authorization on every write endpoint. Never accept a role claim from localStorage. Move administrator identity into deployment configuration or a managed identity provider; remove personal defaults.

### High — image proxy SSRF hardening

`/api/proxy-image` checks the submitted hostname for common private/local patterns, but follows redirects. A permitted public host could redirect to a private address. Hostname-only checks also do not fully address DNS resolution/rebinding. Restrict allowed image hostnames, validate every redirect hop and resolved IP, cap redirects and response size, and use an outbound allowlist.

### High — external source fragility

YouTube search/video metadata are parsed from YouTube HTML internal variables. Those structures are undocumented and can change without notice. Search failure can appear as missing catalog results or playback failure. Prefer permitted official/embed mechanisms and clearly report unavailable streams; do not bypass access restrictions.

### High — local-only persistence and device migration

Favorites, history, custom catalog records, playlists and profile preferences use browser storage. IndexedDB is used for artwork blobs; offline audio metadata is persisted separately. This does not provide cross-device synchronization or server-side recovery. Add an authenticated, versioned sync layer with conflict handling, tombstones, idempotent writes and explicit export/restore.

### Medium — offline licensing and data handling

The licensing helper correctly gates offline saving on an explicit `allowOffline` flag, but the complete cache path and every UI entry point still need end-to-end verification. Only licensed/directly authorized audio should be cached. Keep artwork caching separate from audio rights.

### Medium — API resilience

The server proxies external providers with request timeouts, but the reviewed routes do not show a shared rate limiter, request concurrency cap, response cache policy or centralized structured error handling. Add bounded rate limiting, input validation, provider backoff and observability.

### Medium — Android packaging

The project is currently a web/PWA application. Capacitor scaffolding has been added on this branch, but the native Android project has not yet been generated or built. Device permissions, media-session behavior, app lifecycle, deep links, offline storage and release signing remain to be verified.

## Changes made on this branch so far

- Added Capacitor 7 dependencies and Android scripts to `package.json`.
- Added `capacitor.config.ts` for application ID `in.kafalfm.app` and web asset directory `dist`.

## Remaining implementation gates

1. Replace browser-only admin role switching with server-verified authentication and server-side authorization.
2. Implement cloud sync only after choosing/configuring a real backend and defining a migration-safe schema.
3. Harden the image proxy against redirects, DNS/IP resolution and unrestricted outbound hosts.
4. Add automated tests for storage migrations, queue behavior, player recovery, offline eligibility and backup import/export.
5. Generate Android platform files, run Gradle builds, and test on physical Android devices.
6. Run `npm install`, `npm run lint`, `npm run build`, and the full test suite in CI; fix all failures before merge.

## Safety decision

Do not merge this branch as a production-ready release yet. The changes are a starting point; authentication, cloud synchronization, SSRF remediation and actual Android validation are still open.
