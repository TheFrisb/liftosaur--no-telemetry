# Liftosaur → private, offline, anonymous-only Android APK

Audit of `/home/thefrisb/Desktop/projects/liftosaur--no-telemetry` @ `master` (bd882945).
Nine area audits + one completeness critic, merged and deduplicated. Every file:line below was read by
an auditor or re-verified during synthesis.

---

## 1. Verdict

The app is **already local-first and already anonymous-first** — that is the single most important
fact. `Storage_getDefault()` mints a random `tempUserId` locally (`src/models/storage.ts:172`),
`src/utils/persistence.ts` shards the whole storage document into MMKV via
`src/utils/indexeddb.native.ts`, and a complete offline multi-account switcher already exists
(`Thunk_createAccount` / `Thunk_switchAccount` / `Thunk_deleteAccount`, `src/ducks/thunks.ts:1895-1966`).
Nothing about logging workouts, editing Liftoscript programs, history, stats or graphs requires a server.

The telemetry, by contrast, is heavy and unconditional: **two independent first-party pipelines**
(`lg()` → `/api/event` + `/api/batchevents`; `LogUtils_log()` → `/api/log`), **three Rollbar installs**
(JS client, native Android SDK, inline browser snippet — with the same access token committed five
times), **AppsFlyer** attribution with a hardcoded dev key, **GA4 + a Reddit ads pixel** on web/SSR, a
100%-sampled per-screen performance scorecard, native crash/ANR/exit-reason harvesting, and an
Expo-protocol **OTA channel that replaces the executing JS bundle** from `www.liftosaur.com`. There is
**no opt-out anywhere** — `ISettings` (`src/types.ts:1568-1618`) has no telemetry flag; the only kill
switch is `state.nosync`, which is transient, admin-only, and does not even gate `Thunk_postevent`.
Two events serialize the user's **entire workout** into an analytics payload
(`src/components/workout.tsx:386`, `src/watch/index.ts:515`), and Rollbar's `transform`
(`src/utils/rollbar.ts:108-136`) uploads the **entire `IState`** to `/api/exception` on any error.

De-telemetry is **mechanically easy but wide**: the repo already ships inert `.ts` twins of every
`.native.ts` telemetry module (`analytics.ts`, `eventManager.ts`, `ota.ts`, `perfTracker.ts`,
`signIn.ts`, `keychainStore.ts`), so most removals are body-swaps rather than rewrites, and gutting four
functions (`lg`, `track`, `LogUtils_log`, `Service.postEvent`) silences ~200 call sites without touching
one of them. **Roughly 55 files need changes.**

Offline is where the real work is. Four things genuinely break with no network: the **built-in program
catalog** is fetched at runtime (`src/api/service.ts:901-909`), **all ~730 exercise images plus ~35
illustrations are remote**, every storage mutation dispatches a failing sync that paints a persistent
red error banner, and one path — a failed storage validation in `getInitialState`
(`src/ducks/reducer.ts:141-155`) — **hangs the app on the boot spinner forever** because it `await`s a
network call inside an un-`catch`ed `load()`. Premium is a local-only check that fails *open* offline,
but the key can only ever be minted server-side, so on a serverless build premium must be forced on with
a one-line change or graphs/muscles/plates/insights are permanently locked.

---

## 2. Telemetry inventory

Severity: **R** = must remove · **C** = must change · **O** = optional · **i** = informational.
Platform: **A**=Android, **I**=iOS, **W**=web, **S**=SSR, **V**=server.

### 2.1 First-party analytics pipeline (Liftosaur's own API)

| # | Where (file:line) | What leaves | Plat | Sev | Action |
|---|---|---|---|---|---|
| 1 | `src/utils/posthog.ts:48-106` `lg()` | **THE chokepoint.** userId/tempUserId, event name, arbitrary `extra`, commit hash, deviceModel, OS/app version → `/api/event` or `/api/batchevents`. ~200 call sites. **No PostHog SDK exists — the filename is a misnomer.** | A I W S | R | gut to no-op |
| 2 | `src/utils/posthog.ts:17-37` `track()` | Named conversion events → `window.gtag` (GA4) + `window.rdt` (Reddit pixel) | W S | R | gut |
| 3 | `src/utils/posthog.ts:39-46` `lgDebug()` | Same as `lg`, targeted at one hardcoded user id | all | R | gut |
| 4 | `src/utils/log.ts:12-56` `LogUtils_log()` | userId, action, **full affiliates map**, subscription entitlements, referrer, landingPage → `/api/log` (`credentials:"include"`) | A I W | R | gut |
| 5 | `src/api/service.ts:764-776` `Service.postEvent` | HTTP transport for `lg()`. Only suppression is `?nosync=true` (unavailable on native) | all | R | gut body |
| 6 | `src/utils/eventManager.native.ts:100-137,245` | MMKV-backed batch uploader → `${__API_HOST__}/api/batchevents`. `initIfNeeded()` runs at **module import** (30s timer + AppState listener). **Retains 1000 failed events forever and uploads them when connectivity returns** — offline does not stop it, it defers it | A I | R | replace with `eventManager.ts` body |
| 7 | `src/ducks/thunks.ts:256-260` `Thunk_postevent` | Front door to `lg()`, ~60 call sites. **Not gated by `state.nosync`** | all | R | dies with `lg` |
| 8 | `src/ducks/thunks.ts:320-334` `Thunk_log` | Front door to `LogUtils_log`, ~20 call sites. Gated by `state.nosync` only | all | R | dies with `LogUtils_log` |
| 9 | `src/utils/clickTracking.tsx:7-23` `useTrackClick` | **Every tap**: dispatches `Thunk_postevent("click-…")` + `Thunk_log(lsClass)`. 14 consumer components | all | R | return stable no-op |
| 10 | `src/components/workout.tsx:386` | `JSON.stringify(props.progress)` — **the complete workout** (exercises, sets, reps, weights, notes) as an event `extra` | all | R | delete call |
| 11 | `src/watch/index.ts:515-516` + 14 more sites | Full workout JSON + set-by-set interaction stream | I | R | dies with `lg` |
| 12 | `src/utils/appAttribution.native.ts:24-31,39,47` | **Device hardware model** (`Build.MODEL` / `utsname.machine`) spread into every event | A I | C | drop `deviceModel` |
| 13 | `src/components/inputNumber2.native.tsx:381` | `focus-nm-<field>` on **every numeric-input tap** (weight/reps/RPE) — finest-grained telemetry in the APK. *Found only by the critic* | A I | R | dies with `lg` |
| 14 | `src/components/inputNumber2.tsx:274,277,531,589-590` | Keyboard probe: session id, **inferred frustration signal** (`kbd-frustration-close` with outside-tap counts), DOM tagName + first 60 chars of className. *Critic* | W | R | dies with `lg` |
| 15 | `src/components/menuItemEditable.tsx:46` | `menu-item-edit-<setting>` on **every settings change**. *Critic* | all | R | dies with `lg` |
| 16 | `src/utils/plannerDispatch.ts:11-53` | **A whole program-editor telemetry table**: 15 lens `desc` → `ls-program-*` via `Thunk_log`, incl. per-keystroke text edits (session-deduped). *Critic* | all | R | delete `PlannerDispatch_logEditAction` body |
| 17 | `src/components/editProgram/screenProgram.tsx:132,173,227` | `ls-program-open`, `ls-program-exercise-picker`, `ls-program-tab-*`. *Critic* | all | R | dies with `Thunk_log` |
| 18 | `src/components/editProgram/editProgram.tsx:186,197,207,217` | `ls-program-mode-*`. *Critic* | all | R | dies with `Thunk_log` |
| 19 | `src/components/screenSubscription.tsx:473,492,510,596,618` | Purchase funnel: `start/keep/switch-subscription-*`. *Critic* | all | R | dies with `lg` |
| 20 | `src/navigation/modals/NavModalProgramInfo.tsx:39,63` | `program-info-open`, `program-clone` with program id. *Critic* | all | R | dies with `lg` |
| 21 | `src/navigation/modals/NavModalExercisePicker.tsx:176,178` | `workout-add-exercise` (count), `workout-swap-exercise` mid-workout. *Critic* | all | R | dies with `lg` |
| 22 | `src/utils/subscriptions.ts:54,57` | `same-apple-receipt` / `new-apple-receipt`. *Critic* | I | R | dies with `lg` |
| 23 | `src/ducks/reducer.ts:400-410` | **Complete list of the user's program ids** + serialized recent reducer actions with lens `desc`. *Critic* | all | R | dies with `lg` |
| 24 | `src/ducks/reducer.ts:555-570` | History-deletion detector: old/new history lengths + triggering action. *Critic* | all | R | dies with `lg` |
| 25 | `src/models/versionTracker/versionTrackerUpdateVersions.ts:194-201` | Lens path + collection size deltas during sync merge. *Critic* | all | R | dies with `lg` |
| 26 | `src/models/storage.ts:105` | `ls-corrupted-storage` with `JSON.stringify(lastActions)` | all | R | dies with `lg` |
| 27 | `src/utils/sync.ts:70` | `duplicate-programs` with **user-authored program names** | all | R | dies with `lg` |
| 28 | `src/utils/indexeddb.ts:15,66,87,183,191,194,203` | Storage key names + user id on **routine reads**. **WEB ONLY** — `indexeddb.native.ts` has no `lg` | W S | R | dies with `lg` |
| 29 | `src/utils/persistence.ts:238,253,292,396` | Persistence health + raw error strings | all | R | dies with `lg` |
| 30 | `src/utils/asyncQueue.ts:120-123` | Mirrors every internal queue log line to `lg()` | all | R | dies with `lg` |
| 31 | `src/models/hearAboutUs.ts:47,84,88,92` | **User-typed free-text** "how did you hear about us" answer → `/api/log` | all | R | dies with `Thunk_log` |
| 32 | `src/ducks/thunks.ts:584,601,622-636,661,711` | Apple/Google Health sync events (metadata, not values) | A I | R | dies with `lg` |
| 33 | `src/ducks/thunks.ts:1338-1356` `Thunk_maybeRequestReview` | `request-review` event + Play In-App-Review IPC (pulls `play-services-base`). *Critic* | A I | R | delete |
| 34 | `src/App.native.tsx:452,462` | `wake` / `sleep` lifecycle beacons on every foreground/background | A I | R | delete |
| 35 | `src/ducks/reducer.ts:193` | `ls-initialize-user` — **first-ever-launch phone-home** | all | R | dies with `LogUtils_log` |

### 2.2 Performance telemetry

| # | Where | What leaves | Plat | Sev | Action |
|---|---|---|---|---|---|
| 36 | `src/utils/perfSampling.ts:11,15,16` | `TIER1_RATE = 1.0` → **100% of production sessions** emit the scorecard. `TIER2_RATE = 0`, `KILL_SWITCH = false` | A I | C | see plan §7 P4 |
| 37 | `src/utils/perfScorecard.native.ts:107-136` | Per-screen: name, dwell time, frame/jank stats, worst reducer action `desc`, JSON of surrounding actions, **plus `history_record_count` and `program_count`** (`src/App.native.tsx:333-338`) | A I | R | delete `.native` |
| 38 | `src/utils/perfTracker.native.ts:31-52` | Tier-2 NDJSON → `/api/_dev/perf`: nav traces, screen names, component names, `UpdateState` desc strings, memo labels | A I | R | delete `.native` |
| 39 | `src/utils/perfSetCompleteProbe.ts:6,122-143` | Shipped "TEMP DIAGNOSTIC" targeting **two hardcoded production user ids**; per-tap React commit/render breakdown + changed prop key paths | all | R | make inert |
| 40 | `src/utils/usePerfWhyRender.ts:18-51` | Deep prop-diff **key paths** inside workout/exercise/graph props | all | R | dies with #39 |
| 41 | `src/utils/perfLongTasks.native.ts:23-31,66-90` | Long-task duration + **last 5 dispatched actions with `desc`** | A I | R | delete `.native` |
| 42 | `perfFrameCallback / useScreenPerf / usePerfRenderCount / usePerfRenderTrace / usePerfScrollMarkers` (`.native.ts` each) | frame windows, screen marks, component render counts, scroll interaction traces | A I | R | delete each `.native` |
| 43 | `src/utils/useTimedMemo.ts:9-27` | Memo labels + durations (18 call sites, **not** platform-split) | all | R | gate off |
| 44 | `src/ducks/reducer.ts:590-608,613-633` | `perf-persist` (storage byte size, shard names, write timings), `ls-persistence-save-error`, per-action timing | all | R | dies with `lg`/#39 |

