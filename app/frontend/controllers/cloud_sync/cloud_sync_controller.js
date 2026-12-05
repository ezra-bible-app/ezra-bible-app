/* This file is part of Ezra Bible App.

   Copyright (C) 2019 - 2026 Ezra Bible App Development Team <contact@ezrabibleapp.net>

   Ezra Bible App is free software: you can redistribute it and/or modify
   it under the terms of the GNU General Public License as published by
   the Free Software Foundation, either version 2 of the License, or
   (at your option) any later version.

   Ezra Bible App is distributed in the hope that it will be useful,
   but WITHOUT ANY WARRANTY; without even the implied warranty of
   MERCHANTABILITY or FITNESS FOR A PARTICULAR PURPOSE.  See the
   GNU General Public License for more details.

   You should have received a copy of the GNU General Public License
   along with Ezra Bible App. See the file LICENSE.
   If not, see <http://www.gnu.org/licenses/>. */


/**
 * This controller manages the settings for database synchronization. 
 * @module cloudSyncController
 * @category Controller
 */

const Mousetrap = require('mousetrap');
const PlatformHelper = require('../../../lib/platform_helper.js');
const platformHelper = new PlatformHelper();
const eventController = require('../event_controller.js');
const { buildCloudSyncSettingsUpdate } = require('../../helpers/cloud_sync_config_helper.js');
const { resolveCloudSyncProvider } = require('../../../lib/cloud_sync_provider.js');
const DropboxCloudSyncAdapter = require('./cloud_sync_dropbox_adapter.js');
const NextcloudCloudSyncAdapter = require('./cloud_sync_nextcloud_adapter.js');
const CloudSyncProviderRegistry = require('./cloud_sync_provider_registry.js');
const CustomModuleRepoController = require('./custom_module_repo_controller.js');

const DROPBOX_TOKEN_SETTINGS_KEY = 'dropboxToken';
const DROPBOX_LINK_STATUS_SETTINGS_KEY = 'dropboxLinkStatus';
const DROPBOX_ONLY_WIFI_SETTINGS_KEY = 'dropboxOnlyWifi';
const DROPBOX_ENABLE_BACKGROUND_SYNC_KEY = 'dropboxEnableBackgroundSync';
const DROPBOX_SYNC_AFTER_CHANGES_KEY = 'dropboxSyncAfterChanges';
// The custom module repo settings keys keep their original (Dropbox) names for compatibility with existing configurations
const USE_CUSTOM_MODULE_REPO_SETTINGS_KEY = 'dropboxUseCustomModuleRepo';
const CUSTOM_MODULE_REPO_SETTINGS_KEY = 'dropboxCustomModuleRepo';
const DROPBOX_LAST_SYNC_RESULT_KEY = 'lastDropboxSyncResult';
const DROPBOX_LAST_SYNC_TIME_KEY = 'lastDropboxSyncTime';
const DROPBOX_FIRST_SYNC_DONE_KEY = 'firstDropboxSyncDone';
const CLOUD_SYNC_PROVIDER_KEY = 'cloudSyncProvider';
const NEXTCLOUD_URL_KEY = 'nextcloudUrl';
const NEXTCLOUD_USERNAME_KEY = 'nextcloudUsername';
const NEXTCLOUD_PASSWORD_KEY = 'nextcloudPassword';

let cloudSyncInitDone = false;
let cloudSyncOnlyWifi = false;
let cloudSyncEnableBackgroundSync = true;
let cloudSyncAfterChanges = false;
let cloudSyncUseCustomModuleRepo = false;
let cloudSyncCustomModuleRepo = null;
let cloudSyncFirstSyncDone = false;
let lastConnectionType = undefined;
let activeCloudSyncProvider = null;
let cloudSyncNextcloudUrl = '';
let cloudSyncNextcloudUsername = '';

let resetDropboxConfiguration = false;

const dropboxAdapterContext = {
  redirectHandled: false,
  platformHelper,
  eventController,
  updateOptionsState: () => updateCloudSyncOptionsState(),
  showSyncResultMessage: () => module.exports.showSyncResultMessage(),
  get resetConfiguration() {
    return resetDropboxConfiguration;
  },
  set resetConfiguration(value) {
    resetDropboxConfiguration = value;
  },
  get firstSyncDone() {
    return cloudSyncFirstSyncDone;
  },
  set firstSyncDone(value) {
    cloudSyncFirstSyncDone = value;
  }
};

