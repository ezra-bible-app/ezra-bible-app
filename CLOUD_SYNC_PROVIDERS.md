# Adding a cloud-sync provider

This guide describes the current integration points for adding a cloud storage
provider to Ezra Bible App. Dropbox and Nextcloud are useful reference
implementations. A provider must support both database synchronization and
cloud-hosted SWORD module operations; registering an adapter alone is not
sufficient.

## Architecture

The frontend configuration dialog runs in the Electron renderer or Cordova
WebView. Its provider adapters manage credentials and provider-specific UI.
The backend runs in the Electron main process or Cordova Node.js process and
uses provider clients for remote file operations. IPC connects the two.

Only one provider is active at a time. The shared
[`cloudSyncProvider` resolver](app/lib/cloud_sync_provider.js) accepts known
provider IDs and preserves the legacy Dropbox-token fallback. The frontend
[cloud-sync controller](app/frontend/controllers/cloud_sync/cloud_sync_controller.js)
coordinates configuration and the backend
[provider factory](app/backend/cloud_sync/sync_provider_factory.js) constructs
storage and database-sync clients.

## 1. Define provider identity and configuration

1. Choose a stable lowercase provider ID and add it to
   `SUPPORTED_CLOUD_SYNC_PROVIDERS` in
   [`cloud_sync_provider.js`](app/lib/cloud_sync_provider.js). Update its
   documented return type and any provider-ID tests. Do not remove the legacy
   Dropbox fallback.
2. Choose provider-specific credential and sync-state keys. Keep shared options,
   custom repository settings and sync history provider-neutral. Existing
   Dropbox-named aliases in
   [`cloud_sync_settings.js`](app/lib/cloud_sync_settings.js) are for
   backwards compatibility; do not repurpose them for provider credentials.
3. Decide how changes to account, server or remote identity invalidate sync
   history, first-sync state and provider-specific metadata. Preserve data when
   the remote is unchanged, and remove old credentials when switching providers.
   Never log tokens or passwords.

## 2. Implement backend storage

Create a provider client under
[`app/backend/cloud_sync/`](app/backend/cloud_sync/) using
[`RemoteFileSync`](app/backend/cloud_sync/remote_file_sync.js) as the base.
Set `providerName` and implement:

| Method | Contract |
| --- | --- |
| `testAuthentication()` | Resolve on success; throw on authentication or connection failure. |
| `getRemoteFileInfo(remotePath)` | Return `null` only if the remote file is absent; otherwise return metadata including `size` and `modified`. Propagate other errors. |
| `downloadFile(remotePath, destinationDir)` | Download to the directory using the remote file's basename; throw on failure. |
| `uploadFile(localPath, remotePath)` | Upload or replace the remote file; throw on failure. |
| `isFileSynced(localPath, remotePath)` | Return whether local and remote contents are in sync, including after a transfer. |
| `getLocalFileHash(localPath)` | Return a stable hash of local content; throw on read failure. |
| `listFolderEntries(remotePath)` | List direct children as `{name, path, isFolder, size}`. Returned paths must work with listing and download; mark a missing-folder error with `notFound = true`. |
| `refreshAccessToken()` | Override the default no-op if storage operations need token refresh. |

Use the base class's `syncFileTwoWay()` and retry helper where appropriate.
Its documented result codes are interpreted by
[`ipc_db_handler.js`](app/backend/ipc/ipc_db_handler.js), which syncs
`/ezra.sqlite`, prioritizes the remote file on the first sync or when the local
database is empty, and checks/reloads the database after downloads. Do not
treat a network or authentication error as a missing remote file: that can
lead to an unintended upload.

Wire the client into [`sync_provider_factory.js`](app/backend/cloud_sync/sync_provider_factory.js):

- Extend `hasCloudStorageCredentials()` and `createCloudStorageProvider()`.
  The latter is also used for module repositories and must work even when a
  custom database directory disables database sync.
- Add construction and persistence of any provider-specific sync state in
  `saveSyncState()`; reload it when constructing the client. Include such keys
  in the remote-change cleanup described below.
- Review [`ipc_db_handler.js`](app/backend/ipc/ipc_db_handler.js) for auth
  lifecycle requirements. Database-sync token refresh is currently explicitly
  handled for Dropbox, while the module helper calls
  `refreshAccessToken()` on its storage client. A provider needing refresh must
  ensure refreshed credentials are available and persisted on both paths.

If the provider needs a connection-test IPC endpoint or an authentication
callback, follow the existing Nextcloud or Dropbox paths through
[`app/backend/ipc/`](app/backend/ipc/) and
[`app/frontend/ipc/`](app/frontend/ipc/). Wire callbacks on both supported
platforms where applicable; do not expose credentials in notifications or logs.

## 3. Add the configuration UI and adapter

Add a provider radio button and settings section to
[`html/boxes.html`](html/boxes.html), using the existing sections as examples.
Add English labels and messages to
[`locales/en/translation.json`](locales/en/translation.json), and add each new
key to the other locale files with the English value as a placeholder. Do not
translate product names or generate translations for other languages.

