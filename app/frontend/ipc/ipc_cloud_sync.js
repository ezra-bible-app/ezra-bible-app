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

const IpcRenderer = require('./ipc_renderer.js');
const PlatformHelper = require('../../lib/platform_helper.js');

/**
 * Frontend IPC facade for cloud-sync operations.
 *
 * This class owns Nextcloud connection testing, cloud ZIP module discovery and
 * installation, database synchronization, and Dropbox access-upgrade checks.
 * Provider implementations and synchronization logic remain in the cloud-sync
 * backend modules; this facade provides platform-aware IPC access to them.
 */
class IpcCloudSync {
  constructor() {
    this._ipcRenderer = new IpcRenderer();
    this._platformHelper = new PlatformHelper();
  }

  async testNextcloudConnection(serverUrl, username, password) {
    return await this._ipcRenderer.callWithTimeout(
      'cloudSync_testNextcloudConnection',
      60000,
      serverUrl,
      username,
      password
    );
  }

  async listZipFiles() {
    await this._waitForSword();
    return await this._ipcRenderer.callWithTimeout('cloudSync_listZipFiles', 60000);
  }

  async installZipModule(filename) {
    await this._waitForSword();
    return await this._ipcRenderer.call('cloudSync_installZipModule', filename);
  }

  async syncDatabase() {
    let connectionType = undefined;

    if (this._platformHelper.isCordova()) {
      connectionType = navigator.connection ? navigator.connection.type : undefined;
      if (window.cordovaStartDatabase) window.cordovaStartDatabase();
      if (window.cordovaBackendReady) await window.cordovaBackendReady;
    }

    return await this._ipcRenderer.call('cloudSync_syncDatabase', connectionType);
  }

  async isDropboxAccessUpgradeNeeded() {
    if (this._platformHelper.isCordova() && typeof window !== 'undefined' && !window.dbInitialized) {
      return false;
    }

    return await this._ipcRenderer.call('cloudSync_isDropboxAccessUpgradeNeeded');
  }

  async _waitForSword() {
    if (this._platformHelper.isCordova() && typeof window !== 'undefined' && window.cordovaSwordReady) {
      await window.cordovaSwordReady;
    }
  }
}

module.exports = IpcCloudSync;
