# Cordova cold-start performance audit

Audit date: 2026-12-28

## Scope and limitations

This is a read-only audit of the Cordova repository and its checked-out
`ezra-bible-app` submodule. Impact rankings are hypotheses, not measured
speedups. No physical-device measurements were taken. The working tree and
submodule had existing local changes, and generated `www/` and `platforms/`
contents may differ from a fresh release build.

Asset sizes below describe the inspected `www/` snapshot, not necessarily a
fresh build. References to installed plugin and generated platform files may
not resolve until Cordova dependencies and platforms have been prepared.

## High impact

### 1. Establish a physical-device baseline — Done

**Files and dependencies:** [startup.js:165](../../app/frontend/startup.js#L165),
[ipc_general.js:38](../../app/frontend/ipc/ipc_general.js#L38),
[cordova_main.js:32](../../cordova_main.js#L32),
`@tobias-klein/nodejs-mobile-cordova`.

**Issue:** Existing instrumentation is useful but incomplete on mobile.
`console.time` covers application startup, persistent IPC, SWORD and database
initialization. The frontend first-frame and meaningful-content milestone
recorder returns immediately outside Electron. A debug marker enables detailed
Node database timings; Electron also has its own startup profiler
([main.js:25](../../main.js#L25)). No app-level launch-to-`deviceready`, FCP,
or mobile interaction-ready measurement was found.

**Recommended fix:** Add an opt-in, debug-only timestamp collector early in the
HTML. Record DOM readiness, `deviceready`, Node engine ready, persistent IPC,
SWORD, database, meaningful content and controls unlocked. Record FCP where
supported; report it as unsupported otherwise. Controls unlocked is an
app-defined interaction-ready proxy, not standard TTI.

```js
// Early in <head>; enable only in an explicitly instrumented build.
const mark = name => performance.mark(`startup:${name}`);
mark('web-entry');
document.addEventListener('DOMContentLoaded', () => mark('dom-ready'), { once: true });
document.addEventListener('deviceready', () => mark('device-ready'), { once: true });

// At the actual application milestones:
mark('node-ready');
mark('meaningful-content');
mark('controls-unlocked');
```

Use `performance.getEntriesByName('first-contentful-paint')` where available.
WebView timestamps do not include process launch: use native monotonic launch
timestamps or platform launch traces, keeping clock domains separate unless
explicitly synchronized. On physical Android and iOS devices, report median and
p90 for release-build cold starts, separately for first install/update, an
existing-cache cold process, and empty-cache/offline cases.

### 2. Ship the minified frontend bundle

**Files and dependencies:** [build.sh:64](../../../build.sh#L64),
[package.json:15](../../package.json#L15),
[platform_init.js:46](../../app/frontend/platform_init.js#L46), Browserify,
Terser.

**Issue:** Debug and release builds invoke `bundle`; `minify` writes a
differently named file that the mobile loader does not select. The inspected
`www/dist/ezra_init.js` was 8,760,707 bytes. The CommonJS Browserify setup does
not demonstrate production tree-shaking or compile-time removal of development
branches. Setting `isDev` to false at runtime is not equivalent to removing
the code.

**Recommended fix:** Generate and select a minified artifact explicitly for
release builds, and fail the build if generation fails; retain an unminified
debug build. Compare release bundle contents and test on both platforms before
considering a tree-shaking-capable bundler.

```diff
- npm --prefix ezra-bible-app run bundle
+ # For release: bundle, run Terser, and deploy the minified file under
+ # the exact name selected by platform_init.js. Keep debug builds unminified.
```

Runtime feature flags in [feature_flags.js:2](../../feature_flags.js#L2) do not
by themselves remove optional modules from the bundle.

### 3. Move secondary UI and libraries off the initial critical path — NOT PLANNED (We tried this)

**Files and dependencies:** [app_controller.js:27](../../app/frontend/controllers/app_controller.js#L27),
[app_controller.js:87](../../app/frontend/controllers/app_controller.js#L87),
[tool_panels.js:19](../../app/frontend/components/tool_panel/tool_panels.js#L19),
`docx`, `chart.js`, `codemirror`, `dropbox`.

**Issue:** Many panels and controllers initialize before the main UI is
revealed. Startup also waits for registered panel stylesheets
([startup.js:510](../../app/frontend/startup.js#L510)). DOCX export is
imported by the app controller; chart and CodeMirror defer some `require()`
calls, but Browserify still includes their modules in the initial bundle.
Runtime-lazy `require()` is not a separate chunk.

**Recommended fix:** Measure each controller and panel first. Split the default
reading screen from export, statistics, the notes editor and inactive panels;
load secondary code and styles on first use or after the first usable frame.
Preserve early event subscriptions and test restored active panels, feature
flags, localization and first-use errors. Treat a bundler migration separately:
the existing Browserify/`brfs` build embeds HTML fragments.

### 4. Reduce Android first-install/update Node asset extraction — Done

**Files and dependency:**
[NodeJS.java:111](../../../plugins/@tobias-klein/nodejs-mobile-cordova/src/android/java/com/janeasystems/cdvnodejsmobile/NodeJS.java#L111),
[NodeJS.java:279](../../../plugins/@tobias-klein/nodejs-mobile-cordova/src/android/java/com/janeasystems/cdvnodejsmobile/NodeJS.java#L279),
`@tobias-klein/nodejs-mobile-cordova`.

**Issue:** After an APK update or reset, the plugin copies Node assets before
starting the engine. The inspected `www/nodejs-project/node_modules` was
approximately 49 MiB, including a SQLite source archive and Dropbox type files.
This is a first-install/update/reset cost, not evidence that every cold launch
recopies the project. The iOS plugin uses a bundled project path
([CDVNodeJS.mm:80](../../../plugins/@tobias-klein/nodejs-mobile-cordova/src/ios/CDVNodeJS.mm#L80));
the same copy behavior was not established there.

**Recommended fix:** Profile copying separately, then prune demonstrably
unnecessary documentation, archives, types and duplicate distributions from
the packaged Node dependencies. Verify native modules, licenses, migrations,
SWORD and sync on clean installs and upgrades across platforms and ABIs.
[build.sh:65](../../../build.sh#L65) already runs `clean-modules`; measure what
remains before expanding pruning.

## Medium impact

### 5. Remove parser-blocking work from the loading-screen path

**Files and dependencies:** [index.html:26](../../index.html#L26),
[index.html:58](../../index.html#L58), jQuery, jQuery UI, iziToast, Font Awesome.

**Issue:** Multiple stylesheets and scripts in the head load synchronously
before body parsing. The inspected jQuery and jQuery UI files were 265,308 and
365,760 bytes; minified counterparts exist. CodeMirror and Chart CSS load even
when their features are not visible. The 154,228-byte Font Awesome font is
preloaded and its stylesheet uses `font-display:block`
([solid.min.css:6](../../../www/node_modules/@fortawesome/fontawesome-free/css/solid.min.css#L6)).

**Recommended fix:**

1. Inline only the small loader animation and the necessary `#main-content`
   hidden and loading indicator layout rules from
   [loader.css:3](../../css/loader.css#L3) and [main.css:208](../../css/main.css#L208).
2. Defer CodeMirror, Chart and secondary-panel CSS until needed; retain critical
   theme and layout CSS for the first screen.
3. Test minified jQuery and jQuery UI, then defer ordered scripts together with
   their inline initializer. Do not independently add `defer`: `initPlatform()`
   depends on prior scripts and displays compatibility dialogs.
4. Measure whether the font preload benefits the first screen; test preload
   credentials and CORS, and consider a licensed icon subset or SVGs.

### 6. Shorten serialized readiness and bridge work

**Files and dependencies:** [cordova_platform.js:52](../../app/frontend/platform/cordova_platform.js#L52),
[startup.js:480](../../app/frontend/startup.js#L480), `cordova-plugin-is-debug`,
`cordova-plugin-app-version`, Node bridge.

**Issue:** `isDebug()` is called before Node startup, again in
`startNodeJsEngine`, and again during application startup. Settings caches
are preloaded through separate bridge calls; migrations and feature overrides
follow. `on-startup-completed` subscribers are awaited serially
([event_controller.js:117](../../app/frontend/controllers/event_controller.js#L117)),
and controls remain disabled until they finish
([startup.js:599](../../app/frontend/startup.js#L599)).

**Recommended fix:** Cache the debug result for the process; measure bridge
calls and subscriber durations. Batch independent startup reads where payload
sizes justify it. Separate genuinely critical readiness subscribers from cache
refreshes while preserving consistency and error handling. Do not simply remove
the unlock gate: the database and restored UI may still be needed.

### 7. Make splash dismissal explicit and failure-safe

**Files and dependency:** [config.xml:41](../../../config.xml#L41),
[SplashScreenPlugin.java:41](../../../platforms/android/CordovaLib/src/org/apache/cordova/SplashScreenPlugin.java#L41),
Cordova Android splash screen.

**Issue:** Android has a splash theme and icon but no explicit
`AutoHideSplashScreen`, `SplashScreenDelay`, or application call to
`navigator.splashscreen.hide()`. In the inspected generated Android platform,
the default is auto-hide on page completion, not application-data readiness.
The web loading indicator may remain visible rather than a blank screen; verify
on devices. No generated iOS platform was available to verify native behavior.

**Recommended fix:** Define readiness on each platform as the initial DOM and
the appropriate first screen being ready, including permission and onboarding
screens where relevant; background refreshes need not block it. If manual hide
is supported by the installed platform versions, provide a bounded fallback
that dismisses to a visible loading or error state and logs the timeout. Test
denied permissions, offline starts and backend failures.

### 8. Profile synchronous caches and background sync contention

**Files and dependencies:** [ipc_i18n.js:92](../../app/frontend/ipc/ipc_i18n.js#L92),
[db_startup_cache_helper.js:221](../../app/frontend/helpers/db_startup_cache_helper.js#L221),
[local_module_snapshot_helper.js:298](../../app/frontend/helpers/local_module_snapshot_helper.js#L298),
SQLite, Dropbox, Nextcloud.

**Issue:** Startup reads and parses synchronous `localStorage` snapshots and
translations. Their size and cost depend on user data. These caches also enable
earlier rendering, so removing them without measurement could regress startup.
Database initialization starts cloud sync asynchronously rather than waiting
for it ([ipc_db_handler.js:149](../../app/backend/ipc/ipc_db_handler.js#L149));
it can nevertheless compete for CPU, disk and database resources. No
unconditional awaited network request was found on the normal mobile startup
path examined.

**Recommended fix:** Record cache byte counts and parse times without logging
content. Bound or partition only demonstrably large caches. Measure sync
contention and, if material, schedule sync after the first usable frame while
preserving first-sync conflict and remote-data safety semantics.

## Low impact / hygiene

### 9. Review unused or overlapping plugins

**Files:** Configured inventory: [package.json:29](../../../package.json#L29);
installed inventory: [plugins/fetch.json](../../../plugins/fetch.json).

| Plugin | Evidence and recommendation |
| --- | --- |
| `cordova-plugin-fonts` | No application use of its `navigator.Fonts` API was found ([plugin.xml:14](../../../plugins/cordova-plugin-fonts/plugin.xml#L14)). Candidate for removal after platform and integration tests. |
| `cordova-plugin-file` | No direct app use of `cordova.file` or its filesystem API was found. It registers eagerly on Android ([plugin.xml:128](../../../plugins/cordova-plugin-file/plugin.xml#L128)). Audit indirect plugin and upgrade dependencies before removal. |
| `cordova-plugin-customurlscheme`, `cordova-plugin-deeplinks` | Both handle links, but the app uses `handleOpenURL` and `universalLinks` through different paths ([cloud_sync_controller.js:115](../../app/frontend/controllers/cloud_sync/cloud_sync_controller.js#L115), [cordova_platform.js:483](../../app/frontend/platform/cordova_platform.js#L483)). Consider consolidation only after testing Dropbox redirects and cold-launch links. |
| `cordova-clipboard`, `cordova-plugin-insomnia` | Used on demand ([cordova_platform.js:490](../../app/frontend/platform/cordova_platform.js#L490)). Web Clipboard and Wake Lock are possible replacements only after verifying WebView support, permission behavior and fallbacks. |
| `cordova-plugin-network-information` | Used for sync policy. The five-second bridge update ([cloud_sync_controller.js:165](../../app/frontend/controllers/cloud_sync/cloud_sync_controller.js#L165)) is ongoing overhead, not a demonstrated cold-start loop. Consider sending only changes while preserving Wi-Fi policy. |
| `cordova-plugin-android-permissions`, `cordova-plugin-app-version`, `cordova-plugin-device`, `cordova-plugin-fullscreen`, `cordova-plugin-inappbrowser`, `cordova-plugin-is-debug`, `cordova-plugin-statusbar`, `@moodlehq/cordova-plugin-ionic-keyboard`, `@tobias-klein/nodejs-mobile-cordova` | Each has identifiable application uses; defer noncritical calls where safe rather than removing them blindly ([cordova_platform.js:52](../../app/frontend/platform/cordova_platform.js#L52), [cordova_platform.js:127](../../app/frontend/platform/cordova_platform.js#L127), [cordova_platform.js:291](../../app/frontend/platform/cordova_platform.js#L291), [cordova_platform.js:436](../../app/frontend/platform/cordova_platform.js#L436)). |

`cordova-plugin-deeplinks`, `cordova-plugin-file`, `cordova-plugin-statusbar`
and platform-specific registrations include eager native initialization; the
custom [EzraWindowInsets feature](../../../config.xml#L22) also explicitly
loads at startup. Eager registration alone does not establish a significant
cost; profile before changing behavior.

### 10. Clean deployed assets; retain legacy settings until migration is proven

**Files and dependency:** [deploy_app_sources.js:23](../../../hooks/deploy_app_sources.js#L23),
[config.xml:51](../../../config.xml#L51), `cordova-plugin-file`.

**Issue:** The deployment hook copies whole directories without clearing stale
files. The inspected `www/dist` included an additional 8,367,135-byte
`ezra_init.js.big`; images included source and desktop artifacts. These
primarily affect package size and installation, not necessarily every cold
launch. Android storage compatibility preferences and the old-WebView check
([platform_init.js:30](../../app/frontend/platform_init.js#L30)) are legacy
considerations, but their performance cost is unproven.

**Recommended fix:** Generate a clean, explicit release asset manifest and
confirm no runtime references before excluding files. Retain storage
compatibility and old-WebView behavior until supported-device and user-data
migration requirements are verified.

## SPA and validation notes

The inspected app uses a single [index.html](../../index.html), dynamically
renders components, and opens classified external links using
`cordova-plugin-inappbrowser` ([startup.js:328](../../app/frontend/startup.js#L328)).
No explicit full-page reload was found in the application navigation paths
examined. This does not guarantee every generated or content link avoids
navigation without device testing.

Suggested implementation order after approval:

1. Baseline on physical devices.
2. Release minification.
3. Critical CSS and script ordering.
4. Panel/library splitting and readiness gates.
5. Android extraction pruning.
6. Splash and plugin cleanup.

Compare each change against the same device scenarios. Test offline, permissions,
cached and uncached starts, deep links, sync, restored panels, first install and
upgrade. No changes were made as part of the original audit.
