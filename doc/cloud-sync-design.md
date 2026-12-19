# Cloud sync design

This document describes the existing cloud sync implementation: its frontend
controllers, the backend services they use, and the interactions with Dropbox,
Nextcloud, the local database, and SWORD. It covers both
[`frontend/controllers/cloud_sync`](../app/frontend/controllers/cloud_sync) and
[`backend/cloud_sync`](../app/backend/cloud_sync).

## Architecture overview

```mermaid
flowchart LR
  subgraph Frontend
    UI[UI]
    Controller[Cloud sync controller<br/>and provider adapters]
    Zip[Cloud ZIP install<br/>controller]
  end
  subgraph Backend
    DB[Database handler]
    Modules[General and NSI handlers<br/>and cloud module helper]
    Settings[Settings handler]
    Providers[Dropbox and Nextcloud<br/>sync providers]
  end
  subgraph Storage[" "]
    direction TB
    subgraph LocalSystem[Local System]
      Config[Local settings]
      Sword[Local SWORD modules]
      SQLite[Local SQLite database]
    end
    subgraph Cloud
      Dropbox[Dropbox storage]
      Nextcloud[Nextcloud storage]
    end
  end
  style Storage fill:none,stroke:none

  UI --> Controller
  UI --> Zip
  Controller --> IPC[IPC]
  Zip --> IPC
  IPC --> DB
  IPC --> Modules
  IPC --> Settings
  Settings --> Config[Local settings]
  DB --> Providers[Dropbox and Nextcloud<br/>sync providers]
  Modules --> Providers
  Providers --> Dropbox[Dropbox storage]
  Providers --> Nextcloud[Nextcloud storage]
  Modules --> Sword[Local SWORD modules]
  DB --> SQLite[Local SQLite database]
```

The diagram groups related components and shows the main dependencies, not
every call or event. IPC sits between the frontend and backend boundaries.
Local settings, SQLite, and SWORD files are grouped as the local system accessed
by the backend. The provider factory creates storage providers for database
and module operations, while the general handler creates `NextcloudSync`
directly for an unsaved connection test. Both providers extend `RemoteFileSync`.
Dropbox and Nextcloud are alternative services. Dropbox authentication also
interacts directly with the frontend adapter. The settings handler stores
provider configuration and sync results. Component details and notification
flows are described below.

## Component responsibilities

### Frontend

```mermaid
flowchart TD
  Zip[Cloud ZIP install controller] --> Controller[Cloud sync controller]
  Controller --> Registry[Provider registry]
  Registry --> Dropbox[Dropbox adapter]
  Registry --> Nextcloud[Nextcloud adapter]
  Controller --> Config[Config helper]
  Nextcloud --> Config
  Controller --> Settings[Settings service]
  Controller --> Status[Status service]
  Controller --> Repo[Custom repository controller]
  Repo --> Registry
  Zip --> IPC[IPC]
  Dropbox --> IPC
  Nextcloud --> IPC
  Settings --> IPC
  Status --> IPC
  Repo --> IPC
  IPC --> Backend[Backend handlers]
  Backend -. sync and database events .-> Controller
```

Arrows show coordination or lookup dependencies. The repository controller
looks up the selected adapter through callbacks supplied by the cloud sync
controller. Frontend components also use IPC and the event controller, as
described below. The backend is represented as one node rather than its
individual handlers.