### 2.3 Rollbar (crash reporting) — three independent installs

| # | Where | What leaves | Plat | Sev | Action |
|---|---|---|---|---|---|
| 45 | `src/App.native.tsx:117-133` | **JS client, `captureUncaught` + `captureUnhandledRejections`, no `enabled` gate.** Every JS exception + stack (source-map-matched) + device attrs → `api.rollbar.com` | A I | R | delete client, keep inert global |
| 46 | `android/…/MainApplication.kt:63` | **Native JVM SDK**, installs an uncaught-exception handler in `Application.onCreate` before the RN bridge. Independent of #45 | A | R | delete line + import (line 23) |
| 47 | `src/utils/rollbar.ts:108-136` `RollbarUtils_config.transform` | **THE WORST LEAK.** Serializes the entire `IState` (all programs, full history, settings, email) + last 31 actions + validation errors, compresses, POSTs to `/api/exception` (persisted to S3). **Web/SSR only today** — the native shim at `App.native.tsx:143-148` silently drops `transform` | W S | R | delete `RollbarUtils_config` |
| 48 | `src/utils/rollbar.ts:53-82,141-143` `RollbarUtils_load` | Direct `fetch` to `api.rollbar.com` with a token; installed as `window.loadRollbar` | W | R | delete |
| 49 | `src/utils/rollbar.ts:95` | `enabled: __ENV__ === "production" \|\| "prod-lambda" \|\| "android"`. **DECOY** — on native the shim ignores it, so Rollbar is on in *every* Android build incl. debug | all | C | irrelevant after #45 |
| 50 | `src/index.html:41-51`, `src/record.html:24-34`, `src/components/page.tsx:260,324-343` | Inline browser shim + token, loads `rollbar.min.js` from `cdn.rollbar.com` on every page | W S | R | delete blocks |
| 51 | `src/App.native.tsx:400`, `src/ducks/thunks.ts:2383` | `Rollbar.configure({person:{id,email}})` — attaches **user id or anonymous `tempUserId` + email** to every report | A I W | R | delete |
| 52 | `src/App.native.tsx:98-115` | `NativeModules.RollbarReactNative.deviceAttributes()` device fingerprint | A I | R | delete |
| 53 | ~15 `Rollbar.error(...)` sites — `thunks.ts:1358,1382,1397,1410,1732,1817,2360-2363`; `index.tsx:20,65,75,96`; `hydrate.ts:12`; `app.tsx:359,380`; `storage.ts:107`; `screenErrorBoundary.tsx:34`; `workout.tsx:505`; `parser.ts:249`; `log.ts:52`; `ota.native.ts:42,45` | error text + stacks. **9 of these are UNGUARDED** (no `typeof Rollbar` check) — deleting the global without replacing it turns caught errors into fresh `ReferenceError`s | all | C | install inert global |
| 54 | `lambda/index.ts:3569-3584,3800-3807,3972`, `lambda/streamingHandler.ts:195-209,263`, `lambda/utils/log.ts:45-53` | Server-side Rollbar; **every server log line becomes a Rollbar breadcrumb** carrying paths, user ids, UAs | V | R | self-host only |
| 55 | `lambda/index.ts:3381-3414` `/api/exception` | Receives and **durably stores the full-IState dumps in S3** | V | R | self-host only |
| 56 | `ios/Liftosaur/AppDelegate.swift:6,37-41`; `ios/Podfile:20-22,100-111`; `ios/Shared/Settings.swift:21-26` | iOS native Rollbar + a **third, dead-but-committed access token** | I | R | delete |
| 57 | `uploadsourcemaps.sh:3,28-37`, `scripts/uploadRnSourcemaps.sh:5` | Uploads sourcemaps to `api.rollbar.com` at build time. **`npm run build` hard-fails without `ROLLBAR_POST_SERVER_ITEM`** | W A I | R | delete + unwire from `package.json:29` |

### 2.4 Native crash/exit telemetry (NOT Rollbar — a second channel)

| # | Where | What leaves | Plat | Sev | Action |
|---|---|---|---|---|---|
| 58 | `android/…/eventreporter/ApplicationExitInfoReader.kt:12-42` | `getHistoricalProcessExitReasons`: crash/ANR/OOM reason, exit status, importance, **kernel description string**, process name, timestamps | A | R | delete file |
| 59 | `android/…/eventreporter/EventReporterTombstone.kt:16-33` | Cross-launch "was the last shutdown a kill?" flag. `markGracefulTermination` has **no caller**, so every restart reports `killed` | A | R | delete |
| 60 | `android/…/eventreporter/EventReporterDispatcher.kt:6-46` | 256-event native buffer replayed into JS once JS subscribes — guarantees pre-JS crash data reaches the network | A | R | delete |
| 61 | `android/…/MainApplication.kt:67-80` `onTrimMemory` | Memory-pressure levels — **pure instrumentation, no product function** | A | R | delete override |
| 62 | `src/utils/eventManager.native.ts:276-301` + `src/App.native.tsx:403-418` | Subscribes native telemetry → `lg()`; emits `rn-app-restart` with the termination reason | A I | R | dies with #6 |
| 63 | `ios/Liftosaur/LiftosaurEventReporterImpl.swift:39-41,102-188` | MetricKit: `ios-crash-diagnostic` (termination reason, exception type, signal), `ios-exit-metrics`, `ios-memory-metrics`, `ios-excessive-disk-write` | I | R | strip reporting paths |
| 64 | `ios/LiftosaurWatch/Engine/WatchCrashReporter.swift:226-248` | Crash report + 32KB log tail + memory footprint + **`identifierForVendor`** (persistent device id) → `/api/watchcrashreport` | I | R | delete method |
| 65 | `ios/Shared/EventManager.swift:37,52,260-262`; `WatchEventManager.swift:10-36` | Native batch queue → `/api/batchevents` (6 Swift callers) | I | R | inert `sendEvents` |
| 66 | `ios/Shared/Logger+Extension.swift:229-265` | `RemoteLogManager` → `/api/debuglogs`. Currently gated off (`remoteLoggingEnabled = false`, lines 14/16) but live code | I | R | delete |

### 2.5 AppsFlyer / attribution / advertising

| # | Where | What leaves | Plat | Sev | Action |
|---|---|---|---|---|---|
| 67 | `src/utils/analytics.native.ts:1-175` | Full SDK: `initSdk` (**dev key hardcoded**), install-conversion listener, deferred deep links, `setCustomerUserId` (binds even the **anonymous tempUserId**), `af_add_to_cart` (workout finish), `af_complete_registration`, `af_purchase` (revenue/currency/product id) | A I | R | overwrite with `analytics.ts` body |
| 68 | `package.json:223` `react-native-appsflyer` | Autolinked → `com.appsflyer:af-android-sdk` + **`com.android.installreferrer:installreferrer:2.2`** (Play install referrer). Its own manifest **re-injects `AD_ID`, `INTERNET`, `ACCESS_NETWORK_STATE`** at merge time | A I | R | remove dep |
| 69 | `android/…/AndroidManifest.xml:18` | `com.google.android.gms.permission.AD_ID` — **GAID access**. Deleting this alone is insufficient while #68 exists | A | R | delete + remove dep |
| 70 | `android/…/AndroidManifest.xml:50` | `com.appsflyer.FacebookApplicationId` — links installs to a Meta app id | A | R | delete |
| 71 | `ios/Liftosaur/Info.plist:72-73` | `NSAdvertisingAttributionReportEndpoint = appsflyer-skadnetwork.com` — **iOS itself posts, no app code involved** | I | R | delete |
| 72 | `ios/Liftosaur/Info.plist:74-276` | **50 `SKAdNetworkItems`** ad-network postback ids | I | R | delete array |
| 73 | `ios/Liftosaur/SceneDelegate.swift:4,63,71` | Every opened URL + universal link handed to `AppsFlyerLib` **before** the app's own routing | I | R | delete |
| 74 | `ios/Liftosaur/AppDelegate.swift:7,43` | `GoogleAdsOnDeviceConversion.setFirstLaunchTime` — Google Ads install attribution | I | R | delete + `ios/Podfile:27` |
| 75 | `src/utils/platform.ts:39-101` `Platform_onelink` | Builds `liftosaur.onelink.me` URLs with `utm_*`, `pid`, `c`, `af_channel`, `af_ad`, `af_adset`, `deep_link_value` | W S | R | return plain store URL |
| 76 | `src/App.native.tsx:363-387` | Boots AppsFlyer, writes `mediaSource_campaign` into **`storage.referrer` / `storage.landingPage` — part of the synced document** | A I | R | delete effect |
| 77 | `src/components/app.tsx:268-276` | Second attribution ingress via the legacy WebView `postMessage` | W A I | R | delete branch |
| 78 | `lambda/index.ts:470-485,3909` `/api/adattr` | Dumps raw SKAdNetwork postbacks into S3 | V | O | self-host only |
| 79 | `ios/Liftosaur/PrivacyInfo.xcprivacy:45-49` | Declares `NSPrivacyTracking=false` + **empty** collected-data array while shipping AppsFlyer + Google Ads + 50 SKAdNetwork ids. **The privacy manifest is not a trustworthy inventory** | I | i | becomes accurate after removal |

### 2.6 Google Analytics / Reddit pixel / consent (web + SSR only — **zero bytes in the APK**)

| # | Where | What leaves | Plat | Sev | Action |
|---|---|---|---|---|---|
| 80 | `src/components/page.tsx:233-251` | GA4 `G-98XGEN6RQK` gtag.js on **every** SSR page | S W | R | delete |
| 81 | `src/index.html:58-79` | Same GA4 block in the `/app` shell, with `lftConsentConfig={showBanner:false,gtagOnly:true}` — **no banner ever appears in the app** | W | R | delete |
| 82 | `src/consent/trackers.ts:25-50` | Reddit ads pixel from `redditstatic.com`, `rdt("init","t2_hoob2")`, `PageVisit` | W S | R | delete dir |
| 83 | `src/consent/trackers.ts:52-77` | `lft_landing` first-party attribution cookie (12mo, `.liftosaur.com`) + UTM → localStorage | W S | R | delete |
| 84 | `src/consent/consent.ts:51-76` | Unconditional `fetch("/api/geo")` on every uncached page load | W S | R | delete |
| 85 | `src/consent/consent.ts:78-91` | **Outside the EEA both analytics AND advertising default to ON**, no banner | W S | R | delete |
| 86 | `src/consent/consentBanner.ts:140-202`, `src/consent/consentEntry.ts`, `webpack.config.js:183` | Banner UI + the `consent` webpack entry that emits `/consent.js` | W S | R | delete |
| 87 | `src/components/footerPage.tsx:77-86` | "Privacy Settings" link calling `window.lftConsent.open()` | W S | C | delete link |
| 88 | `src/types/window.d.ts:34-68`, `lambda/types/window.d.ts:34-63` | `gtag`/`rdt` declarations incl. an `IRedditPixelCustomData` shape with **`email`, `phoneNumber`, `externalId`, `idfa`, `aaid`** fields. **Both copies must be edited** or one tsconfig breaks | W S | C | delete decls |
| 89 | `src/index.tsx:44-46` | Registers `/webpushr-sw.js`. **NOT a vendor SW** — `src/webpushr-sw.ts` is a plain cache-first service worker and an *offline enabler*. Do not delete it while chasing the name | W | i | keep |

