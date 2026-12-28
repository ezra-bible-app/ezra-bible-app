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
const HierarchicalObjectCache = require('./hierarchical_object_cache.js');
const LocalModuleSnapshotHelper = require('../helpers/local_module_snapshot_helper.js');

const INDEX_GENERATION_TIMEOUT_MS = 30000;

/**
 * Frontend IPC facade for the native SWORD module system.
 *
 * The class translates module, repository, text, reference, dictionary and
 * Strong's operations into calls on the IpcRenderer. It tracks whether the
 * native backend is available and returns safe empty or fallback values when
 * SWORD support is unavailable or still initializing.
 *
 * For startup performance, Cordova uses a persistent local-module snapshot for
 * module lists, module IDs, apocrypha flags and Strong's availability. Snapshot
 * reads can unblock the UI before SWORD readiness; live IPC reads replace or
 * refresh cached entries after initialization. Module mutation events invalidate
 * and rebuild the persistent snapshot.
 *
 * Frequently requested hierarchical data is also retained in in-memory
 * hierarchical caches, including book lists, chapter/verse counts, headers and
 * module-book status. Repository and installation operations are exposed through
 * the same facade, with module-operation serialization and optional progress
 * callbacks delegated to the native backend.
 */
class IpcNsi {
  constructor() {
    this._ipcRenderer = new IpcRenderer();
    var platformHelper = new PlatformHelper();
    this._isCordova = platformHelper.isCordova();
    this._hasNativeBackend = platformHelper.isSupportedPlatform();
    this._warnedNoModuleBackend = false;
    this._moduleOperationInProgress = false;
    this._bookChapterCountCache = new HierarchicalObjectCache();
    this._chapterVerseCountCache = new HierarchicalObjectCache();
    this._bookVerseCountCache = new HierarchicalObjectCache();
    this._allChapterVerseCountCache = new HierarchicalObjectCache();
    this._bookListCache = new HierarchicalObjectCache();
    this._bookHeaderCache = new HierarchicalObjectCache();
    this._moduleBookStatusCache = new HierarchicalObjectCache();
    this._localModuleSnapshotHelper = new LocalModuleSnapshotHelper(this._ipcRenderer, this._isCordova);
  }

  initLocalModuleSnapshotRefresh() {
    this._localModuleSnapshotHelper.initRefresh();
  }

  invalidateLocalModuleSnapshot() {
    this._localModuleSnapshotHelper.invalidate();
  }

  async refreshLocalModuleSnapshot() {
    return await this._localModuleSnapshotHelper.refresh();
  }

  async repositoryConfigExisting() {
    var returnValue = await this._ipcRenderer.call('nsi_repositoryConfigExisting');
    return returnValue;
  }

  async updateRepositoryConfig(progressCallback=undefined) {
    if (this._moduleOperationInProgress) throw new Error('A module operation is already in progress');
    this._moduleOperationInProgress = true;
    let responseReceived = true;
    try {
      const result = await this._ipcRenderer.callWithProgressCallback(
        'nsi_updateRepositoryConfig', 'nsi_updateRepoConfigProgress', progressCallback, 120000);
      responseReceived = result != null;
      return result;
    } finally {
      if (responseReceived) this._moduleOperationInProgress = false;
      else console.error('Repository update response was lost; restart before starting another module operation.');
    }
  }

  isModuleOperationInProgress() {
    return this._moduleOperationInProgress;
  }

  async getRepoNames() {
    var returnValue = this._ipcRenderer.call('nsi_getRepoNames');
    return returnValue;
  }

  async getRepoLanguages(repositoryName, moduleType) {
    var timeoutMs = 60000;
    var returnValue = this._ipcRenderer.callWithTimeout('nsi_getRepoLanguages', timeoutMs, repositoryName, moduleType);
    return returnValue;
  }

  async getAllRepoModules(repositoryName, moduleType) {
    var timeoutMs = 60000;
    var returnValue = this._ipcRenderer.callWithTimeout('nsi_getAllRepoModules', timeoutMs, repositoryName, moduleType);
    return returnValue;
  }

  async ensureCustomRepositoryModuleMetadataIsCurrent(repositoryName) {
    return this._ipcRenderer.call('nsi_ensureCustomRepositoryModuleMetadataIsCurrent', repositoryName);
  }