| Component | Responsibility and connections |
| --- | --- |
| [Cloud sync controller](../app/frontend/controllers/cloud_sync/cloud_sync_controller.js) | Coordinates dialog initialization, selected provider, validation and saving. Registers both adapters, initializes platform event listeners, and delegates settings, status and repository work. |
| [Provider registry](../app/frontend/controllers/cloud_sync/cloud_sync_provider_registry.js) | Maps provider IDs to frontend adapters and delegates configured-state and display-name queries. This is separate from the backend provider factory. |
| [Dropbox adapter](../app/frontend/controllers/cloud_sync/cloud_sync_dropbox_adapter.js) | Links/reset accounts, manages tokens and link status, handles OAuth callbacks, and triggers the first sync when linked. |
| [Nextcloud adapter](../app/frontend/controllers/cloud_sync/cloud_sync_nextcloud_adapter.js) | Manages URL, username and password form state, validates it and calls general IPC to test a connection before saving. |
| [Config helper](../app/frontend/controllers/cloud_sync/cloud_sync_config_helper.js) | Validates Nextcloud inputs and computes settings to set or remove. A provider change or Nextcloud URL/username change resets sync history and first-sync state. |
| [Settings service](../app/frontend/controllers/cloud_sync/cloud_sync_settings_service.js) | Loads shared options, applies updates via settings IPC, and coordinates a first sync and refresh when needed. |
| [Status service](../app/frontend/controllers/cloud_sync/cloud_sync_status_service.js) | Reads the persisted result and time and displays provider-labeled notifications; empty and `NONE` results are not displayed. |
| [Custom repository controller](../app/frontend/controllers/cloud_sync/custom_module_repo_controller.js) | Manages repository controls, debounced validation and validation-result caching. It calls NSI IPC with unsaved provider overrides and saves repository settings. |
| [Cloud ZIP install controller](../app/frontend/controllers/cloud_sync/cloud_zip_install_controller.js) | Lists and installs selected ZIPs through general IPC and publishes module-added events after successful installation. This is distinct from installation through the custom repository. |

[Startup](../app/frontend/startup.js) initializes the controller and can show
the last sync result. The [options menu](../app/frontend/components/options_menu/options_menu.js)
opens the setup and ZIP-install dialogs. The frontend
[event controller](../app/frontend/controllers/event_controller.js) distributes
database refresh and module-added events to other UI components.

### Backend and shared code

```mermaid
flowchart TD
  Frontend[Frontend components] -- IPC requests --> IPC[IPC]
  IPC --> DB[Database IPC handler]
  IPC --> NSI[NSI IPC handler]
  IPC --> General[General IPC handler]
  IPC --> SettingsHandler[Settings IPC handler]
  DB -. IPC events .-> Frontend
  DB[Database IPC handler] --> Factory[Provider factory]
  NSI[NSI IPC handler] --> Modules[Cloud module helper]
  General[General IPC handler] --> Modules
  Modules --> Factory
  Factory --> Dropbox[Dropbox sync]
  Factory --> Nextcloud[Nextcloud sync]
  General --> Nextcloud
  Dropbox -- extends --> Remote[Remote file sync]
  Nextcloud -- extends --> Remote
  Dropbox --> Hasher[Dropbox content hasher]
  Factory --> Resolution[Shared provider resolution]
  SettingsHandler --> Compatibility[Shared settings compatibility]
```

The general handler uses the NSI handler's cloud module helper for ZIP
operations and creates a Nextcloud client directly for connection tests.
The frontend is represented as one node rather than its individual components.
Settings compatibility is also used by frontend settings IPC.