const dropboxAdapter = new DropboxCloudSyncAdapter(dropboxAdapterContext);
const nextcloudAdapter = new NextcloudCloudSyncAdapter();
const providerRegistry = new CloudSyncProviderRegistry();
providerRegistry.register('dropbox', dropboxAdapter);
providerRegistry.register('nextcloud', nextcloudAdapter);

const customModuleRepoController = new CustomModuleRepoController({
  getSelectedProvider: () => getSelectedCloudSyncProvider(),
  getProviderAdapter: provider => providerRegistry.get(provider),
  isSelectedStorageAvailable: () => isSelectedCloudStorageAvailable(),
  setSaveButtonEnabled: enabled => setSaveButtonEnabled(enabled)
});

module.exports.isInitDone = function() {
  return cloudSyncInitDone;
};

window.handleOpenURL = url => dropboxAdapter.handleRedirect(url);

module.exports.init = function() {
  if (platformHelper.isElectron()) {

    require('electron').ipcRenderer.on('cloud-storage-synced', () => {
      module.exports.showSyncResultMessage();
    });

    require('electron').ipcRenderer.on('database-updated', () => {
      eventController.publishAsync('on-db-refresh');
    });

  } else if (platformHelper.isCordova()) {

    // eslint-disable-next-line no-undef
    nodejs.channel.on('cloud-storage-synced', () => {
      module.exports.showSyncResultMessage();
    });

    // eslint-disable-next-line no-undef
    nodejs.channel.on('database-updated', () => {
      eventController.publishAsync('on-db-refresh');
    });

    const CONNECTION_MONITORING_CYCLE_MS = 5000;

    setInterval(() => {

      if (cloudSyncOnlyWifi &&
          lastConnectionType !== undefined &&
          lastConnectionType != 'wifi' &&
          navigator.connection.type == 'wifi') {

        ipcDb.syncCloudStorage();
      }

      ipcGeneral.setConnectionType(navigator.connection.type);
      lastConnectionType = navigator.connection.type;

    }, CONNECTION_MONITORING_CYCLE_MS);
  }

  eventController.subscribe('on-locale-changed', () => {
    if (!cloudSyncInitDone) {
      return;
    }

    var newButtons = {};
    newButtons[i18n.t("general.save")] = {
      id: 'save-cloud-sync-config-button',
      text: i18n.t("general.save"),
      click: async () => {
        handleCloudSyncConfigurationSave();
      }
    };
    newButtons[i18n.t("general.cancel")] = {
      id: 'cancel-cloud-sync-config-button',
      text: i18n.t("general.cancel"),
      click: () => {
        $('#cloud-sync-box').dialog("close");
      }
    };

    $('#cloud-sync-box').dialog('option', 'title', i18n.t("cloud-sync.setup-cloud-sync"));
    $('#cloud-sync-box').dialog('option', 'buttons', newButtons);
  });
};

module.exports.showCloudSyncConfigDialog = async function() {
  await initCloudSync();

  Mousetrap.bind('esc', () => { $('#cloud-sync-box').dialog("close"); });
  $('#cloud-sync-box').dialog("open");
};

/**
 * Returns the active cloud sync provider ('dropbox', 'nextcloud' or null).
 * Installations without the cloudSyncProvider setting but with a Dropbox token are treated as Dropbox.
 */
module.exports.getActiveCloudSyncProvider = async function() {
  const cloudSyncProvider = await ipcSettings.get(CLOUD_SYNC_PROVIDER_KEY, null);
  const dropboxToken = await ipcSettings.get(DROPBOX_TOKEN_SETTINGS_KEY, null);
  return resolveCloudSyncProvider(cloudSyncProvider, dropboxToken);
};

/**
 * Returns true if the active cloud sync provider is fully configured (Dropbox linked / Nextcloud credentials set).
 */