  async getRepoModulesByLang(repositoryName,
                             language,
                             moduleType,
                             headersFilter,
                             strongsFilter,
                             hebrewStrongsKeys,
                             greekStrongsKeys) {

    var timeoutMs = 15000;
    var returnValue = this._ipcRenderer.callWithTimeout('nsi_getRepoModulesByLang',
                                                        timeoutMs,
                                                        repositoryName,
                                                        language,
                                                        moduleType,
                                                        headersFilter,
                                                        strongsFilter,
                                                        hebrewStrongsKeys,
                                                        greekStrongsKeys);
    return returnValue;
  }

  async getRepoModule(repositoryName, moduleCode) {
    var returnValue = this._ipcRenderer.call('nsi_getRepoModule', repositoryName, moduleCode);
    return returnValue;
  }

  async getUpdatedModules() {
    let allLocalBibleModules = await ipcNsi.getAllLocalModules('BIBLE');
    let allLocalDictModules = await ipcNsi.getAllLocalModules('DICT');
    let allLocalCommentaryModules = await ipcNsi.getAllLocalModules('COMMENTARY');
    let allLocalModules = [...allLocalBibleModules, ...allLocalDictModules, ...allLocalCommentaryModules];
    let updatedModules = [];

    for (let i = 0; i < allLocalModules.length; i++) {
      let module = allLocalModules[i];

      if (module.inUserDir) {
        let remoteModule = await ipcNsi.getRepoModule(module.repository, module.name);

        if (remoteModule != null && remoteModule.version !== undefined && module.version != remoteModule.version) {
          updatedModules.push(remoteModule);
        }
      }
    }

    return updatedModules;
  }

  async getAllLocalModules(moduleType='BIBLE') {
    if (!this._hasNativeBackend) {
      this.warnNoModuleBackend();
      return [];
    }

    const cachedModules = this._localModuleSnapshotHelper.getCachedLocalModules(moduleType);

    if (cachedModules !== undefined) {
      return cachedModules;
    }

    if (this._isCordova && !window.swordInitialized) {
      // Don't cache the empty result so subsequent calls can retry once SWORD is ready.
      return [];
    }

    const returnValue = await this._ipcRenderer.call('nsi_getAllLocalModules', moduleType);
    const modules = Array.isArray(returnValue) ? returnValue : [];
    this._localModuleSnapshotHelper.cacheLocalModules(moduleType, modules);
    return modules;
  }

  getAllLocalModulesSync(moduleType='BIBLE') {
    if (!this._hasNativeBackend) {
      this.warnNoModuleBackend();
      return [];
    }

    var returnValue = this._ipcRenderer.callSync('nsi_getAllLocalModulesSync', moduleType);
    return returnValue;
  }

  async getAllLocalModuleIds(moduleType='BIBLE') {
    if (!this._hasNativeBackend) {
      this.warnNoModuleBackend();
      return [];
    }

    const cachedModuleIds = this._localModuleSnapshotHelper.getCachedLocalModuleIds(moduleType);

    if (cachedModuleIds !== undefined) {
      return cachedModuleIds;
    }

    if (this._isCordova && !window.swordInitialized) {
      // Don't cache the empty result so subsequent calls can retry once SWORD is ready.
      return [];
    }

    const returnValue = await this._ipcRenderer.call('nsi_getAllLocalModuleIds', moduleType);
    const moduleIds = Array.isArray(returnValue) ? returnValue : [];
    this._localModuleSnapshotHelper.cacheLocalModuleIds(moduleType, moduleIds);
    return moduleIds;
  }

  warnNoModuleBackend() {
    if (!this._warnedNoModuleBackend) {
      console.warn('SWORD modules are unavailable without a native backend.');
      this._warnedNoModuleBackend = true;
    }
  }

  async getAllLanguageModuleCount(selectedRepos, languageCodeArray, moduleType='BIBLE') {
    var returnValue = this._ipcRenderer.call('nsi_getAllLanguageModuleCount', selectedRepos, languageCodeArray, moduleType);
    return returnValue;
  }