### 2.7 SSO / auth (removal required by the anonymous-only goal)

| # | Where | What leaves | Plat | Sev | Action |
|---|---|---|---|---|---|
| 90 | `src/utils/signIn.native.ts:1-129` | Google via Play Services; **Apple on Android is a WebView OAuth trip through `appleid.apple.com` redirecting via `www.liftosaur.com/appleauthcallback-mobile.html`** — i.e. Liftosaur's server MITMs the Apple token | A I | R | overwrite with `signIn.ts` body |
| 91 | `src/App.native.tsx:181,272-276` | `GoogleSignin.configure` at **module scope**, runs on every launch before any UI | A I | R | delete |
| 92 | `package.json:189,179,233,234` | `@react-native-google-signin` (→ `play-services-auth`), `@invertase/react-native-apple-authentication`, `react-native-inappbrowser-reborn`, `react-native-keychain` (**silently adds `USE_BIOMETRIC` + `USE_FINGERPRINT` to the merged manifest** — *critic*) | A I | R | remove deps |
| 93 | `ios/Podfile.lock:21-40` | Transitive Google stack from GoogleSignin: `AppAuth`, **`AppCheckCore` (Firebase App Check)**, `GTMAppAuth`, `GTMSessionFetcher`, `GoogleUtilities`, `PromisesObjC`. *Critic* | I | R | dies with #92 |
| 94 | `android/…/AndroidManifest.xml:62-67` | `com.liftosaur.www://apple-callback` deep link | A | R | delete filter |
| 95 | `src/index.html:35-39`, `src/components/page.tsx:228-232` | Apple SSO SDK from `appleid.cdn-apple.com` on **every page load**, even for users who never sign in | W S | R | delete |
| 96 | `src/utils/appleAuth.ts`, `src/utils/googleAccessToken.ts`, `src/googleauthcallback*.html` | Web OAuth shims | W S | R | delete |
| 97 | `src/ducks/thunks.ts:2374-2454` `handleLogin` | On a new user, `service.postDebug(oldUserId, JSON.stringify(window.state))` — **uploads the entire previous anonymous state plus the new email** | all | R | delete |
| 98 | `lambda/dao/appleAuthTokenDao.ts`, `googleAuthTokenDao.ts` | **Write-only** stores retaining raw Apple/Google identity tokens in DynamoDB with no reader | V | R | self-host only |
| 99 | `ios/Liftosaur/Info.plist:26-39`, `Liftosaur.entitlements:5-8` | Google client id + reversed URL scheme; Apple Sign-In entitlement | I | R | delete |

### 2.8 OTA / remote code

| # | Where | What leaves | Plat | Sev | Action |
|---|---|---|---|---|---|
| 100 | `android/…/lftupdater/LftUpdater.kt:22,55-126`, `res/values/strings.xml:5-6` | GET `www.liftosaur.com/api/updates/manifest` with `expo-platform`/`expo-runtime-version`/`expo-channel-name` — a per-launch active-user ping — then **downloads and swaps the executing JS bundle** | A | R | stub + `DISABLE_OTA` |
| 101 | `src/utils/ota.native.ts:17-22` | `NativeLftUpdater.activeBundleId()` fires at **module import**, outside any function, regardless of `__DEV__`. `DISABLE_OTA` does **not** stop this. *Critic* | A I | C | delete file → `ota.ts` |
| 102 | `android/app/build.gradle:90,129`; `MainApplication.kt:42` | `DISABLE_OTA` build flag already exists and short-circuits both the fetch and the bundle path | A | C | hardcode `true` |
| 103 | `ios/Liftosaur/Info.plist:281-282`, `LftUpdater.swift:8,74-95` | iOS equivalent | I | R | delete |

### 2.9 Miscellaneous network egress found in shipped code

| # | Where | What | Plat | Sev |
|---|---|---|---|---|
| 104 | `src/editor.html:7` | `<link rel="preconnect">` to **`server-production.liftosaur.workers.dev`** — a Cloudflare host no auditor listed, dead leftover, still triggers DNS+TCP+TLS. *Critic* | W | R |
| 105 | `src/internalLink.tsx:62` | `window.open("https://liftosaur.netlify.app" + href)` — a Netlify mirror. *Critic* | W S | O |
| 106 | `src/pages/main/components/hero.tsx:153`, `plannerBanner.tsx:89`, `programDetailsUpsell.tsx:50` | App Store badge hotlinked from **`tools.applemediaservices.com`** — an Apple request on every marketing page, before any consent gate. *Critic* | W S | C |
| 107 | `src/pages/programs/programDetailsHtml.tsx:41-43` | Prism CSS from `cdnjs.cloudflare.com` | W S | C |
| 108 | `src/pages/exercise/exerciseContent.tsx:583-596` | YouTube iframe API injected on mount | W S | C |
| 109 | `src/pages/programs/programPreviewPage.tsx:91-97` | Fetches program markdown from `raw.githubusercontent.com` | W S | i |
| 110 | `src/utils/imageUploader.native.ts:41-58` | User exercise photos PUT directly to an **AWS S3 presigned URL** | A I | O |
| 111 | `src/api/service.ts:926-1000`, `lambda/utils/llms/claude.ts:41-48` | AI program generation. **CORRECTION:** the network-egress auditor said OpenAI; it is **`api.anthropic.com`**. The `openai` npm package (`package.json:214`) is imported by **nothing**. *Critic* | all/V | O |
| 112 | `src/utils/features.ts:12-16` | Client-side rollout with **five real production user ids** committed in plaintext. *Critic* | all | O |
| 113 | `src/pages/planner/webviewEditor/editorHtml.generated.ts` | **NEGATIVE FINDING** — the inlined WebView editor bundle was grepped for `api/event`, `batchevents`, `api/log`, `rollbar`, `liftosaur.com`, `googletagmanager`, `redditstatic`: **zero matches**. Clean. *Critic* | A I | i |
| 114 | `package-lock.json` | **NEGATIVE FINDING** — swept for sentry/amplitude/mixpanel/segment/branch/adjust/firebase/crashlytics/bugsnag/datadog/newrelic/logrocket/onesignal/braze/singular/kochava/posthog/matomo/plausible/heap/fullstory/hotjar: only `text-segmentation` (false positive). **AppsFlyer + Rollbar are the only third-party JS telemetry vendors.** *Critic* | all | i |

### 2.10 Server-side receivers (relevant only if self-hosting the Lambda)

`/api/event` (`lambda/index.ts:3330-3348`) · `/api/batchevents` (`:2030-2090`) · `/api/log` (`:1966-1999`) ·
`/api/geo` (`:2022-2028`) · `/api/exception` (`:3381-3414`) · `/api/debug` + `/api/debuginfo` (`:839-886`) ·
`/api/watchcrashreport` (`:952-965`) · `/api/debuglogs` (`:967-984`) · `/api/adattr` (`:470-485`).
`ExceptionDao.storeStorages` and `DebugDao.storeError` are **dead code with no callers**.

---

## 3. Third-party hosts contacted

**Liftosaur-owned:** `api3.liftosaur.com` · `www.liftosaur.com` · `liftosaur.com` ·
`streaming-api.liftosaur.com` · `liftosaur.onelink.me` (AppsFlyer redirector) ·
`server-production.liftosaur.workers.dev` (dead preconnect) · `liftosaur.netlify.app`

**Telemetry / attribution:** `api.rollbar.com` · `cdn.rollbar.com` · `rollbar.com` ·
`*.appsflyer.com` · `appsflyer-skadnetwork.com` · **50 distinct `*.skadnetwork` endpoints**
(`ios/Liftosaur/Info.plist:74-276`) · `www.googletagmanager.com` · `www.google-analytics.com` ·
`www.redditstatic.com` · Google Ads on-device conversion endpoints

**SSO:** `accounts.google.com` · `openidconnect.googleapis.com` · `www.googleapis.com` ·
`appleid.apple.com` · `appleid.cdn-apple.com`

**Assets / CDN:** `tools.applemediaservices.com` · `cdnjs.cloudflare.com` · `www.youtube.com` ·
`img.youtube.com` · `raw.githubusercontent.com` · `tools.google.com` (GA opt-out link) ·
`*.s3.amazonaws.com` (presigned upload URLs)

**Server-side (self-host only):** `api.anthropic.com` · `api.openai.com` (present, unwired) ·
TikTok Open SDK endpoints

**Build-time only:** `artifact.bytedance.com` (TikTok Maven), Gradle wrapper download

**Link-only, no script or pixel (safe):** reddit.com, facebook.com, instagram.com, discord.com/gg,
x.com, github.com, apps.apple.com, play.google.com, en.wikipedia.org, thefitness.wiki

---

## 4. Committed secrets (locations only — values withheld)

| File:line | What |
|---|---|
| `src/App.native.tsx:118` | Rollbar client access token |
| `src/index.html:43` | Rollbar client access token (same value) |
| `src/record.html:26` | Rollbar client access token (same value) |
| `src/components/page.tsx:327` | Rollbar client access token (same value) |
| `android/…/MainApplication.kt:63` | Rollbar client access token (same value) |
| `lambda/index.ts:3570` | Rollbar **server** access token |
| `lambda/streamingHandler.ts:196` | Rollbar **server** access token (same value) |
| `ios/Shared/Settings.swift:21` | Third, legacy Rollbar token — **unreferenced anywhere in `ios/`** |
| `src/utils/analytics.native.ts:6` | AppsFlyer dev key |
| `src/utils/analytics.native.ts:7` | Apple App Store app id |
| `src/App.native.tsx:273,274` | Google OAuth web + iOS client ids |
| `src/utils/googleAccessToken.ts:20` | Google OAuth web client id |
| `ios/Liftosaur/Info.plist:39` | Google OAuth iOS client id (`GIDClientID`) |
| `src/utils/appleAuth.ts:44`, `src/utils/signIn.native.ts:21`, `src/components/screenAccount.tsx:110` | Apple Sign-In service id |
| `src/index.html:59,77`, `src/components/page.tsx:233,249` | GA4 measurement id |
| `src/consent/trackers.ts:48` | Reddit ads pixel id |
| `src/components/page.tsx:254`, `android/…/AndroidManifest.xml:50` | Facebook application id |
| `android/…/share/LiftosaurShareModule.kt:26`, `ios/Liftosaur/Info.plist:52` | TikTok client keys (release + debug) |
| `src/utils/features.ts:15` | **Five real production user ids** |
| `src/utils/perfSetCompleteProbe.ts:6` | **Two real production user ids** targeted by a shipped probe |
| `wrangler.toml:3,29,10-19,22-27` | Cloudflare account id, zone id, **13 KV namespace ids** incl. prod user/token/program stores |
| `liftosaur-cdk/liftosaur-cdk.ts:305,308,488,494,1205-1206,1244` | AWS account id ×6, Secrets Manager ARNs (with suffixes), ACM cert ARNs, CodeConnections ARN |
| `openai-apps-challenge:1` | Bare 43-char domain-verification token |
| `android/keystore.properties:2` | Upstream author's keystore password — **do not reuse; generate your own** |

> All five copies of the client Rollbar token are the same value; the two server copies are a second
> value. **Treat all of them as leaked and never reuse them.**

---

## 5. Auth today vs. anonymous-only

### How it works now

* **Anonymous is the default and it already works fully.** `Storage_getDefault()` mints
  `tempUserId: UidFactory_generateUid(10)` locally (`src/models/storage.ts:172`); `buildState`
  sets `user: undefined` (`src/models/state.ts:193-216`). No network is involved in having an account.
* `state.user` is **always `undefined` at boot** (`src/ducks/reducer.ts:179`) and is only re-established
  by the startup `Thunk_sync2({force:true})` round-trip via the `.liftosaur.com` session cookie.
  **A "signed-in" user is already anonymous-equivalent while offline.**
