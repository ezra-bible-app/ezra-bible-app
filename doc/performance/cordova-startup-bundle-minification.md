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

## esbuild JavaScript experiment

A second experiment on 2026-12-28 compared three frontend bundles built from
the same app source revision (`87d8f2abf`):

- Browserify 17.0.0 without minification;
- Browserify followed by Terser 5.12.1 with `--compress --mangle`; and
- an experimental esbuild 0.28.2 bundle with minification and a Chrome 57
  target.

The esbuild prototype used a temporary compatibility plugin to apply brfs
2.0.2 to relevant JavaScript sources, resolve Browserify's Node built-in
shims, and externalize selected desktop-only dependencies. This is not a
production-ready migration: in particular, Browserify's global injection,
external module behavior, dynamic imports, and code using `eval` require
further compatibility testing. Only the bundle asset was replaced in each
matched debug APK; no other application assets were changed.

On the same phone, six batches were run in Browserify, Terser, esbuild,
esbuild, Terser, Browserify order. Each had one discarded post-install warmup
and five measured launches, using the timing method above and without clearing
application data. All 30 measured launches reached both milestones and
restored 50 verse-text elements. One unminified Browserify run took 7.612 s to
reach tab readiness and is included in the results.

| Bundle | Bytes | Tab-ready median (range), 10 runs | Startup-completed median (range), 10 runs |
| --- | ---: | ---: | ---: |
| Browserify | 8,775,541 | 4.741 s (4.523–7.612 s) | 8.856 s (7.978–11.578 s) |
| Browserify + Terser | 6,012,950 | 4.703 s (4.430–4.990 s) | 8.746 s (8.034–9.805 s) |
| esbuild | 6,963,972 | 4.963 s (4.788–5.156 s) | 9.285 s (8.825–10.103 s) |

The esbuild tab-ready median was about 0.222 s slower than unminified
Browserify and 0.260 s slower than Browserify + Terser in this small sample.
The ranges overlap, so the results do not establish a general performance
ordering. The esbuild bundle was about 16% larger than the Terser bundle.

As a rough local build-time check, two Browserify CLI runs each took 3.47 s,
and their Terser steps took 14.74 and 14.99 s. One full esbuild prototype
process, including its compatibility plugin and process startup, took 0.73 s;
its internal build timer was approximately 0.59 s. These warm-filesystem,
single-machine timings are indicative only, and the prototype does not yet
provide a proven equivalent build.

## CSS bundling experiment

The app's CSS cannot safely be reduced to one universal stylesheet without
additional changes: the main document switches its jQuery UI theme, inserts
panel styles at a specific cascade position, and some web components load
styles inside separate shadow roots. Bundling unused styles or moving them
across these boundaries can change behavior.

An isolated prototype used esbuild to bundle and minify 17 compatible static
main-document stylesheets into three groups, retaining their order, media
attributes, and positions around the theme and panel-style anchor. Relative
asset URLs were kept pointing at their original locations. The switchable
theme, dynamically loaded panel styles, Cordova theme, and shadow-root styles
were not bundled. Thus this measures **partial main-document bundling**, not
all CSS in the application. Browserify was not used for this CSS experiment.
The combined input was 259,404 bytes; the three outputs totaled 222,239 bytes.
The loaded main-document stylesheet link count fell from 24 to 10 on this
particular restored screen.

The CSS APK used the same unminified Browserify JavaScript as the baseline.
Four batches were run in baseline, bundled, baseline, bundled order, with
one discarded post-install warmup and five measured launches per batch. The
first baseline batch was also the final Browserify batch in the JavaScript
experiment above. Application data was not cleared.

| Stylesheets | Tab-ready median (range), 10 runs | Startup-completed median (range), 10 runs |
| --- | ---: | ---: |
| Original | 4.741 s (4.523–7.612 s) | 8.822 s (7.978–11.578 s) |
| Bundled and minified | 4.801 s (4.503–5.204 s) | 8.754 s (8.560–9.482 s) |

These results do not show a reliable startup improvement; bundling and
minification were changed together, so their individual effects cannot be
separated. All measured runs restored 50 verse-text elements. A screenshot
inspection and sampled computed styles and geometry for 12 main-document
selectors matched on the restored screen, and all nonempty stylesheet links
loaded. This is a limited smoke check, not a full visual or functional
regression test; alternate themes, panels, shadow-root content, other screens,
and iOS were not comprehensively tested.

The original phone APK was restored and verified byte-for-byte after both
experiments. Neither prototype was retained in the production build.

## SWC minification experiment

