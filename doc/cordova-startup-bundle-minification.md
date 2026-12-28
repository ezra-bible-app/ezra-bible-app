# Cordova startup bundle minification experiment

On 2026-12-28, an experiment compared the existing Browserify startup bundle
with a minified version to see whether reducing JavaScript size improves Cordova
startup on Android.

## Method

The test device was a Motorola moto g41 running Android 12 and Android System
WebView 159.0.8154.107. The baseline was the installed debug APK. The
experimental APK was made from that same APK by replacing only
`assets/www/dist/ezra_init.js` with the result of running Terser using
`--compress --mangle`. Both APKs used the same debug signing key. The bundle
name and script-loading path were unchanged.

The original bundle was 8,760,707 bytes; the minified bundle was 6,012,316
bytes, a reduction of approximately 31%. These are uncompressed bundle sizes,
not APK size or download-size measurements.

The APKs were installed in baseline, minified, baseline, minified order. Each
batch had one discarded post-install warmup and five measured launches.
Application data was not cleared. Each launch restored the same tab, and the
measurement observed 50 verse-text elements.

Measurements used the WebView's `performance.now()` clock, starting at WebView
navigation. Tab readiness was recorded after the tab controller reported
loading complete and two animation frames had passed. Startup completion was
recorded when the app's `startupCompleted` flag became true. The flags were
polled every 20 ms, so the results include polling and frame-scheduling
uncertainty. Android launcher-to-WebView time is not included.

## Results

All times are in seconds. Ranges cover the five measured launches in each
batch, excluding warmup.

| Batch | Tab-ready median (range) | Startup-completed median (range) |
| --- | ---: | ---: |
| Baseline 1 | 4.702 (4.451–4.858) | 8.440 (8.222–9.527) |
| Minified 1 | 4.656 (4.310–4.770) | 8.446 (8.101–8.973) |
| Baseline 2 | 4.780 (4.551–4.958) | 9.015 (8.905–9.356) |
| Minified 2 | 4.486 (4.328–4.813) | 8.337 (8.279–8.734) |
| Baseline combined | 4.710 (4.451–4.958) | 8.906 (8.222–9.527) |
| Minified combined | 4.571 (4.310–4.813) | 8.347 (8.101–8.973) |

The combined tab-ready median was approximately 0.139 seconds (2.9%) lower
with minification. The combined startup-completed median was 0.559 seconds
lower. The small samples and overlapping ranges limit confidence in the size
and repeatability of these differences.

Both variants reached the measured startup milestones and restored the
50-verse content. This was not a comprehensive functional test, a cold-data
startup test, or a measurement on other devices or iOS. The original APK was
reinstalled and its startup verified after the experiment. No minification
change was retained in the Cordova build.