* Persistence key is `liftosaur_${user?.id || tempUserId}` (`src/ducks/reducer.ts:588-595`) — MMKV.
* **Four** sign-in paths, not two: Google, Apple, email+password (fully implemented client *and*
  server), and a dev-only `forceuseremail` Google backdoor (`Thunk_debugTestLogin`,
  `src/ducks/thunks.ts:2051-2087`; server gate at `lambda/index.ts:1205-1210`).
* Sign-out is **non-destructive**: `Logout` only clears `state.user` and `storage.email`
  (`src/ducks/reducer.ts:778-779`). Local data survives.
* An account buys exactly six things: cloud sync/backup, the public profile page, prettier share
  short-links, public-API keys, remote account deletion, and the Apple Watch bearer token.

### What changes

Delete the two logged-out sign-in UIs (`src/components/screenAccount.tsx:197-221` — the Settings screen
in the APK — **and** `src/components/account.tsx:280-397`, which `NavModalAccount` renders inside the
native app and SSR uses for `/login`; editing only the first leaves the buttons reachable). Delete the
"I have an account" onboarding button (`src/components/screenFirst.tsx:115-124`), the signup nag
(`Thunk_maybeRequestSignup`, `src/ducks/thunks.ts:1363-1385` + `NavModalSignupRequest.tsx`), the four
sign-in thunks + `handleLogin`, the SSO leaf modules, and the four native deps. Keep
`Thunk_createAccount` / `Thunk_switchAccount` / `Thunk_deleteAccount` untouched — that *is* the
anonymous multi-account system.

### What is lost

| Lost | Replacement |
|---|---|
| Google / Apple / email sign-in | Local anonymous `tempUserId`; the existing offline multi-account switcher |
| Cross-device cloud sync | `ImportExporter_exportStorage` (`src/ducks/thunks.ts:1593` → `Exporter_toFile`) — JSON export/import via the Android share sheet. **Surface this prominently in Settings; it becomes the only backup.** |
| Public profile page + share link | none (server feature) |
| API keys screen / MCP | none (server feature) |
| Pretty short share links | `Program_exportProgramToLink` (`src/models/program.ts:1219-1226`) already produces a self-contained link, and `Thunk_generateAndCopyLink` already falls back to it on error |
| Universal-link import of `/p/<id>` | Self-contained `?data=` links still decode locally |

### Trap

`Thunk_logOut` is called as the local-reset primitive by `Thunk_createAccount` (`:1899`),
`Thunk_deleteAccountRemote` (`:1931`) and `Thunk_switchAccount` (`:1946`). **Rewrite it, do not delete
it**, and make sure its `cb` still fires or account create/switch hangs.

---

## 6. Offline-mode gap list

| # | Blocker | File:line | Fix |
|---|---|---|---|
| O1 | **FATAL — infinite boot spinner.** If local storage fails validation, `getInitialState` `await`s `service.getStorage()` (which has no try/catch, `src/api/service.ts:700`) then `service.postDebug()`. Offline it rejects, and `load()` in `App.native.tsx:770` has **no `.catch`**, so `initialState` stays null and the bare `ActivityIndicator` (`:774-784`) spins forever with no timeout, error or retry | `src/ducks/reducer.ts:141-155`; `src/App.native.tsx:761,770,774-784` | Wrap the remote-recovery branch in try/catch → `errors.corruptedstorage = {userid, backup:false, confirmed:false, local:true}` + `Storage_getDefault()`. Add `.catch(...)` to `load()`. **Also reachable from `Thunk_createAccount:1900`, `Thunk_switchAccount:1952`, `Thunk_logOut:2013`, not just cold start** (*critic*) |
| O2 | **Built-in program catalog is a runtime fetch.** `Thunk_fetchPrograms` GETs `${__HOST__}/programdata/index.json` + one JSON per program. `programdata/` is a build artifact copied **only into the web dist** (`webpack.config.js:370-371`) — never into the Metro bundle. Offline `state.programsIndex` stays `[]` | `src/ducks/thunks.ts:1532-1564`; `src/api/service.ts:901-909` | Extend `scripts/build-programs.ts` to emit `src/generated/builtinProgramsData.ts`; add a `builtinPrograms.ts` / `.native.ts` pair so web keeps fetching and native reads the bundle |
| O3 | Empty catalog renders **"No programs found with selected filters"** — blames the user's filters for a failed fetch | `src/components/builtinProgramsList.tsx:119-123` | Distinguish "catalog unavailable" from "no results" |
| O4 | **All ~730 exercise images are remote** (365 small + 364 large). `imageCache.native.ts` only warms from a *previous successful online* view, so a never-online install shows spinners then "Error fetching the exercise image" | `src/models/exerciseImage.ts:765-784`; `src/utils/imageCache.native.ts:16-64`; `src/components/exerciseImage.tsx:53-92` | Download once at build time into `android/app/src/main/assets/`; remap in `hostConfig.native.ts` (§7 P6) |
| O5 | **~35 illustrations remote**: onboarding program-select/units/equipment/plates, 21 tour PNGs, subscription hero, share backgrounds. `ImagePreloader` caches **in memory only** — empty on every cold start | `src/utils/imagePreloader.native.tsx:6-37`; `screenProgramSelect.tsx:76-81`; `tourConfigs.ts:28-33` | Copy from the repo's `images/` into Android assets; simplify `ImagePreloader` |
| O6 | `HostConfig_resolveUrl` rewrites every `/...` path to `https://www.liftosaur.com` and **falls back to that host even if `__HOST__` is undefined** — nulling the global silently sends traffic to production | `src/utils/hostConfig.ts:3-19` | New `hostConfig.native.ts` resolving to `asset:/...` |
| O7 | **Every storage mutation dispatches a sync**, which retries 3× then writes `"Sync failed"` into `state.loading` → persistent red banner | `src/ducks/reducer.ts:396-397`; `thunks.ts:722-753,2299-2372`; `navbar.tsx:43-48,125-153` | Delete the `defaultOnActions` sync hook |
| O8 | Boot + every foreground dispatch `Thunk_sync2({force:true})` — `force` bypasses the `state.user != null` gate, so an **anonymous never-logged-in user syncs anyway** | `src/App.native.tsx:305,454` | Delete both dispatches |
| O9 | **Unhandled promise rejections**: `useThunkReducer` has no `.catch`, so every failed thunk rejects unhandled and (with `captureUnhandledRejections:true`) is queued for Rollbar | `src/utils/useThunkReducer.ts:27-45` | Add `.catch(console.warn)` |
| O10 | `EventManager` **persists up to 1000 failed events to MMKV and uploads them the moment connectivity returns** — offline defers rather than prevents exfiltration | `src/utils/eventManager.native.ts:100-137` | Replace with the `eventManager.ts` body |
| O11 | OTA manifest GET on every launch, plus `NativeLftUpdater.activeBundleId()` at **module import** | `src/utils/ota.native.ts:17-22,28-49`; `LftUpdater.kt:22` | Delete `ota.native.ts`; `DISABLE_OTA=true` |
| O12 | Premium can only be minted server-side, so on a serverless build graphs, both muscle screens (**hard nav redirect**, `thunks.ts:1298-1304`), rest-timer notifications, live activity, plates calculator, week insights, exercise stats and API keys are permanently locked | `src/utils/subscriptions.ts:11-18`; key sources `thunks.ts:418,481,494,2093,2195` | One line: `Subscriptions_hasSubscription` → `true` |
| O13 | `HealthPermissionsRationaleActivity` loads a **remote** privacy-policy page; renders an error page offline | `android/…/HealthPermissionsRationaleActivity.kt:21` | Point at `file:///android_asset/healthconnectprivacypolicy.html` |
| O14 | **No offline detection anywhere.** No NetInfo dep, no `navigator.onLine`, no `isOnline` state. Every failure is discovered by failing | — | Not required if all network is removed; needed only if some online features are kept |

**Already offline-clean (verified, no work needed):** MMKV persistence and the sharded save path;
anonymous `tempUserId`; the whole workout loop; program editing and both Liftoscript evaluators;
migrations; the exercise catalog (`src/models/exercise.ts`), exercise/muscle descriptions, muscle
sprites and generated grammar/docs (all bundled JS); the 5 onboarding slides + 4 SVGs
(`src/utils/bundledImages.native.ts`); the Liftoscript WebView editor (inline HTML,
`baseUrl: file:///android_asset/`); export to JSON/CSV/text; the local multi-account switcher; IAP and
subscription-verify failures (all fail-open — `src/api/service.ts:811-866` return `{result:true}` /
`{clear:false}` on **any** error).

---

## 7. Implementation plan

Ordering rule: **`npm run check` + `npm run lint` + `npm test` must pass after every phase.**
Conflicts between auditors are called out inline with the chosen resolution.

### Phase 0 — make the build work at all (before touching any code)

| # | File | Change | Risk |
|---|---|---|---|
| 0.1 | `android/gradle.properties:46` | `org.gradle.project.nodeExecutableAndArgs=/opt/homebrew/bin/node` is a macOS path → set to your node or delete the line | low; **without this `assembleRelease` cannot bundle JS** |
| 0.2 | `android/keystore.properties` | Points at `/Users/anton/.../android.keystore` which does not exist, and `lambda/scripts` is an **empty private submodule** so it can never be fetched. `build.gradle:136,149` branch on it, so **both debug and release fail**. Generate: `keytool -genkeypair -v -storetype PKCS12 -keystore liftosaur.keystore -alias liftosaur -keyalg RSA -keysize 2048 -validity 10000`, then rewrite all four keys with an **absolute** `storeFile` | low |
| 0.3 | `package.json:29` | `"build"` ends in `&& npm run upload-source-maps`, and `uploadsourcemaps.sh:17-20` `exit 1`s without `ROLLBAR_POST_SERVER_ITEM` → drop that segment | low |
| 0.4 | verify | `npm ci && npm run check && npm test` — establish a green baseline | — |

### Phase 1 — silence the transmitters (biggest win, smallest diff)

Every step keeps the exported signature; no caller changes. **Delete the now-unused imports in the same
edit** — `tsconfig.json:18` sets `noUnusedLocals`, which counts unused imports.

| # | File | Change | Risk |
|---|---|---|---|
| 1.1 | `src/utils/posthog.ts` | Gut `track` (17-37), `lgDebug` (39-46), `lg` (48-106) to no-ops. Delete lines 1-15 except a `import type { Service }` for `lg`'s 3rd param. **Silences ~200 sites.** | low — all `void`, no caller reads a result |
| 1.2 | `src/utils/log.ts` | Gut `LogUtils_log` (12-56); delete the `rollbar`/`Platform`/`UrlUtils_build`/`IEventPayload`/`EventManager_*` imports and the `declare let` block | low |
| 1.3 | `src/api/service.ts:764-776` | Gut `Service.postEvent` to `async (): Promise<void> {}`. **Keep `IEventPayload` (101-125)** — `lambda/dao/eventDao.ts`, `lambda/index.ts` and `lambda/userDashboard.tsx` depend on it | low |
| 1.4 | `src/utils/clickTracking.tsx:7-23` | Keep `ClickTrackingContext` (consumed at `App.native.tsx:694`, `app.tsx:462`); return a stable `useCallback` no-op | low |
| 1.5 | `src/utils/plannerDispatch.ts:11-53` | Gut `PlannerDispatch_logEditAction`; delete `EDIT_ACTION_BY_DESC` / `EDIT_TEXT_ACTION_BY_DESC` | low |
| 1.6 | `test/adminDebug.test.ts:181-192` | The test **asserts `lg()` DOES post** (`expect(posted).to.eql(["normaluser"])`). Delete that `it(...)` block + the `lg` import (line 18) | none |
| 1.7 | `test/health.test.ts:23-27,320-360` | Two health tests assert `/api/event` traffic as a proxy for "the sync ran". Rewrite against `MockHealthAdapter.saveWorkoutCalls` (`test/utils/mockHealthAdapter.ts:17`); delete the `postedEventNames` helper | medium-low — only real test-logic rewrite in the plan |

