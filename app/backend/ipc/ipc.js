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

const PlatformHelper = require('../../lib/platform_helper.js');
const IpcI18nHandler = require('./ipc_i18n_handler.js');
const IpcNsiHandler = require('./ipc_nsi_handler.js');
const IpcDbHandler = require('./ipc_db_handler.js');
const IpcGeneralHandler = require('./ipc_general_handler.js');
const IpcCloudSyncHandler = require('./ipc_cloud_sync_handler.js');
const IpcSettingsHandler = require('./ipc_settings_handler.js');
const IpcBibleSyncHandler = require('./ipc_bible_sync_handler.js');

/**
 * Coordinates the lifecycle of the backend IPC handlers.
 *
 * Creates the non-persistent i18n, general, cloud-sync and BibleSync handlers
 * separately from settings, SWORD and database initialization. Process-wide
 * initialization flags and handler references are stored on `global`.
 *
 * Electron creates the settings handler during construction and initializes
 * SWORD and the database in `init`, connecting handlers to the main window.
 * Cordova can register non-persistent handlers before storage permissions are
 * available, then initialize settings, SWORD and the database in stages.
 * Android 11 and later use the platform user-data path for SWORD.
 *
 * Also exposes database shutdown and BibleSync stop operations. SWORD and
 * database initialization durations are recorded when startup profiling is
 * enabled.
 */
class IPC {
  constructor() {
    if (global.ipcInitialized === undefined) {
      global.ipcInitialized = false;
    }

    if (global.nonPersistentIpcInitialized === undefined) {
      global.nonPersistentIpcInitialized = false;
    }

    this.platformHelper = new PlatformHelper();

    if (this.platformHelper.isElectron()) {
      // For Electron we initialize the settings handler at construction.
      // This is not possible for Cordova, because there we cannot be sure whether we have write permissions at this point.
      // So on Cordova the settings handler is initialized in the init method (see below!).
      this.ipcSettingsHandler = new IpcSettingsHandler();
    }
  }

  // On Android we initialize in two steps, first the non persistent part (before permissions are available).
  // After the user has enabled write permissions, the initialization of persistent stuff
  // (settings, node-sword-interface) is handled.
  initNonPersistentIpc() {
    if (!global.nonPersistentIpcInitialized) {
      global.nonPersistentIpcInitialized = true;
      global.ipcI18nHandler = new IpcI18nHandler();
      global.ipcGeneralHandler = new IpcGeneralHandler();
      global.ipcCloudSyncHandler = new IpcCloudSyncHandler();
      this.ipcBibleSyncHandler = new IpcBibleSyncHandler();
      global.ipcDbHandler = null;
    }
  }

  async init(isDebug, electronMainWindow=undefined, androidVersion=undefined) {
    let returnCode = 0;

    if (!global.ipcInitialized) {
      global.ipcInitialized = true;
      let customSwordDir = undefined;

      this.initNonPersistentIpc();

      if (this.platformHelper.isCordova()) {
        // In case of Electron this has already been initalized before (see c'tor), but for Cordova we still need to do it!
        this.ipcSettingsHandler = new IpcSettingsHandler(androidVersion);

        if (androidVersion !== undefined && androidVersion >= 11) {
          customSwordDir = this.platformHelper.getUserDataPath(androidVersion);
        }

        global.sendCrashReports = this.ipcSettingsHandler.getConfig().get('sendCrashReports', true);

        // On Cordova, SWORD (NSI) initialization is performed separately by initSword().
        this._customSwordDir = customSwordDir;
      }

      if (!this.platformHelper.isCordova()) {
        const nsiInitializationStartNs = process.hrtime.bigint();
        global.ipcNsiHandler = new IpcNsiHandler(customSwordDir);
        if (global.startupProfiling != null) {
          global.startupProfiling.recordInitializationDuration(
            'swordInitialization',
            process.hrtime.bigint() - nsiInitializationStartNs
          );
        }
      }

      if (this.platformHelper.isElectron()) {
        global.ipcNsiHandler.setMainWindow(electronMainWindow);
        global.ipcGeneralHandler.setMainWindow(electronMainWindow);

        const databaseInitializationStartNs = process.hrtime.bigint();
        returnCode = await this.initDatabase(isDebug);
        if (global.startupProfiling != null) {
          global.startupProfiling.recordInitializationDuration(
            'databaseInitialization',
            process.hrtime.bigint() - databaseInitializationStartNs
          );
        }
      }
    }

    if (this.platformHelper.isElectron() && this.ipcBibleSyncHandler) {
      this.ipcBibleSyncHandler.setMainWindow(electronMainWindow);
    }

    return returnCode;
  }

  initSword() {
    if (global.ipcNsiHandler == null) {
      const nsiInitializationStartNs = process.hrtime.bigint();
      global.ipcNsiHandler = new IpcNsiHandler(this._customSwordDir);
      if (global.startupProfiling != null) {
        global.startupProfiling.recordInitializationDuration(
          'swordInitialization',
          process.hrtime.bigint() - nsiInitializationStartNs
        );
      }
    }
  }

  async initDatabase(isDebug, androidVersion=undefined, connectionType=undefined) {
    if (global.ipcSettingsHandler == null) {
      global.ipcSettingsHandler = new IpcSettingsHandler(androidVersion);
    }

    if (global.ipcDbHandler == null) {
      global.ipcDbHandler = new IpcDbHandler();
    }

    let returnCode = await global.ipcDbHandler.initDatabase(isDebug, androidVersion, connectionType);
    return returnCode;
  }

  async closeDatabase() {
    if (global.ipcDbHandler != null) {
      await global.ipcDbHandler.closeDatabase();
    }
  }

  async stopBibleSync() {
    if (this.ipcBibleSyncHandler) {
      const result = await this.ipcBibleSyncHandler.execute(() => this.ipcBibleSyncHandler.stop());
      if (!result.success) throw new Error(result.error);
    }
  }
}

module.exports = IPC;
