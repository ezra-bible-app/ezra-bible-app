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

const DropboxSync = require('./dropbox_sync.js');
const NextcloudSync = require('./nextcloud_sync.js');
const { resolveCloudSyncProvider } = require('../../lib/cloud_sync_provider.js');

const DROPBOX_CLIENT_ID = '6m7e5ri5udcbkp3';

function isNonEmpty(value) {
  return value !== undefined && value !== null && value !== '';
}

/**
 * Determine the active cloud sync provider (see resolveCloudSyncProvider).
 * @returns {('dropbox'|'nextcloud'|null)}
 */
function getActiveCloudSyncProvider(config) {
  return resolveCloudSyncProvider(config.get('cloudSyncProvider', null), config.get('dropboxToken', null));
}

/**
 * Check whether credentials for the active cloud sync provider are configured.
 */
function hasCloudStorageCredentials(config) {
  if (config === undefined || config === null) {
    return false;
  }

  const provider = getActiveCloudSyncProvider(config);

  if (provider === 'dropbox') {
    return isNonEmpty(config.get('dropboxToken', null));
  }

  if (provider === 'nextcloud') {
    return isNonEmpty(config.get('nextcloudUrl', null)) &&
           isNonEmpty(config.get('nextcloudUsername', null)) &&
           isNonEmpty(config.get('nextcloudPassword', null));
  }

  return false;
}

function hasValidSyncConfig(config) {
  if (config === undefined || config === null) {
    return false;
  }

  // Sync is not supported in combination with a custom database directory
  if (config.has('customDatabaseDir')) {
    return false;
  }

  return hasCloudStorageCredentials(config);
}

/**
 * Create a client for the cloud storage of the active provider, independent of the database sync
 * configuration (used e.g. for the custom module repository).
 * @returns {DropboxSync|NextcloudSync|null}
 */
function createCloudStorageProvider(config) {
  if (!hasCloudStorageCredentials(config)) {
    return null;
  }

  const provider = getActiveCloudSyncProvider(config);

  if (provider === 'dropbox') {
    return new DropboxSync(DROPBOX_CLIENT_ID,
                           config.get('dropboxToken'),
                           config.get('dropboxRefreshToken'));
  }

  if (provider === 'nextcloud') {
    try {
      return new NextcloudSync(config.get('nextcloudUrl'),
                               config.get('nextcloudUsername'),
                               config.get('nextcloudPassword'),
                               {
                                 syncState: {
                                   etag: config.get('nextcloudLastSyncEtag', null),
                                   localHash: config.get('nextcloudLastSyncLocalHash', null)
                                 }
                               });
    } catch (e) {
      console.error(`Could not create Nextcloud sync provider: ${e.message}`);
      return null;
    }
  }

  return null;
}

/**
 * Create the sync provider for the database sync with the current configuration.
 * @returns {DropboxSync|NextcloudSync|null}
 */
function createSyncProvider(config) {
  if (!hasValidSyncConfig(config)) {
    return null;
  }

  return createCloudStorageProvider(config);
}

/**
 * Persist provider-specific state after a sync run.
 */
function saveSyncState(provider, config) {
  if (provider instanceof NextcloudSync) {
    const state = provider.getSyncState();
    config.set('nextcloudLastSyncEtag', state.etag);
    config.set('nextcloudLastSyncLocalHash', state.localHash);
  }
}

module.exports = {
  getActiveCloudSyncProvider,
  hasCloudStorageCredentials,
  hasValidSyncConfig,
  createCloudStorageProvider,
  createSyncProvider,
  saveSyncState
};