> **Conflict resolved.** Three auditors proposed stubbing `eventManager.native.ts` first. That is
> **wrong on its own**: `lg()` checks `EventManager_isAvailable()` and the stub returns `false`
> (`src/utils/eventManager.ts:1-3`), which makes `lg` fall through to `Service.postEvent` — it
> *reroutes* telemetry instead of stopping it. `lg()` must die first. Phase 2 then removes the queue.

### Phase 2 — remove the native SDK layer (JS side)

| # | File | Change | Risk |
|---|---|---|---|
| 2.1 | `src/utils/eventManager.native.ts` | **Overwrite** with the body of `src/utils/eventManager.ts` (verified identical exports). Kills the MMKV queue, the module-import 30s timer, the AppState listener, `/api/batchevents`, and the native-telemetry subscription. *Do not delete the file* — see trap T8 | low |
| 2.2 | `src/utils/analytics.native.ts` | **Overwrite** with `src/utils/analytics.ts`, keeping `import { Platform }` and `export const Analytics_platform = Platform.OS` (the web twin hardcodes `"web"`). All 4 call sites compile unchanged | low |
| 2.3 | `src/utils/appAttribution.native.ts` | Delete `deviceModel()` (24-31) and both `deviceModel:` entries (39, 47). **Keep `appVersion()`** — `App.native.tsx:112` reads `androidVersion` | low |
| 2.4 | `src/App.native.tsx` | Delete the `Analytics_initialize` effect (363-387, which also writes `storage.referrer`/`landingPage`), `Analytics_setUserId` (399), the `EventManager_initTelemetry` effect (403-418), and `Thunk_postevent("wake"/"sleep")` (452, 462) | medium — busy file; leave the `__HOST__` globals (38-56) alone |
| 2.5 | `src/utils/nativeWorkoutBridge.native.ts:73`, `src/ducks/thunks.ts:2397,2598-2606` | Delete the three `Analytics_track*` call sites and their imports | low |
| 2.6 | `src/components/app.tsx:268-276` | Delete the `"attribution"` postMessage branch | low |
| 2.7 | `src/ducks/thunks.ts:1338-1356` | Delete `Thunk_maybeRequestReview` and its caller `src/components/screenFinishDay.tsx` | low |

### Phase 3 — Rollbar

**Ordering is critical:** 9 call sites use the ambient `Rollbar` global with **no** `typeof` guard.
Install an inert global *before* deleting any injector.

| # | File | Change | Risk |
|---|---|---|---|
| 3.1 | `src/utils/rollbar.ts` | Delete `RollbarUtils_load` (53-82), the `window.loadRollbar` assignment (141-143), and **`RollbarUtils_config` entirely (93-139)** — its `transform` is the full-`IState` → `/api/exception` upload. **KEEP `exceptionIgnores` (26-51) and `RollbarUtils_checkIgnore` (84-91)** (imported by `lambda/index.ts:91`, `lambda/streamingHandler.ts:6`, `src/components/app.tsx:45`). ADD `RollbarUtils_installInertGlobal()` that sets `globalThis.Rollbar` to an object with `error/warning/warn/info/debug/critical/log/configure` no-ops | medium — run **both** `npm run check` and `npm run check:lambda` |
| 3.2 | `src/index.tsx:13-20,65,75,96`; `src/utils/hydrate.ts:3-12` | Replace `Rollbar.configure(RollbarUtils_config())` with `RollbarUtils_installInertGlobal()`; `console.error` for the reports; delete the 10s white-screen probe. **`index.tsx:20` and `hydrate.ts:12` are unguarded top-level calls — skipping these = instant white screen on web** | low |
| 3.3 | `src/App.native.tsx:4-5,57-133` | Delete the `rollbar-react-native` import, `rewriteRollbarFrames`, `rollbarClientAttribution`, `new RollbarClient({...})`. Replace `rollbarShim` (135-150) with `RollbarUtils_installInertGlobal()`. Delete `Rollbar.configure` at 400 | medium |
| 3.4 | `src/ducks/thunks.ts:122,2383` | Delete the `RollbarUtils_config` import and the login person-stamp. Leave the `Rollbar.error(...)` calls — they now hit the inert global | low |
| 3.5 | `src/components/app.tsx:352-403` | **Cannot rely on the inert global**: the reporting happens *inside* the Rollbar callback and also fires `service.postEvent({type:"error", message, stack, rollbar_id})`. Rewrite both handlers to `console.error`, keep the `addEventListener` wiring and the `window.replaceState` block | low |
| 3.6 | `src/models/storage.ts:107-109` | Delete the guarded `Rollbar.error(error.join("\n"), {state: JSON.stringify(data)})` — **it serializes the entire storage document**. Keep `Diagnostics_setLastValidationErrors` (106) and the `console.error`s | low |
| 3.7 | `src/components/screenErrorBoundary.tsx:34-36`; `workout.tsx:505-507`; `parser.ts:248-256`; `ota.native.ts:9-12,42,45`; `log.ts:52-54` | Replace guarded reports with `console.error`/`console.warn`. **Do not touch** the fallback UI (`screenErrorBoundary.tsx:63-96`, testIDs `screen-error-retry`/`screen-error-goback`) or `Dialog_alert` at `workout.tsx:508` — verified Rollbar-independent | low |
| 3.8 | `src/migrations/runner.ts:5-6` | Delete the `rollbar` import + `declare const Rollbar` — **never called**, pure dead coupling | low |
| 3.9 | `android/…/MainApplication.kt:23,63` | Delete the import and `RollbarReactNative.init(...)` | low — **must land in the same commit as 3.10** |
| 3.10 | `package.json:249` | Remove `rollbar-react-native`; `npm install`; `cd android && ./gradlew clean`. **Keep `rollbar` (248)** until every `import RB from "rollbar"` is gone (16 sites incl. `test/utils/mockLogUtil.ts:2`) | medium |
| 3.11 | `src/App.native.tsx:551-603` | Watch auth bridge → `NativeWatchBridge_sendNoAuthToWatch()`; delete the six `lg()` keychain events | low |
| 3.12 | `jest.config.js:4-10` + 9 inline `global.Rollbar` stubs | **`jest.config.js` is dead** (`package.json:69` runs mocha; ts-jest is not installed). The real stubs are inline in `test/{sync,syncProgress,storageCorruption,adminDebug,historySnapshot,iap,health,api,mcp}.test.ts` | low |

### Phase 4 — perf telemetry

> **Conflict resolved.** The perf auditor proposed *deleting* the nine `.native` perf modules (each has a
> verified inert `.ts` twin); the network auditor proposed only flipping `KILL_SWITCH`. **Do both, in
> this order** — deleting removes collection *and* upload with zero call-site edits, but four modules
> (`useTimedMemo`, `perfProfiler`, `perfSetCompleteProbe`, the reducer block) are **not** platform-split
> and need the gate.

| # | File | Change | Risk |
|---|---|---|---|
| 4.1 | `src/utils/perfEnabled.ts:9-34` | All three exports hard-`return false`; delete the `__DEV__ \|\| __PERF__` override (13-14) — otherwise a debug build re-enables the raw network stream — and the `PerfSampling_decide` import + memo | low |
| 4.2 | `src/utils/perfSetCompleteProbe.ts` | Make every export inert; **delete `TARGET_USER_IDS` (line 6)** — two real user ids. This also short-circuits `usePerfWhyRender.ts:21` and `perfProbeSubtree.tsx:14` | low |
| 4.3 | delete `src/utils/{perfTracker,perfScorecard,perfNavTracker,perfLongTasks,perfFrameCallback,useScreenPerf,usePerfRenderCount,usePerfRenderTrace,usePerfScrollMarkers}.native.ts` | Metro falls back to the inert `.ts` twins (all verified signature-identical). ~60 call sites untouched | low — `usePerfScrollMarkers.ts` returns a fresh handler object per render vs. the memoised native one; harmless (web has always behaved this way) |
| 4.4 | `src/utils/perfSampling.ts:11,16` | `TIER1_RATE = 0`, `KILL_SWITCH = true` | low |
| 4.5 | `test/perfSampling.test.ts:6-9` | **Asserts `PerfSampling_decideFor(0).tier1 === true`** — flip to expect `false`, or delete the suite with the module | none |
| 4.6 | `src/ducks/reducer.ts:590-608,613-633` | Delete the `lg("perf-persist")`, `lg("ls-persistence-save-error")` and Tier-2 `PerfTracker_recordEvent` blocks | low |
| 4.7 | delete `src/utils/perfTrackerStore.ts` + `test/perfTrackerStore.test.ts` | Dead after 4.3. **Keep `src/utils/perfTracker.ts`** — the test imports `IPerfEvent` from it | low |

### Phase 5 — native telemetry collectors + OTA

| # | File | Change | Risk |
|---|---|---|---|
| 5.1 | `android/…/MainApplication.kt` | Delete `LastTerminationHolder.set(...)` (62), the whole `onTrimMemory` override (67-80), and imports 4, 11, 12, 13. **KEEP `LiftosaurEventReporterPackage` (import 14, registration 35)** — see trap T9 | low |
| 5.2 | `android/…/eventreporter/LiftosaurEventReporterModule.kt` | Keep the class and all four spec overrides; make `getLastTerminationInfo` → `promise.resolve(null)`, `flushPendingTelemetry` → `promise.resolve(null)`, `getDeviceModel` → `""`. **Keep `getAppVersion`.** Delete the `init { setModule }` block, `dispatchTelemetry`, `invalidate` | low |
| 5.3 | delete `ApplicationExitInfoReader.kt`, `EventReporterTombstone.kt`, `LastTerminationHolder.kt`, `EventReporterDispatcher.kt` | Dead after 5.1-5.2. Delete in that order or Kotlin won't compile | low |
| 5.4 | delete `src/utils/ota.native.ts` | Metro falls back to `src/utils/ota.ts` (verified inert, same 4 exports). Also removes the **module-import** `activeBundleId()` call | low |
| 5.5 | `android/app/build.gradle:90` | `def disableOta = true` (hardcode; `:129` already feeds `BuildConfig.DISABLE_OTA`, which short-circuits `LftUpdater.kt:29-33` and forces `jsBundleFilePath = null` at `MainApplication.kt:42`) | low |
| 5.6 | `android/…/res/values/strings.xml:5-6` | Delete `lft_updates_manifest_url` and `lft_updates_signing_certificate`. **Must come after 5.5** | low |
| 5.7 | delete `scripts/syncUpdatesUrl.ts` + `package.json:67` | **It regex-rewrites the production hosts back into `src/App.native.tsx` and both manifests.** Silent revert footgun | low |
| 5.8 | delete `uploadsourcemaps.sh`, `scripts/uploadRnSourcemaps.sh`, `package.json:65`; `scripts/build-rn-bundle.sh:161-170` | Build-time Rollbar egress | low |

### Phase 6 — offline: assets + program catalog

