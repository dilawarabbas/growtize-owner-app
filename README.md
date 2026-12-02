# Growtize Pulse

The owner's Android app for Growtize: approvals, sales, couriers (with courier payments), competitor prices and alerts
for Pansari, Organic Kitchen and Aansa.

- **React Native with Expo** (SDK 58, Expo Router, TypeScript). **Android only.**
- **No backend and no database of its own.** Everything comes from Growtize's API at `https://portal.growtize.com/api/v2`,
  and every call is authenticated (a device session with a bearer token; money actions also need a fresh fingerprint).
- Design: the "Growtize Pulse" design canvas (claude.ai artifact). Plan: growtize-node `docs/OWNER-APP-PLAN.md`.
  The APIs asked of Growtize: growtize-node `docs/prompts/GROWTIZE-PULSE-APIS.md`; what exists today: [docs/API.md](docs/API.md).

## Run it

Requirements: Node 22+, npm, an Android phone or emulator. The app uses native modules (secure storage, fingerprint,
notifications), so it runs in a **development build**, not Expo Go.

```bash
npm install
```

**Demo mode** answers every call with the design's sample data, so every screen can be used before Growtize's new APIs
are live (any username signs in; `new` as the username shows the choose-a-new-password step):

```bash
npm run demo
```

Against Growtize:

```bash
npm start
```

Build an Android development build in the cloud (Expo account needed), or locally with Android Studio:

```bash
npx eas-cli@latest build --profile development --platform android
```

```bash
npx expo run:android
```

Push notifications need Firebase's `google-services.json` for `com.growtize.pulse` (the project Growtize sends from):
put it in the project folder for a local build (git-ignored, never committed) or set the EAS file variable
`GOOGLE_SERVICES_JSON`. Without it the app builds and runs, but cannot turn notifications on.

## Release build (Google Play)

Release bundles are built on a Mac, not on EAS, and signed with the Play **upload key** (Play App Signing keeps the
app signing key). The key and its password stay outside the repo; `plugins/withReleaseSigning.js` reads them from
`~/.gradle/gradle.properties` and stops any release build without them, so the debug key can never sign a release:

```
GROWTIZE_UPLOAD_STORE_FILE=/absolute/path/to/growtize-pulse-upload.jks
GROWTIZE_UPLOAD_KEY_ALIAS=upload
GROWTIZE_UPLOAD_STORE_PASSWORD=...
GROWTIZE_UPLOAD_KEY_PASSWORD=...
```

Raise `versionCode` (and `version` in `app.json` for a visible change) before each upload: Play rejects a code it has
seen. Then, with `google-services.json` in place:

```bash
npx expo prebuild --platform android --no-install && cd android && ./gradlew bundleRelease
```

The bundle is `android/app/build/outputs/bundle/release/app-release.aab`; `release/` and `*.aab` are git-ignored.

## Checks

```bash
npm run typecheck
```

```bash
npm run lint
```

```bash
npm test
```

## How it is laid out

| Path | What |
|---|---|
| `src/app/` | Screens (Expo Router: every file is a route). `(tabs)/` holds the five tabs: Today, Approvals, Numbers, Couriers, Market |
| `src/features/` | Larger screen parts (Numbers tabs, Couriers tabs) |
| `src/api/` | One module per area, each call typed, each with its demo answer in `src/api/demo/` |
| `src/api/client.ts` | The only place that talks to Growtize: bearer token, one refresh at a time, fingerprint step-up on `FINGERPRINT_NEEDED`, problem+json errors |
| `src/auth/` | Sign-in state, secure storage, fingerprint unlock and step-up |
| `src/ui/` | Theme, text, icons, components, small charts |
| `src/lib/` | Formatting (rupees, dd-mm-yyyy, Pakistan time) and the shared store filter |
| `plugins/` | Expo config plugins. `withNetworkTimeouts` gives the HTTP client timeouts and a 15 s connection ping (React Native's default has none, so a dead connection hung every screen); `withReleaseSigning` signs release builds with the upload key only |

## Rules kept

- Dates dd-mm-yyyy, Pakistan time; money shown as rupees from Growtize's decimal text.
- No customer names or phones in lists or notifications.
- Nothing is approved, applied or marked received offline; the server decides, the app asks.
- Sign-in and session tokens live only in the Android Keystore-backed secure store; the access token only in memory.