module.exports.isCloudStorageConfigured = async function() {
  const provider = await module.exports.getActiveCloudSyncProvider();

  if (provider === 'dropbox') {
    const linkStatus = await ipcSettings.get(DROPBOX_LINK_STATUS_SETTINGS_KEY, null);
    return linkStatus === 'LINKED';
  }

  if (provider === 'nextcloud') {
    const url = await ipcSettings.get(NEXTCLOUD_URL_KEY, '');
    const username = await ipcSettings.get(NEXTCLOUD_USERNAME_KEY, '');
    const password = await ipcSettings.get(NEXTCLOUD_PASSWORD_KEY, '');
    return !!url && !!username && !!password;
  }

  return false;
};

/**
 * Returns the display name of the active cloud sync provider ('Dropbox' / 'Nextcloud').
 */
module.exports.getActiveProviderDisplayName = async function() {
  return getProviderDisplayName(await module.exports.getActiveCloudSyncProvider());
};

function getProviderDisplayName(provider) {
  return provider === 'nextcloud' ? i18n.t('cloud-sync.provider-nextcloud') : i18n.t('cloud-sync.provider-dropbox');
}

module.exports.showSyncResultMessage = async function() {
  let onlyWifi = await ipcSettings.get(DROPBOX_ONLY_WIFI_SETTINGS_KEY, false);
  if (onlyWifi && navigator.connection.type != 'wifi') {
    // We return directly and do not show any sync message if the only WiFi option is enabled and we are not on WiFi.
    return;
  }

  let lastDropboxSyncTime = '--';
  const rawDropboxSyncTime = await ipcSettings.get(DROPBOX_LAST_SYNC_TIME_KEY, null);
  if (rawDropboxSyncTime !== null) {
    lastDropboxSyncTime = new Date(rawDropboxSyncTime);
    lastDropboxSyncTime = lastDropboxSyncTime.toLocaleDateString() + ' / ' + lastDropboxSyncTime.toLocaleTimeString();
  }

  const lastDropboxSyncResult = await ipcSettings.get(DROPBOX_LAST_SYNC_RESULT_KEY, '');
  console.log(`Last Dropbox sync result: ${lastDropboxSyncResult}`);

  if (lastDropboxSyncResult != null && lastDropboxSyncResult != "" && lastDropboxSyncResult != "NONE") {
    let msgPosition = platformHelper.getIziPosition();
    const provider = getProviderDisplayName(await module.exports.getActiveCloudSyncProvider());

    if (lastDropboxSyncResult.indexOf('FAILED') != -1) {
      // eslint-disable-next-line no-undef
      iziToast.error({
        title: i18n.t('cloud-sync.sync-msg-title', { provider }),
        message: i18n.t('cloud-sync.sync-failed-msg', { provider, date: lastDropboxSyncTime, syncResult: lastDropboxSyncResult }),
        position: msgPosition,
        timeout: 10000
      });
    } else {
      // eslint-disable-next-line no-undef
      iziToast.success({
        title: i18n.t('cloud-sync.sync-msg-title', { provider }),
        message: i18n.t('cloud-sync.sync-success-msg', { provider, date: lastDropboxSyncTime }),
        position: msgPosition,
        timeout: 5000
      });
    }
  }
};

async function loadSharedCloudSyncSettings() {
  const [onlyWifi, enableBackgroundSync, useCustomModuleRepo,
         customModuleRepo, firstSyncDone, syncAfterChanges] = await Promise.all([
    ipcSettings.get(DROPBOX_ONLY_WIFI_SETTINGS_KEY, false),
    ipcSettings.get(DROPBOX_ENABLE_BACKGROUND_SYNC_KEY, true),
    ipcSettings.get(USE_CUSTOM_MODULE_REPO_SETTINGS_KEY, false),
    ipcSettings.get(CUSTOM_MODULE_REPO_SETTINGS_KEY, 'custom_module_repo'),
    ipcSettings.get(DROPBOX_FIRST_SYNC_DONE_KEY, false),
    ipcSettings.get(DROPBOX_SYNC_AFTER_CHANGES_KEY, false)
  ]);

  cloudSyncOnlyWifi = onlyWifi;
  cloudSyncEnableBackgroundSync = enableBackgroundSync;
  cloudSyncUseCustomModuleRepo = useCustomModuleRepo;
  cloudSyncCustomModuleRepo = customModuleRepo;
  cloudSyncFirstSyncDone = firstSyncDone;
  cloudSyncAfterChanges = syncAfterChanges;
}

