# Startup impact of the bundle size reduction

Measured on 2026-12-29.

## Results

Cold start times measured on a moto g41 (MediaTek MT6768, Android 12). "Before" is the app without the exclusions, lazy loading and minification described in [`ezra_init.js` bundle composition](../ezra-init-bundle-composition.md). Each value is the median of 10 launches.

| Release build, time since launch | Before | Exclusions and lazy loading | Plus minification (current) |
|---|---:|---:|---:|
| Bible text visible | 6.84 s | 6.52 s | 6.34 s |
| Controls unlocked | 7.48 s | 7.22 s | 7.02 s |

| Release build, time since page load started | Before | Exclusions and lazy loading | Plus minification (current) |
|---|---:|---:|---:|
| First contentful paint | 880 ms | 668 ms | 616 ms |
| Node bridge ready | 1585 ms | 1380 ms | 1353 ms |
| Controls unlocked | 5547 ms | 5206 ms | 5106 ms |

| Debug build | Before | Current |
|---|---:|---:|
| Bible text visible, since launch | 8.18 s | 8.00 s |
| Controls unlocked, since launch | 8.83 s | 8.74 s |
| First contentful paint, since page load started | 1520 ms | 1474 ms |
| APK size | 129.3 MB | 134.5 MB |

## Findings

- **Release builds** start about 0.5 s (6 %) faster, and the first paint happens 30 % earlier. Slightly more than half of the 0.5 s comes from the exclusions and lazy loading, the rest from minification. Controls were unlocked after 7.17–7.81 s before and 6.77–7.23 s now.
- **Debug builds** show no meaningful difference: the 0.1–0.2 s change is within the variation between launches. The inline source maps make the bundles about as large as before, and the APK about 5 MB larger.
- **Remaining cost** is dominated by work which bundle size does not affect: about 2 s pass between launch and the start of page loading, and in a release build about 3 of the following 5 s lie between the start of SWORD initialization and the database being ready.

## Trimmed language data

[Trimming `lib/languages.json`](../ezra-init-bundle-composition.md#trimmed-language-data) reduces the minified `ezra_init.js` from 1.91 MB to 1.52 MB. On the same phone, evaluating the language data alone in the WebView took 70 ms before and 53 ms after (median of 30 evaluations, repeated three times).

This gain of about 17 ms was not visible in cold starts. After 8–16 launches per variant, the median time from page load to unlocked controls was 6.15 s before and 6.08 s after in the debug build, and 5.00 s before and 5.06 s after in the release build. The measurement was stopped early, so these figures only show that the effect is small compared to the variation between launches.

## Measurement method

- "Before" is app revision `ec4e6ea17^`, "current" is `c38307064`. The middle release variant is the current revision without minification.
- All variants were installed under the temporary application ID `net.ezrabibleapp.cordova.perf`, so they shared the same data and did not touch the installed app.
- Data set: the SWORD modules of a real installation, one tab showing John 1 (KJV), an otherwise empty database and no Dropbox sync. Startup with a large database, many tabs or sync enabled will be slower.
- Each launch was a cold start after `adb shell am force-stop`. Two warm-up launches after each installation were discarded. Variants were measured in two rounds of 5 launches, the second in reverse order.
- Milestones come from the built-in profiler [`lib/startup_profile.js`](../../lib/startup_profile.js), enabled with `localStorage.setItem('ezra.startupProfiling', '1')`. "Bible text visible" is its `meaningful-content-frame` milestone.
- Release WebViews do not write console messages to `logcat`. For the measurement, `onConsoleMessage` in the generated `SystemWebChromeClient.java` was temporarily overridden to log the profiler lines.
- The time needed to load a lazy bundle on first use was not measured.
