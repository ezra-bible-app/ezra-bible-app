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
const IpcMain = require('./ipc_main.js');
const StrongsIndexHelper = require('./strongs_index_helper.js');
const VinesIndexHelper = require('./vines_index_helper.js');
const NextcloudSync = require('../cloud_sync/nextcloud_sync.js');

global.connectionType = undefined;

class IpcGeneralHandler {
  constructor() {
    this._ipcMain = new IpcMain();
    this._platformHelper = new PlatformHelper();
    this._strongsIndexHelper = new StrongsIndexHelper();
    this._vinesHelper = new VinesIndexHelper();
    this.initIpcInterface();
  }

  setMainWindow(mainWindow) {
    this._ipcMain.setMainWindow(mainWindow);
  }

  getDesktopEnvironment() {
    if (!this._platformHelper.isElectron() || process.platform !== 'linux') {
      return 'unknown';
    }

    const identifiers = [
      process.env.XDG_CURRENT_DESKTOP,
      process.env.XDG_SESSION_DESKTOP,
      process.env.DESKTOP_SESSION
    ].filter(value => value != null).join(':').toLowerCase().split(/[:\s]+/);

    const isKde = identifiers.includes('kde') || identifiers.includes('plasma');
    const isGnome = identifiers.includes('gnome');

    if (isKde && !isGnome) {
      return 'kde';
    } else if (isGnome && !isKde) {
      return 'gnome';
    }

    return 'unknown';
  }

