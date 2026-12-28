# Cordova startup cache

This document describes the layered caching concept used to reduce the time
between launching Ezra Bible App on Cordova and showing usable UI. The design
allows the frontend to render from persisted state while SWORD and the database
backend are still initializing.

## Physical-device startup measurements

Startup profiling is disabled by default. To opt in on a debuggable Cordova
build, attach Chrome's `chrome://inspect` to Android WebView or Safari Web
Inspector to iOS, then run in the WebView console:

```js
localStorage.setItem('ezra.startupProfiling', '1');
```

Wait for the WebView to persist the setting before force-stopping the app, then
cold-launch it again; reloads are not cold launches. To disable profiling, run
`localStorage.removeItem('ezra.startupProfiling')` in the same WebView and
allow time for the removal to persist before terminating the process. The
setting persists across launches and may persist across
updates; remove it after measurement. It can also be enabled in a profiling
build before collecting release-like measurements. Do not clear application
storage just to enable or disable profiling.

Each milestone is logged separately as `STARTUP_PROFILE` followed by JSON with
`name` and `ms`. Times are `performance.now()` milliseconds relative to the
WebView navigation time origin, not native process launch. Milestones are:

| Name | Meaning |
| --- | --- |
| `web-entry` | Early head script executed. |
| `dom-ready` | `DOMContentLoaded`. |
| `device-ready` | Cordova `deviceready`. |
| `node-start` | Immediately before requesting Node engine startup. |
| `node-start-accepted` | The plugin accepted the Node engine start request; the script may not yet be ready. |
| `node-bridge-ready` | The Node script reports its non-persistent IPC handlers are initialized. |
| `persistent-ipc-start` | Persistent settings IPC initialization requested. |
| `persistent-ipc-ready` | Persistent settings IPC initialization completed. |
| `sword-start` | SWORD initialization requested. |
| `sword-ready` | SWORD initialization completed. |
| `database-start` | Database initialization requested. |
| `database-ready` | Database initialization returned a valid result; a negative result denotes a recovery/error outcome. |
| `meaningful-content-frame` | Two animation-frame callbacks after the existing restored-content milestone; a rendering proxy, which can include placeholders. |
| `controls-unlocked` | Startup subscribers completed and the startup CSS gate was removed; an app-specific interactivity proxy, not standard TTI. |
| `first-contentful-paint` | Browser paint entry, or `null` when unavailable or not yet reported. |

SWORD, database and UI work can overlap; milestone order is not guaranteed. A
missing later milestone may indicate a startup failure or a user-interaction
gate. The meaningful-content marker is a frame proxy, not proof pixels reached
the display; it may appear after controls unlock. No user data is logged.

On Android, `adb logcat -s chromium:I` can capture WebView console output; filter
for `STARTUP_PROFILE`. Use `adb shell am start -W -S -n
net.ezrabibleapp.cordova/.MainActivity` for a cold-process launch and native
activity timing, without clearing app data. On iOS, use Safari Web Inspector
and Instruments' app-launch trace. Native launch timings and WebView navigation
timings use different time origins: do not subtract them without clock
correlation. FCP support varies by WebView, particularly on iOS.

For a baseline, collect repeated samples on physical devices and report median
and p90, device and OS, build type, WebView version, and separate first
install/update, cached cold-process, and empty-cache/offline scenarios. Preserve
user data when preparing scenarios; first-install and cache-clearing tests
require an appropriate test installation or explicit consent. Debug builds can
differ significantly from release builds.

### Example device verification

On 2026-12-28, a debug APK was installed over the existing installation on a
physical moto g41 (Android 12, Android System WebView 159.0.8154.107). The
existing app data was retained. The first cold launch after the APK update and
three subsequent cold-process launches produced:

| Scenario | Android `TotalTime` | WebView FCP | Meaningful-frame proxy | Controls unlocked |
| --- | ---: | ---: | ---: | ---: |
| First launch after update | 2,811 ms | 1,920 ms | 10,584 ms | 13,126 ms |
| Subsequent cold launch 1 | 2,580 ms | 1,552 ms | 5,884 ms | 8,802 ms |
| Subsequent cold launch 2 | 2,395 ms | 1,408 ms | 5,700 ms | 8,825 ms |
| Subsequent cold launch 3 | 2,441 ms | 1,352 ms | 5,719 ms | 8,740 ms |