async function loadCloudSyncProviderState() {
  const [provider] = await Promise.all([
    module.exports.getActiveCloudSyncProvider(),
    dropboxAdapter.load(),
    nextcloudAdapter.load()
  ]);

  activeCloudSyncProvider = provider;
  cloudSyncNextcloudUrl = nextcloudAdapter.url;
  cloudSyncNextcloudUsername = nextcloudAdapter.username;
}

function populateCloudSyncDialog() {
  document.getElementById('only-sync-on-wifi').checked = cloudSyncOnlyWifi;
  document.getElementById('database-sync').checked = cloudSyncEnableBackgroundSync;
  document.getElementById('sync-dropbox-after-changes').checked = cloudSyncAfterChanges;
  document.getElementById('use-custom-module-repo').checked = cloudSyncUseCustomModuleRepo;
  document.getElementById('custom-module-repo-folder').value = cloudSyncCustomModuleRepo;

  nextcloudAdapter.setFormValues();
  setSelectedCloudSyncProvider(activeCloudSyncProvider || 'dropbox');
  nextcloudAdapter.clearMessages();
  updateCustomModuleRepoVisibility();
  updateDropboxLinkStatusLabel();
  updateCloudSyncOptionsState();
}

function createCloudSyncDialogOptions() {
  const dialogOptions = uiHelper.getDialogOptions(500, 600, true, [55, 120]);
  dialogOptions.title = i18n.t('cloud-sync.setup-cloud-sync');
  dialogOptions.dialogClass = 'ezra-dialog cloud-sync-dialog';
  dialogOptions.autoOpen = false;
  dialogOptions.buttons = {};

  dialogOptions.buttons[i18n.t('general.save')] = {
    id: 'save-cloud-sync-config-button',
    text: i18n.t('general.save'),
    click: async () => {
      await handleCloudSyncConfigurationSave();
    }
  };

  dialogOptions.buttons[i18n.t('general.cancel')] = {
    id: 'cancel-cloud-sync-config-button',
    text: i18n.t('general.cancel'),
    click: () => {
      $('#cloud-sync-box').dialog('close');
    }
  };

  return dialogOptions;
}

function bindCloudSyncDialogEvents() {
  dropboxAdapter.initAuthCallbacks();

  $('#link-dropbox-account').bind('click', async () => {
    $('#dropbox-link-status').text();
    await dropboxAdapter.setupAuthentication();
  });

  $('#reset-dropbox-account-link').bind('click', async () => {
    dropboxAdapter.reset();
    updateDropboxLinkStatusLabel(true);

    document.getElementById('use-custom-module-repo').checked = false;
    updateCustomModuleRepoVisibility();
    updateCloudSyncOptionsState();
    customModuleRepoController.reset();
  });

  $('input[name="cloud-sync-provider"]').bind('change', () => {
    updateCloudSyncProviderVisibility();
    customModuleRepoController.revalidate();
  });

  $('#nextcloud-url, #nextcloud-username, #nextcloud-password').bind('input', () => {
    nextcloudAdapter.clearMessages();
    updateCloudSyncOptionsState();
    customModuleRepoController.schedule();
  });

  $('#test-nextcloud-connection').bind('click', async () => {
    await nextcloudAdapter.testConnection();
  });

  $('#use-custom-module-repo').bind('change', () => {
    updateCustomModuleRepoVisibility();
  });

  $('#custom-module-repo-folder').bind('input', () => {
    customModuleRepoController.schedule();
  });

  $('#custom-module-repo-folder').bind('blur', async () => {
    customModuleRepoController.clearDebounce();

    if (customModuleRepoController.shouldValidate()) {
      await customModuleRepoController.validate(customModuleRepoController.getSelectedPath());
    }
  });

  $('#validate-custom-repo-button').bind('click', async () => {
    customModuleRepoController.reset();

    if (customModuleRepoController.shouldValidate()) {
      await customModuleRepoController.validate(customModuleRepoController.getSelectedPath());
    }
  });
}

