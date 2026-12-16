# Movie Picker

An iPhone app (built with [Expo](https://expo.dev)) for logging the films you love, rating them, and picking tonight's film with friends.

## What works now

- **My Movies**: search any film and see your log as a poster grid with All / Watched / Watchlist / Favorites filters.
- **Film page**: backdrop, IMDb logline, IMDb and Rotten Tomatoes scores, runtime, director, cast. Mark it watched, add it to your watchlist, favourite it, and rate it with half stars.
- **Home**: the top of your watchlist as a big hero, plus your recently logged films and watchlist.
- **Stats**: films watched, average rating, total watch time, top genres, and how you rate.
- **Friends**: pick a name to create your account, then add friends with a 6-letter friend code. Tap a friend to browse their watched films, watchlist and favourites.
- **Pass the phone**: on the Party tab, no account needed. Add players, pick how many films (10–50) and genres, then each person swipes the same films in their own order (right yes, left no, up love it). The results show the films everyone said yes to, loved ones first, with a "Decide for us" button.
- **Party with a code**: start a party and share its 4-letter code. The host chooses "Nobody has seen it" or switches off the people whose watch history shouldn't count. Everyone swipes the same 20 films on their own phone; the first film everyone likes wins. If there's no unanimous match, you get a shortlist ranked by likes and the host picks.

The deck comes from everyone's watchlists first, then films that people whose history doesn't count rated highly, then well-loved films from TMDB to fill it up.

Your log is saved on the phone, and a copy is synced to the server so friends and parties can see it.

## Try it on your iPhone, no computer needed

Every push to `main` publishes the app to Expo Go through GitHub Actions (`.github/workflows/publish-expo-go.yml`).

1. Create a free account at https://expo.dev, then make an access token at https://expo.dev/settings/access-tokens.
2. In this repo on GitHub, go to **Settings › Secrets and variables › Actions** and add three repository secrets: `EXPO_TOKEN`, `OMDB_KEY` and `TMDB_KEY`.
3. Go to **Actions › Publish to Expo Go › Run workflow** (or push to `main`).
4. On your iPhone, install **Expo Go**, sign in with your Expo account, and open **movie-picker › main** under Projects.

The keys stay in GitHub secrets and are never committed.

## Friends and parties setup (one time, all from an iPhone)

Accounts, friends and parties use [Supabase](https://supabase.com) (free plan). The publish workflow sets up the database for you; you only create the project and add two secrets. Until then the app works as before and the Party tab explains that setup is needed.

1. In Safari, go to https://supabase.com, sign up (signing in with GitHub is quickest) and tap **New project**. Any name and region are fine. Make up a database password; you won't need it again.
2. When the project is ready, copy the address from Safari's address bar. It looks like `https://supabase.com/dashboard/project/abcdefghijklmnopqrst`.
3. Go to https://supabase.com/dashboard/account/tokens, tap **Generate new token**, name it `github`, and copy the token.
4. In this repo on GitHub, go to **Settings › Secrets and variables › Actions** and add:
   - `SUPABASE_PROJECT_REF`: the address from step 2 (the whole address is fine)
   - `SUPABASE_ACCESS_TOKEN`: the token from step 3
5. Run **Actions › Publish to Expo Go › Run workflow**. It creates the tables, turns on sign-in, and publishes the app with friends and parties switched on.

### Letting friends open the app

Expo Go only opens projects owned by your Expo account or by an Expo organization you belong to, so friends join an organization:

1. On https://expo.dev, tap your avatar, then **Create Organization**, and give it a name (for example `movie-night`).
2. In the organization's **Settings › Members**, tap **Invite** and invite each friend's email with the **Viewer** role.
3. Add a GitHub secret `EXPO_OWNER` with the organization's name, then run the workflow again. The app is now published under the organization (you open it from there too).
4. Each friend installs **Expo Go**, makes a free Expo account with the invited email, accepts the invite, signs in to Expo Go and opens **movie-picker › main**.

Accounts are tied to the phone's copy of Expo Go: deleting Expo Go starts a fresh account.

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
- Database changes live in `supabase/migrations/` as numbered SQL files. `scripts/supabase-setup.js` applies new ones on each publish (tracked in `app_private.migrations`), enables anonymous sign-in, and passes the project URL and publishable key to the build as `EXPO_PUBLIC_SUPABASE_URL` / `EXPO_PUBLIC_SUPABASE_KEY`.
- Every table has row level security: you can read your own data, your friends' logs, and the logs and votes of people in a party with you. A database trigger declares the winner when every member likes the same film.
- The keys are `EXPO_PUBLIC_` variables, so they are bundled into the app. That is fine for these free keys; before a public release we'll move the lookups behind a small server.