  initIpcInterface() {
    if (this._platformHelper.isCordova()) {
      this._ipcMain.add('general_initPersistentIpc', async(androidVersion=undefined) => {
        return global.main.initPersistentIpc(androidVersion);
      });

      this._ipcMain.add('general_initDatabase', async(androidVersion=undefined, connectionType=undefined) => {
        global.connectionType = connectionType;
        return global.main.initDatabase(androidVersion, connectionType);
      });

      this._ipcMain.add('general_initSword', async() => {
        return global.main.initSword();
      });
    }

    this._ipcMain.add('general_setConnectionType', async (connectionType) => {
      global.connectionType = connectionType;
    });

    this._ipcMain.add('general_getMajorOsVersion', async () => {
      var releaseVersion = require('os').release();
      var splittedVersion = releaseVersion.split('.');
      var majorDigit = parseInt(splittedVersion[0]);
      return majorDigit;
    });

    this._ipcMain.add('general_getDesktopEnvironment', async () => {
      return this.getDesktopEnvironment();
    });

    this._ipcMain.add('general_getAppVersion', async () => {
      var pjson = require('../../../package.json');
      var appVersion = pjson.version;
      return appVersion;
    });

    this._ipcMain.add('general_isTest', async() => {
      return this._platformHelper.isTest();
    });

    this._ipcMain.add('general_getSearchStatisticChartData', async(bibleTranslationId, languageCode, bookList, bibleBookStats) => {
      var labels = [];
      var values = [];
      var ntOnly = true;
      var otOnly = true;

      for (let book in bibleBookStats) {
        let isNtBook = global.models.BibleBook.isNtBook(book);

        if (!isNtBook) {
          ntOnly = false;
        }

        let isOtBook = global.models.BibleBook.isOtBook(book);
        if (!isOtBook) {
          otOnly = false;
        }
      }

      var nsi = global.ipcNsiHandler.getNSI();

      for (let i = 0; i < bookList.length; i++) {
        let book = bookList[i];
        let includeCurrentBook = false;
        let isNtBook = global.models.BibleBook.isNtBook(book);
        let isOtBook = global.models.BibleBook.isOtBook(book);

        if (ntOnly && isNtBook) {
          includeCurrentBook = true;
        } else if (otOnly && isOtBook) {
          includeCurrentBook = true;
        } else if (!otOnly && !ntOnly) {
          includeCurrentBook = true;
        }

        if (includeCurrentBook) {
          let translatedBook = nsi.getBookAbbreviation(bibleTranslationId, book, languageCode);
          labels.push(translatedBook);

          var value = 0;
          if (book in bibleBookStats) {
            value = bibleBookStats[book];
          }

          values.push(value);
        }
      }

      return [labels, values];
    });

    this._ipcMain.add('general_getBookNames', async(bibleBooks, languageCode) => {
      var bookNames = {};
      var nsi = global.ipcNsiHandler.getNSI();

      for (var i = 0; i < bibleBooks.length; i++) {
        var currentBook = bibleBooks[i];
        bookNames[currentBook.shortTitle] = nsi.getSwordTranslation(currentBook.longTitle, languageCode);
      }

      return bookNames;
    });

    this._ipcMain.add('general_getSystemFonts', async() => {
      let fonts = [];

      if (this._platformHelper.isElectronMain()) {
        const fontList = require('font-list');
        fonts = await fontList.getFonts();
      }

      return fonts;
    });

    this._ipcMain.add('general_getIpcCallStats', async() => {
      var fullStats = global.callCounters;
      var filteredStats = {};

      for (const [key, value] of Object.entries(fullStats)) {
        if (value > 0) {
          filteredStats[key] = value;
        }
      }

      return filteredStats;
    });

    this._ipcMain.add('general_resetIpcCallStats', async() => {
      // eslint-disable-next-line no-unused-vars
      for (const [key, value] of Object.entries(global.callCounters)) {
        global.callCounters[key] = 0;
      }
    });

    this._ipcMain.add('general_setSendCrashReports', async(sendCrashReports) => {
      global.sendCrashReports = sendCrashReports;

      console.log(`sendCrashReports: ${global.sendCrashReports}`);
    });

    this._ipcMain.add('general_testNextcloudConnection', async(serverUrl, username, password) => {
      let nextcloudSync = null;

      try {
        nextcloudSync = new NextcloudSync(serverUrl, username, password);
      } catch (e) {
        console.log(`[IpcGeneralHandler] Invalid Nextcloud URL: ${e.message}`);
        return { success: false, errorKey: 'cloud-sync.nextcloud-url-invalid' };
      }

      return await nextcloudSync.testConnection();
    });

    this._ipcMain.add('general_cloudListZipFiles', async() => {
      const cloudModuleHelper = global.ipcNsiHandler.getCloudModuleHelper();

      if (!cloudModuleHelper.hasCloudStorage()) {
        return {
          success: false,
          error: 'Cloud storage not configured',
          errorCode: 'not-configured'
        };
      }

      try {
        const files = await cloudModuleHelper.listZipFiles();

        return {
          success: true,
          files: files
        };
      } catch (error) {
        console.error('[IpcGeneralHandler] cloudListZipFiles failed:', error.message);

        return {
          success: false,
          error: error.message || 'Unknown error',
          errorCode: error.code
        };
      }
    });

    this._ipcMain.add('general_cloudInstallZipModule', async(filename) => {
      const cloudModuleHelper = global.ipcNsiHandler.getCloudModuleHelper();

      console.log(`[IpcGeneralHandler] cloudInstallZipModule called for: ${filename}`);

      if (!cloudModuleHelper.hasCloudStorage()) {
        console.log('[IpcGeneralHandler] Cloud storage not configured');
        return {
          success: false,
          error: 'Cloud storage not configured',
          errorCode: 'not-configured',
          errorDetails: 'No cloud sync provider configured'
        };
      }

      try {
        const result = await cloudModuleHelper.installModuleFromZip(filename);
        console.log(`[IpcGeneralHandler] installModuleFromZip result:`, JSON.stringify(result));
        return result;
      } catch (error) {
        console.error('[IpcGeneralHandler] Error in cloudInstallZipModule:', error);
        return {
          success: false,
          error: error.message || 'Unknown error',
          errorCode: error.code,
          errorDetails: error.stack || 'No stack trace available'
        };
      }
    });

    this._ipcMain.add('general_strongsIndexExists', (moduleCode) => {
      return this._strongsIndexHelper.indexExists(moduleCode);
    });

    this._ipcMain.addWithProgressCallback('general_generateStrongsIndex', async (progressCB, moduleCode) => {
      var nsi = global.ipcNsiHandler.getNSI();
      await this._strongsIndexHelper.generateIndex(moduleCode, nsi, progressCB);
      return 0;
    }, 'general_strongsIndexProgress');

    this._ipcMain.add('general_getStrongsOccurrences', (moduleCode, strongsKey) => {
      return this._strongsIndexHelper.getOccurrences(moduleCode, strongsKey);
    });

    this._ipcMain.add('general_deleteStrongsIndex', (moduleCode) => {
      this._strongsIndexHelper.deleteIndex(moduleCode);
      return 0;
    });

    this._ipcMain.add('general_deleteVinesIndex', () => {
      this._vinesHelper.deleteIndex();
      return 0;
    });

    this._ipcMain.add('general_vinesIndexExists', () => {
      return this._vinesHelper.indexExists();
    });

    this._ipcMain.addWithProgressCallback('general_buildVinesIndex', async (progressCB) => {
      var nsi = global.ipcNsiHandler.getNSI();
      await this._vinesHelper.buildIndex(nsi, progressCB);
      return 0;
    }, 'general_vinesIndexProgress');

    this._ipcMain.add('general_getVinesKeysForStrongs', (strongsKey) => {
      return this._vinesHelper.getVinesKeysForStrongs(strongsKey);
    });
  }
}

module.exports = IpcGeneralHandler;