| Component | Responsibility and connections |
| --- | --- |
| [Database IPC handler](../app/backend/ipc/ipc_db_handler.js) | Initializes the database, triggers and serializes sync runs, calls the provider factory, records results, recovers from failed downloads, and notifies the frontend. |
| [General IPC handler](../app/backend/ipc/ipc_general_handler.js) | Exposes Nextcloud connection testing and ZIP listing/installation; the latter delegates to the NSI handler's cloud module helper. |
| [NSI IPC handler](../app/backend/ipc/ipc_nsi_handler.js) | Owns the cloud module helper, exposes repository validation and integrates cloud modules into repository discovery and installation. |
| [Provider factory](../app/backend/cloud_sync/sync_provider_factory.js) | Resolves the active provider and credentials, constructs Dropbox or Nextcloud clients, enforces database-sync configuration rules, and persists Nextcloud sync state. |
| [Remote file sync](../app/backend/cloud_sync/remote_file_sync.js) | Defines the provider operations, shared retry logic and two-way single-file sync decision. |
| [Dropbox sync](../app/backend/cloud_sync/dropbox_sync.js) | Implements the contract with the Dropbox API, refreshes access tokens, and compares Dropbox content hashes using the [Dropbox content hasher](../app/backend/cloud_sync/dropbox_content_hasher.js). |
| [Nextcloud sync](../app/backend/cloud_sync/nextcloud_sync.js) | Implements the contract using WebDAV and HTTP Basic authentication. It tracks remote ETag and local SHA-256 state because WebDAV has no standard content hash. |
| [Cloud module helper](../app/backend/cloud_sync/cloud_module_helper.js) | Validates and caches a custom repository, installs its packages, and discovers, validates and installs arbitrary cloud ZIPs using provider storage and node-sword-interface. |
| [Provider resolution](../app/lib/cloud_sync_provider.js) | Shared frontend/backend rule: use a supported explicit provider; if none is set, a legacy Dropbox token implies Dropbox. An unsupported explicit value resolves to no provider. |
| [Settings compatibility](../app/lib/cloud_sync_settings.js) | Reconciles and mirrors provider-neutral settings with legacy Dropbox setting names. The [settings handler](../app/backend/ipc/ipc_settings_handler.js) enables this compatibility; [frontend settings IPC](../app/frontend/ipc/ipc_settings.js) also handles aliases. |

## Configuration and first sync

```mermaid
sequenceDiagram
  actor User
  participant UI as Frontend
  participant Backend
  participant Cloud

  User->>UI: Open setup
  UI->>Backend: Load settings via IPC
  opt Connection test or repository validation
    UI->>Backend: Test unsaved settings via IPC
    Backend->>Cloud: Check connection or repository
    Backend-->>UI: Validation result
  end
  User->>UI: Save
  UI->>Backend: Save validated settings via IPC
  opt First sync needed
    UI->>Backend: Request sync via IPC
    Backend->>Cloud: Synchronize database
    Backend-->>UI: Sync request completed
    UI->>UI: Refresh and show result
  end
```

Dropbox linking uses an authorization-code flow with a PKCE verifier stored in
session storage. The browser redirects to `ezrabible://app`; Electron delivers
the callback via `dropbox-auth-callback`, while Cordova uses universal links.
The adapter exchanges the code and stores access/refresh tokens and link status.
Nextcloud validates the URL and credentials in the form, warns for HTTP, and
optionally tests the unsaved values through IPC. Saving Nextcloud invokes the
shared first-sync service; Dropbox invokes a first sync when linked and not
already synced.

Changing the provider removes credentials for the previous provider. Changing
the provider or the Nextcloud URL/username removes recorded sync history,
including Nextcloud ETag/hash state, and sets `firstCloudSyncDone` to false.
Changing only the password does not constitute a remote change in this helper.
Repository validation can use unsaved Nextcloud settings; its backend override
is restricted to provider and Nextcloud credential fields. The repository
controller requires successful validation before saving an enabled repository.

## Database synchronization

```mermaid
sequenceDiagram
  participant UI as Frontend
  participant DB as Database handler
  participant Sync as Sync provider
  participant Cloud

  Note over UI,DB: Sync can also start in the backend
  UI->>DB: Request sync via IPC
  DB->>Sync: Create provider and authenticate
  Sync->>Cloud: Compare remote and local state
  alt Transfer needed
    Sync->>Cloud: Transfer database file
  else Already synced or failed
    Sync-->>DB: No transfer or failure
  end
  Sync-->>DB: Sync result
  DB->>DB: Record result and reload or recover if needed
  opt Reload or status notification
    DB-->>UI: Notify frontend
  end
```

