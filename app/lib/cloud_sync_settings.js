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
 * Maps provider-neutral cloud-sync setting names to names used by older Dropbox
 * implementations. These aliases support existing user configuration created
 * before cloud sync became provider-neutral, so settings remain compatible
 * across upgrades and providers. This compatibility layer was introduced with
 * Ezra Bible App 1.21.
 *
 * TODO: Remove LEGACY_KEYS and the compatibility migration in a future release,
 * after the supported upgrade period has passed and legacy persisted settings
 * no longer need to be migrated.
 */
const LEGACY_KEYS = {
  cloudSyncOnlyWifi: 'dropboxOnlyWifi',
  cloudSyncEnableBackgroundSync: 'dropboxEnableBackgroundSync',
  cloudSyncAfterChanges: 'dropboxSyncAfterChanges',
  cloudSyncUseCustomModuleRepo: 'dropboxUseCustomModuleRepo',
  cloudSyncCustomModuleRepo: 'dropboxCustomModuleRepo',
  cloudSyncCustomModuleRepoValidated: 'dropboxCustomModuleRepoValidated',
  firstCloudSyncDone: 'firstDropboxSyncDone',
  lastCloudSyncResult: 'lastDropboxSyncResult',
  lastCloudSyncTime: 'lastDropboxSyncTime',
  lastCloudDownloadTime: 'lastDropboxDownloadTime',
  lastCloudUploadTime: 'lastDropboxUploadTime',
};

const MIGRATION_MARKER = 'cloudSyncSettingsMigrated';

/** Check whether a store owns a given key. */
const has = (store, key) => Object.prototype.hasOwnProperty.call(store, key);

/** Return the corresponding legacy or provider-neutral key, if one exists. */
function getAlias(key) {
  if (has(LEGACY_KEYS, key)) {
    return LEGACY_KEYS[key];
  }
  return Object.keys(LEGACY_KEYS).find(neutralKey => LEGACY_KEYS[neutralKey] === key);
}

/** Reconcile legacy and provider-neutral settings, giving legacy values precedence. */
function reconcileCloudSyncSettings(config) {
  const store = config.store;
  const migrated = store[MIGRATION_MARKER] === true;

  for (const [neutralKey, legacyKey] of Object.entries(LEGACY_KEYS)) {
    if (has(store, legacyKey)) {
      store[neutralKey] = store[legacyKey];
    } else if (!migrated && has(store, neutralKey)) {
      store[legacyKey] = store[neutralKey];
    } else {
      delete store[neutralKey];
    }
  }

  store[MIGRATION_MARKER] = true;
  config.store = store;
}

/** Reconcile settings and wrap writes and deletes to keep aliases in sync. */
function enableCloudSyncSettingsCompatibility(config) {
  reconcileCloudSyncSettings(config);

  const set = config.set.bind(config);
  const remove = config.delete.bind(config);

  /** Mirror aliased values for single-key and batch writes. */
  config.set = (key, value) => {
    if (typeof key === 'string') {
      const alias = getAlias(key);
      return alias === undefined || value === undefined ? set(key, value) : set({ [key]: value, [alias]: value });
    }

    if (key === null || typeof key !== 'object') {
      return set(key, value);
    }

    const updates = { ...key };
    for (const [name, settingValue] of Object.entries(key)) {
      updates[name] = settingValue;
      const alias = getAlias(name);
      if (alias !== undefined) {
        updates[alias] = settingValue;
      }
    }
    return set(updates);
  };

  /** Delete both names of an aliased setting. */
  config.delete = (key) => {
    const alias = getAlias(key);
    if (alias === undefined) {
      return remove(key);
    }

    const store = config.store;
    delete store[key];
    delete store[alias];
    config.store = store;
  };
}

module.exports = { getAlias, enableCloudSyncSettingsCompatibility };
