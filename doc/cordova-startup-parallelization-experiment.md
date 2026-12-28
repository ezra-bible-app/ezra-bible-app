# Cordova startup parallelization experiment

On 2026-12-28, a temporary Android experiment tested whether overlapping two
independent parts of frontend startup improved the time to restore a tab.
The experimental code was not retained.

## Changes tested

The experiment changed the frontend bundle extracted from the installed debug
APK, without rebuilding other assets:

1. After preloading the default settings, preload `html-cache` concurrently
   with the tag/note preference migration using `Promise.all`. Both finish
   before feature-flag overrides are loaded.
2. On Cordova, start loading tool-panel stylesheets concurrently with locale
   initialization. The existing subsequent stylesheet call remains in place
   and awaits the registry's cached promise before rendering the panels.

The two changes were tested together, not individually. They overlap
asynchronous waiting; they do not make synchronous JavaScript execute on
multiple threads. In particular, Cordova IPC calls using the same function
name are serialized by the renderer's per-function lock.

## Method

The device ran Android 12 and Android System WebView 159.0.8154.107. The
baseline was the previously installed debug APK. The experimental APK was
derived from it by replacing only `assets/www/dist/ezra_init.js` and signing
with the same debug key. The modified bundle passed `node --check`.

Four batches were run in baseline, experiment, experiment, baseline order.
Each batch installed its APK, discarded one post-install warmup, and measured
five subsequent launches. Application data was not cleared. The restored
screen contained 26 verse-text elements in every measured launch.

Using Chrome DevTools attached to the WebView, timings were measured with
`performance.now()` from WebView navigation, not from the Android launcher:

- **Tab ready:** the tab controller's `loadingCompleted` flag was observed,
  followed by two animation frames.
- **Startup complete:** `app_controller.startupCompleted` was observed.

Flags were polled every 20 ms after the debugger attached, so timings include
polling and scheduling uncertainty. Each measured launch reached both
milestones, and no JavaScript exception was observed after debugger
attachment. The only stylesheet link without a loaded sheet had an empty
`href` in both variants. These are limited startup checks, not a complete
functional or visual test.

## Results

Times are seconds; ranges cover the measured launches, excluding warmups.

| Batch | Tab-ready median (range) | Startup-complete median (range) |
| --- | ---: | ---: |
| Baseline 1 | 4.861 (4.761–5.638) | 9.207 (8.637–9.741) |
| Experiment 1 | 4.911 (4.749–5.033) | 8.948 (8.707–9.078) |
| Experiment 2 | 4.882 (4.770–4.958) | 8.787 (8.576–9.117) |
| Baseline 2 | 5.027 (4.827–5.051) | 9.201 (8.947–9.493) |
| Baseline combined | 4.944 (4.761–5.638) | 9.204 (8.637–9.741) |
| Experiment combined | 4.896 (4.749–5.033) | 8.845 (8.576–9.117) |

The experimental combined median was 0.048 s (about 1.0%) lower for tab
readiness and 0.359 s (about 3.9%) lower for startup completion. The small
sample and overlapping ranges do not establish a reliable improvement. Batch
ordering, debugger attachment, device scheduling and the shared backend can
also affect timings. The result cannot attribute an effect to either change
or establish performance on other devices, iOS, or uncached/first-run starts.

The original APK was reinstalled and verified against its saved SHA-256 hash.
Private and external app-data file contents were restored and compared with
pre-experiment snapshots; archived private-file metadata also matched. The
application was left stopped after restoration so another launch would not
change the restored data. No production optimization was retained.

Further investigation should isolate the two changes, repeat measurements on
more devices and both cached and uncached paths, and validate settings
migrations, panel rendering, localization and failure handling before
considering permanent implementation.
