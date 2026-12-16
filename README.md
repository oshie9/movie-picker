# Movie Picker

An iPhone app (built with [Expo](https://expo.dev)) for logging the films you love, rating them, and, soon, picking tonight's film with friends.

## What works now

- **My Movies**: search any film and see your log as a poster grid with All / Watched / Watchlist / Favorites filters.
- **Film page**: backdrop, IMDb logline, IMDb and Rotten Tomatoes scores, runtime, director, cast. Mark it watched, add it to your watchlist, favourite it, and rate it with half stars.
- **Home**: the top of your watchlist as a big hero, plus your recently logged films and watchlist.
- **Stats**: films watched, average rating, total watch time, top genres, and how you rate.
- **Party** is a placeholder for now.

Your log is saved on the phone. Accounts and syncing with friends come in a later step.

## Try it on your iPhone, no computer needed

Every push to `main` publishes the app to Expo Go through GitHub Actions (`.github/workflows/publish-expo-go.yml`).

1. Create a free account at https://expo.dev, then make an access token at https://expo.dev/settings/access-tokens.
2. In this repo on GitHub, go to **Settings › Secrets and variables › Actions** and add three repository secrets: `EXPO_TOKEN`, `OMDB_KEY` and `TMDB_KEY`.
3. Go to **Actions › Publish to Expo Go › Run workflow** (or push to `main`).
4. On your iPhone, install **Expo Go**, sign in with your Expo account, and open **movie-picker › main** under Projects.

The keys stay in GitHub secrets and are never committed.

## Run it from a computer

You need a computer (Mac, Windows or Linux) on the same Wi-Fi as your iPhone.

1. Install [Node.js](https://nodejs.org) (the LTS version).
2. On your iPhone, install **Expo Go** from the App Store.
3. Get two free API keys:
   - OMDb (IMDb loglines and ratings): https://www.omdbapi.com/apikey.aspx
   - TMDB (posters and backdrops): https://www.themoviedb.org/settings/api (use the "API Key", not the read access token)
4. In a terminal:
   ```bash
   git clone https://github.com/oshie9/movie-picker.git
   cd movie-picker
   npm install
   cp .env.example .env
   ```
5. Open `.env` in a text editor and paste your keys after the `=` signs. This file is never committed.
6. Start it:
   ```bash
   npx expo start
   ```
7. Scan the QR code with your iPhone camera. It opens in Expo Go.

If you change `.env`, stop Expo (Ctrl+C) and run `npx expo start --clear`.

## Notes for developers

- Expo SDK 58, Expo Router, TypeScript. Screens live in `src/app/`.
- `npx tsc --noEmit` and `npm run lint` should both pass.
- The keys are `EXPO_PUBLIC_` variables, so they are bundled into the app. That is fine for these free keys; before a public release we'll move the lookups behind a small server.