Create a frontend adapter alongside
[`cloud_sync_dropbox_adapter.js`](app/frontend/controllers/cloud_sync/cloud_sync_dropbox_adapter.js)
and
[`cloud_sync_nextcloud_adapter.js`](app/frontend/controllers/cloud_sync/cloud_sync_nextcloud_adapter.js).
The controller and repository validation currently use these methods:

- `load()` loads persisted provider state; initialize form fields before any
  availability check that reads them. `bindEvents()` connects provider UI
  controls once, with callbacks for shared option/repository updates.
- `isAvailable()` describes whether the selected dialog configuration can
  access storage. `canEditSyncOptions()` independently controls shared sync
  options; for example, Nextcloud permits editing before credentials are
  complete. `isConfigured()` checks persisted configuration, and
  `getDisplayName()` returns the localized name.
- `getSaveFormData()` supplies provider-specific input to the settings-update
  helper; `validate()` returns an object with `valid` and displays errors.
  `save(update)` updates provider state and/or persists credentials.
  `syncAfterSave(runFirstSyncIfNeeded)` handles the provider's first-sync
  behavior. An optional `onDeactivate()` can clear in-memory credentials.
- `getSettingsOverride()` returns the provider ID and unsaved credentials needed
  to validate a custom repository before saving.

Register and instantiate the adapter in
[`cloud_sync_controller.js`](app/frontend/controllers/cloud_sync/cloud_sync_controller.js).
The registry does **not** automatically load adapters, populate forms, bind
events or manage provider section visibility: update
`loadCloudSyncProviderState()`, `populateCloudSyncDialog()`,
`bindCloudSyncDialogEvents()` and `updateCloudSyncProviderVisibility()` as
needed. Avoid evaluating IPC globals at module load time; IPC clients are
initialized later in startup.

Extend [`cloud_sync_config_helper.js`](app/frontend/controllers/cloud_sync/cloud_sync_config_helper.js)
and, if needed, `getCurrentCloudSyncSettings()` and
[`cloud_sync_settings_service.js`](app/frontend/controllers/cloud_sync/cloud_sync_settings_service.js)
to build the provider's settings update and compare remote identities. Remove
the previous provider's credentials and invalidate relevant history/state when
the provider or remote changes. Preserve existing save order and the
provider-specific validation and first-sync behavior.

## 4. Integrate custom repositories and ZIP installation

In [`cloud_module_helper.js`](app/backend/cloud_sync/cloud_module_helper.js),
add the provider's repository display name to `REPOSITORY_NAMES` and add any
unsaved provider settings needed for validation to `OVERRIDABLE_SETTINGS`.
Check that authentication, root paths and folder listing work for both the
custom repository and arbitrary ZIP installation. The custom repository expects
`mods.d.tar.gz` and a nonempty `packages/` directory beneath its configured
path. Cache entries are keyed by provider and repository path; retain the
legacy Dropbox cache handling. Validation checks for the index file, a
`packages` folder and at least one entry in that folder; it does not inspect
the archive or require the entry to be a ZIP file. Module installation looks
for `packages/<lowercase-module-code>.zip`.

The frontend
[`custom_module_repo_controller.js`](app/frontend/controllers/cloud_sync/custom_module_repo_controller.js)
uses the adapter's settings override for validation. The
[ZIP installation controller](app/frontend/controllers/cloud_sync/cloud_zip_install_controller.js)
uses the active provider's configured state and display name. Check repository
listing and installation through the module assistant as well as ZIP
installation, not just database sync.

## 5. Verify behavior

- Extend relevant existing tests, including
  [`sync_provider_factory.spec.js`](app/backend/cloud_sync/__tests__/sync_provider_factory.spec.js),
  [`remote_file_sync.spec.js`](app/backend/cloud_sync/__tests__/remote_file_sync.spec.js),
  [`cloud_module_helper.spec.js`](app/backend/cloud_sync/__tests__/cloud_module_helper.spec.js),
  [`cloud_sync_config_helper.spec.js`](app/frontend/controllers/cloud_sync/__tests__/cloud_sync_config_helper.spec.js)
  and [`cloud_sync_menu_markup.spec.js`](app/frontend/components/options_menu/__tests__/cloud_sync_menu_markup.spec.js).
  Cover credential validation, missing files versus errors, uploads/downloads,
  sync-state persistence, account changes, provider switches and cleanup.
- Run the relevant tests and lint. Follow the project testing guidance: prefer
  manual verification and do not add new Jest test files. Do not run
  `browserify` for ordinary desktop changes.
- For example, run `npm test -- --runInBand app/backend/cloud_sync/__tests__/sync_provider_factory.spec.js app/backend/cloud_sync/__tests__/cloud_module_helper.spec.js app/frontend/controllers/cloud_sync/__tests__/cloud_sync_config_helper.spec.js` for the
  factory, module and settings tests, and `npx eslint <changed-js-files>` for
  the changed JavaScript files. Use `npm start` for desktop checks.
- Manually verify setup, cancellation and reopening, validation feedback,
  connection errors, a first sync with existing remote data, subsequent
  upload/download, restart persistence and switching in both directions.
  Verify custom repository validation, module listing/install and ZIP install.
  Exercise Electron and Android/Cordova where available, including callbacks,
  Wi-Fi-only and background-sync behavior. Use disposable accounts and data.