async function initCloudSync() {
  resetDropboxConfiguration = false;

  await Promise.all([
    loadSharedCloudSyncSettings(),
    loadCloudSyncProviderState()
  ]);

  populateCloudSyncDialog();

  if (cloudSyncInitDone) {
    return;
  }

  bindCloudSyncDialogEvents();
  $('#cloud-sync-box').dialog(createCloudSyncDialogOptions());
  uiHelper.fixDialogCloseIconOnCordova('cloud-sync-dialog');
  cloudSyncInitDone = true;
}

function setCheckboxEnabled(id, enabled) {
  const checkbox = document.getElementById(id);
  if (checkbox) {
    checkbox.disabled = !enabled;

    // Toggle disabled-option class on parent element for visual feedback
    const parentDiv = checkbox.parentElement;
    if (parentDiv) {
      if (!enabled) {
        parentDiv.classList.add('disabled-option');
      } else {
        parentDiv.classList.remove('disabled-option');
      }
    }
  }
}

function isDropboxLinkedInDialog() {
  return dropboxAdapter.isAvailable();
}

/**
 * Whether the cloud storage of the provider selected in the dialog can be accessed
 * (Dropbox linked / Nextcloud form filled in).
 */
function isSelectedCloudStorageAvailable() {
  const provider = getSelectedCloudSyncProvider();
  const adapter = providerRegistry.get(provider);
  return adapter ? adapter.isAvailable() : false;
}

function updateCloudSyncOptionsState() {
  const nextcloudSelected = getSelectedCloudSyncProvider() === 'nextcloud';
  const storageAvailable = isSelectedCloudStorageAvailable();

  // Shared sync options are available for Nextcloud, and for Dropbox once it is linked
  ['database-sync', 'sync-dropbox-after-changes', 'only-sync-on-wifi'].forEach(id => {
    setCheckboxEnabled(id, nextcloudSelected || isDropboxLinkedInDialog());
  });

  // The custom module repo requires access to the cloud storage
  setCheckboxEnabled('use-custom-module-repo', storageAvailable);

  // Handle custom module repo specific elements
  const customRepoFolder = document.getElementById('custom-module-repo-folder');
  const validateButton = document.getElementById('validate-custom-repo-button');

  if (customRepoFolder) {
    customRepoFolder.disabled = !storageAvailable;
  }

  if (validateButton) {
    validateButton.disabled = !storageAvailable;
    if (!storageAvailable) {
      validateButton.classList.add('ui-state-disabled');
    } else {
      validateButton.classList.remove('ui-state-disabled');
    }
  }

  // If the cloud storage is not available, uncheck the custom module repo checkbox and hide settings
  const useCustomModuleRepoCheckbox = document.getElementById('use-custom-module-repo');
  if (useCustomModuleRepoCheckbox && !storageAvailable && useCustomModuleRepoCheckbox.checked) {
    useCustomModuleRepoCheckbox.checked = false;
    updateCustomModuleRepoVisibility();
  }
}

function getSelectedCloudSyncProvider() {
  const selected = document.querySelector('input[name="cloud-sync-provider"]:checked');
  return selected ? selected.value : 'dropbox';
}

function setSelectedCloudSyncProvider(provider) {
  const radio = document.querySelector(`input[name="cloud-sync-provider"][value="${provider}"]`);
  if (radio) {
    radio.checked = true;
  }

  updateCloudSyncProviderVisibility();
}

function updateCloudSyncProviderVisibility() {
  const provider = getSelectedCloudSyncProvider();
  document.getElementById('dropbox-cloud-sync-settings').style.display = provider === 'dropbox' ? 'flex' : 'none';
  document.getElementById('nextcloud-cloud-sync-settings').style.display = provider === 'nextcloud' ? 'flex' : 'none';

  updateCloudSyncOptionsState();
}

function setSaveButtonEnabled(enabled) {
  const saveButton = document.getElementById('save-cloud-sync-config-button');
  if (saveButton) {
    saveButton.disabled = !enabled;
    if (enabled) {
      saveButton.classList.remove('ui-state-disabled');
    } else {
      saveButton.classList.add('ui-state-disabled');
    }
  }
}