  async installModule(repositoryName, moduleCode, progressCallback=undefined) {
    if (this._moduleOperationInProgress) throw new Error('A module operation is already in progress');
    this._moduleOperationInProgress = true;
    let responseReceived = true;
    try {
      const result = await this._ipcRenderer.callWithProgressCallback(
        'nsi_installModule', 'nsi_updateInstallProgress', progressCallback, 300000, repositoryName, moduleCode);
      responseReceived = result != null;
      return result;
    } finally {
      if (responseReceived) this._moduleOperationInProgress = false;
      else console.error('Installation response was lost; restart before starting another module operation.');
    }
  }

  installModuleSync(repositoryName, moduleCode) {
    var returnValue = this._ipcRenderer.callSync('nsi_installModuleSync', repositoryName, moduleCode);
    return returnValue;
  }

  async cancelInstallation() {
    var returnValue = this._ipcRenderer.call('nsi_cancelInstallation');
    return returnValue;
  }

  async uninstallModule(moduleCode) {
    var returnValue = this._ipcRenderer.call('nsi_uninstallModule', moduleCode);
    return returnValue;
  }

  resetNsi() {
    var returnValue = this._ipcRenderer.callSync('nsi_resetNsi');
    return returnValue;
  }

  async saveModuleUnlockKey(moduleCode, key) {
    var returnValue = this._ipcRenderer.call('nsi_saveModuleUnlockKey', moduleCode, key);
    return returnValue;
  }

  async isModuleReadable(moduleCode) {
    var returnValue = this._ipcRenderer.call('nsi_isModuleReadable', moduleCode);
    return returnValue;
  }

  async getRawModuleEntry(moduleCode, key, processImages=false) {
    var returnValue = this._ipcRenderer.call('nsi_getRawModuleEntry', moduleCode, key, processImages);
    return returnValue;
  }

  async getReferenceText(moduleCode, key) {
    var returnValue = this._ipcRenderer.call('nsi_getReferenceText', moduleCode, key);
    return returnValue;
  }

  async mapVerseReference(sourceOsisRef, sourceModuleName, targetModuleName, allowRange=false) {
    var returnValue = this._ipcRenderer.call('nsi_mapVerseReference', sourceOsisRef, sourceModuleName, targetModuleName, allowRange);
    return returnValue;
  }

  async getChapterText(moduleCode, bookCode, chapter) {
    if (this._isCordova && !window.swordInitialized) {
      if (!window.cordovaSwordReady) {
        throw new Error('SWORD initialization has not started.');
      }
      await window.cordovaSwordReady;
    }
    var returnValue = this._ipcRenderer.call('nsi_getChapterText', moduleCode, bookCode, chapter);
    return returnValue;
  }

  async getBookText(moduleCode, bookCode, startVerseNr=-1, verseCount=-1) {
    var timeoutMs = 30000;
    var returnValue = this._ipcRenderer.callWithTimeout('nsi_getBookText', timeoutMs, moduleCode, bookCode, startVerseNr, verseCount);
    return returnValue;
  }

  async getVersesFromReferences(moduleCode, references) {
    var returnValue = this._ipcRenderer.call('nsi_getVersesFromReferences', moduleCode, references);
    return returnValue;
  }

  async getReferencesFromReferenceRange(referenceRange) {
    var returnValue = this._ipcRenderer.call('nsi_getReferencesFromReferenceRange', referenceRange);
    return returnValue;
  }

  async getBookList(moduleCode) {
    return await this._bookListCache.fetch(async () => {
      if (this._isCordova && !window.swordInitialized) {
        return null;
      }
      return await this._ipcRenderer.call('nsi_getBookList', moduleCode);
    }, moduleCode);
  }

  async getBookChapterCount(moduleCode, bookCode) {
    return await this._bookChapterCountCache.fetch(async () => {
      if (this._isCordova && !window.swordInitialized) {
        return null;
      }
      return await this._ipcRenderer.call('nsi_getBookChapterCount', moduleCode, bookCode);
    }, moduleCode, bookCode);
  }

  async getChapterVerseCount(moduleCode, bookCode, chapter) {
    return await this._chapterVerseCountCache.fetch(async () => {
      if (this._isCordova && !window.swordInitialized) {
        return null;
      }
      return await this._ipcRenderer.call('nsi_getChapterVerseCount', moduleCode, bookCode, chapter);
    }, moduleCode, bookCode, chapter);
  }