* Database initialization starts a configured sync asynchronously. Sync also
  runs on first setup, before database close, and after configured database
  changes; change-triggered sync is debounced for two minutes and requires
  background sync and after-changes sync to be enabled. On Cordova, a return
  to Wi-Fi can also trigger a sync when Wi-Fi-only is enabled.
* Database sync requires credentials and is disabled for a custom database
  directory. Dropbox additionally requires a refresh token at sync time.
  The handler skips a run when the database directory is unavailable, the
  applicable Wi-Fi restriction is unmet, or another sync is in progress.
* The remote path is `/ezra.sqlite` relative to the provider's app storage.
  First sync and a local database with no notes and no tags prioritize the
  remote file if it exists. Otherwise, when files differ, a newer **or larger**
  remote file is downloaded; if neither applies, the local file is uploaded.
  This is whole-file replacement, not a merge of records.
* Dropbox compares its content hash with a local Dropbox-format hash.
  Nextcloud considers the file synchronized only when both the remote ETag
  and local SHA-256 match the state saved after a previous transfer. Nextcloud
  resolves paths under its `EzraBibleApp` WebDAV folder by default; Dropbox
  uses its app folder.
* The shared sync layer checks the state after transfer and returns result
  codes. The database handler records outcomes such as `DOWNLOAD`, `UPLOAD`,
  `NONE`, and failure strings. It reinitializes the database after a download
  and attempts backup restoration or a reset if a downloaded database is
  corrupt or a failed download changed the local file.
* Retryable network errors, HTTP 5xx and rate limits use the shared retry
  mechanism. The status service suppresses notifications for empty/`NONE`
  results and, when Wi-Fi-only is configured, outside Wi-Fi.

The [frontend IPC renderer](../app/frontend/ipc/ipc_renderer.js) uses Electron
`invoke` for desktop calls and the Node.js channel for Cordova. Backend
`database-updated` and `cloud-storage-synced` events use Electron web contents
or the Cordova channel. The reload notification is delayed by the backend;
the first-sync frontend path also explicitly publishes `on-db-refresh` after
the IPC request returns. Status notifications are requested for change-triggered
syncs, whereas the first-sync path displays its result explicitly.

## Cloud modules

```mermaid
sequenceDiagram
  actor User
  participant UI as Frontend
  participant Backend
  participant Cloud
  participant Sword as SWORD

  alt Validate custom repository
    UI->>Backend: Validate repository via IPC
    Backend->>Cloud: Check index and packages
    Backend-->>UI: Validation result
  else Install arbitrary ZIP
    UI->>Backend: List ZIPs via IPC
    Backend->>Cloud: Find ZIP files
    Backend-->>UI: ZIP list
    User->>UI: Select ZIPs
    UI->>Backend: Install via IPC
    Backend->>Cloud: Download selected ZIP
    Backend->>Sword: Validate and install module
    Backend-->>UI: Installation result
  end
```

* The custom repository is expected to contain `mods.d.tar.gz` and a
  `packages/` directory. Validation checks that the index exists and that
  the packages directory is nonempty. The helper downloads and extracts the
  index into a local cache; the NSI handler exposes cloud entries alongside
  other repositories. Repository package installation downloads
  `packages/<lowercase-module-code>.zip`, extracts it into the SWORD path,
  and refreshes local modules.
* Arbitrary ZIP discovery searches the provider's app storage recursively.
  Installation first downloads and extracts the archive into a temporary
  directory, checks for `mods.d`, `modules`, a module ID and an existing
  installation, then downloads a valid new module again for installation.
  The frontend reports per-file results and publishes translation,
  dictionary or commentary events for corresponding installed types.
* Cloud module operations use `createCloudStorageProvider`, which checks
  credentials but does **not** apply the custom-database-directory restriction
  used by `createSyncProvider`. A custom repository additionally depends on
  its enabled/path/validation settings; arbitrary ZIP installation does not
  require that repository to be enabled.