These are verification samples, not a statistically meaningful p90 or a
release-build comparison. `TotalTime` is Android activity launch timing; the
other values use the WebView navigation origin and must not be added to it.
The WebView was inspected to enable profiling, which can affect measurements.
The after-update run is not equivalent to a fresh install. These samples
preceded the addition of the separate Node bridge-readiness marker; a later
device run verified that marker as well.

### Deferred SWORD comparison

On the same Android device and WebView, three cold-process launches were
recorded immediately before and after the SWORD scheduling change, using debug
builds with profiling enabled and existing data preserved. The post-change APK
was installed over the existing installation; its first launch after update was
excluded. Times below are WebView-relative milliseconds, rounded to the nearest
millisecond:

| Build / run | SWORD start | SWORD ready | Database start | Meaningful-frame proxy | FCP | Controls unlocked |
| --- | ---: | ---: | ---: | ---: | ---: | ---: |
| Before 1 | 2,335 | 3,060 | 4,475 | 5,684 | 1,392 | 8,356 |
| Before 2 | 2,290 | 2,988 | 4,368 | 5,532 | 1,420 | 8,346 |
| Before 3 | 2,250 | 2,945 | 4,421 | 5,689 | 1,424 | 8,715 |
| After 1 | 4,200 | 4,974 | 4,974 | 6,217 | 1,760 | 9,097 |
| After 2 | 3,688 | 4,499 | 4,500 | 5,644 | 1,528 | 8,279 |
| After 3 | 3,710 | 4,573 | 4,574 | 5,859 | 1,476 | 8,957 |
| Before median | 2,290 | 2,988 | 4,421 | 5,684 | 1,420 | 8,356 |
| After median | 3,710 | 4,573 | 4,574 | 5,859 | 1,528 | 8,957 |

SWORD started later, but these samples do **not** establish a speedup: the
median meaningful-frame proxy was 175 ms later and controls unlocked 601 ms
later. Database demand can start SWORD before tabs finish rendering, and the
database still waits for SWORD. Three samples are insufficient for a reliable
p90 or a causal conclusion; repeat with more launches and release-like builds
before relying on this optimization. Android activity `TotalTime` medians were
2,462 ms before and 2,569 ms after, using a separate clock. No iOS device was
available for this comparison. Profiling was disabled afterward.
The experimental SWORD scheduling change was subsequently reverted; the
results are retained here for reference.

### Secondary UI first-use scheduling experiment

An experiment moved comparison and devotional panel initialization to first
activation, along with the devotional stylesheet. Restored desktop panels were
prepared before activation; mobile panels remained closed at startup. Other
panels remained eager because startup code, event subscribers or direct
instance access depend on them. Dropbox initialization and automatic sync
remained early.

The notes controller and chart retained their early subscriptions, but the
experiment loaded CodeMirror and Chart styles on first use and required the
DOCX generator at export time. The experiment applied to Cordova and Electron.
Browserify still includes statically discoverable runtime-lazy modules in the
initial bundle: this is execution and stylesheet scheduling, not bundle
splitting or a demonstrated reduction in download or parsing cost.

The implementation was reverted: the observed differences did not justify
its complexity, including concurrent panel switching, feature changes, CSS
cascade ordering, error handling and restored-panel behavior. Measurements
below document the experiment, not the current implementation.

#### Android comparison

On 2026-12-28, a debug APK was tested on the same moto g41, Android 12 and
WebView 159.0.8154.107 with profiling enabled and existing data retained. The
first post-update launch was excluded; each row below contains three subsequent
cached cold-process launches in milliseconds:

| Metric | Before samples | After samples | Median before → after |
| --- | --- | --- | ---: |
| Android activity `TotalTime` | 2,460, 2,523, 2,616 | 2,469, 2,823, 2,383 | 2,523 → 2,469 |
| WebView FCP | 1,468, 1,532, 1,680 | 1,572, 1,256, 1,384 | 1,532 → 1,384 |
| Meaningful-frame proxy | 5,833, 5,833, 5,956 | 5,606, 5,227, 5,650 | 5,833 → 5,606 |
| Controls unlocked | 8,821, 8,437, 8,757 | 8,594, 7,717, 8,646 | 8,757 → 8,594 |
| Panel stylesheet wait | 24.6, 27.0, 23.9 | 16.0, 17.0, 20.0 | 24.6 → 17.0 |