  async getBookVerseCount(moduleCode, bookCode) {
    return await this._bookVerseCountCache.fetch(async () => {
      if (this._isCordova && !window.swordInitialized) {
        return null;
      }
      return await this._ipcRenderer.call('nsi_getBookVerseCount', moduleCode, bookCode);
    }, moduleCode, bookCode);
  }

  async getAllChapterVerseCounts(moduleCode, bookCode) {
    return await this._allChapterVerseCountCache.fetch(async () => {
      if (this._isCordova && !window.swordInitialized) {
        return null;
      }
      return await this._ipcRenderer.call('nsi_getAllChapterVerseCounts', moduleCode, bookCode);
    }, moduleCode, bookCode);
  }

  async getBookIntroduction(moduleCode, bookCode) {
    var returnValue = this._ipcRenderer.call('nsi_getBookIntroduction', moduleCode, bookCode);
    return returnValue;
  }

  async getBookHeaderList(moduleCode, bookCode) {
    return await this._bookHeaderCache.fetch(async () => {
      let totalVerseCount = await this.getBookVerseCount(moduleCode, bookCode);
      let bookHeaders = [];
      let pageSize = 100;

      for (let i = 1; i <= totalVerseCount; i += pageSize) {
        let currentHeaders = await this._ipcRenderer.call('nsi_getBookHeaderList', moduleCode, bookCode, i, pageSize);
        bookHeaders = bookHeaders.concat(currentHeaders);
      }

      return bookHeaders;
    }, moduleCode, bookCode);
  }

  async moduleHasBook(moduleCode, bookCode) {
    var returnValue = this._ipcRenderer.call('nsi_moduleHasBook', moduleCode, bookCode);
    return returnValue;
  }

  async getDictModuleKeys(moduleCode) {
    var returnValue = this._ipcRenderer.call('nsi_getDictModuleKeys', moduleCode);
    return returnValue;
  }

  async moduleHasApocryphalBooks(moduleCode) {
    const cachedHasApocrypha = this._localModuleSnapshotHelper.getCachedModuleApocrypha(moduleCode);

    if (cachedHasApocrypha !== undefined) {
      return cachedHasApocrypha;
    }

    const returnValue = await this._ipcRenderer.call('nsi_moduleHasApocryphalBooks', moduleCode);
    this._localModuleSnapshotHelper.cacheModuleApocrypha(moduleCode, returnValue);
    return returnValue;
  }

  async getModuleBookStatus(bookCode) {
    return await this._moduleBookStatusCache.fetch(async () => {
      if (this._isCordova && !window.swordInitialized) {
        return null;
      }
      return await this._ipcRenderer.call('nsi_getModuleBookStatus', bookCode);
    }, bookCode);
  }

  async getModuleSearchResults(progressCB,
                               moduleCode,
                               searchTerm,
                               searchType,
                               searchScope,
                               isCaseSensitive,
                               useWordBoundaries,
                               useExtendedVerseBoundaries) {

    var returnValue = this._ipcRenderer.callWithProgressCallback('nsi_getModuleSearchResults',
                                                                 'nsi_updateSearchProgress',
                                                                 progressCB,
                                                                 60000,
                                                                 moduleCode,
                                                                 searchTerm,
                                                                 searchType,
                                                                 searchScope,
                                                                 isCaseSensitive,
                                                                 useWordBoundaries,
                                                                 useExtendedVerseBoundaries);
    return returnValue;
  }

  async terminateModuleSearch() {
    var returnValue = this._ipcRenderer.call('nsi_terminateModuleSearch');
    return returnValue;
  }

  async hebrewStrongsAvailable() {
    var returnValue = this._ipcRenderer.call('nsi_hebrewStrongsAvailable');
    return returnValue;
  }

  async greekStrongsAvailable() {
    var returnValue = this._ipcRenderer.call('nsi_greekStrongsAvailable');
    return returnValue;
  }

  async strongsAvailable() {
    if (this._localModuleSnapshotHelper.hasCachedStrongsAvailable()) {
      return this._localModuleSnapshotHelper.getCachedStrongsAvailable();
    }

    const returnValue = await this._ipcRenderer.call('nsi_strongsAvailable');
    this._localModuleSnapshotHelper.cacheStrongsAvailable(returnValue);
    return returnValue;
  }