| # | File | Change | Risk |
|---|---|---|---|
| 6.1 | `src/utils/offlineClient.ts` **(new)** | `export const OfflineClient_fetch: Window["fetch"] = (input) => Promise.resolve(new Response(null, {status: 503, statusText: "Offline build"}))`. **Resolve with 503, do not reject** — most call sites branch on `response.ok`/`status === 200` and have soft-fail paths (`service.ts:820,858,703`); a throw escapes the ones that don't | low |
| 6.2 | `src/App.native.tsx:282,761` | `new Service(OfflineClient_fetch)` and `getInitialState(OfflineClient_fetch, ...)`. Single backstop: even a missed dispatch site emits nothing | medium — smoke-test every screen for a stuck spinner |
| 6.3 | `src/ducks/reducer.ts:141-155` | try/catch the remote-recovery branch (**O1**) | medium — changes recovery UX for genuinely corrupt storage; `NavModalCorruptedState` already renders a "Reset and start from scratch" flow for `local:true` |
| 6.4 | `src/App.native.tsx:770` | `load().catch(err => { console.warn(err); setInitialState(buildState({})); })` | low |
| 6.5 | `src/utils/useThunkReducer.ts:31-35` | Append `.catch(err => console.warn("Thunk failed", err))` (**O9**) | low |
| 6.6 | `src/ducks/reducer.ts:396-397` | Delete the `defaultOnActions` sync hook (**O7**) | low |
| 6.7 | `src/App.native.tsx:305,454,309,310` | Delete both `Thunk_sync2({force:true})` and both `Subscriptions_cleanup*` calls. **Keep `Thunk_fetchInitial()` and `Thunk_syncHealthKit()`** (Health Connect is device-local) | low |
| 6.8 | `scripts/build-programs.ts` | Additionally emit `src/generated/builtinProgramsData.ts` with `BUILTIN_PROGRAMS_INDEX` + `BUILTIN_PROGRAMS_DETAILS` | low; **commit `src/generated/` — unlike `programdata/` it is tracked** |
| 6.9 | `src/utils/builtinPrograms.ts` + `.native.ts` **(new)** | Web variant keeps today's two `service.*` calls; native returns the generated data. Keeps the ~1MB blob out of the web bundle | low |
| 6.10 | `src/ducks/thunks.ts:1532-1564` | `Thunk_fetchPrograms` calls `BuiltinPrograms_load(env.service)` (**O2**) | low |
| 6.11 | `src/components/builtinProgramsList.tsx:119-123` | Honest empty state (**O3**) | low |
| 6.12 | `scripts/download-exercise-images.ts` **(new)** | One-shot, run **online once** on the build machine: iterate `Exercise_allExpanded({})`, resolve via `ExerciseImageUtils_url`, download ~729 PNGs into `android/app/src/main/assets/externalimages/exercises/...`. Optionally pngquant | medium — **adds ~40-90MB to the APK**; see Q2 |
| 6.13 | `android/app/src/main/assets/images/` | Copy the ~35 illustrations already in the repo's `images/` (dino*, tour PNGs, slides, subscriptionhero, icon512, workoutshare*bg, *_subs). Script it as `scripts/copy-android-assets.sh` | low |
| 6.14 | `src/utils/hostConfig.native.ts` **(new)** | Mirror `hostConfig.ts`'s exports; return `path` unchanged when it doesn't start with `/`, else `asset:${path}` on Android. **THE choke point — 12 native consumers, zero call-site edits** | **medium — verify `asset:/` resolves in `<Image source={{uri}}>` on RN 0.84 Fabric/Fresco before committing.** Fallback: a generated `require()` map like `src/utils/bundledImages.native.ts` |
| 6.15 | `src/utils/imagePreloader.native.tsx:6-37` | Delete `fetchAsDataUri` and the in-memory cache; `ImagePreloader_uri` → `HostConfig_resolveUrl`; `preload` → no-op returning `true`. Keep all signatures (6 callers) | low |
| 6.16 | `src/utils/imageCache.native.ts:16-64` | Early-return from both entry points unless the URL starts with `http` — otherwise `asset:/` URIs get hashed into non-existent `file://` paths | low |
| 6.17 | `src/components/exerciseImage.tsx:165-170` | Replace "Error fetching the exercise image" with the neutral "No exercise image" placeholder used at 154-156 | low |
| 6.18 | `src/components/programShareOutput.tsx:153` | The only unconditional native `SvgUri` → `SvgXml` + `BundledImages_svgXml("/images/logo.svg")` (already bundled), matching `historyRecordsNullState.tsx:13-17` | low |
| 6.19 | `src/utils/liveActivityManager.ts:16,97` | `UrlUtils_build(url, __HOST__)` → `HostConfig_resolveUrl` so native never receives a production URL | low |
| 6.20 | `android/…/HealthPermissionsRationaleActivity.kt:21` + new `assets/healthconnectprivacypolicy.html` | Local page (**O13**) | low |

### Phase 7 — anonymous-only accounts

| # | File | Change | Risk |
|---|---|---|---|
| 7.1 | `src/utils/signIn.native.ts` | **Overwrite** with `src/utils/signIn.ts`, but make `SignIn_google`/`SignIn_apple` `return undefined` instead of `throw` (safer during intermediate states). Removes 3 native deps from the Metro graph | low |
| 7.2 | `src/App.native.tsx:181,272-276` | Delete the `GoogleSignin` import and the module-scope `configure` | low |
| 7.3 | `src/components/screenAccount.tsx:107-116,176-222,365-393` | Delete the web `AppleID.auth.init` effect, the SSO/email block, and the cloud-delete block. **Keep** the "Other local accounts" section (253-341) and `Thunk_switchAccount` (281) | low |
| 7.4 | `src/components/account.tsx:280-397` | Gut `AccountLoggedOutView` and `EmailAuthForm`/`ChangePasswordForm`, but **keep `IAccountProps` verbatim** so `NavModalAccount.tsx:33-40`, `loginContent.tsx:19` and `topNavMenu.tsx:293` compile unchanged | medium — SSR `/login` becomes a non-functional panel (acceptable) |
| 7.5 | `src/components/screenFirst.tsx:115-124` | Delete the "I have an account" button | low |
| 7.6 | delete `src/utils/appleAuth.ts`, `src/utils/googleAccessToken.ts`, `src/googleauthcallback.html`, `src/googleauthcallback-web.html` | + the CopyPlugin blocks at `webpack.config.js:313-320` | low |
| 7.7 | `src/ducks/thunks.ts` | Delete `Thunk_googleSignIn` (159-213), `Thunk_emailAuth`/`Thunk_forgotPassword` (221-254), `Thunk_appleSignIn` (262-318), `Thunk_deleteAccountRemote` (1924-1941), `Thunk_debugTestLogin` (2051-2087), `handleLogin` (2374-2454). **Rewrite `Thunk_logOut` (356-382) to a local-only reset that still fires `cb`** | medium |
| 7.8 | delete `NavModalSignupRequest.tsx`, `NavModalEmailAuth.tsx`, `NavModalChangePassword.tsx`, `NavModalAccount.tsx`; `Thunk_maybeRequestSignup` (`thunks.ts:1363-1385`); `IState.showSignupRequest` (`state.ts:163`) | + deregister `signupRequestModal`/`accountModal`/`emailAuthModal`/`changePasswordModal` in **both** `AppNavigator.native.tsx:432-434,515` **and** `AppNavigator.tsx:377,396-398`, plus `navigation/types.ts:136,155-157` | medium — the two navigators must stay in sync |
| 7.9 | `src/api/service.ts:190-421` | Delete the auth transport methods. Do this **after** 7.7 and let tsc find stragglers | low |
| 7.10 | `package.json:179,189,233,234` | Remove the four SSO/keychain deps; `npm install`; `./gradlew clean` | medium — iOS needs `pod install` |
| 7.11 | `android/…/AndroidManifest.xml:62-67` | Delete the apple-callback intent-filter. Consider `autoVerify="true"` → `"false"` on the App Links filter (68) — **`autoVerify` makes Android fetch `liftosaur.com/.well-known/assetlinks.json` at install/update time**, an egress the app never initiates | low; links still open, just via the chooser |
| 7.12 | delete `src/utils/keychainStore.native.ts` | Falls back to the inert `keychainStore.ts` (7-17) | low |

### Phase 8 — premium + subscriptions

| # | File | Change | Risk |
|---|---|---|---|
| 8.1 | `src/utils/subscriptions.ts:11-18` | `Subscriptions_hasSubscription` → `return true`. **One line unlocks ~20 gates** including the hard nav redirect at `thunks.ts:1298-1304` | low; makes the paywall dead UI |
| 8.2 | `src/ducks/thunks.ts:337-354,2109-2148` | Delete `Thunk_verifySubscriptionKey` and trim `Thunk_fetchInitial` to `WhatsNew_updateStorage` + `Thunk_fetchPrograms` | low |
| 8.3 | delete `tests/subscriptions.spec.ts` | Asserts the paywall renders and intercepts `**/api/verifysubscriptionkey`; both are now impossible. Re-check `tests/graphSelector.spec.ts`, `tests/exerciseStats.spec.ts` | low |
| 8.4 *(optional)* | `src/utils/iap.native.ts`; `package.json:230,232`; `AndroidManifest.xml:17` | Overwrite with `iap.ts`; drop `react-native-iap` (→ `openiap-google` + `play-services-base`) and `react-native-in-app-review` (→ `play:review` + `play-services-base`); delete `BILLING`. **Result: zero Play Services deps in the APK** | medium — see Q5 |
| 8.5 | `src/components/screenSettings.tsx:190` | Remove the API-keys menu entry (server-only feature) | low |

### Phase 9 — web/SSR hygiene *(ships zero bytes into the APK — skip if APK-only; see Q1)*

| # | File | Change |
|---|---|---|
| 9.1 | `src/index.html:35-39,40-51,58-79` | Delete Apple SDK, Rollbar shim, GA4 block, `consent.js` |
| 9.2 | delete `src/record.html` | Dead (SSR renders records via `lambda/record.tsx` → `recordHtml.tsx` → `Page`), still carries a live token |
| 9.3 | `src/components/page.tsx:228-232,233-251,254,260,261,324-343,195` | Delete Apple SDK, GA4, `fb:app_id`, `rollbar()` + its function, `consent.js`, and the never-read `redditPixel` prop. **Also delete `redditPixel={true}` at `mainHtml.tsx:50` and `loginHtml.tsx:30`** or tsc errors on the excess property |
| 9.4 | delete `src/consent/` (4 files) + `webpack.config.js:183` + `src/components/footerPage.tsx:77-86` | Must be one commit or the build breaks / a dead link renders |
| 9.5 | `src/types/window.d.ts:34-68` **and** `lambda/types/window.d.ts:34-63` | Delete `gtag`, both `rdt` overloads, `IRedditPixelStandardEvent`, `IRedditPixelCustomData`, `loadRollbar`. **Sequence last** — referenced until 1.1 and 9.4 land |
| 9.6 | `src/utils/platform.ts:39-101` | `Platform_onelink` → plain store URL; delete the UTM/AppsFlyer param block and `Platform_landingPageParams`. Keeps `onelink.tsx:10,13` and `programDetailsUpsell.tsx:38` compiling |
| 9.7 | `src/editor.html:7` | Delete the `workers.dev` preconnect |
| 9.8 | `hero.tsx:153`, `plannerBanner.tsx:89`, `programDetailsUpsell.tsx:50` | Self-host the App Store badge instead of `tools.applemediaservices.com` |
| 9.9 | `src/pages/programs/programDetailsHtml.tsx:41-43` | Vendor Prism CSS locally |
| 9.10 | `src/pages/exercise/exerciseContent.tsx:583-596` | Click-to-load YouTube + `youtube-nocookie.com` |
| 9.11 | `src/privacy.html:126-187` | Rewrite — it still names GA4, Reddit Pixel, AppsFlyer and Google Ads |

### Phase 10 — iOS parity *(only if iOS is ever built; see Q4)*