These are only three samples per build, not a reliable p90 or evidence of
causation or a guaranteed speedup. Android activity timing and WebView timings
have different origins. The post-change timing build predates subsequent
availability-race and CSS-order safeguards; those safeguards are separately
verified, not represented by these measurements. Debugging and profiling can
affect timings. No iOS measurement was available.

The following opt-in constructor and panel `init()` wall-time medians are in
milliseconds. They exclude module evaluation and do not capture all nested
asynchronous subscriber work or subsequent controller methods:

| Initializer | Before | After |
| --- | ---: | ---: |
| verse_box_helper | 0.4 | 0.4 |
| verse_selection | 0.4 | 0.3 |
| tag_selection_menu | 1.5 | 1.1 |
| tag-statistics-panel | 3.3 | 2.7 |
| module_search_controller | 0.8 | 0.6 |
| translation_controller | 0.5 | 0.4 |
| text_controller | 1.3 | 1.0 |
| docxExport constructor | 0.3 | 0.2 |
| verse_context_controller | 0.3 | 0.2 |
| tab_controller | 0.3 | 0.2 |
| optionsMenu | 0.3 | 0.2 |
| navigation_pane | 0.4 | 0.4 |
| compare-panel | 0.3 | deferred |
| commentary-panel | 14.8 | 12.6 |
| dictionary-panel | 0.8 | 0.8 |
| notes-panel | 0.6 | 0.7 |
| book_selection_menu | 0.3 | 0.2 |
| verse_list_popup | 0.2 | 0.2 |
| word-study-panel | 7.8 | 7.1 |
| notes_controller | 0.7 | 0.6 |
| sword_notes | 0.3 | 0.2 |
| info_popup | 1.0 | 0.9 |
| textSizeSettings | 0.3 | 0.4 |
| verse_statistics_chart | 0.2 | 0.3 |
| mobile_tab_controller | 0.3 | 0.3 |
| tag-panel | 1.9 | 1.7 |
| devotional-panel | 0.9 | deferred |

Single first-use verification samples on that device were 18 ms for comparison,
85.9 ms for devotional, 121.4 ms for the CodeMirror editor and 166.1 ms for
the chart. The devotional feature was disabled in the existing configuration,
so its internal activation path was exercised without persisting a setting;
the editor and chart checks used temporary in-memory fixtures. These samples
are not representative latency distributions. The experiment's first-use
profiling markers were one-shot, including when a first attempt failed;
retries were not separately timed. The experiment's final APK was also
cold-launched and the comparison panel opened successfully on the device.
Profiling was disabled afterward without clearing application data.

## Goals

A Cordova launch has three potentially slow native/backend phases:

1. initialize persistent IPC and the settings backend;
2. initialize SWORD and discover local modules; and
3. initialize the SQLite-backed database.

The startup cache separates **rendering** from **backend readiness**. Cached
snapshots are used to make navigation, tabs and data-dependent components usable
first; then the native backend refreshes and validates the snapshots in the
background or at the `on-startup-completed` milestone.

The cache is not a second source of truth. It is a warm-start acceleration path:

- a cache hit can unblock UI immediately;
- a cache miss must wait for or trigger the real backend operation; and
- once the backend is ready, live data replaces cached data.

## Cache layers

```mermaid
flowchart TD
  Launch[Cordova launch] --> Settings[Persistent IPC and settings]
  Settings --> Presence[Check persisted startup snapshots]

  Presence --> Tabs[Tab configuration]
  Presence --> Modules[Local module snapshot]
  Presence --> DB[Database startup cache]
  Presence --> Menu[Book-selection menu HTML]

  Tabs --> UI[Restore UI]
  Modules --> UI
  DB --> UI
  Menu --> UI

  UI --> Native[SWORD and database initialize]
  Native --> Refresh[Refresh snapshots]
  Refresh --> Live[Publish database refresh and live UI]

  Tabs -. app version, locale or sync changes .-> Validate[Cache validity check]
  Validate -. invalid .-> Cold[Ignore cached entry]
```

The independent layers have different storage mechanisms:

| Layer | Storage | Main contents | Primary fast-path consumer |
| --- | --- | --- | --- |
| Tab configuration | `html-cache` in settings storage | Saved tabs, selected tab index | Tab controller and startup UI |
| Book-selection HTML | `html-cache` in settings storage | Rendered book-menu markup | Book-selection menu |
| Local module snapshot | `ezra.localModuleSnapshot` in `localStorage` | Module lists, module IDs, apocrypha flags and Strong's availability | NSI facade |
| Database startup snapshot | `ezra.dbStartupCache` in `localStorage` | Tag list/count, note files and cached Bible-book records | Database facade |