  async strongsIndexExists(moduleCode) {
    return await this._ipcRenderer.call('nsi_strongsIndexExists', moduleCode);
  }

  async generateStrongsIndex(moduleCode, progressCallback) {
    return await this._ipcRenderer.callWithProgressCallback('nsi_generateStrongsIndex',
                                                            'nsi_strongsIndexProgress',
                                                            progressCallback,
                                                            INDEX_GENERATION_TIMEOUT_MS,
                                                            moduleCode);
  }

  async getStrongsOccurrences(moduleCode, strongsKey) {
    return await this._ipcRenderer.call('nsi_getStrongsOccurrences', moduleCode, strongsKey);
  }

  async deleteStrongsIndex(moduleCode) {
    return await this._ipcRenderer.call('nsi_deleteStrongsIndex', moduleCode);
  }

  async vinesIndexExists() {
    return await this._ipcRenderer.call('nsi_vinesIndexExists');
  }

  async buildVinesIndex(progressCallback) {
    return await this._ipcRenderer.callWithProgressCallback('nsi_buildVinesIndex',
                                                            'nsi_vinesIndexProgress',
                                                            progressCallback,
                                                            INDEX_GENERATION_TIMEOUT_MS);
  }

  async deleteVinesIndex() {
    return await this._ipcRenderer.call('nsi_deleteVinesIndex');
  }

  async getVinesKeysForStrongs(strongsKey) {
    return await this._ipcRenderer.call('nsi_getVinesKeysForStrongs', strongsKey);
  }

  async getStrongsEntry(strongsKey) {
    var returnValue = this._ipcRenderer.call('nsi_getStrongsEntry', strongsKey);
    return returnValue;
  }

  async getLocalModule(moduleCode) {
    const cachedModule = this._localModuleSnapshotHelper.getCachedLocalModuleByCode(moduleCode);
    if (cachedModule !== undefined) {
      return cachedModule;
    }

    var module = this._ipcRenderer.call('nsi_getLocalModule', moduleCode);
    return module;
  }

  async getLocalModuleChecked(moduleCode) {
    const result = await this._ipcRenderer.call('nsi_getLocalModuleChecked', moduleCode);
    if (!result || !Object.prototype.hasOwnProperty.call(result, 'module')) {
      throw new Error(`Unable to check local module ${moduleCode}`);
    }
    return result.module;
  }

  async isModuleInUserDir(moduleCode) {
    var returnValue = this._ipcRenderer.call('nsi_isModuleInUserDir', moduleCode);
    return returnValue;
  }

  async getSwordTranslation(originalString, localeCode) {
    var returnValue = this._ipcRenderer.call('nsi_getSwordTranslation', originalString, localeCode);
    return returnValue;
  }

  async getBookAbbreviation(moduleCode, bookCode, localeCode) {
    var returnValue = this._ipcRenderer.call('nsi_getBookAbbreviation', moduleCode, bookCode, localeCode);
    return returnValue;
  }

  async getSwordVersion() {
    var returnValue = this._ipcRenderer.call('nsi_getSwordVersion');
    return returnValue;
  }

  async getSwordPath() {
    var returnValue = this._ipcRenderer.call('nsi_getSwordPath');
    return returnValue;
  }

  async validateCustomModuleRepo(customModuleRepo, settingsOverride={}) {
    var timeoutMs = 60000;
    var returnValue = this._ipcRenderer.callWithTimeout('nsi_validateCustomModuleRepo', timeoutMs, customModuleRepo, settingsOverride);
    return returnValue;
  }

  async getCustomRepositories() {
    var returnValue = this._ipcRenderer.call('nsi_getCustomRepositories');
    return returnValue;
  }

  async addCustomRepository(protocol, name, host, repoPath) {
    var returnValue = this._ipcRenderer.callWithTimeout('nsi_addCustomRepository', 180000, protocol, name, host, repoPath);
    return returnValue;
  }

  async removeCustomRepository(name) {
    var returnValue = this._ipcRenderer.call('nsi_removeCustomRepository', name);
    return returnValue;
  }
}

module.exports = IpcNsi;