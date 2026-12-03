# Notch

## Development

- `npm test` runs the tracker core's tests against a fresh in-memory SQLite database.
- `npm run typecheck` type-checks the app and the core.
- `npm start` starts Metro for Notch Dev, the development build (below).

### Notch Dev

Notch Dev is a development build of the app. Install it once and it runs whatever code Metro serves, so you only reinstall when native code changes: a new or upgraded package with native code, a new config plugin, or a change to `app.json` that affects the native build (permissions, icons, splash screen).

It has its own package name, `com.rkwan.greater_than_zero.dev`, so it installs beside Notch and keeps its own database. To bring real data into it, export a Backup from Notch and import it in Notch Dev.

One-time setup:

1. Build it with `eas build --profile development --platform android` and install the APK from the link EAS gives you.
2. Install [Android SDK Platform-Tools](https://developer.android.com/tools/releases/platform-tools) for `adb`, or use the copy Android Studio installs. `npm start` finds it in `ANDROID_HOME`, the default SDK folder or on `PATH`.
3. Turn on USB debugging on the phone.

Each session:

1. Connect the phone by USB, or pair it once with wireless debugging (`adb pair`, then `adb connect`).
2. Run `npm start`. It points the phone's `localhost:8081` at this computer with `adb reverse`, then starts Metro.
3. Open Notch Dev. It connects to `http://localhost:8081` by itself. If Metro isn't running, it shows its launcher, which tells you to start the server: run `npm start`, then tap `http://localhost:8081` under development servers.

Run `npm start` again whenever you reconnect the phone, because adb forgets the port mapping. Without adb, Notch Dev can still reach Metro over Wi-Fi when the phone and computer share a network: scan the QR code Metro prints with the phone's camera. The launcher keeps the address under recently opened, but it won't open it by itself at launch.

### Database changes

Edit `src/core/schema.ts`, then run `npm run db:generate` to add a migration to `drizzle/`. For data changes, `npx drizzle-kit generate --custom --name <name>` creates an empty SQL migration. The app applies migrations at launch. Restart Metro with `npx expo start --clear` so it picks up new SQL files.

### Builds

Builds run on EAS. Install its CLI with `npm install -g eas-cli` and sign in with `eas login`. `eas build --profile development --platform android` builds Notch Dev, and `eas build --profile preview --platform android` builds an installable APK of Notch. The `development` profile sets `APP_VARIANT=development`, which `app.config.js` turns into Notch Dev's name, package and launch URL.

To publish on Google Play, follow [Releasing on Google Play](docs/releasing-on-google-play.md).