See [`cache_controller.js`](../../app/frontend/controllers/cache_controller.js),
[`local_module_snapshot_helper.js`](../../app/frontend/helpers/local_module_snapshot_helper.js),
[`db_startup_cache_helper.js`](../../app/frontend/helpers/db_startup_cache_helper.js),
and [`cordova_platform.js`](../../app/frontend/platform/cordova_platform.js).

## Cordova startup sequence

`CordovaPlatform.initPersistenceAndStart()` creates the persistent IPC settings
bridge before application startup so that cached data is available as soon as
possible. It checks for cached tabs and both local startup snapshots, sets
`window.dbInitialized` and `window.swordInitialized` to false, and starts SWORD
initialization in parallel with frontend rendering:

- `cordovaSwordReady` initializes SWORD.
- With cached tabs and both snapshots present, `cordovaBackendReady` waits for
  SWORD and a database-start request. Tab-controller loading, an uncached
  database IPC call, an invalid tab cache requiring a rebuild, or startup
  completion requests initialization, whichever comes first. Missing caches
  request it immediately. Once initialization finishes, the backend marks
  `window.dbInitialized = true`.

When cached tabs and the local-module snapshot exist, the startup-completed
handler refreshes the available translation/book menu from the native backend
and rebuilds the module snapshot. The database startup handler rebuilds the
database snapshot and publishes `on-db-refresh` when cached tabs and the database
snapshot existed at launch. This second pass refreshes the UI with live data
after cached content has already been presented.

The startup sequence has this high-level ordering:

```text
restore cacheable UI
  -> start native SWORD initialization and defer the database when possible
  -> wait only as needed for settings and first meaningful frame
  -> publish on-startup-completed
  -> rebuild caches and publish on-db-refresh
  -> switch to live backend results
```

## Tab and book-menu cache

The `CacheController` stores tab and menu state in the settings-backed
`html-cache` namespace. It considers tab configuration invalid when the app
version or current locale changed, or when the last cloud-sync result requested
a download.

The tab cache contains the serialized meta tabs and selected tab index. The tab
controller restores those entries before native database initialization finishes.
The startup UI uses cache presence to show the verse-list/loading indicators while
backend work proceeds.

The book-selection menu additionally caches its rendered HTML. On initialization,
the component accepts the cached markup only if every currently-known link is
present in the cache. It otherwise falls back to localization through the normal
application path. After a successful live update, the current menu HTML is stored
again for the next launch.

This is intentionally an HTML-level cache with a structural sanity check: it
provides a rendered menu immediately, but prevents an obviously stale cache
from leaving missing books behind.

## Local module snapshot

`LocalModuleSnapshotHelper` persists SWORD discovery results in
`ezra.localModuleSnapshot`, with a schema version of `1`. The snapshot contains:

- modules grouped by type (`BIBLE`, `DICT`, `COMMENTARY`);
- module IDs grouped by type;
- an apocrypha availability flag for every Bible module; and
- Strong's availability.

During startup, NSI methods first return a matching snapshot entry. If SWORD is
not initialized yet and no cache entry exists, they return an empty result rather
than attempting a native call before readiness. Calls made after initialization
retrieve live data and update the snapshot.

The snapshot is rebuilt after SWORD becomes usable. Module mutation events
invalidate it and trigger a rebuild:

- translation added or removed;
- all translations removed;
- dictionary added or removed; and
- commentary added or removed.

A rebuild performs native module discovery and Strong's/apocrypha queries in
parallel where applicable, stores one complete snapshot, and invalidates the
snapshot when the rebuild fails.

## Database startup snapshot

`DbStartupCacheHelper` stores warm-start database data in
`ezra.dbStartupCache`, also with schema version `1`. It caches:

- the top-level tag list;
- the top-level tag count, derived from that list;
- note-file metadata; and
- selected Bible-book records, keyed by SWORD short title.

On construction, the helper loads and validates the snapshot only on Cordova.
A malformed JSON document or an unsupported version is removed and replaced with
a default, empty snapshot.

Before `window.dbInitialized` becomes true, database facade methods use the
snapshot as a fast path:

- `getAllTags(0, false, false)` returns the cached tag list;
- `getTagCount(0)` returns the cached tag count;
- `getAllNoteFiles()` returns cached note files; and
- `getBibleBook(shortTitle)` returns the matching cached book record.

Requests for database-backed variants outside that startup subset return empty
or undefined cache values rather than manufacturing a backend result. Once the
database is initialized, these methods call IPC normally and update the persistent
snapshot after successful live reads.

### Bible-book entries

Bible-book entries are loaded by short title. The helper remembers which titles
are encountered and rebuilds those entries together with tags and note files.
For example, when the active translation is first cached, its Bible-book records
can be warmed for the next launch. The rebuild keeps only non-null records.

### Rebuild and concurrency

The helper exposes a single-refresh promise. Concurrent calls to `refresh()` reuse
that promise and therefore avoid duplicate rebuilds. The rebuild creates a new
snapshot and replaces the old one atomically in local storage.

The database cache also listens for domain changes:

- tag created, deleted or renamed;
- note file changed or deleted; and
- database refresh.

The handler invalidates the old snapshot before rebuilding. Its refresh key set
preserves the currently-known Bible-book short titles so those entries are also
rebuilt. Database-refresh events caused during startup are part of this same
refresh path.

## Cache hit, miss and cold start

### Warm start

A warm start is any launch with a valid tab cache, module snapshot and database
snapshot. The frontend can restore serialized tabs and display cached menu/tag/
book data before native services finish. At startup completion, live module and
database data refreshes the cache and UI.

### Partial start

A partially cached launch restores only the layers that are present and valid.
For example, cached tabs may be rendered even when no database snapshot exists.
Backend-dependent components then wait for the database or use an empty fallback.
No missing cache entry causes a startup failure.

### Cold start

A cold start occurs after first installation, cache invalidation or corruption,
or an unsupported cache format. The helper falls back to an empty snapshot; the
application starts normally and updates the missing cache after native services
are ready. The loading subtitle may indicate SWORD or database initialization
while these snapshots are absent.

## Failure behavior

Startup caches are best-effort data, not correctness-critical storage:

- invalid JSON or unsupported schema versions discard the snapshot;
- local-storage read/write/remove errors are logged and do not abort startup;
- live backend methods take precedence after readiness flags become true;
- a rebuild failure invalidates the affected snapshot and rethrows to the caller;
- a cache-refresh handler failure is logged by the caller rather than blocking
  the startup-completed event unconditionally.

The system avoids caching genuine failure as a successful result. Empty module
results from the module facade are not persisted while SWORD is uninitialized,
and a failed cache rebuild removes the old snapshot rather than leaving a
partially rebuilt document active.

## Invalidation boundaries

Invalidation is deliberately narrow:

- app/locale/cloud-sync validity rules invalidate the settings-backed tab/menu
  caches;
- module mutation events invalidate the local module snapshot;
- database mutation and refresh events invalidate and rebuild the database
  startup snapshot;
- explicit `invalidate()` calls remove the snapshot and reset the in-memory
  representation;
- cache schema version mismatches are treated as cold starts.

This boundary model keeps most launches warm while ensuring that relevant
mutations do not remain hidden from the next launch.

## IndexedDB experiment

An experiment moved the local-module, database-startup and translation
snapshots from localStorage to IndexedDB; the settings-backed tab cache remained
unchanged. On a Motorola moto g41 (Android 12), five warm launches per build
restored the same book tab containing 15 verses. Median time from WebView
navigation to rendered tab content was 6.508 seconds with localStorage and
6.506 seconds with IndexedDB. Median startup completion was 9.502 and 9.150
seconds respectively.

The test found no measurable improvement in tab restoration. The startup
completion difference is not conclusive given the small, sequential sample.
The experiment was reverted; the current implementation retains localStorage.
It did not measure switching between multiple tabs.

## Comparison with app master

On the same moto g41, the app submodule's current caching branch (`d157622e7b`)
was compared with its local `master` (`7f98a60f83`), using the same Cordova
wrapper and debug build. Each warm launch restored the same single book tab
containing 15 verses. The timer ran from WebView navigation until the tab
controller reported loading complete, followed by two animation frames.

| Version and run order | Runs | Median tab load | Range |
| --- | ---: | ---: | ---: |
| Current, before master | 5 | 6.656 s | 6.359–6.785 s |
| App master | 5 | 7.243 s | 6.732–7.311 s |
| Current, after master | 5 | 6.438 s | 6.343–6.667 s |