`ios/Podfile:19-27,100-112` (RollbarCrash, GoogleAdsOnDeviceConversion, post_install patch) ·
`AppDelegate.swift:6-7,34,37-41,43,67` · `SceneDelegate.swift:4,63,71` ·
`LiftosaurEventReporterImpl.swift:39-41,102-188` · `Shared/Settings.swift:21-26` (dead token) ·
`Shared/EventManager.swift:260-262` (inert `sendEvents` — 6 Swift callers, don't delete the class) ·
`Shared/Logger+Extension.swift:229-265` · `WatchCrashReporter.swift:226-248` ·
`Info.plist:26-39,72-73,74-276,281-282` · `Liftosaur.entitlements:5-8` · then `pod install`.

### Phase 11 — final cleanup

| # | File | Change |
|---|---|---|
| 11.1 | `package.json:248` | Remove `rollbar` **only after** `grep -rn 'from "rollbar"' src lambda test scripts` is empty (16 sites, incl. `test/utils/mockLogUtil.ts:2`) |
| 11.2 | `package.json:214` | Remove `openai` — **imported by nothing** |
| 11.3 | `src/utils/rollbar.ts` | Delete the file once `exceptionIgnores`/`checkIgnore` have no importers, or extract them into `src/utils/exceptionIgnores.ts` first |
| 11.4 | `src/utils/diagnostics.ts:14-24` | Make `setLastState`/`getLastState` inert (defense in depth — the full-`IState` retainer's only consumer was the deleted transform). **Keep `recordAction`/`getLastActions`** as the local debug ring |
| 11.5 | `CLAUDE.md`; delete `.claude/skills/{debug-rollbar,fix-rollbar,debug-user}`, `.claude/commands/fix-rollbar-error.md`, `aihelpers/rollbar/`, `aihelpers/shared/prefetch.ts:54-102` | Dev tooling only (never shipped) but it documents a subsystem that no longer exists |
| 11.6 *(optional)* | `lambda/index.ts`, `lambda/streamingHandler.ts`, `lambda/utils/log.ts`, `lambda/dao/{appleAuthTokenDao,googleAuthTokenDao}.ts` | Server-side removal — **only if self-hosting** |

---

## 8. Build-breakage traps

| ID | Trap | Fix |
|---|---|---|
| T1 | **`tsconfig.json:18` sets `noUnusedLocals`** — TypeScript counts unused *imports*. Every "gut the body" step leaves its old imports dangling and `npm run check` fails with a wall of TS6133/TS6192. Neutering silently works at runtime, then fails typecheck | Delete the imports in the same edit; run `npm run check` after **every file**, not at the end |
| T2 | `tsconfig.json` `include` covers `test/`, `tests/`, `scripts/`, `lambda/`, `liftosaur-cdk/`, `aihelpers/`. Deleting a module a test or script imports fails `npm run check` even if the app compiles | `grep -rn "<module>" test/ tests/ scripts/ lambda/` before every delete. (`aihelpers/` never imports `rollbar` — verified — so it survives the dep removal) |
| T3 | `test/perfSampling.test.ts:6-9` asserts `PerfSampling_decideFor(0).tier1 === true` | Flipping `KILL_SWITCH` **fails this test**. Update or delete it with the module (step 4.5) |
| T4 | `test/perfTrackerStore.test.ts` imports `PerfTrackerStore_*` **and `IPerfEvent` from the plain `perfTracker.ts`** | Delete the test with `perfTrackerStore.ts`; **keep `perfTracker.ts`** |
| T5 | `test/adminDebug.test.ts:181-192` asserts `lg()` **does** post for a normal user | Delete that `it(...)` + the `lg` import (step 1.6) |
| T6 | `test/health.test.ts:23-27,320-360` uses `/api/event` traffic as a proxy for "the health sync ran" — telemetry assertions inside a functional test, so it looks like a health regression | Rewrite against `MockHealthAdapter` (step 1.7) |
| T7 | `test/utils/mockLogUtil.ts:2,23` imports `rollbar` for a type. Because tests are type-checked, dropping the npm package fails `npm run check` in a file unrelated to the app. 16 such imports exist across `src/` + `lambda/` | Remove all `rollbar` imports and their `declare let Rollbar: RB` lines in the same commit as the dep |
| T8 | **NAMING INVERSION.** `foo.native.ts` is the Android/iOS file; the plain `foo.ts` is what Node/mocha/webpack/SSR resolve (`register-rn-web.js`). `eventManager.ts`, `analytics.ts`, `ota.ts`, `perfTracker.ts`, `signIn.ts`, `keychainStore.ts`, `appAttribution.ts` are the **already-inert** twins. Deleting one because the name sounds like telemetry breaks the web build, Lambda SSR and all 50+ mocha tests while leaving Android untouched | Rule: never delete `foo.ts` when `foo.native.ts` exists — copy `foo.ts`'s body **over** `foo.native.ts`. `ls src/utils/<name>*` before every edit |
| T9 | **Three-way TurboModule coupling.** `src/specs/NativeLiftosaurEventReporter.ts:27` uses `TurboModuleRegistry.getEnforcing`, which **throws at module import**, and `src/utils/appAttribution.native.ts:2` imports it eagerly (transitively from `posthog.ts` → `reducer.ts`). So deleting the Kotlin package while the spec is reachable **crashes at boot, not at first use**. Additionally `LiftosaurEventReporterModule.kt:10` extends a class *generated from* the spec, and `package.json` `codegenConfig.ios.modulesProvider` maps it | Either keep the module and make it inert (chosen — step 5.2), or remove **all four** atomically: spec, `codegenConfig` entry, Kotlin package + `MainApplication.kt:35` registration, and every JS importer |
| T10 | Same `getEnforcing` pattern for `NativeLftUpdater`, and `src/utils/ota.native.ts:18` calls `activeBundleId()` at **module top level**. `DISABLE_OTA` does **not** stop that call | Delete `ota.native.ts` (step 5.4) rather than relying on the flag alone |
| T11 | **`scripts/syncUpdatesUrl.ts` regex-rewrites the production hosts back into `src/App.native.tsx`, `Info.plist` and `strings.xml`.** Not wired into any build, but one `npm run sync:updates-url` silently reverts host edits | Delete the script + `package.json:67` (step 5.7) |
| T12 | `src/utils/rollbar.ts` is imported by **two different tsconfigs**: `lambda/index.ts:91` + `lambda/streamingHandler.ts:6` (`npm run check:lambda`) and `src/components/app.tsx:45` (`npm run check`). `check` does **not** run `check:lambda` | Extract `exceptionIgnores` first; run both commands |
| T13 | **Manifest merge.** Deleting `AD_ID` at `AndroidManifest.xml:18` is insufficient while `react-native-appsflyer` is installed — its own manifest re-declares `AD_ID`, `INTERNET`, `ACCESS_NETWORK_STATE`. `react-native-keychain` similarly injects `USE_BIOMETRIC` + `USE_FINGERPRINT` | Drop the npm dep. If it must stay, use `tools:node="remove"` — the idiom is already used at lines 7-8 |
| T14 | `jest.config.js:4-10` provides a `Rollbar` global — **but the project runs mocha** (`package.json:69`) and ts-jest is not installed. Editing it changes nothing | Ignore/delete it; the real stubs are the 9 inline `global.Rollbar` assignments |
| T15 | `eslint.config.js:178` enforces `I`-prefixed PascalCase interfaces; the project bans namespaces/static-only classes | Name every new type `IFoo`; run `npm run lint` (auto-fixes) |
| T16 | `npm run knip` (`package.json:74`) after removal will flag `src/consent/*`, the SSO shims, the perf modules and `openai` as newly unused — the diff looks larger than intended | Run knip once, deliberately, at the end |
| T17 | `android/keystore.properties` + `android/gradle.properties:46` break **both** debug and release builds before any of this matters | Phase 0 |
| T18 | `metro.config.js:5` runs `execSync("node scripts/generate-theme-css.js")` at config load | node must be on PATH for Metro too |

---

## 9. Building the APK

### Prerequisites

* `npm ci` (mandatory — `android/settings.gradle:2,7,10` reads `node_modules` and runs autolinking)
* Android SDK platform 36 + build-tools 36.0.0 (`android/build.gradle:3,5,6`)
* **NDK 27.1.12297006 + CMake are mandatory, not optional** — `android/app/build.gradle:117-121` wires
  `externalNativeBuild` to `src/main/jni/CMakeLists.txt` for the custom FastText Fabric C++
* JDK 17+; Gradle 9.0.0 is fetched by the wrapper (one build-time network call)
* `android/local.properties` with `sdk.dir=` (gitignored, absent here) or `ANDROID_HOME`

### Signing

```bash
keytool -genkeypair -v -storetype PKCS12 \
  -keystore ~/liftosaur.keystore -alias liftosaur \
  -keyalg RSA -keysize 2048 -validity 10000
```

Rewrite `android/keystore.properties` with **absolute** paths (`build.gradle:137,150` wrap `storeFile`
in `file(...)`, which resolves relative to `android/app/`). Never reuse the upstream key.

### Build

```bash
cd android
./gradlew clean
./gradlew :app:assembleRelease -PreactNativeArchitectures=arm64-v8a
# → android/app/build/outputs/apk/release/app-release.apk
```

`assembleRelease` is fully supported but **unscripted** in this repo (`package.json:26` only exposes
`bundleRelease` → AAB). Add:

```json
"build:android-apk": "cd android && ./gradlew :app:assembleRelease -PreactNativeArchitectures=arm64-v8a"
```

Notes: the RN Gradle Plugin bundles + Hermes-compiles the JS into the APK at build time
(`hermesEnabled=true`, `gradle.properties:39`) — **no Metro at runtime**. Unlike the RN template,
`enableProguardInReleaseBuilds = false` (`build.gradle:71`), so R8 does not run and there are no
ProGuard keep rules referencing any telemetry SDK. `-PreactNativeArchitectures=arm64-v8a` avoids a fat
APK (default is all four ABIs, `gradle.properties:28`). **No Google service account is needed** — the
Play Publisher plugin is only applied if `lambda/scripts/liftosaur-google-service-account-key.json`
exists, and `lambda/scripts` is an empty private submodule here.

### Repointing hosts

`src/App.native.tsx:29-36` hardcodes `www.liftosaur.com` / `api3.liftosaur.com` /
`streaming-api.liftosaur.com` and gates the local branch on `__DEV__`. **A release APK cannot be
repointed at runtime** — edit those three constants (e.g. to `https://localhost.invalid`, the RFC 2606
reserved TLD, which is a syntactically valid URL so `UrlUtils_build(\`${__HOST__}/app/\`)` at
`reducer.ts:108` and `App.native.tsx:765` don't throw). Also fix the fallback at
`src/utils/hostConfig.ts:4`, which silently defaults to production.

---

## 10. Verification checklist

### Static gates (all must pass)

```bash
npm run check          # tsc app + scripts + tests — the T1 guard
npm run check:lambda   # separate tsconfig; catches lambda/types/window.d.ts and rollbar.ts
npm run lint
npm test               # mocha
npm run build:prepare  # web/SSR still compiles
```

### Source greps (each must be empty)

```bash
rg -n "appsflyer|AppsFlyer|onelink\.me|skadnetwork" src/ android/ ios/ package.json
rg -niI "rollbar" src/ android/ ios/Liftosaur ios/Shared ios/Podfile package.json
rg -n "googletagmanager|redditstatic|cdn\.rollbar|appleid\.cdn-apple|workers\.dev|applemediaservices" src/ lambda/
rg -n "api/batchevents|api/event|api/log|api/geo|api/_dev/perf|api/exception|api/debug" src/
rg -n "com.google.android.gms.permission.AD_ID|FacebookApplicationId|apple-callback" android/
rg -n "getDeviceModel|Build.MODEL|utsname" src/ android/app/src ios/Liftosaur
rg -n 'from "rollbar"' src lambda test tests scripts
grep -c "f29180c0\|bcdd086a\|d37f0af3" -r . --exclude-dir=node_modules --exclude-dir=.git   # 0
ls src/utils/analytics* src/utils/eventManager* src/utils/ota* src/utils/perf*.native.ts
#   ^ must show ONLY the plain .ts variants for analytics/eventManager/ota/perf
```

**Known false positives for `rollbar`:** `src/index.css:1051-1056`, `scrollBarrell.tsx`,
`menuItemEditable.tsx:4`, `scroller.tsx:38`, `testimonialsView.tsx:203` — all the substring "scrollbar".

### Bundle + APK proof

```bash
npx react-native bundle --platform android --dev false \
  --entry-file index.js --bundle-output /tmp/rn.bundle
rg -c "appsflyer|batchevents|api/event|googletagmanager|rollbar|944666871420" /tmp/rn.bundle   # 0

cd android && ./gradlew :app:processReleaseManifest
rg -n "AD_ID|appsflyer|installreferrer|play-services|USE_BIOMETRIC" \
  app/build/intermediates/merged_manifest*/release/AndroidManifest.xml    # empty — catches T13

./gradlew :app:dependencies --configuration releaseRuntimeClasspath \
  | rg -i "appsflyer|rollbar|installreferrer|play-services|openiap"       # empty
unzip -l app/build/outputs/apk/release/app-release.apk | rg -i "rollbar|appsflyer"   # empty
apkanalyzer dex packages app-release.apk | rg "com.rollbar|com.appsflyer|com.android.installreferrer"
```

### Manual airplane-mode test script (the decisive test)

Fresh device or `adb shell pm clear com.liftosaur.www.twa`. **Enable airplane mode BEFORE first launch.**

1. Cold launch → reaches onboarding, **not** an infinite `ActivityIndicator` (proves 6.3/6.4).
2. Onboarding illustrations (dinoprogramselect, dinounit, dinoequipment, dinoplates) render — no blank
   holes (proves 6.13/6.14).
3. Program picker lists **all** built-in programs, and `state.loading` has no
   "Loading programs failed" (proves 6.8-6.10).
4. Settings → Account shows only `id: <10-char tempUserId>`, local accounts, create/delete — **no
   Google/Apple/email affordance** (proves Phase 7).
5. Exercise images render in lists and on the detail screen — no spinner, no error text (proves 6.12).
6. Start a workout, log ~10 sets, edit a program, change a setting, finish the workout. **No red banner
   appears at any point** (proves 6.6/6.7).
7. Open Graphs and both Muscles screens — they open instead of redirecting to the paywall (proves 8.1).
8. Open a tour — every illustration renders.
9. Create a second local account, switch to it and back — data survives both switches (proves the
   rewritten `Thunk_logOut`).
10. Force-quit ×2 and relaunch — history intact, still no banner.
11. `adb shell run-as com.liftosaur.www.twa ls -R files shared_prefs` → **no** `liftosaur.events`,
    `liftosaur.analytics`, `liftosaur.eventreporter.exitinfo`, `liftosaur.eventreporter.tombstone`.
12. `adb logcat | rg -i "rollbar|appsflyer|LftUpdater|batchevents|Network request failed"` → silent
    except `LftUpdater: OTA disabled at build time`.
13. **Re-enable network**, route through mitmproxy/PCAPdroid with a CA installed, and repeat steps
    5-10 plus two background/foreground cycles and one forced crash + relaunch.
    **Expect zero requests to any host.** Specifically zero to `api.rollbar.com`, `cdn.rollbar.com`,
    `*.appsflyer.com`, `googletagmanager.com`, `redditstatic.com`, `accounts.google.com`,
    `appleid.apple.com`, and zero POSTs to `/api/sync`, `/api/event`, `/api/batchevents`, `/api/log`,
    `/api/exception`, `/api/debug`, `/api/updates/manifest`.
    Critically: **no burst of deferred uploads** when connectivity returns (proves O10).
14. `adb shell dumpsys package com.liftosaur.www.twa | rg "android.permission"` → no `AD_ID`,
    no `BILLING`, no `USE_BIOMETRIC`.
15. Deep-link regression: `adb shell am start -a android.intent.action.VIEW -d 'https://liftosaur.com/p/<id>'`
    still opens the import flow.

### Web/SSR (only if self-hosting)

`npm start`, load `/app` and one marketing page, then `browser_network_requests` — no
googletagmanager, redditstatic, cdn.rollbar, appleid.cdn-apple, cdnjs, applemediaservices, youtube.
`document.cookie` has no `_ga`/`_gid`/`_rdt_uuid`/`_gcl_au`/`lft_landing`; `window.gtag`, `window.rdt`,
`window.lftConsent`, `window.loadRollbar` are all `undefined`. **No white screen** — that is the check
that catches a missed unguarded `Rollbar.configure` at `index.tsx:20` or `hydrate.ts:12`.

---

## 11. Decisions and remaining questions

### 11a. Locked in

| # | Decision | Consequence for the plan |
|---|---|---|
| **Q1** | **APK only, for now.** No self-hosted web/SSR site. | **Phase 9 is deferred** — it ships zero bytes into the APK. Phases 0-8 fully achieve the zero-telemetry goal. Do not delete `src/consent/`, `page.tsx` trackers or the HTML shells yet; leaving them costs nothing in the APK and keeps the web build green as a compile check. Revisit if the site is ever self-hosted. |
| **Q2** | **Bundle the offline exercise images — option (a), everything.** | Step 6.12 runs in full: ~729 exercise PNGs + the ~35 illustrations into `android/app/src/main/assets/`. **Expect a 40-90MB APK.** Run `scripts/download-exercise-images.ts` online once on the build machine. Consider `pngquant` to cut this materially. *Licensing note, acknowledged and accepted by the user:* the exercise art is third-party (gymvisual) licensed; this is a personal side-loaded build, not redistribution. |
| **Q3** | **No server at all.** Fully serverless. JSON export/import is the backup. | The strongest version of the plan. Steps 6.1/6.2 (the `OfflineClient_fetch` 503 backstop) are **required**, not optional. `Thunk_sync2` and the whole sync path die. **Step 8.1 (`Subscriptions_hasSubscription` → `true`) becomes mandatory** — with no server there is no way to ever mint a premium key, so without it graphs, both muscle screens, plates, insights and stats are permanently locked. Email+password auth is **not** kept (it was only viable with a self-hosted Lambda). **Surface `ImportExporter_exportStorage` prominently in Settings — it is now the only backup that exists.** |
| **Q4** | **iOS is not built from this checkout.** Implied by "APK only". | **Phase 10 is skipped.** Accept a stale `Podfile.lock`. Note that `asset:/` (step 6.14) is Android-only, so this checkout would not be offline-complete on iOS without a bundle-resource equivalent. |

### 11b. Newly unlocked by these decisions

| # | Question | Why it is now live |
|---|---|---|
| **Q9′** | **Remove `android.permission.INTERNET` entirely?** | Q9 previously said "keep it, because images resolve to remote paths unless Q2(a) is chosen". **Q2(a) is now chosen and there is no server**, so the last two reasons to keep the permission are the in-app browser and link-sharing. A release-only `android/app/src/release/AndroidManifest.xml` with `tools:node="remove"` would make zero-egress an **OS-enforced invariant** rather than a property of the code — the most convincing possible proof, and immune to any surface this audit missed. **Cost:** the in-app browser and outbound link-sharing stop working. **Recommendation: do it last**, after a full device smoke test. Health Connect, the foreground service, share intents and the Liftoscript WebView are all IPC or `file://` and should be unaffected. |

### 11c. Still open

| # | Question | Why it matters |
|---|---|---|
| ~~Q1~~ | *Resolved — see 11a.* **APK-only, or do you also self-host the web/SSR site?** `src/consent/*`, the HTML shells, `page.tsx`, `webpack.config.js:183` and the footer link ship **zero bytes** into the APK. If APK-only, **Phase 9 is optional hygiene** and Phases 1-8 are sufficient for the zero-telemetry goal. |
| ~~Q2~~ | *Resolved — bundle everything. See 11a.* **APK size vs. offline images.** ~729 exercise PNGs + ~35 illustrations ≈ **40-90MB**. Options: (a) bundle everything; (b) small images only (covers lists and the picker — the majority of screens) with a placeholder on the detail screen; (c) skip and accept `IconDefaultExercise` everywhere. **Also a licensing question**: the exercise art is third-party (gymvisual) licensed; downloading and redistributing it inside a self-built APK may exceed the license even for personal use. |
| ~~Q3~~ | *Resolved — no server at all. See 11a.* **Any server at all?** If you self-host the Lambda, keep `Service`/`Thunk_sync2` intact (skip 6.1/6.2), keep email+password auth (the one remote-account path needing **zero** native SDKs — both ends are already complete), and just repoint `App.native.tsx:29-36`. If fully serverless, sync dies and JSON export/import becomes the only backup — surface it prominently. |
| ~~Q4~~ | *Resolved — iOS not built. See 11a.* **Will iOS ever be built from this checkout?** If not, skip Phase 10 entirely and accept a stale `Podfile.lock`. If yes, note `asset:/` (step 6.14) is Android-only, so iOS would not be offline-complete without a bundle-resource equivalent. |
| Q5 | **Keep `react-native-iap` / `react-native-in-app-review`?** Removing both (8.4) leaves the APK with **zero Google Play Services dependencies** but permanently ends any purchase path. With 8.1 forcing premium on, nothing is lost functionally. |
| Q6 | **Keep TikTok/Instagram sharing?** Keeping it means ByteDance closed-source code in the process and a build-time dependency on `artifact.bytedance.com`. It only transmits on an explicit user tap. Default recommendation: **keep**. |
| Q7 | **Keep the "how did you hear about us" survey?** After Phase 1 it is telemetry-free but asks a question nobody will read. Its own comment (`src/models/hearAboutUs.ts:33-35`) says it exists to capture attribution for anonymous users. Recommend hiding it. |
| Q8 | **Remove `storage.referrer`/`landingPage`/`attribution` from the schema** (`src/types.ts:1806-1808`, validators `1836-1838`)? This plan only stops **writing** them — deleting the fields needs a migration in `src/migrations/migrations.ts` plus versionTracker work, with real risk to existing storage. Recommend keeping the fields. |
| ~~Q9~~ | *Superseded by Q9′ in 11b.* **Remove `android.permission.INTERNET` entirely?** *Auditors disagreed.* The network auditor called it "the single strongest enforcement"; the android auditor recommended against it. **This plan keeps it**, because exercise/muscle images resolve to remote paths unless Q2(a) is chosen, and the in-app browser needs it. If you take Q2(a) **and** accept losing link-sharing and the in-app browser, a release-only `android/app/src/release/AndroidManifest.xml` with `tools:node="remove"` makes zero-egress an **OS-enforced invariant** — the most convincing possible proof. Do it **last**, after a full device smoke test (Health Connect, foreground service, share intents and the Sora WebView are all IPC/`file://` and should be unaffected). |
| Q10 | **`asset:/` verification.** Step 6.14 assumes React Native 0.84 Fabric/Fresco resolves `asset:/…` in `<Image source={{uri}}>`. Nobody verified this on a device. Test it before committing; the fallback is a generated 729-entry `require()` map. |
| Q11 | **Keep dev perf tooling?** Step 4.1 makes `PerfEnabled_*` false even under `__DEV__`/`__PERF__`. If you want it back later, re-add a `__DEV__`-only early return rather than restoring `PerfSampling_decide()`. |
| Q12 | **`state.deviceId` is `undefined` on native.** `App.native.tsx:761` calls `getInitialState(...)` **without** `deviceId`, unlike web (`src/index.tsx:59-60`). It flows into `Storage_updateVersions` / the multi-device merge. Possibly a pre-existing bug; moot once sync is removed, but worth confirming. |
| Q13 | **Rotate the leaked tokens.** All five copies of the client Rollbar token and both server copies are in git history and cannot be un-published. If you control the Rollbar/AppsFlyer/GA accounts, rotate regardless of what this build does. |

---

### Coverage caveats (stated honestly)

* `lambda/mcp/` (an MCP server exposing the user's programs and history) and `lambda/api/v1.ts` were
  **not** audited by anyone. They are out of APK scope but are real data-exposure surfaces if self-hosted.
* No Maven/CocoaPods binary was decompiled. Claims about what the AppsFlyer, openiap, play-services-auth
  and AppCheckCore artifacts do at runtime come from declared dependency graphs and manifests.
* `npm run check` / `npm test` / any build were **not executed**. The build-breakage traps are derived
  from reading configs and imports — grounded, but unverified by execution.
* The data-shape consequences of dropping `storage.referrer`/`landingPage` on `src/migrations/` and the
  versionTracker merge were flagged but not closed (Q8).
* E2E specs were checked only for telemetry/subscription coupling; how many of the 34 Playwright specs
  break once programs are bundled locally was not assessed.