function updateCustomModuleRepoVisibility() {
  customModuleRepoController.updateVisibility();
}

async function applySettingsUpdate(update) {
  for (const key of update.remove) {
    await ipcSettings.delete(key);
  }

  for (const key of Object.keys(update.set)) {
    await ipcSettings.set(key, update.set[key]);
  }
}

async function runFirstSyncIfNeeded() {
  const firstSyncDone = await ipcSettings.get(DROPBOX_FIRST_SYNC_DONE_KEY, false);

  if (!firstSyncDone) {
    await ipcDb.syncCloudStorage();
    await eventController.publishAsync('on-db-refresh');
    await module.exports.showSyncResultMessage();
  }
}

function getCurrentCloudSyncSettings() {
  return {
    cloudSyncProvider: activeCloudSyncProvider,
    nextcloudUrl: cloudSyncNextcloudUrl,
    nextcloudUsername: cloudSyncNextcloudUsername
  };
}

function getSharedSyncOptions() {
  return {
    onlyWifi: document.getElementById('only-sync-on-wifi').checked,
    enableBackgroundSync: document.getElementById('database-sync').checked,
    syncAfterChanges: document.getElementById('sync-dropbox-after-changes').checked
  };
}

/**
 * Validates the custom module repo (if enabled) before saving.
 * @returns {Promise<boolean>} false if the custom module repo is enabled but invalid
 */
async function validateCustomModuleRepoBeforeSave() {
  return customModuleRepoController.validateBeforeSave();
}

async function handleCloudSyncConfigurationSave() {
  if (!(await validateCustomModuleRepoBeforeSave())) {
    return;
  }

  const provider = getSelectedCloudSyncProvider();
  if (provider === 'nextcloud') {
    await handleNextcloudConfigurationSave();
  } else {
    await handleDropboxConfigurationSave();
  }
}

async function handleNextcloudConfigurationSave() {
  const values = nextcloudAdapter.getFormValues();
  const validation = nextcloudAdapter.validate();

  if (!validation.valid) {
    return;
  }

  const shared = getSharedSyncOptions();
  const update = buildCloudSyncSettingsUpdate(
    getCurrentCloudSyncSettings(),
    { provider: 'nextcloud', nextcloud: values, ...shared }
  );

  $('#cloud-sync-box').dialog('close');

  await applySettingsUpdate(update);
  await customModuleRepoController.saveSettings();
  await nextcloudAdapter.save(update);

  cloudSyncOnlyWifi = shared.onlyWifi;
  cloudSyncEnableBackgroundSync = shared.enableBackgroundSync;
  cloudSyncAfterChanges = shared.syncAfterChanges;
  activeCloudSyncProvider = 'nextcloud';
  cloudSyncNextcloudUrl = update.set.nextcloudUrl;
  cloudSyncNextcloudUsername = update.set.nextcloudUsername;

  if (update.set.firstDropboxSyncDone === false) {
    cloudSyncFirstSyncDone = false;
  }

  if (update.remove.includes(DROPBOX_TOKEN_SETTINGS_KEY)) {
    dropboxAdapter.clearCredentials();
  }

  await runFirstSyncIfNeeded();
}

async function handleDropboxConfigurationSave() {
  $('#cloud-sync-box').dialog('close');

  const shared = getSharedSyncOptions();
  const providerUpdate = buildCloudSyncSettingsUpdate(
    getCurrentCloudSyncSettings(),
    { provider: 'dropbox', ...shared }
  );
  await applySettingsUpdate(providerUpdate);
  activeCloudSyncProvider = 'dropbox';

  cloudSyncOnlyWifi = shared.onlyWifi;
  cloudSyncEnableBackgroundSync = shared.enableBackgroundSync;
  cloudSyncAfterChanges = shared.syncAfterChanges;

  await customModuleRepoController.saveSettings();
  await dropboxAdapter.save(providerUpdate);
}

function updateDropboxLinkStatusLabel(resetLink=false) {
  dropboxAdapter.updateLinkStatusLabel(resetLink);
}