Across both current batches, the median was 6.494 s, approximately 0.748 s
(10.3%) less than master. The small sample and sequential batches limit the
conclusion, and the branches differ in more than caching, so the difference
cannot be attributed solely to the cache. This measures restored-tab loading,
not switching among tabs or time from the Android launcher.

For reference, the `startupCompleted` medians were 9.514 s for the combined
current runs and 7.564 s for master. Their startup code sets that flag at
different points, so these numbers are not equivalent completion milestones.

## Startup profiling and IPC optimization

Temporary instrumentation on the same Android phone measured five warm launches
of the current branch with the same 15-verse tab. Panel initialization was
small in this workload: controller initialization took roughly 175–187 ms, with
individually timed panels totaling only tens of milliseconds. Tab restoration
itself took approximately 1.47–1.71 s. Three additional profiling runs observed
28–29 IPC responses before tab readiness and 117–168 ms of summed time between
the response callback and the polling loop noticing it. Some of those waits
overlap and the sum is not a predicted startup improvement.

Cordova IPC now resolves pending calls from their response callbacks rather than
polling every 10 ms; per-channel serialization, readiness checks and timeout
behavior remain in place. Startup also avoids rewriting the persisted cloud-sync
feature state when the preloaded value already matches. Changed or missing
values are still written.

In five-run profiled builds, median tab readiness was 6.661 s before these
changes and 6.432 s afterward. The small sequential samples overlap, and
profiling adds overhead, so this is a preliminary result rather than a reliable
estimate of the improvement. Multi-tab restoration was not measured.
After removing the profiling instrumentation, five further warm launches of the
optimized build had a median tab readiness of 6.426 s (range 6.210–6.761 s).
This is a separate measurement, not a controlled comparison with the profiled
baseline.

### Deferring database initialization further

The earlier traces measured `general_initDatabase` separately at approximately
1.57–1.68 s in the optimized profiled runs. It overlapped settings preload, and
completed before tab restoration began. A later experiment deferred it until a
database request or tab-controller completion rather than introducing a fixed
delay. Saved tag-group selection still waits for the database after tab loading,
and missing or invalid caches start it as needed. This retains live-data refresh
and does not postpone database-dependent operations indefinitely.

In five instrumented event-driven runs on the same phone and single-tab workload,
median tab readiness was 4.629 s (range 4.408–4.749 s). Database initialization
began shortly before measured tab readiness and finished afterward. These
sequential, small samples are not a controlled estimate, and do not cover
multi-tab, cold-cache or saved tag-group performance.

An uninstrumented comparison then measured five warm launches of the original
build followed by five of the final event-driven build. Median tab readiness,
measured from WebView navigation, was 6.318 s (range 6.237–6.711 s) before and
4.713 s (range 4.478–5.152 s) afterward: approximately 1.605 s less in this
workload. Each run restored the same single 15-verse tab on the same phone.
The samples were sequential rather than randomized, so device and run-to-run
variation remain possible.

## Cordova bridge serialization experiment

The `nodejs-mobile-cordova` bridge serializes each event payload as JSON inside a
second JSON-encoded envelope. An isolated prototype replaced this with a single
JSON encoding on both the WebView and Node sides. This changes the wire format
and was tested only as a temporary replacement, not as a compatible plugin release.

On the moto g41, a separate echo app measured five batches of 100 sequential
round trips per payload. The median of the batch medians was 5.3 ms with the
original bridge versus 5.2 ms with the prototype for an empty payload, and
33.0 versus 31.2 ms for 16 KB of plain text. For synthetic quote- and
backslash-heavy payloads, the medians were 21.4 versus 13.3 ms at 1 KB and
137.2 versus 87.0 ms at 16 KB. These measurements include both directions and
the echo handler; they do not represent actual startup payload distributions.

The prototype was then packaged temporarily with Ezra and compared with the
original bridge in an original/prototype/original sequence. Each batch contained
five warm launches restoring the same single book tab with 42 verses. Tab
readiness was measured from WebView navigation until tab loading completed and
two animation frames had passed:

| Bridge and run order | Median tab readiness | Range | Median startup completion |
| --- | ---: | ---: | ---: |
| Original, before | 4.765 s | 4.561–4.930 s | 8.677 s |
| Single-serialization prototype | 4.772 s | 4.672–4.952 s | 8.414 s |
| Original, afterward | 4.770 s | 4.594–4.889 s | 8.773 s |

