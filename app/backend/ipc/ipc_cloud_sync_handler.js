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

const IpcMain = require('./ipc_main.js');
const NextcloudSync = require('../cloud_sync/nextcloud_sync.js');

/**
 * Backend IPC handler for cloud-sync operations.
 *
 * Registers cloudSync_* channels and delegates provider and database work to
 * the existing cloud-sync, database and NSI handlers. ZIP operations require
 * the NSI handler; database synchronization and upgrade checks require the
 * database handler.
 */
class IpcCloudSyncHandler {
  constructor() {
    this._ipcMain = new IpcMain();
    this.initIpcInterface();
  }

  initIpcInterface() {
    this._ipcMain.add('cloudSync_testNextcloudConnection', async(serverUrl, username, password) => {
      let nextcloudSync = null;

      try {
        nextcloudSync = new NextcloudSync(serverUrl, username, password);
      } catch (error) {
        console.log(`[IpcCloudSyncHandler] Invalid Nextcloud URL: ${error.message}`);
        return { success: false, errorKey: 'cloud-sync.nextcloud-url-invalid' };
      }

      return await nextcloudSync.testConnection();
    });

    this._ipcMain.add('cloudSync_listZipFiles', async() => {
      const nsiHandler = global.ipcNsiHandler;
      if (nsiHandler == null) {
        return { success: false, error: 'SWORD is not initialized', errorCode: 'not-ready' };
      }

      const cloudModuleHelper = nsiHandler.getCloudModuleHelper();
      if (!cloudModuleHelper.hasCloudStorage()) {
        return { success: false, error: 'Cloud storage not configured', errorCode: 'not-configured' };
      }

      try {
        const files = await cloudModuleHelper.listZipFiles();
        return { success: true, files };
      } catch (error) {
        console.error('[IpcCloudSyncHandler] listZipFiles failed:', error.message);
        return { success: false, error: error.message || 'Unknown error', errorCode: error.code };
      }
    });

    this._ipcMain.add('cloudSync_installZipModule', async(filename) => {
      const nsiHandler = global.ipcNsiHandler;
      if (nsiHandler == null) {
        return { success: false, error: 'SWORD is not initialized', errorCode: 'not-ready' };
      }

      const cloudModuleHelper = nsiHandler.getCloudModuleHelper();
      if (!cloudModuleHelper.hasCloudStorage()) {
        return {
          success: false,
          error: 'Cloud storage not configured',
          errorCode: 'not-configured',
          errorDetails: 'No cloud sync provider configured'
        };
      }

      try {
        return await cloudModuleHelper.installModuleFromZip(filename);
      } catch (error) {
        console.error('[IpcCloudSyncHandler] installZipModule failed:', error);
        return { success: false, error: error.message || 'Unknown error', errorCode: error.code };
      }
    });

    this._ipcMain.add('cloudSync_syncDatabase', async(connectionType) => {
      const dbHandler = global.ipcDbHandler;
      if (dbHandler == null) {
        return { success: false, error: 'Database is not initialized', errorCode: 'not-ready' };
      }

      if (dbHandler.canSyncCloudStorage()) {
        const result = await dbHandler.syncDatabase(connectionType);
        console.log(`Last sync result: ${result}`);
        return { success: true, result };
      }

      return { success: true, result: 'NONE' };
    });

    this._ipcMain.add('cloudSync_isDropboxAccessUpgradeNeeded', async() => {
      const dbHandler = global.ipcDbHandler;
      if (dbHandler == null) {
        return false;
      }

      return dbHandler.isDropboxAccessUpgradeNeeded();
    });
  }
}

module.exports = IpcCloudSyncHandler;