On 2026-12-28, a further experiment compared SWC 1.16.32 with Terser 5.12.1
as minifiers **after Browserify**, without changing the bundler. Both
minifiers received the same 8,760,707-byte Browserify bundle extracted from
the installed APK. SWC used its JavaScript `minify` API with compression and
mangling enabled, `module: false`, and top-level compression and mangling
disabled. Terser used `--compress --mangle`. These are comparable practical
settings, not a guarantee of identical optimizations or semantics.

Both outputs passed Node's syntax check. Matched debug APKs were created from
the same original APK by replacing only `assets/www/dist/ezra_init.js`. On the
same moto g41, the APKs were installed in Terser, SWC, Terser, SWC order.
Each batch had one discarded post-install warmup and five measured launches,
using the WebView timing method above and without clearing application data.
All 20 measured launches reached both milestones and restored 50 verse-text
elements. This startup check is not a comprehensive functional or
compatibility test.

| Minifier | Output bytes | Tab-ready median (range), 10 runs | Startup-completed median (range), 10 runs |
| --- | ---: | ---: | ---: |
| Terser | 6,012,315 | 4.726 s (4.469–4.875 s) | 8.802 s (8.144–9.175 s) |
| SWC | 6,020,977 | 4.773 s (4.558–4.918 s) | 8.862 s (7.927–9.184 s) |

SWC's bundle was 8,662 bytes (about 0.14%) larger. Its tab-ready median was
about 47 ms slower in this sample, but the ranges overlap substantially; this
does not establish a meaningful startup difference.

For a rough local minification-time comparison, two sequential, alternating
SWC process runs each took 1.58 s wall time, while two Terser CLI runs took
14.64 s and 14.94 s. These include process startup, input reading and output
writing, but exclude Browserify and APK packaging. The SWC runs used the
programmatic API via a small Node script, while Terser used its CLI. These
two warm-filesystem samples suggest a build-time advantage, not a general
benchmark.

The original phone APK was restored and verified byte-for-byte afterward.
SWC was installed only in an isolated experiment directory; no production
dependency or build change was retained. Other devices, older supported
WebViews, iOS, `eval`-dependent paths, and application features beyond the
startup smoke test require separate validation before considering a switch.

## Combined Terser and CSS bundling experiment

On 2026-12-28, a direct comparison tested Terser and the partial main-document
CSS bundling described above together. The original installed debug APK was
the baseline. The experimental APK was derived from it by replacing the
Browserify bundle with Terser's `--compress --mangle` output and replacing
17 static stylesheet links with the same three esbuild-generated, minified
CSS groups described above. Theme switching, dynamically inserted panel
styles, Cordova theme and shadow-root styles remained separate. The JavaScript
bundle decreased from 8,760,707 to 6,012,315 bytes; the 17 CSS inputs
totaled 259,404 bytes and the three CSS outputs totaled 222,239 bytes.

On the same moto g41 and WebView version, four batches were run in baseline,
combined, baseline, combined order. Each had one discarded post-install warmup
and five measured launches, without clearing application data. This time the
restored tab contained 26 verse-text elements. The timer and milestones were
the same WebView navigation-based measurements described above; every measured
launch reached both milestones, restored the 26 elements and had no nonempty
main-document stylesheet link without a loaded sheet.

| Batch | Tab-ready median (range) | Startup-completed median (range) |
| --- | ---: | ---: |
| Baseline 1 | 4.690 s (4.461–4.843 s) | 8.758 s (8.403–9.378 s) |
| Combined 1 | 4.638 s (4.337–4.840 s) | 8.778 s (8.588–8.869 s) |
| Baseline 2 | 4.728 s (4.548–5.367 s) | 9.078 s (8.314–9.429 s) |
| Combined 2 | 4.508 s (4.473–4.668 s) | 8.706 s (8.536–9.051 s) |
| Baseline combined | 4.708 s (4.461–5.367 s) | 8.992 s (8.314–9.429 s) |
| Terser + CSS combined | 4.595 s (4.337–4.840 s) | 8.742 s (8.536–9.051 s) |

The combined sample's median was 0.113 s (about 2.4%) faster for tab
readiness and 0.250 s faster for startup completion. The small samples,
overlapping ranges, batch ordering, 20 ms polling and frame scheduling limit
confidence; this does not establish a reliable improvement on other launches
or devices. The test did not isolate the individual contributions of Terser
and CSS bundling, measure cold-data startup, or include Android launcher time.
The startup checks do not replace full functional or visual testing.

The original APK was restored and verified byte-for-byte, and its restored
tab was checked again. No production build changes were retained.
