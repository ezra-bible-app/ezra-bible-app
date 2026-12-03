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
 * Pure helpers backing the "Setup backup" dialog.
 * @module backupConfigHelper
 * @category Helper
 */

// Settings that describe the history of the last sync with the remote.
// They are cleared whenever the remote changes (other provider, other server/account).
const SYNC_HISTORY_KEYS = [
  'lastDropboxSyncResult',
  'lastDropboxSyncTime',
  'lastDropboxDownloadTime',
  'lastDropboxUploadTime',
  'nextcloudLastSyncEtag',
  'nextcloudLastSyncLocalHash',
];

const DROPBOX_CREDENTIAL_KEYS = ['dropboxToken', 'dropboxRefreshToken', 'dropboxLinkStatus'];
const NEXTCLOUD_CREDENTIAL_KEYS = ['nextcloudUrl', 'nextcloudUsername', 'nextcloudPassword'];

function normalizeUrl(url) {
  return (url || '').trim().replace(/\/+$/, '');
}

function normalizeUsername(username) {
  return (username || '').trim();
}

/**
 * Validate the Nextcloud form fields.
 * @returns {{valid: boolean, errors: Object, warnings: string[]}} errors/warnings are i18n keys
 */
function validateNextcloudConfig({ url, username, password } = {}) {
  const errors = {};
  const warnings = [];
  const trimmedUrl = (url || '').trim();

  if (trimmedUrl === '') {
    errors.url = 'backup.nextcloud-url-required';
  } else {
    let parsed = null;

    try {
      parsed = new URL(trimmedUrl);
    } catch {
      // Invalid URL, handled below
    }

    if (parsed === null || !['http:', 'https:'].includes(parsed.protocol) || !parsed.hostname) {
      errors.url = 'backup.nextcloud-url-invalid';
    } else if (parsed.protocol === 'http:') {
      warnings.push('backup.nextcloud-insecure-http');
    }
  }

  if (normalizeUsername(username) === '') {
    errors.username = 'backup.nextcloud-username-required';
  }

  if (password === undefined || password === null || password === '') {
    errors.password = 'backup.nextcloud-password-required';
  }

  return { valid: Object.keys(errors).length === 0, errors, warnings };
}

/**
 * Compute the settings changes resulting from saving the backup dialog.
 *
 * @param {Object} current - effective current values: { backupProvider, nextcloudUrl, nextcloudUsername }
 * @param {Object} form - { provider, nextcloud: {url, username, password}, onlyWifi, enableBackgroundSync, syncAfterChanges }
 * @returns {{set: Object, remove: string[]}}
 */
function buildBackupSettingsUpdate(current, form) {
  const set = {
    backupProvider: form.provider,
    dropboxOnlyWifi: form.onlyWifi,
    dropboxEnableBackgroundSync: form.enableBackgroundSync,
    dropboxSyncAfterChanges: form.syncAfterChanges,
  };
  const remove = [];

  const previousProvider = current.backupProvider || null;
  const providerChanged = previousProvider !== form.provider;
  let remoteChanged = providerChanged;

  if (form.provider === 'nextcloud') {
    const nextcloud = form.nextcloud || {};
    const url = normalizeUrl(nextcloud.url);
    const username = normalizeUsername(nextcloud.username);

    set.nextcloudUrl = url;
    set.nextcloudUsername = username;
    set.nextcloudPassword = nextcloud.password;

    // Custom module repositories are only supported with Dropbox
    set.dropboxUseCustomModuleRepo = false;
    set.dropboxCustomModuleRepoValidated = false;

    if (!providerChanged &&
        (normalizeUrl(current.nextcloudUrl) !== url || normalizeUsername(current.nextcloudUsername) !== username)) {
      remoteChanged = true;
    }
  }

  if (providerChanged) {
    if (previousProvider === 'dropbox') {
      remove.push(...DROPBOX_CREDENTIAL_KEYS);
    } else if (previousProvider === 'nextcloud') {
      remove.push(...NEXTCLOUD_CREDENTIAL_KEYS);
    }
  }

  if (remoteChanged) {
    remove.push(...SYNC_HISTORY_KEYS);
    set.firstDropboxSyncDone = false;
  }

  return { set, remove };
}

module.exports = {
  SYNC_HISTORY_KEYS,
  validateNextcloudConfig,
  buildBackupSettingsUpdate,
};
