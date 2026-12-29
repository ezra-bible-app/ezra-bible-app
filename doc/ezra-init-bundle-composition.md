# `ezra_init.js` bundle composition

This document summarizes the Browserify bundles used by the Cordova app. The startup bundle `dist/ezra_init.js` is produced from [`app/frontend/ezra_init.js`](../app/frontend/ezra_init.js). Electron loads the sources directly and is not affected by the exclusions described here. Android and iOS builds minify all bundles when preparing the platform assets; the sizes in this document are unminified and exclude source maps.

Update the generated tables with:

```sh
npm run bundle
npm run analyze-bundle
```

## Bundles

The `bundle` and `bundle-lazy` scripts in [`package.json`](../package.json) define the build.

<!-- BEGIN GENERATED:BUNDLES -->
| File | Loaded | Size on disk |
|---|---|---:|
| `dist/ezra_init.js` | Startup | 2.66 MB |
| `dist/codemirror.js` | On first use | 563 KB |
| `dist/strongs.js` | On first use | 3.08 MB |
| `dist/chart.js` | On first use | 229 KB |
| `dist/fuse.js` | On first use | 65 KB |
| `dist/dropbox.js` | On first use | 88 KB |
<!-- END GENERATED:BUNDLES -->

## Startup bundle composition

<!-- BEGIN GENERATED:OVERALL_COMPOSITION -->
| Category | Modules | Source size | Share |
|---|---:|---:|---:|
| Ezra internal code | 151 | 1.70 MB | 64.18% |
| npm third-party code | 18 | 378 KB | 14.24% |
| Vendored third-party code and data | 2 | 573 KB | 21.58% |
| **Third-party total** | 20 | 951 KB | 35.82% |
| **Total** | 171 | 2.65 MB | 100.00% |
<!-- END GENERATED:OVERALL_COMPOSITION -->

## Largest modules in the startup bundle

<!-- BEGIN GENERATED:LARGEST_MODULES -->
| Module | Source size | Share |
|---|---:|---:|
| [`lib/languages.json`](../lib/languages.json) | 499 KB | 18.80% |
| [`node_modules/marked/lib/marked.umd.js`](../node_modules/marked/lib/marked.umd.js) | 95 KB | 3.56% |
| [`app/frontend/startup.js`](../app/frontend/startup.js) | 91 KB | 3.42% |
| [`node_modules/i18next/dist/cjs/i18next.js`](../node_modules/i18next/dist/cjs/i18next.js) | 89 KB | 3.34% |
| [`lib/hammerjs/hammer.js`](../lib/hammerjs/hammer.js) | 74 KB | 2.78% |
| [`node_modules/buffer/index.js`](../node_modules/buffer/index.js) | 58 KB | 2.20% |
| [`app/frontend/controllers/tab_controller.js`](../app/frontend/controllers/tab_controller.js) | 48 KB | 1.80% |
| [`app/frontend/controllers/text_controller.js`](../app/frontend/controllers/text_controller.js) | 46 KB | 1.72% |
| [`app/frontend/components/tool_panel/commentary_panel.js`](../app/frontend/components/tool_panel/commentary_panel.js) | 42 KB | 1.60% |
| [`app/frontend/controllers/module_search_controller.js`](../app/frontend/controllers/module_search_controller.js) | 39 KB | 1.48% |
<!-- END GENERATED:LARGEST_MODULES -->

## npm dependencies

The table lists the packages that Ezra modules use directly, not their transitive dependencies. It includes packages that are excluded from the startup bundle. For those marked as not shipped, the source size is what they would add without any exclusions.

