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
const Dropbox = require('dropbox');
const PlatformHelper = require('../../lib/platform_helper.js');
const platformHelper = new PlatformHelper();
const eventController = require('./event_controller.js');
const { validateNextcloudConfig, buildCloudSyncSettingsUpdate } = require('../helpers/cloud_sync_config_helper.js');
const { resolveCloudSyncProvider } = require('../../lib/cloud_sync_provider.js');

const DROPBOX_CLIENT_ID = '6m7e5ri5udcbkp3';
const DROPBOX_TOKEN_SETTINGS_KEY = 'dropboxToken';
const DROPBOX_REFRESH_TOKEN_SETTINGS_KEY = 'dropboxRefreshToken';
const DROPBOX_LINK_STATUS_SETTINGS_KEY = 'dropboxLinkStatus';
const DROPBOX_ONLY_WIFI_SETTINGS_KEY = 'dropboxOnlyWifi';
const DROPBOX_ENABLE_BACKGROUND_SYNC_KEY = 'dropboxEnableBackgroundSync';
const DROPBOX_SYNC_AFTER_CHANGES_KEY = 'dropboxSyncAfterChanges';
// The custom module repo settings keys keep their original (Dropbox) names for compatibility with existing configurations
const USE_CUSTOM_MODULE_REPO_SETTINGS_KEY = 'dropboxUseCustomModuleRepo';
const CUSTOM_MODULE_REPO_SETTINGS_KEY = 'dropboxCustomModuleRepo';
const CUSTOM_MODULE_REPO_VALIDATED_SETTINGS_KEY = 'dropboxCustomModuleRepoValidated';
const DROPBOX_LAST_SYNC_RESULT_KEY = 'lastDropboxSyncResult';
const DROPBOX_LAST_SYNC_TIME_KEY = 'lastDropboxSyncTime';
const DROPBOX_FIRST_SYNC_DONE_KEY = 'firstDropboxSyncDone';
const DROPBOX_LAST_DOWNLOAD_TIME_KEY = 'lastDropboxDownloadTime';
const DROPBOX_LAST_UPLOAD_TIME_KEY = 'lastDropboxUploadTime';
const CLOUD_SYNC_PROVIDER_KEY = 'cloudSyncProvider';
const NEXTCLOUD_URL_KEY = 'nextcloudUrl';
const NEXTCLOUD_USERNAME_KEY = 'nextcloudUsername';
const NEXTCLOUD_PASSWORD_KEY = 'nextcloudPassword';

let cloudSyncInitDone = false;
let cloudSyncDropboxToken = null;
let cloudSyncDropboxRefreshToken = null;
let cloudSyncDropboxLinkStatus = null;
let cloudSyncOnlyWifi = false;
let cloudSyncEnableBackgroundSync = true;
let cloudSyncAfterChanges = false;
let cloudSyncUseCustomModuleRepo = false;
let cloudSyncCustomModuleRepo = null;
let cloudSyncFirstSyncDone = false;
let lastConnectionType = undefined;
let dropboxAuthRedirectHandled = false;
let activeCloudSyncProvider = null;
let cloudSyncNextcloudUrl = '';
let cloudSyncNextcloudUsername = '';

let resetDropboxConfiguration = false;
let lastValidationKey = null;
let lastValidationResult = null;
let validationDebounceTimer = null;

let dbxAuth = getDropboxAuth();

module.exports.isInitDone = function() {
  return cloudSyncInitDone;
};

window.handleOpenURL = handleRedirect;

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

function getDropboxAuth() {
  let dbxAuth = new Dropbox.DropboxAuth({
    clientId: DROPBOX_CLIENT_ID,
  });

  return dbxAuth;
}

function initAuthCallbacks() {
  if (platformHelper.isCordova()) {

    // eslint-disable-next-line no-undef
    universalLinks.subscribe('launchedAppFromLink', (eventData) => {
      //console.log('Got Dropbox auth callback with url: ' + eventData.url);
      handleRedirect(eventData.url);
    });

  } else if (platformHelper.isElectron()) {

    require('electron').ipcRenderer.on('dropbox-auth-callback', (event, url) => {
      //console.log('Got Dropbox auth callback with url: ' + url);
      handleRedirect(url);
    });

  }
}

