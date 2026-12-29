# `ezra_init.js` bundle composition

This document summarizes the composition of the Browserify bundle [`dist/ezra_init.js`](../dist/ezra_init.js), produced from [`app/frontend/ezra_init.js`](../app/frontend/ezra_init.js).

## Build overview

The bundle is built with Browserify by the `bundle` script in [`package.json`](../package.json):

```sh
browserify app/frontend/ezra_init.js \
  -u node_modules/electron/index.js \
  -u @electron/remote \
  -u sanitize-html \
  -u app/frontend/helpers/emoji_helper.js \
  -u app/frontend/helpers/fs_helper.js \
  -t brfs --bare --ignore-missing \
  -o dist/ezra_init.js
```

The Cordova bundle is approximately **8.28 MB** and contains **189 Browserify modules**.

## Overall composition

| Category | Modules | Approximate share of bundled source |
|---|---:|---:|
| Ezra internal code | 152 | 85.71% |
| npm third-party code | 35 | 14.13% |
| Vendored third-party code | 2 | 0.06% |
| **Third-party total** | **37** | **14.19%** |

These percentages are based on the source-character sizes of the 189 module bodies in the bundle, rather than final on-disk bytes. The Browserify wrapper and surrounding bundle code are excluded. This is a useful composition overview, but it is not a gzip or runtime-memory measurement.

## Ezra internal code

The bundle contains 151 modules from [`app/`](../app) plus internal supporting modules from locale/package content. Internal modules cover:

- application startup and platform initialization;
- IPC bridges and controllers;
- UI components and tool panels;
- book, verse, tag, note, cloud-sync, and theme functionality;
- Ezra helper modules and application-specific utilities.

The bundle entry is [`app/frontend/ezra_init.js`](../app/frontend/ezra_init.js), which initializes the Ezra platform helper and startup module and handles the application's load event.

The largest internal module is [`app/frontend/helpers/verse_box_helper.js`](../app/frontend/helpers/verse_box_helper.js), at roughly 1.87 MB of bundled source.

## Third-party code

### npm dependencies

The Cordova bundle includes 35 modules from `node_modules`. The largest dependencies by bundled source size are:

| Dependency | Approximate bundled source size | Approximate bundle share |
|---|---:|---:|
| `strongs` | 432 KB | 5.51% |
| `codemirror` | 321 KB | 4.09% |
| `docx` | 92 KB | 1.18% |
| `fuse.js` | 61 KB | 0.78% |
| `async-mutex` | 59 KB | 0.75% |
| `darkmode-js` | 31 KB | 0.40% |
| `dropbox` | 24 KB | 0.30% |
| `tslib` | 16 KB | 0.21% |
| `buffer` | 15 KB | 0.19% |

Other included npm dependencies include `mousetrap`, `i18next`, `jquery-i18next`, `marked`, `Chart.js`, `DropBox`, `Docx`, `darkmode-js`, `Fuse.js`, `remove-markdown`, `dayjs`, `tslib`, `buffer`, `base64-js`, and DOM parser/serializer utilities.

### Vendored code

Two non-npm modules are classified as vendored third-party code:

- [`lib/hammerjs/hammer.js`](../lib/hammerjs/hammer.js);
- bundled language data from [`lib/languages.json`](../lib/languages.json).

Together, these account for approximately 0.06% of bundled module source.

## Exclusions

The bundle command excludes:

- `node_modules/electron/index.js`;
- `@electron/remote`, which is used only by the Electron renderer and not by Cordova;
- `sanitize-html`, which is required only by Electron guarded sanitization code and not by Cordova runtime paths;
- [`app/frontend/helpers/emoji_helper.js`](../app/frontend/helpers/emoji_helper.js);
- [`app/frontend/helpers/fs_helper.js`](../app/frontend/helpers/fs_helper.js).

## Analysis method

The composition was measured from the module list returned by Browserify and the module bodies in `dist/ezra_init.js`:

1. ran Browserify in `--list` mode with the same transformations and exclusions as the bundle script;
2. classified each listed source file as Ezra code, npm dependency, or vendored code;
3. measured the corresponding module-body source sizes in the generated bundle;
4. summed module counts and source sizes by category.

The relative sizes can change as application code, dependencies, or the generated bundle are updated.