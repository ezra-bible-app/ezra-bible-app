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
const i18nController = require('../controllers/i18n_controller.js');

const INDEX_GENERATION_TIMEOUT_MS = 30000;

/**
 * Frontend IPC facade for general application and native-backend operations.
 *
 * The class exposes startup and platform initialization, app metadata, localized
 * search/book data, system fonts, IPC diagnostics, crash-report settings, and
 * Nextcloud cloud-module operations. It also manages on-demand Strong's and
 * Vine's search-index existence checks, generation, deletion and result lookup.
 *
 * Initialization and potentially slow network or index operations use explicit
 * IPC timeouts. Long-running index generation and Vine's index building expose
 * progress callbacks through named IPC channels. The app-version result is cached
 * in memory because it is repeatedly used by startup cache validation.
 */
class IpcGeneral {
  constructor() {
    this._ipcRenderer = new IpcRenderer();
    this._cachedAppVersion = null;
  }

  async initPersistentIpc(androidVersion=undefined) {
    var timeoutMs = 15000;
    console.time('initPersistentIpc');
    var result = await this._ipcRenderer.callWithTimeout('general_initPersistentIpc', timeoutMs, androidVersion);
    console.timeEnd('initPersistentIpc');
    return result;
  }

  async initSword() {
    var timeoutMs = 15000;
    console.time('initSword');
    var result = await this._ipcRenderer.callWithTimeout('general_initSword', timeoutMs);
    console.timeEnd('initSword');
    return result;
  }

  async initDatabase(androidVersion=undefined, connectionType=undefined) {
    var timeoutMs = 15000;
    console.time('initDatabase');
    var result = await this._ipcRenderer.callWithTimeout('general_initDatabase', timeoutMs, androidVersion, connectionType);
    console.timeEnd('initDatabase');
    return result;
  }

  async setConnectionType(connectionType) {
    var result = await this._ipcRenderer.call('general_setConnectionType', connectionType);
    return result;
  }

  async getMajorOsVersion() {
    return await this._ipcRenderer.call('general_getMajorOsVersion');
  }

  /**
   * Detects KDE or GNOME from Linux desktop-session environment variables.
   * Returns 'unknown' for conflicting or unrecognized values and on other platforms.
   * @returns {Promise<string>} 'kde', 'gnome', or 'unknown'
   */
  async getDesktopEnvironment() {
    return await this._ipcRenderer.call('general_getDesktopEnvironment');
  }

  async getAppVersion() {
    if (this._cachedAppVersion == null) {
      this._cachedAppVersion = await this._ipcRenderer.call('general_getAppVersion');
    }

    return this._cachedAppVersion;
  }

  async isTest() {
    return await this._ipcRenderer.call('general_isTest');
  }

  async getSearchStatisticChartData(bibleTranslationId, bookList, bibleBookStats, localeCode=i18nController.getLocale()) {
    return await this._ipcRenderer.call('general_getSearchStatisticChartData', bibleTranslationId, localeCode, bookList, bibleBookStats);
  } 

  async getBookNames(bibleBooks, localeCode=i18nController.getLocale()) {
    return await this._ipcRenderer.call('general_getBookNames', bibleBooks, localeCode);
  }

  async getSystemFonts() {
    return await this._ipcRenderer.call('general_getSystemFonts');
  }

  /**
   * This can be used to check which functions are called how often as a basis for performance optimization.
   * Returns an object where the keys are function names and values call counts.
   */
  async getIpcCallStats() {
    return await this._ipcRenderer.call('general_getIpcCallStats');
  }

  /**
   * Resets the IPC call statistics.
   */
  async resetIpcCallStats() {
    return await this._ipcRenderer.call('general_resetIpcCallStats');
  }

  async setSendCrashReports(sendCrashReports) {
    return await this._ipcRenderer.call('general_setSendCrashReports', sendCrashReports);
  }

  async testNextcloudConnection(serverUrl, username, password) {
    return await this._ipcRenderer.callWithTimeout('general_testNextcloudConnection', 60000, serverUrl, username, password);
  }

  async cloudListZipFiles() {
    return await this._ipcRenderer.callWithTimeout('general_cloudListZipFiles', 60000);
  }

  async cloudInstallZipModule(filename) {
    return await this._ipcRenderer.call('general_cloudInstallZipModule', filename);
  }

  async strongsIndexExists(moduleCode) {
    return await this._ipcRenderer.call('general_strongsIndexExists', moduleCode);
  }

  async generateStrongsIndex(moduleCode, progressCallback) {
    return await this._ipcRenderer.callWithProgressCallback('general_generateStrongsIndex',
                                                            'general_strongsIndexProgress',
                                                            progressCallback,
                                                            INDEX_GENERATION_TIMEOUT_MS,
                                                            moduleCode);
  }

  async getStrongsOccurrences(moduleCode, strongsKey) {
    return await this._ipcRenderer.call('general_getStrongsOccurrences', moduleCode, strongsKey);
  }

  async deleteStrongsIndex(moduleCode) {
    return await this._ipcRenderer.call('general_deleteStrongsIndex', moduleCode);
  }

  async deleteVinesIndex() {
    return await this._ipcRenderer.call('general_deleteVinesIndex');
  }

  async vinesIndexExists() {
    return await this._ipcRenderer.call('general_vinesIndexExists');
  }

  async buildVinesIndex(progressCallback) {
    return await this._ipcRenderer.callWithProgressCallback('general_buildVinesIndex',
                                                            'general_vinesIndexProgress',
                                                            progressCallback,
                                                            INDEX_GENERATION_TIMEOUT_MS);
  }

  async getVinesKeysForStrongs(strongsKey) {
    return await this._ipcRenderer.call('general_getVinesKeysForStrongs', strongsKey);
  }
}

module.exports = IpcGeneral;