<!-- BEGIN GENERATED:NPM_DEPENDENCIES -->
| Dependency | Bundle | Source size | Ezra module(s) using it |
|---|---|---:|---|
| `marked` | `ezra_init.js` | 95 KB | [docx_controller.js](../app/frontend/components/docx_export/docx_controller.js), [docx_helper.js](../app/frontend/components/docx_export/docx_helper.js), [text_controller.js](../app/frontend/controllers/text_controller.js), [notes_helper.js](../app/frontend/helpers/notes_helper.js) |
| `i18next` | `ezra_init.js` | 89 KB | [i18n_controller.js](../app/frontend/controllers/i18n_controller.js) |
| `buffer` | `ezra_init.js` | 58 KB | [startup.js](../app/frontend/startup.js) |
| `darkmode-js` | `ezra_init.js` | 35 KB | [theme_controller.js](../app/frontend/controllers/theme_controller.js) |
| `mousetrap` | `ezra_init.js` | 34 KB | [docx_export.js](../app/frontend/components/docx_export/docx_export.js), [info_popup.js](../app/frontend/components/info_popup.js), [module_assistant.js](../app/frontend/components/module_assistant/module_assistant.js), [text_size_settings.js](../app/frontend/components/text_size_settings.js), [commentary_panel.js](../app/frontend/components/tool_panel/commentary_panel.js), [word_study_event_handler.js](../app/frontend/components/tool_panel/word_study_panel/word_study_event_handler.js), [app_controller.js](../app/frontend/controllers/app_controller.js), [cloud_sync_controller.js](../app/frontend/controllers/cloud_sync/cloud_sync_controller.js), [cloud_zip_install_controller.js](../app/frontend/controllers/cloud_sync/cloud_zip_install_controller.js), [custom_repo_controller.js](../app/frontend/controllers/custom_repo_controller.js), [fullscreen_controller.js](../app/frontend/controllers/fullscreen_controller.js), [module_update_controller.js](../app/frontend/controllers/module_update_controller.js), [tab_controller.js](../app/frontend/controllers/tab_controller.js), [verse_list_controller.js](../app/frontend/controllers/verse_list_controller.js), [startup.js](../app/frontend/startup.js) |
| `@ungap/custom-elements` | `ezra_init.js` | 19 KB | [startup.js](../app/frontend/startup.js) |
| `async-mutex` | `ezra_init.js` | 13 KB | [config_option.js](../app/frontend/components/options_menu/config_option.js), [ipc_db.js](../app/frontend/ipc/ipc_db.js), [ipc_renderer.js](../app/frontend/ipc/ipc_renderer.js) |
| `jquery-i18next` | `ezra_init.js` | 4 KB | [i18n_controller.js](../app/frontend/controllers/i18n_controller.js) |
| `remove-markdown` | `ezra_init.js` | 2 KB | [notes_helper.js](../app/frontend/helpers/notes_helper.js) |
| `codemirror` | `codemirror.js` | 560 KB | [notes_controller.js](../app/frontend/controllers/notes_controller.js) |
| `strongs` | `strongs.js` | 3.07 MB | [word_study_event_handler.js](../app/frontend/components/tool_panel/word_study_panel/word_study_event_handler.js), [word_study_panel.js](../app/frontend/components/tool_panel/word_study_panel/word_study_panel.js) |
| `chart.js` | `chart.js` | 227 KB | [verse_statistics_chart.js](../app/frontend/components/verse_statistics_chart.js) |
| `fuse.js` | `fuse.js` | 63 KB | [fuzzy_search.js](../app/frontend/components/generic/fuzzy_search.js) |
| `dropbox` | `dropbox.js` | 86 KB | [cloud_sync_dropbox_adapter.js](../app/frontend/controllers/cloud_sync/cloud_sync_dropbox_adapter.js) |
| `docx` | Not shipped | 808 KB | [docx_controller.js](../app/frontend/components/docx_export/docx_controller.js), [docx_helper.js](../app/frontend/components/docx_export/docx_helper.js) |
| `sanitize-html` | Not shipped | 36 KB | [text_controller.js](../app/frontend/controllers/text_controller.js), [verse_box_helper.js](../app/frontend/helpers/verse_box_helper.js) |
| `@electron/remote` | Not shipped | 25 KB | [theme_controller.js](../app/frontend/controllers/theme_controller.js), [export_helper.js](../app/frontend/helpers/export_helper.js), [i18next_language_detector.js](../app/frontend/platform/i18next_language_detector.js), [startup.js](../app/frontend/startup.js) |
| `electron` | Not shipped | 1 KB | [export_controller.js](../app/frontend/components/docx_export/export_controller.js), [cloud_sync_controller.js](../app/frontend/controllers/cloud_sync/cloud_sync_controller.js), [fullscreen_controller.js](../app/frontend/controllers/fullscreen_controller.js), [i18n_controller.js](../app/frontend/controllers/i18n_controller.js), [ipc_renderer.js](../app/frontend/ipc/ipc_renderer.js), [i18next_language_detector.js](../app/frontend/platform/i18next_language_detector.js), [startup.js](../app/frontend/startup.js), [platform_helper.js](../app/lib/platform_helper.js) |
<!-- END GENERATED:NPM_DEPENDENCIES -->

## Lazy-loaded libraries

[`lazy_library_helper.js`](../app/frontend/helpers/lazy_library_helper.js) loads these scripts when first needed. On Electron it requires the same entry files directly.

| Library | Entry file | Loaded when |
|---|---|---|
| CodeMirror | [`lazy/codemirror.js`](../app/frontend/lazy/codemirror.js) | a note editor is opened |
| strongs | [`lazy/strongs.js`](../app/frontend/lazy/strongs.js) | Strong's dictionary information is shown |
| Chart.js | [`lazy/chart.js`](../app/frontend/lazy/chart.js) | a verse statistics chart is drawn |
| Fuse.js | [`lazy/fuse.js`](../app/frontend/lazy/fuse.js) | the module assistant sets up its language search |
| Dropbox SDK | [`lazy/dropbox.js`](../app/frontend/lazy/dropbox.js) | a Dropbox account is linked |

A new lazy library needs an entry file, an entry in `lazy_library_helper.js`, a `-u` exclusion in `bundle`, a command in `bundle-lazy` and a copy step in the `--fast` path of the Cordova project's `build.sh`.

## Exclusions

The startup bundle excludes:

- `node_modules/electron/index.js`;
- `@electron/remote`, which only works in Electron;
- `sanitize-html`, which is only required by Electron-guarded code;
- [`docx_controller.js`](../app/frontend/components/docx_export/docx_controller.js) and with it `docx`, because the Word export is only available on Electron;
- [`emoji_helper.js`](../app/frontend/helpers/emoji_helper.js) and [`fs_helper.js`](../app/frontend/helpers/fs_helper.js);
- the lazy-loaded entry files listed above.

## Trimmed language data

The `bundle` script applies the Browserify transform [`trim_languages_transform.js`](../build_scripts/trim_languages_transform.js), which removes data from [`lib/languages.json`](../lib/languages.json) that the app does not use: `scope`, `iso6392B`, the type `living`, native names which equal the English name and the value of `iso6393`, of which only the presence is checked. All languages and translated names are kept. The source file is unchanged, so Electron uses the full data. Extend the transform and its test if the app starts using one of the removed values.

## Analysis method

[`analyze_ezra_init_bundle.js`](../build_scripts/analyze_ezra_init_bundle.js) runs Browserify in `--deps` mode with the arguments from `package.json` and measures the UTF-8 size of each module's source. The Browserify wrapper is not included, so these sizes differ slightly from the size on disk. They are not gzip or runtime-memory measurements.
