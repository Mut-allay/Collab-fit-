# Fit & Lit in Expo Go

The web app in a native shell, for testing on a phone. The web app stays the real product.

```bash
cd mobile
npm install
npx expo login      # same Expo account as in Expo Go
npx expo start      # phone on the same Wi-Fi; add --tunnel from elsewhere
```

- It loads `extra.webUrl` from `app.json` (the preview channel, which uses the live database) and swaps the web bottom bar for the native one in `src/TabBar.tsx`.
- During a run it counts steps with the phone's pedometer and keeps the screen on (`src/usePedometer.ts`).
- Google blocks its sign-in inside web views, so log in with email and password. Connecting Google Health opens the phone's browser.
- This folder uses npm and is not part of the pnpm workspace, so its React version can differ from the web app's.