async function initCloudSync() {
  // Reset the resetDropboxConfiguration flag to ensure clean state when dialog is opened
  // This handles the case where the user clicked Reset but then cancelled the dialog
  resetDropboxConfiguration = false;

  cloudSyncDropboxToken = await ipcSettings.get(DROPBOX_TOKEN_SETTINGS_KEY, "");
  cloudSyncDropboxRefreshToken = await ipcSettings.get(DROPBOX_REFRESH_TOKEN_SETTINGS_KEY, "");
  cloudSyncDropboxLinkStatus = await ipcSettings.get(DROPBOX_LINK_STATUS_SETTINGS_KEY, null);
  cloudSyncOnlyWifi = await ipcSettings.get(DROPBOX_ONLY_WIFI_SETTINGS_KEY, false);
  cloudSyncEnableBackgroundSync = await ipcSettings.get(DROPBOX_ENABLE_BACKGROUND_SYNC_KEY, true);
  cloudSyncUseCustomModuleRepo = await ipcSettings.get(USE_CUSTOM_MODULE_REPO_SETTINGS_KEY, false);
  cloudSyncCustomModuleRepo = await ipcSettings.get(CUSTOM_MODULE_REPO_SETTINGS_KEY, "custom_module_repo");
  cloudSyncFirstSyncDone = await ipcSettings.get(DROPBOX_FIRST_SYNC_DONE_KEY, false);
  cloudSyncAfterChanges = await ipcSettings.get(DROPBOX_SYNC_AFTER_CHANGES_KEY, false);
  activeCloudSyncProvider = await module.exports.getActiveCloudSyncProvider();
  cloudSyncNextcloudUrl = await ipcSettings.get(NEXTCLOUD_URL_KEY, '');
  cloudSyncNextcloudUsername = await ipcSettings.get(NEXTCLOUD_USERNAME_KEY, '');
  const nextcloudPassword = await ipcSettings.get(NEXTCLOUD_PASSWORD_KEY, '');

  document.getElementById('only-sync-on-wifi').checked = cloudSyncOnlyWifi;
  document.getElementById('database-sync').checked = cloudSyncEnableBackgroundSync;
  document.getElementById('sync-dropbox-after-changes').checked = cloudSyncAfterChanges;
  document.getElementById('use-custom-module-repo').checked = cloudSyncUseCustomModuleRepo;
  document.getElementById('custom-module-repo-folder').value = cloudSyncCustomModuleRepo
  document.getElementById('nextcloud-url').value = cloudSyncNextcloudUrl || '';
  document.getElementById('nextcloud-username').value = cloudSyncNextcloudUsername || '';
  document.getElementById('nextcloud-password').value = nextcloudPassword || '';
  setSelectedCloudSyncProvider(activeCloudSyncProvider || 'dropbox');
  clearNextcloudMessages();
  updateCustomModuleRepoVisibility();
  updateDropboxLinkStatusLabel();
  updateCloudSyncOptionsState();

  if (cloudSyncInitDone) {
    return;
  }

  initAuthCallbacks();

  var dialogWidth = 500;
  var dialogHeight = 600;
  var draggable = true;
  var position = [55, 120];

  let cloudSyncDialogOptions = uiHelper.getDialogOptions(dialogWidth, dialogHeight, draggable, position);
  cloudSyncDialogOptions.title = i18n.t("cloud-sync.setup-cloud-sync");
  cloudSyncDialogOptions.dialogClass = 'ezra-dialog cloud-sync-dialog';
  cloudSyncDialogOptions.autoOpen = false;
  cloudSyncDialogOptions.buttons = {};

  cloudSyncDialogOptions.buttons[i18n.t("general.save")] = {
    id: 'save-cloud-sync-config-button',
    text: i18n.t("general.save"),
    click: async () => {
      handleCloudSyncConfigurationSave();
    }
  };

  cloudSyncDialogOptions.buttons[i18n.t("general.cancel")] = {
    id: 'cancel-cloud-sync-config-button',
    text: i18n.t("general.cancel"),
    click: () => {
      $('#cloud-sync-box').dialog("close");
    }
  };

  $('#link-dropbox-account').bind('click', async () => {
    $('#dropbox-link-status').text();
    await setupDropboxAuthentication();
  });

  $('#reset-dropbox-account-link').bind('click', async () => {
    resetDropboxConfiguration = true;
    updateDropboxLinkStatusLabel(true);
    
    // Disable custom module repo when link is reset
    document.getElementById('use-custom-module-repo').checked = false;
    updateCustomModuleRepoVisibility();
    updateCloudSyncOptionsState();
    
    // Clear validation state
    resetCustomRepoValidation();
  });

  $('input[name="cloud-sync-provider"]').bind('change', () => {
    updateCloudSyncProviderVisibility();
    revalidateCustomModuleRepo();
  });

  $('#nextcloud-url, #nextcloud-username, #nextcloud-password').bind('input', () => {
    clearNextcloudMessages();
    updateCloudSyncOptionsState();
    scheduleCustomRepoValidation();
  });

  $('#test-nextcloud-connection').bind('click', async () => {
    await testNextcloudConnection();
  });

  $('#use-custom-module-repo').bind('change', () => {
    updateCustomModuleRepoVisibility();
  });

  $('#custom-module-repo-folder').bind('input', () => {
    scheduleCustomRepoValidation();
  });

  $('#custom-module-repo-folder').bind('blur', async () => {
    // Clear any pending debounced validation and validate immediately
    clearTimeout(validationDebounceTimer);

    if (shouldValidateCustomModuleRepo()) {
      await validateRepoPath(document.getElementById('custom-module-repo-folder').value);
    }
  });

  $('#validate-custom-repo-button').bind('click', async () => {
    // An explicit validation must check the current remote repository.
    resetCustomRepoValidation();

    if (shouldValidateCustomModuleRepo()) {
      await validateRepoPath(document.getElementById('custom-module-repo-folder').value);
    }
  });

  $('#cloud-sync-box').dialog(cloudSyncDialogOptions);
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
  return cloudSyncDropboxLinkStatus == 'LINKED' && !resetDropboxConfiguration;
}

