# Liftosaur — offline personal build

A fork of [Liftosaur](https://github.com/astashov/liftosaur) stripped down to one thing: a
weightlifting tracker you build yourself, install on your own phone, and run with no account, no
server and no network.

Upstream is an excellent app. This fork is not a better version of it — it is a narrower one, for
people who would rather their training log never leave the device.

## What is different from upstream

**The app cannot reach the network.** `android.permission.INTERNET` is removed from the manifest, so
this is enforced by Android, not by the code. Everything below follows from that, and was removed
rather than merely disabled:

- No analytics, telemetry, crash reporting or attribution. No PostHog, AppsFlyer, Rollbar, Firebase,
  Google Play Services or advertising ID — none of them are in the APK at all.
- No accounts, no sign-in, no Google/Apple SSO, no cloud sync. Accounts are local only; the switcher
  still works if you want separate logs on one phone.
- No deep links. The app registers no URL scheme and no `https://liftosaur.com` intent filter, so
  nothing outside it can hand it data.
- No social sharing. No Instagram, TikTok, Facebook or any third-party app id. Sharing an image or a
  file goes through the normal Android share sheet.
- No over-the-air updater. The JS bundle always comes from `assets://` inside the APK you built.
- No subscriptions or paywall. Every feature is unlocked.

**Everything else still works, offline:** workout tracking, Liftoscript programs, the 60 built-in
programs, all 728 exercise images, graphs, history, the plates calculator, rest timers and
notifications, and Health Connect.

**Backups are JSON files.** Since there is no sync, this is the only way your data survives losing
the phone. Settings → Import / Export → *Export data to JSON file*. Do it regularly.

## Building an APK

You need Android SDK build tools, and **JDK 17 or 21** — under JDK 24+ AGP treats a prefab warning as
a build failure, so a newer JDK does not merely warn, it fails.

```bash
git clone <this repo> && cd liftosaur--no-telemetry
npm install
export JAVA_HOME=/path/to/jdk-21      # or pin org.gradle.java.home in ~/.gradle/gradle.properties
npm run build:android-apk
# → android/app/build/outputs/apk/release/app-release.apk
```

The first build needs network — `npm install`, Gradle dependencies, and `npm run assets:offline`,
which downloads and compresses ~730 exercise images and generates the `require()` map that bundles
them into the APK. `assets/exerciseImages/` and `src/generated/` are gitignored, so this step is not
optional on a fresh clone. `build:android-apk` runs it for you. After that the app itself never needs
network again.

Install it with `adb install -r android/app/build/outputs/apk/release/app-release.apk`.

### Signing

By default the release APK is signed with Android's stock debug key. That is fine for your own phone.
It means the APK cannot upgrade over an install signed with a different key, and you should not hand
it to anyone else.

To use your own key:

```bash
keytool -genkeypair -v -keystore ~/.keys/liftosaur.keystore -alias liftosaur \
        -keyalg RSA -keysize 4096 -validity 10000
cp android/keystore.properties.example android/keystore.properties
# fill it in; storeFile must be an absolute path
```

`android/keystore.properties` is gitignored. Back up the keystore — losing it means you can never
upgrade an installed build in place, only uninstall and reinstall, which erases your data unless you
have a JSON export.

## Verifying the claims yourself

Do not take the list above on trust; the point of building it yourself is that you can check.

```bash
APK=android/app/build/outputs/apk/release/app-release.apk

# no network permission
aapt2 dump permissions $APK | grep -i internet          # expect nothing

# no analytics / social SDKs in the compiled code
unzip -p $APK 'classes*.dex' | strings -a | grep -icE 'posthog|appsflyer|rollbar|firebase|instagram|facebook|tiktok'

# every URL left in the JS bundle
unzip -p $APK assets/index.android.bundle | strings -a | grep -oE 'https?://[^"]+' | sort -u
```

The last one is the interesting check: what survives is documentation links you can tap, an
XML namespace or two, and `https://localhost.invalid` — a reserved TLD the API host points at, so any
code path that somehow escaped the offline client resolves nowhere instead of reaching a real server.

## Repo notes

- `PRIVACY-AUDIT.md` is the working record of what was removed and why, written across several audit
  passes. Section 12 onward reflects the current state.
- `llms/liftoscript*.md` and `llms/program_design.md` document the Liftoscript language and are
  current. `llms/architecture.md` describes the old Preact PWA architecture and is historical.
- `lambda/` and `liftosaur-cdk/` are upstream's backend. Nothing in this build talks to them, and
  they are not deployed from here — they are kept only so the shared code still typechecks.
- iOS is not built from this checkout and has not been given the same treatment.

## Credits and licence

All the actual work is [Anton Astashov's](https://github.com/astashov/liftosaur). This fork only
removes things. Same licence as upstream.