The prototype showed no meaningful tab-readiness improvement in this workload.
The startup-completion difference is inconclusive given the small sequential
samples. This does not measure launcher time, multi-tab switching, cold starts or
other devices. The original app and bridge were restored after the experiment.

## Native bridge queue-draining experiment

The Android bridge normally delivers one queued WebView-to-Node message per
libuv callback and schedules another callback when the queue remains nonempty.
A temporary, isolated prototype instead drained up to eight messages or 65,536
encoded bytes per callback, allowing an oversized first message. It retained
the existing wire format and Node-side `setImmediate` dispatch. The prototype
was not applied to the plugin.

First, a temporary instrumented Ezra build recorded native queue metadata during
five warm launches on the moto g41, restoring the same single 42-verse book tab.
Through the tab-ready marker, each run observed 16 inbound enqueues and 17
outbound replies across the observed system and application channels. The
maximum observed inbound queue depth was **one** in every run; no enqueue found
another message already queued. Median inbound encoded message size was 58
bytes and the maximum was 79 bytes. Per-run median enqueue-to-drain wait was
246–395 microseconds; the longest observed wait was about 0.79 seconds. This
measurement does not establish the reason for the long wait and does not
include serialization, JavaScript dispatch, or a corresponding outbound
queue-wait breakdown. Logging every message adds overhead. The instrumented
median tab readiness was 4.826 seconds; it is not a controlled comparison with
the earlier uninstrumented measurements.

A separate echo app compared matched baseline and prototype APKs in
baseline/prototype/baseline/prototype order. Each block used one warmup followed
by eight trials in the same app process. The table reports each block's median
trial elapsed time, and, in parentheses, the median of the trials' per-message
p95 round-trip latencies, in milliseconds. Burst cases issue requests
concurrently in groups of the indicated width; 300-message cases use three
groups of 100 unless otherwise noted.

| Workload | Baseline 1 | Prototype 1 | Baseline 2 | Prototype 2 |
| --- | ---: | ---: | ---: | ---: |
| 100 sequential, 64-byte payload | 545.5 (5.9) | 538.3 (5.9) | 550.4 (5.9) | 530.6 (5.8) |
| 100 messages, bursts of 10, 64 bytes | 325.3 (25.4) | 333.6 (25.3) | 338.0 (25.9) | 334.1 (25.5) |
| 300 messages, bursts of 100, 64 bytes | 784.9 (209.0) | 859.6 (222.3) | 860.1 (224.5) | 848.2 (219.7) |
| 100 messages, one burst, 16 KB | 839.9 (656.8) | 941.8 (742.6) | 877.4 (689.4) | 871.3 (708.4) |
| 300 messages, one burst, 64 bytes, deliberate Node stall | 613.3 (500.0) | 659.7 (548.1) | 722.4 (607.4) | 654.4 (536.4) |

These are synthetic round trips, not native drain timings, and the varying
results do not show a repeatable burst improvement. The test did not verify
how many messages were actually queued together. All expected responses were
received with matching payloads and no Node-side ordering errors in these
trials. This does not establish correctness for multiple producers, oversized
messages, messages queued before registration, exceptions, lifecycle changes
or iOS. The benchmark also accumulated a statistics listener on each trial in
both variants. Node timer-delay samples were similar in most non-stall cases;
the deliberate stall itself dominated its case. WebView heartbeat readings were
highly variable, so they cannot establish UI fairness. Node RSS was sampled at
individual points, not measured as a peak; battery use was not measured.

Given the lack of observed startup queue buildup and a repeatable burst win,
the prototype was not packaged into Ezra for an end-to-end comparison.
These results do not rule out improvements for different workloads or queue
patterns. After the experiment, the original Ezra APK was verified and its
42-verse tab loaded without clearing app data or caches.

## Implementation checklist

When adding a startup cache entry:

1. Store it only as a best-effort local representation of already-authoritative
   live data.
2. Include a schema/version field for forward-compatible invalidation.
3. Expose both a cache-hit method and a live-backend fallback.
4. Check Cordova/backend readiness explicitly before crossing the native IPC
   boundary.
5. Replace snapshots as complete documents rather than mixing old and new fields.
6. Deduplicate concurrent rebuilds with a shared promise.
7. Invalidate on mutations or schema corruption and rebuild after readiness.
8. Verify that cache miss, partial cache and cold start behave without startup
   errors.
