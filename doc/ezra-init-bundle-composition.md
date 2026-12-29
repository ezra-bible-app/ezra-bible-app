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

<!-- BEGIN GENERATED:OVERALL_COMPOSITION -->
| Category | Modules | Approximate share of bundled source |
|---|---:|---:|
| Ezra internal code | 152 | 86.00% |
| npm third-party code | 35 | 13.81% |
| Vendored third-party code | 2 | 0.09% |
| **Third-party total** | **37** | **13.90%** |
<!-- END GENERATED:OVERALL_COMPOSITION -->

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

The Cordova bundle includes 35 modules from `node_modules`. The complete npm dependency list, with direct Ezra users where applicable, is:

<!-- BEGIN GENERATED:NPM_DEPENDENCIES -->
| Dependency | Approximate bundled source size | Approximate bundle share | Ezra module(s) using it |
|---|---:|---:|---|
| `codemirror` | 752 KB | 9.35% | [notes_controller.js](../app/frontend/controllers/notes_controller.js) |
| `docx` | 95 KB | 1.18% | [docx_controller.js](../app/frontend/components/docx_export/docx_controller.js), [docx_helper.js](../app/frontend/components/docx_export/docx_helper.js) |
| `fuse.js` | 63 KB | 0.78% | [fuzzy_search.js](../app/frontend/components/generic/fuzzy_search.js) |
| `async-mutex` | 61 KB | 0.76% | [config_option.js](../app/frontend/components/options_menu/config_option.js), [ipc_db.js](../app/frontend/ipc/ipc_db.js), [ipc_renderer.js](../app/frontend/ipc/ipc_renderer.js) |
| `jquery-i18next` | 24 KB | 0.30% | [i18n_controller.js](../app/frontend/controllers/i18n_controller.js) |
| `dropbox` | 17 KB | 0.21% | [cloud_sync_dropbox_adapter.js](../app/frontend/controllers/cloud_sync/cloud_sync_dropbox_adapter.js) |
| `buffer` | 15 KB | 0.19% | [startup.js](../app/frontend/startup.js) |
| `strongs` | 15 KB | 0.19% | [word_study_event_handler.js](../app/frontend/components/tool_panel/word_study_panel/word_study_event_handler.js), [word_study_panel.js](../app/frontend/components/tool_panel/word_study_panel/word_study_panel.js) |
| `tslib` | 13 KB | 0.17% | Transitive dependency; no direct Ezra import found |
| `mousetrap` | 13 KB | 0.16% | [docx_export.js](../app/frontend/components/docx_export/docx_export.js), [info_popup.js](../app/frontend/components/info_popup.js), [module_assistant.js](../app/frontend/components/module_assistant/module_assistant.js), [text_size_settings.js](../app/frontend/components/text_size_settings.js), [commentary_panel.js](../app/frontend/components/tool_panel/commentary_panel.js), [word_study_event_handler.js](../app/frontend/components/tool_panel/word_study_panel/word_study_event_handler.js), [app_controller.js](../app/frontend/controllers/app_controller.js), [cloud_sync_controller.js](../app/frontend/controllers/cloud_sync/cloud_sync_controller.js), [cloud_zip_install_controller.js](../app/frontend/controllers/cloud_sync/cloud_zip_install_controller.js), [custom_repo_controller.js](../app/frontend/controllers/custom_repo_controller.js), [fullscreen_controller.js](../app/frontend/controllers/fullscreen_controller.js), [module_update_controller.js](../app/frontend/controllers/module_update_controller.js), [tab_controller.js](../app/frontend/controllers/tab_controller.js), [verse_list_controller.js](../app/frontend/controllers/verse_list_controller.js), [startup.js](../app/frontend/startup.js) |
| `base64-js` | 12 KB | 0.14% | Transitive dependency; no direct Ezra import found |
| `chart.js` | 6 KB | 0.08% | [verse_statistics_chart.js](../app/frontend/components/verse_statistics_chart.js) |
| `marked` | 5 KB | 0.07% | [docx_controller.js](../app/frontend/components/docx_export/docx_controller.js), [docx_helper.js](../app/frontend/components/docx_export/docx_helper.js), [text_controller.js](../app/frontend/controllers/text_controller.js), [notes_helper.js](../app/frontend/helpers/notes_helper.js) |
| `remove-markdown` | 5 KB | 0.06% | [notes_helper.js](../app/frontend/helpers/notes_helper.js) |
| `darkmode-js` | 5 KB | 0.06% | [theme_controller.js](../app/frontend/controllers/theme_controller.js) |
| `i18next` | 4 KB | 0.05% | [i18n_controller.js](../app/frontend/controllers/i18n_controller.js) |
| `ieee754` | 3 KB | 0.04% | Transitive dependency; no direct Ezra import found |
| `@ungap/custom-elements` | 2 KB | 0.02% | [startup.js](../app/frontend/startup.js) |
<!-- END GENERATED:NPM_DEPENDENCIES -->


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