/**
 * Whether the cloud storage of the provider selected in the dialog can be accessed
 * (Dropbox linked / Nextcloud form filled in).
 */
function isSelectedCloudStorageAvailable() {
  if (getSelectedCloudSyncProvider() === 'nextcloud') {
    return validateNextcloudConfig(getNextcloudFormValues()).valid;
  }

  return isDropboxLinkedInDialog();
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

function shouldValidateCustomModuleRepo() {
  const useCustomModuleRepo = document.getElementById('use-custom-module-repo').checked;
  const customModuleRepo = document.getElementById('custom-module-repo-folder').value;

  return useCustomModuleRepo &&
         isSelectedCloudStorageAvailable() &&
         customModuleRepo && customModuleRepo.trim() !== '';
}

function resetCustomRepoValidation() {
  clearTimeout(validationDebounceTimer);
  lastValidationKey = null;
  lastValidationResult = null;

  if (document.getElementById('use-custom-module-repo').checked) {
    hideValidationStatus();
  }
}

/**
 * Clear the validation cache and validate again after a short delay (used while the user is typing).
 */
function scheduleCustomRepoValidation() {
  resetCustomRepoValidation();

  if (shouldValidateCustomModuleRepo()) {
    validationDebounceTimer = setTimeout(async () => {
      await validateRepoPath(document.getElementById('custom-module-repo-folder').value);
    }, 1000);
  }
}

/**
 * Validate the custom module repo again (e.g. after the provider has been changed in the dialog).
 */
async function revalidateCustomModuleRepo() {
  resetCustomRepoValidation();

  if (shouldValidateCustomModuleRepo()) {
    await validateRepoPath(document.getElementById('custom-module-repo-folder').value);
  }
}

/**
 * The (unsaved) provider settings of the dialog, which are used for validating the custom module repo.
 */
function getCloudStorageSettingsOverride() {
  const provider = getSelectedCloudSyncProvider();
  const override = { cloudSyncProvider: provider };

  if (provider === 'nextcloud') {
    const values = getNextcloudFormValues();
    override.nextcloudUrl = values.url.trim();
    override.nextcloudUsername = values.username.trim();
    override.nextcloudPassword = values.password;
  }

  return override;
}

function getValidationKey(customModuleRepo, settingsOverride) {
  return JSON.stringify({ customModuleRepo, ...settingsOverride });
}

function isCustomModuleRepoValidated(customModuleRepo) {
  return lastValidationResult !== null &&
         lastValidationResult.valid &&
         lastValidationKey === getValidationKey(customModuleRepo, getCloudStorageSettingsOverride());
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

function getNextcloudFormValues() {
  return {
    url: document.getElementById('nextcloud-url').value,
    username: document.getElementById('nextcloud-username').value,
    password: document.getElementById('nextcloud-password').value
  };
}

function clearNextcloudMessages() {
  ['url', 'username', 'password'].forEach(field => {
    document.getElementById(`nextcloud-${field}-error`).textContent = '';
  });

  const status = document.getElementById('nextcloud-connection-status');
  status.textContent = '';
  status.classList.remove('success', 'failed');
}

function addNextcloudWarning(status, warnings) {
  const warning = document.createElement('div');
  warning.classList.add('nextcloud-connection-warning');
  warning.textContent = warnings.map(w => i18n.t(w)).join(' ');
  status.appendChild(warning);
}

function showNextcloudValidation(validation) {
  clearNextcloudMessages();

  Object.keys(validation.errors).forEach(field => {
    document.getElementById(`nextcloud-${field}-error`).textContent = i18n.t(validation.errors[field]);
  });

  if (validation.warnings.length > 0) {
    const status = document.getElementById('nextcloud-connection-status');
    addNextcloudWarning(status, validation.warnings);
  }
}

async function testNextcloudConnection() {
  const values = getNextcloudFormValues();
  const validation = validateNextcloudConfig(values);
  showNextcloudValidation(validation);

  if (!validation.valid) {
    return;
  }

  const status = document.getElementById('nextcloud-connection-status');
  const loading = document.getElementById('nextcloud-connection-loading');
  const testButton = document.getElementById('test-nextcloud-connection');

  loading.style.display = 'block';
  testButton.disabled = true;
  status.textContent = i18n.t('cloud-sync.nextcloud-testing-connection');
  status.classList.remove('success', 'failed');

  let result = null;

  try {
    result = await ipcGeneral.testNextcloudConnection(values.url.trim(), values.username.trim(), values.password);
  } catch (e) {
    console.error('[Nextcloud] Connection test failed:', e);
    result = { success: false, errorKey: 'cloud-sync.nextcloud-connection-failed' };
  }

  loading.style.display = 'none';
  testButton.disabled = false;

  const resultMessage = document.createElement('div');
  resultMessage.classList.add('nextcloud-connection-result');
  resultMessage.textContent = (result.success ? '✓ ' : '✗ ') + i18n.t(result.success
    ? 'cloud-sync.nextcloud-connection-success'
    : result.errorKey);
  status.textContent = '';
  status.appendChild(resultMessage);
  status.classList.add(result.success ? 'success' : 'failed');

  if (result.success && validation.warnings.length > 0) {
    addNextcloudWarning(status, validation.warnings);
  }
}

function updateCustomModuleRepoVisibility() {
  const useCustomModuleRepo = document.getElementById('use-custom-module-repo').checked;
  const customModuleRepoSettings = document.getElementById('custom-module-repo-settings');
  
  if (useCustomModuleRepo) {
    customModuleRepoSettings.style.display = 'block';
  } else {
    customModuleRepoSettings.style.display = 'none';
    hideValidationStatus();
    
    // Enable save button when custom module repo is disabled (no validation required)
    setSaveButtonEnabled(true);
  }
}

function showValidationLoading() {
  document.getElementById('custom-repo-validation-loading').style.display = 'block';
  document.getElementById('custom-repo-validation-status').style.visibility = 'hidden';
  
  // Disable save button during validation
  setSaveButtonEnabled(false);
}

function hideValidationLoading() {
  document.getElementById('custom-repo-validation-loading').style.display = 'none';
  
  // Re-enable save button after validation
  setSaveButtonEnabled(true);
}

function showValidationSuccess() {
  const statusDiv = document.getElementById('custom-repo-validation-status');
  const messageSpan = document.getElementById('custom-repo-validation-message');
  
  messageSpan.textContent = '✓ ' + i18n.t('cloud-sync.repo-validation-success');
  messageSpan.style.color = 'green';
  statusDiv.style.visibility = 'visible';
  
  // Enable save button on successful validation
  setSaveButtonEnabled(true);
}

function showValidationError(errorKey, errorParams = {}) {
  const statusDiv = document.getElementById('custom-repo-validation-status');
  const messageSpan = document.getElementById('custom-repo-validation-message');
  
  const provider = getProviderDisplayName(getSelectedCloudSyncProvider());
  const errorMessage = i18n.t(errorKey, { provider, ...errorParams });
  messageSpan.textContent = '✗ ' + errorMessage;
  messageSpan.style.color = 'red';
  statusDiv.style.visibility = 'visible';
  
  // Disable save button on validation error
  setSaveButtonEnabled(false);
}

function hideValidationStatus() {
  document.getElementById('custom-repo-validation-status').style.visibility = 'hidden';
  document.getElementById('custom-repo-validation-loading').style.display = 'none';
  
  // Disable save button when validation status is hidden (no validation yet)
  setSaveButtonEnabled(false);
}

async function validateRepoPath(customModuleRepo) {
  const settingsOverride = getCloudStorageSettingsOverride();
  const validationKey = getValidationKey(customModuleRepo, settingsOverride);

  // Check cache first
  if (lastValidationKey === validationKey && lastValidationResult !== null) {
    // Use cached result
    if (lastValidationResult.valid) {
      showValidationSuccess();
    } else {
      showValidationError(lastValidationResult.errorKey, lastValidationResult.errorParams);
    }
    return lastValidationResult;
  }

  showValidationLoading();
  
  try {
    const validationResult = await ipcNsi.validateCustomModuleRepo(customModuleRepo, settingsOverride);
    
    hideValidationLoading();
    
    if (!validationResult.valid) {
      showValidationError(validationResult.errorKey, validationResult.errorParams);
    } else {
      showValidationSuccess();
    }
    
    // Cache the validation result
    lastValidationKey = validationKey;
    lastValidationResult = validationResult;
    
    return validationResult;
    
  } catch (error) {
    hideValidationLoading();
    const errorResult = { valid: false, errorKey: 'cloud-sync.repo-validation-error-unknown', errorParams: { error: error.message } };
    showValidationError(errorResult.errorKey, errorResult.errorParams);
    
    // Cache the error result
    lastValidationKey = validationKey;
    lastValidationResult = errorResult;
    
    return errorResult;
  }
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
  const useCustomModuleRepo = document.getElementById('use-custom-module-repo').checked;

  if (useCustomModuleRepo && isSelectedCloudStorageAvailable()) {
    const validationResult = await validateRepoPath(document.getElementById('custom-module-repo-folder').value);
    return validationResult.valid;
  }

  return true;
}

async function saveCustomModuleRepoSettings() {
  const useCustomModuleRepo = document.getElementById('use-custom-module-repo').checked && isSelectedCloudStorageAvailable();
  let customModuleRepo = document.getElementById('custom-module-repo-folder').value;

  if (!customModuleRepo) {
    customModuleRepo = "custom_module_repo";
  }

  cloudSyncUseCustomModuleRepo = useCustomModuleRepo;
  cloudSyncCustomModuleRepo = customModuleRepo;

  await ipcSettings.set(USE_CUSTOM_MODULE_REPO_SETTINGS_KEY, cloudSyncUseCustomModuleRepo);
  await ipcSettings.set(CUSTOM_MODULE_REPO_SETTINGS_KEY, cloudSyncCustomModuleRepo);

  // Only mark as validated if custom repo is enabled and validation passed for the saved provider settings
  const validated = cloudSyncUseCustomModuleRepo && isCustomModuleRepoValidated(customModuleRepo);
  await ipcSettings.set(CUSTOM_MODULE_REPO_VALIDATED_SETTINGS_KEY, validated);
}

async function handleCloudSyncConfigurationSave() {
  if (!(await validateCustomModuleRepoBeforeSave())) {
    return; // Don't close dialog, validation failed
  }

  if (getSelectedCloudSyncProvider() === 'nextcloud') {
    await handleNextcloudConfigurationSave();
  } else {
    await handleDropboxConfigurationSave();
  }
}

async function handleNextcloudConfigurationSave() {
  const values = getNextcloudFormValues();
  const validation = validateNextcloudConfig(values);

  if (!validation.valid) {
    showNextcloudValidation(validation);
    return; // Don't close dialog, validation failed
  }

  const shared = getSharedSyncOptions();
  const update = buildCloudSyncSettingsUpdate(getCurrentCloudSyncSettings(),
                                           { provider: 'nextcloud', nextcloud: values, ...shared });

  $('#cloud-sync-box').dialog("close");

  await applySettingsUpdate(update);
  await saveCustomModuleRepoSettings();

  cloudSyncOnlyWifi = shared.onlyWifi;
  cloudSyncEnableBackgroundSync = shared.enableBackgroundSync;
  cloudSyncAfterChanges = shared.syncAfterChanges;
  activeCloudSyncProvider = 'nextcloud';
  cloudSyncNextcloudUrl = update.set.nextcloudUrl;
  cloudSyncNextcloudUsername = update.set.nextcloudUsername;

  // Dropbox credentials may have been removed by the provider switch
  if (update.remove.includes(DROPBOX_TOKEN_SETTINGS_KEY)) {
    cloudSyncDropboxToken = null;
    cloudSyncDropboxRefreshToken = null;
    cloudSyncDropboxLinkStatus = null;
  }

  await runFirstSyncIfNeeded();
}

async function handleDropboxConfigurationSave() {
  $('#cloud-sync-box').dialog("close");

  // Handle a switch from another provider (removes its credentials and resets the sync history)
  const shared = getSharedSyncOptions();
  const providerUpdate = buildCloudSyncSettingsUpdate(getCurrentCloudSyncSettings(), { provider: 'dropbox', ...shared });
  await applySettingsUpdate(providerUpdate);
  activeCloudSyncProvider = 'dropbox';

  if (providerUpdate.set.firstDropboxSyncDone === false) {
    cloudSyncFirstSyncDone = false;
  }

  cloudSyncOnlyWifi = shared.onlyWifi;
  cloudSyncEnableBackgroundSync = shared.enableBackgroundSync;
  cloudSyncAfterChanges = shared.syncAfterChanges;

  if (resetDropboxConfiguration) {
    cloudSyncDropboxToken = null;
    cloudSyncDropboxRefreshToken = null;
    cloudSyncDropboxLinkStatus = null;

    await ipcSettings.delete(DROPBOX_LAST_SYNC_RESULT_KEY);
    await ipcSettings.delete(DROPBOX_LAST_SYNC_TIME_KEY);
    await ipcSettings.delete(DROPBOX_LAST_DOWNLOAD_TIME_KEY);
    await ipcSettings.delete(DROPBOX_LAST_UPLOAD_TIME_KEY);

    await ipcSettings.set(DROPBOX_FIRST_SYNC_DONE_KEY, false);
  }

  if (cloudSyncDropboxLinkStatus == 'LINKED' || resetDropboxConfiguration == true) {
    await ipcSettings.set(DROPBOX_TOKEN_SETTINGS_KEY, cloudSyncDropboxToken);
    await ipcSettings.set(DROPBOX_REFRESH_TOKEN_SETTINGS_KEY, cloudSyncDropboxRefreshToken);
  }

  await ipcSettings.set(DROPBOX_LINK_STATUS_SETTINGS_KEY, cloudSyncDropboxLinkStatus);

  // The custom module repo is disabled when the Dropbox link is reset (see isSelectedCloudStorageAvailable)
  await saveCustomModuleRepoSettings();

  if (cloudSyncDropboxLinkStatus == 'LINKED' && !cloudSyncFirstSyncDone) {
    await ipcDb.syncCloudStorage();
    await eventController.publishAsync('on-db-refresh');
    await module.exports.showSyncResultMessage();
  }

  resetDropboxConfiguration = false;
}

function updateDropboxLinkStatusLabel(resetLink=false) {
  if (cloudSyncDropboxLinkStatus == 'LINKED' && !resetLink) {
    $('#dropbox-link-status').attr('i18n', 'dropbox.dropbox-link-status-linked');
    $('#dropbox-link-status').text(i18n.t('dropbox.dropbox-link-status-linked'));
    $('#dropbox-link-status').addClass('success');
    $('#dropbox-link-status').removeClass('failed');

  } else if (cloudSyncDropboxLinkStatus == 'FAILED' && !resetLink) {
    $('#dropbox-link-status').attr('i18n', 'dropbox.dropbox-link-status-linking-failed');
    $('#dropbox-link-status').text(i18n.t('dropbox.dropbox-link-status-linking-failed'));
    $('#dropbox-link-status').addClass('failed');
    $('#dropbox-link-status').removeClass('success');

  } else if (cloudSyncDropboxLinkStatus === null || resetLink) {
    $('#dropbox-link-status').attr('i18n', 'dropbox.dropbox-link-status-not-linked');
    $('#dropbox-link-status').text(i18n.t('dropbox.dropbox-link-status-not-linked'));
    $('#dropbox-link-status').removeClass('success');
    $('#dropbox-link-status').removeClass('failed');
  }
  
  updateCloudSyncOptionsState();
}

// Parses the url and gets the access token if it is in the urls hash
function getCodeFromUrl(url) {
  const replacementRegex = /ezrabible.*code=/;
  let code = url.replace(replacementRegex, '');
  return code;
}

// If the user was just redirected from authenticating, the urls hash will
// contain the access token.
function hasRedirectedFromAuth(url) {
  return !!getCodeFromUrl(url);
}

function getRedirectUri() {
  return 'ezrabible://app';
}

function handleRedirect(url) {
  const REDIRECT_URI = getRedirectUri();
  const hasAuthCode = hasRedirectedFromAuth(url);

  if (hasAuthCode) {
    if (dropboxAuthRedirectHandled) {
      return;
    }

    dropboxAuthRedirectHandled = true;
    const codeVerifier = window.sessionStorage.getItem('codeVerifier');
    dbxAuth.setCodeVerifier(codeVerifier);

    dbxAuth.getAccessTokenFromCode(REDIRECT_URI, getCodeFromUrl(url))
      .then(async (response) => {
        cloudSyncDropboxToken = response.result.access_token;
        cloudSyncDropboxRefreshToken = response.result.refresh_token;
        cloudSyncDropboxLinkStatus = 'LINKED';
        resetDropboxConfiguration = false;  // Clear reset flag on successful re-link
        updateDropboxLinkStatusLabel();
        updateCloudSyncOptionsState();

        // Save the Dropbox configuration immediately so that custom module repo validation can access it
        await ipcSettings.set(DROPBOX_TOKEN_SETTINGS_KEY, cloudSyncDropboxToken);
        await ipcSettings.set(DROPBOX_REFRESH_TOKEN_SETTINGS_KEY, cloudSyncDropboxRefreshToken);
        await ipcSettings.set(DROPBOX_LINK_STATUS_SETTINGS_KEY, cloudSyncDropboxLinkStatus);

      }).catch((error) => {
        cloudSyncDropboxLinkStatus = 'FAILED';
        updateDropboxLinkStatusLabel();
        console.error('[Dropbox auth] Token exchange or configuration save failed:', error);
      });
  }
}

async function setupDropboxAuthentication() {
  const REDIRECT_URI = getRedirectUri();

  //console.log('Starting Dropbox authentication with this REDIRECT_URI: ' + REDIRECT_URI);

  dbxAuth.getAuthenticationUrl(REDIRECT_URI, undefined, 'code', 'offline', undefined, undefined, true)
    .then(authUrl => {
      window.sessionStorage.clear();

      // Relevant as part of a PKCE authentication flow (setting the Proof Key for Code Exchange)
      window.sessionStorage.setItem("codeVerifier", dbxAuth.codeVerifier);

      dropboxAuthRedirectHandled = false;
      // Open the Dropbox authentication url in the system web browser.
      // The next step after this will be a redirect which will be handled by handleRedirect().
      uiHelper.openLinkInBrowser(authUrl);
    })
    .catch((error) => console.error(error));
}
