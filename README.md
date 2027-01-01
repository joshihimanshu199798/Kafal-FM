# Kafal FM

**Kafal FM** is a modern music streaming app for discovering, playing and organising music across genres and languages.

## What it offers

- Music discovery with track, artist and album browsing.
- Search, favourites, playlists and personalised music mixes.
- Track details and synced lyrics where available.
- Audio playback controls and listening experience enhancements.
- Background playback and lock-screen media controls on supported devices.
- Offline saving for tracks that support offline playback.
- Responsive web experience with Android support through Capacitor.

Some integrations and features depend on runtime configuration, device support, network availability and track licensing.

## Tech stack

- React 19 and TypeScript
- Vite
- Tailwind CSS
- Capacitor for Android
- Express server
- Google Gemini API integration

## Getting started

Requirements: a current Node.js runtime and Bun (the repository includes bun.lock).

```bash
bun install
bun run dev
```

Create a local .env file based on .env.example and add the API credentials required for the integrations you want to use.

## Production checks

```bash
bun run lint
bun run build
```

## Android

The project uses Capacitor. After building the web app, sync the generated web assets with the Android project using the Capacitor CLI and open the Android project in Android Studio.

## Project

Repository: https://github.com/joshihimanshu199798/Kafal-FM
