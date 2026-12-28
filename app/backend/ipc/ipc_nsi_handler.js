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
const CustomRepositoryHelper = require('./custom_repository_helper.js');
const PlatformHelper = require('../../lib/platform_helper.js');
const NodeSwordInterface = require('node-sword-interface');
const CloudModuleHelper = require('../cloud_sync/cloud_module_helper.js');
const StrongsIndexHelper = require('./strongs_index_helper.js');
const VinesIndexHelper = require('./vines_index_helper.js');
const fs = require('fs');
const path = require('path');

const DEFAULT_REPO_TIMEOUT = 20000;

/**
 * SWORD module type strings as returned by node-sword-interface, plus the devotional
 * category value. DEVOTIONAL is a Category label, not a native module type. Keep in
 * sync with app/frontend/helpers/sword_module_helper.js.
 */
const SWORD_MODULE_TYPE = {
  BIBLE: 'Biblical Texts',
  COMMENTARY: 'Commentaries',
  DICTIONARY: 'Lexicons / Dictionaries',
  IMAGES: 'Images',
  MAPS: 'Maps',
  DEVOTIONAL: 'Daily Devotional'
};

class IpcNsiHandler {
  constructor(customSwordDir=undefined) {
    this._ipcMain = new IpcMain();
    this._platformHelper = new PlatformHelper();
    this._nsi = null;
    this._customSwordDir = customSwordDir;
    this._moduleOperationInProgress = false;
    this._strongsIndexHelper = new StrongsIndexHelper();
    this._vinesHelper = new VinesIndexHelper();

    this.initNSI(this._customSwordDir);
    this._cloudModuleHelper = new CloudModuleHelper(this._platformHelper, this._nsi);
    this._customRepositoryHelper = new CustomRepositoryHelper(
      () => this._nsi,
      () => {
        this.initNSI(this._customSwordDir);
        this._cloudModuleHelper._nsi = this._nsi;
      }
    );
    this.initIpcInterface();
  }

  initNSI(customSwordDir=undefined) {
    if (customSwordDir !== undefined) {
      console.log("Initializing node-sword-interface with custom SWORD directory: " + customSwordDir);
    }

    if (this._platformHelper.isTest()) {
      const userDataDir = this._platformHelper.getUserDataPath();
      this._nsi = this.createNsi(userDataDir);
    } else {
      this._nsi = this.createNsi(customSwordDir);
    }

    this._nsi.enableMarkup();

    if (this._platformHelper.isElectron()) {
      // Enable strongs with non-breaking space for Electron.
      // Check first if the method exists, since it was not available in earlier versions of node-sword-interface.
      if (this._nsi.enableStrongsWithNbsp != null) {
        this._nsi.enableStrongsWithNbsp();
      }
    }
  }

  createNsi(customSwordDir=undefined) {
    var nsi = null;

    var basePath = undefined;
    if (this._platformHelper.isWin()) {
      if (global.isDev) {
        basePath = path.join(__dirname, '../../../node_modules/node-sword-interface');
      } else {
        if (process.resourcesPath != null) {
          // In production mode on Windows, the basePath is inside app.asar.unpacked
          basePath = path.join(process.resourcesPath, 'app.asar.unpacked/node_modules/node-sword-interface');
        }
      }
    }

    if (customSwordDir !== undefined) {
      // If the custom SWORD directory is not existing at this point ... create it!
      if (!fs.existsSync(customSwordDir)) {
        fs.mkdirSync(customSwordDir);
      }

      if (basePath !== undefined) {
        console.log(`Initializing NSI with special basePath ${basePath}.`);
        nsi = new NodeSwordInterface(customSwordDir, basePath, DEFAULT_REPO_TIMEOUT);
      } else {
        nsi = new NodeSwordInterface(customSwordDir, undefined, DEFAULT_REPO_TIMEOUT);
      }
    } else {
      if (basePath !== undefined) {
        nsi = new NodeSwordInterface(undefined, basePath, DEFAULT_REPO_TIMEOUT);
      } else {
        nsi = new NodeSwordInterface(undefined, undefined, DEFAULT_REPO_TIMEOUT);
      }
    }

    return nsi;
  }

  getNSI() {
    return this._nsi;
  }

  getCloudModuleHelper() {
    return this._cloudModuleHelper;
  }

  /**
   * Checks if a module type string represents a DICTIONARY module.
   * DICTIONARY modules include Lexicons / Dictionaries, Images, and Maps.
   * @param {string} type - The module type string to check
   * @returns {boolean} True if the type is a dictionary-type module
   */
  isDictionaryType(type) {
    return type === SWORD_MODULE_TYPE.DICTIONARY ||
           type === SWORD_MODULE_TYPE.IMAGES ||
           type === SWORD_MODULE_TYPE.MAPS;
  }

  getLanguageModuleCount(selectedRepos, language, moduleType, cloudModules=[]) {
    var count = 0;

    for (var i = 0; i < selectedRepos.length; i++) {
      var currentRepo = selectedRepos[i];
      if (this._cloudModuleHelper.isCloudRepository(currentRepo)) {
         const filtered = cloudModules.filter(m => {
            if (m.language !== language) return false;
            if (moduleType === 'BIBLE' && m.type !== SWORD_MODULE_TYPE.BIBLE) return false;
            if (moduleType === 'COMMENTARY' && m.type !== SWORD_MODULE_TYPE.COMMENTARY) return false;
            if (moduleType === 'DICTIONARY' && !this.isDictionaryType(m.type)) return false;
            return true;
         });
         count += filtered.length;
      } else {
        count += this._nsi.getRepoLanguageModuleCount(currentRepo, language, moduleType);
      }
    }

    return count;
  }

  /**
   * SWORD uses an underscore as a separator (like pt_BR), while i18next uses a hyphen.
   * So here we replace any hyphen in the localeCode with an underscore, so that this works with SWORD.
   */
  getSwordLocaleCode(localeCode) {
    return localeCode.replace('-', '_');
  }

  async ensureRepositoryData() {
    const config = global.ipc.ipcSettingsHandler.getConfig();
    const masterRepoListPath = path.join(this._nsi.getSwordPath(), 'InstallMgr', 'masterRepoList.conf');
    const lastUpdate = Date.parse(config.get('lastSwordRepoUpdate', null));

    if (lastUpdate && this._nsi.repositoryConfigExisting() && fs.existsSync(masterRepoListPath)) {
      return true;
    }

    try {
      const status = await this._nsi.updateRepositoryConfig();
      const results = Object.entries(status).filter(([name]) => name !== 'result');
      const failed = results.filter(([, success]) => !success);
      const successful = results.filter(([, success]) => success);

      if (failed.length > 0) {
        console.warn('Repository initialization failed for:', failed.map(([name]) => name).join(', '));
      }

      if (successful.length === 0 || failed.length > 3 ||
          !this._nsi.repositoryConfigExisting() || !fs.existsSync(masterRepoListPath)) {
        console.error('Unable to initialize SWORD repository data.');
        return false;
      }

      await this._cloudModuleHelper.updateCloudModulesCache();
      config.set('lastSwordRepoUpdate', new Date());
      return true;
    } catch (error) {
      console.error('Unable to initialize SWORD repository data:', error);
      return false;
    }
  }

  initIpcInterface() {
    this._ipcMain.add('nsi_repositoryConfigExisting', () => {
      return this._nsi.repositoryConfigExisting();
    });

    this._ipcMain.addWithProgressCallback('nsi_updateRepositoryConfig', async (progressCB) => {
      if (this._moduleOperationInProgress) throw new Error('A module operation is already in progress');
      this._moduleOperationInProgress = true;
      try {
        var repoUpdateStatus = await this._nsi.updateRepositoryConfig(progressCB);

        // Update the modules cache of the custom module repository in the cloud storage
        await this._cloudModuleHelper.updateCloudModulesCache();

        return repoUpdateStatus;
      } finally {
        this._moduleOperationInProgress = false;
      }
    }, 'nsi_updateRepoConfigProgress');
    
    this._ipcMain.add('nsi_getRepoNames', async () => {
      let repoNames = this._nsi.getRepoNames();

      if (this._cloudModuleHelper.isCustomModuleRepoEnabled()) {
        repoNames.push(this._cloudModuleHelper.getRepositoryName());
      }

      return repoNames;
    });

    this._ipcMain.add('nsi_getRepoLanguages', async (repositoryName, moduleType) => {
      if (this._cloudModuleHelper.isCloudRepository(repositoryName) && this._cloudModuleHelper.isCustomModuleRepoEnabled()) {
        const modules = await this._cloudModuleHelper.getCloudModules();
        
        const languages = new Set();
        modules.forEach(m => {
          if (moduleType === 'BIBLE' && m.type === SWORD_MODULE_TYPE.BIBLE) languages.add(m.language);
          if (moduleType === 'COMMENTARY' && m.type === SWORD_MODULE_TYPE.COMMENTARY) languages.add(m.language);
          if (moduleType === 'DICTIONARY' && this.isDictionaryType(m.type)) languages.add(m.language);
        });
        
        return Array.from(languages);

      } else {

        return this._nsi.getRepoLanguages(repositoryName, moduleType);
      }
    });

    this._ipcMain.add('nsi_getAllRepoModules', async (repositoryName, moduleType) => {
      if (this._cloudModuleHelper.isCloudRepository(repositoryName)) {
        const modules = await this._cloudModuleHelper.getCloudModules();
        
        return modules.filter(m => {
          if (moduleType === 'BIBLE') return m.type === SWORD_MODULE_TYPE.BIBLE;
          if (moduleType === 'COMMENTARY') return m.type === SWORD_MODULE_TYPE.COMMENTARY;
          if (moduleType === 'DICTIONARY' || moduleType === 'DICT') return this.isDictionaryType(m.type);
          return true;
        });
      }

      return this._nsi.getAllRepoModules(repositoryName, moduleType);
    });

    this._ipcMain.add('nsi_ensureCustomRepositoryModuleMetadataIsCurrent', async (repositoryName) => {
      if (this._cloudModuleHelper.isCloudRepository(repositoryName)) {
        await this._cloudModuleHelper.ensureCustomRepositoryModuleMetadataIsCurrent();
      }
    });

    this._ipcMain.add('nsi_getRepoModulesByLang', async (repositoryName, language, moduleType, headersFilter, strongsFilter, hebrewStrongsKeys, greekStrongsKeys) => {
      if (this._cloudModuleHelper.isCloudRepository(repositoryName)) {
        const modules = this._cloudModuleHelper.isCustomModuleRepoEnabled() ? await this._cloudModuleHelper.getCloudModules() : [];
        
        return modules.filter(m => {
          if (m.language !== language) return false;
          
          if (moduleType === 'BIBLE' && m.type !== SWORD_MODULE_TYPE.BIBLE) return false;
          if (moduleType === 'COMMENTARY' && m.type !== SWORD_MODULE_TYPE.COMMENTARY) return false;
          if ((moduleType === 'DICTIONARY' || moduleType === 'DICT') && !this.isDictionaryType(m.type)) return false;
          if (moduleType === 'MAPS' && m.type !== SWORD_MODULE_TYPE.MAPS) return false;
          if (moduleType === 'IMAGES' && m.type !== SWORD_MODULE_TYPE.IMAGES) return false;
          
          // Apply headings filter
          if (headersFilter === true && !m.hasHeadings) return false;
          
          // Apply strongs filter
          if (strongsFilter === true && !m.hasStrongs) return false;
          
          return true;
        });
      }

      return this._nsi.getRepoModulesByLang(repositoryName,
                                            language,
                                            moduleType,
                                            headersFilter,
                                            strongsFilter,
                                            hebrewStrongsKeys,
                                            greekStrongsKeys);
    });

    this._ipcMain.add('nsi_getRepoModule', async (repositoryName, moduleCode) => {
      if (moduleCode == null) {
        return null;
      } else {
        let module = null;

        if (this._cloudModuleHelper.isCloudRepository(repositoryName)) {
          if (this._cloudModuleHelper.isCustomModuleRepoEnabled(false)) {
            const cloudModules = await this._cloudModuleHelper.getCloudModules();
            module = cloudModules.find(m => m.name === moduleCode);
            if (module) {
              module.repositoryName = repositoryName;
            }
          }
        } else {
          if (this._nsi.isModuleAvailableInRepo(moduleCode, repositoryName)) {
            module = this._nsi.getRepoModule(repositoryName, moduleCode);
          }
        }

        return module;
      }
    });

    this._ipcMain.add('nsi_getAllLocalModules', (moduleType='BIBLE') => {
      return this._nsi.getAllLocalModules(moduleType);
    });

    this._ipcMain.addSync('nsi_getAllLocalModulesSync', (moduleType='BIBLE') => {
      return this._nsi.getAllLocalModules(moduleType);
    });

    this._ipcMain.add('nsi_getAllLocalModuleIds', (moduleType='BIBLE') => {
      return this._nsi.getAllLocalModules(moduleType).map(m => m.name);
    });

    this._ipcMain.add('nsi_getAllLanguageModuleCount', async (selectedRepos, languageCodeArray, moduleType='BIBLE') => {
      var allLanguageModuleCount = {};
      
      let cloudModules = [];
      if (selectedRepos.some(repo => this._cloudModuleHelper.isCloudRepository(repo)) &&
          this._cloudModuleHelper.isCustomModuleRepoEnabled(false)) {
        cloudModules = await this._cloudModuleHelper.getCloudModules();
      }

      for (let i = 0; i < languageCodeArray.length; i++) {
        const currentLanguageCode = languageCodeArray[i];

        const currentLanguageModuleCount = this.getLanguageModuleCount(selectedRepos, currentLanguageCode, moduleType, cloudModules);
        allLanguageModuleCount[currentLanguageCode] = currentLanguageModuleCount;
      }

      return allLanguageModuleCount;
    });

    this._ipcMain.addWithProgressCallback('nsi_installModule', async (progressCB, repositoryName, moduleCode) => { 
      if (this._moduleOperationInProgress) {
        console.error('Cannot install a module while another module operation is in progress.');
        return -1;
      }
      this._moduleOperationInProgress = true;
      try {
        if (this._cloudModuleHelper.isCloudRepository(repositoryName)) {
          let result = await this._cloudModuleHelper.installCloudModule(moduleCode, progressCB);
          return result;
        }

        await this._nsi.installModule(repositoryName, moduleCode, progressCB); 
        return 0;
      } catch (e) {
        console.error(`Unable to install ${moduleCode} from ${repositoryName}:`, e);
        return -1;
      } finally {
        this._moduleOperationInProgress = false;
      }
    }, 'nsi_updateInstallProgress');
    
    this._ipcMain.add('nsi_cancelInstallation', () => {
      return this._nsi.cancelInstallation();
    });

    this._ipcMain.addSync('nsi_installModuleSync', async (repositoryName, moduleCode) => {
      try {
        let result = await this._nsi.installModule(repositoryName, moduleCode, undefined);
        return result;
      } catch (e) {
        return -1;
      }
    });

    this._ipcMain.add('nsi_uninstallModule', async (moduleCode) => {
      try {
        let result = await this._nsi.uninstallModule(moduleCode);
        return result;
      } catch (e) {
        return -1;
      }
    });

    this._ipcMain.addSync('nsi_resetNsi', () => {
      return this.initNSI();
    });

    this._ipcMain.add('nsi_saveModuleUnlockKey', (moduleCode, key) => {
      try {
        this._nsi.saveModuleUnlockKey(moduleCode, key);
        return 0;
      } catch (e) {
        return -1;
      }
    });

    this._ipcMain.add('nsi_isModuleReadable', (moduleCode) => {
      return this._nsi.isModuleReadable(moduleCode);
    });

    this._ipcMain.add('nsi_getRawModuleEntry', (moduleCode, key, processImages=false) => {
      return this._nsi.getRawModuleEntry(moduleCode, key, processImages);
    });

    this._ipcMain.add('nsi_getReferenceText', (moduleCode, key) => {
      return this._nsi.getReferenceText(moduleCode, key);
    });

    this._ipcMain.add('nsi_mapVerseReference', (sourceOsisRef, sourceModuleName, targetModuleName, allowRange=false) => {
      return this._nsi.mapVerseReference(sourceOsisRef, sourceModuleName, targetModuleName, allowRange);
    });

    this._ipcMain.add('nsi_getChapterText', (moduleCode, bookCode, chapter) => {
      return this._nsi.getChapterText(moduleCode, bookCode, chapter);
    });

    this._ipcMain.add('nsi_getBookText', (moduleCode, bookCode, startVerseNr=-1, verseCount=-1) => {
      return this._nsi.getBookText(moduleCode, bookCode, startVerseNr, verseCount);
    });

    this._ipcMain.add('nsi_getVersesFromReferences', (moduleCode, references) => {
      return this._nsi.getVersesFromReferences(moduleCode, references);
    });

    this._ipcMain.add('nsi_getReferencesFromReferenceRange', (referenceRange) => {
      return this._nsi.getReferencesFromReferenceRange(referenceRange);
    });

    this._ipcMain.add('nsi_getBookList', (moduleCode) => {
      return this._nsi.getBookList(moduleCode);
    });

    this._ipcMain.add('nsi_getBookChapterCount', (moduleCode, bookCode) => {
      return this._nsi.getBookChapterCount(moduleCode, bookCode);
    });

    this._ipcMain.add('nsi_getBookVerseCount', (moduleCode, bookCode) => {
      return this._nsi.getBookVerseCount(moduleCode, bookCode);
    });

    this._ipcMain.add('nsi_getChapterVerseCount', (moduleCode, bookCode, chapter) => {
      return this._nsi.getChapterVerseCount(moduleCode, bookCode, chapter);
    });

    this._ipcMain.add('nsi_getAllChapterVerseCounts', (moduleCode, bookCode) => {
      return this._nsi.getAllChapterVerseCounts(moduleCode, bookCode);
    });

    this._ipcMain.add('nsi_getBookIntroduction', (moduleCode, bookCode) => {
      return this._nsi.getBookIntroduction(moduleCode, bookCode);
    });

    this._ipcMain.add('nsi_getBookHeaderList', (moduleCode, bookCode, startVerseNumber=-1, verseCount=-1) => {
      return this._nsi.getBookHeaderList(moduleCode, bookCode, startVerseNumber, verseCount);
    });

    this._ipcMain.add('nsi_moduleHasBook', (moduleCode, bookCode) => {
      return this._nsi.moduleHasBook(moduleCode, bookCode);
    });

    this._ipcMain.add('nsi_getDictModuleKeys', (moduleCode) => {
      return this._nsi.getDictModuleKeys(moduleCode);
    });

    this._ipcMain.add('nsi_moduleHasApocryphalBooks', (moduleCode) => {
      const books = this._nsi.getBookList(moduleCode);

      for (let i = 0; i < books.length; i++) {
        let bookId = books[i];
        let isApocryphal = global.models.BibleBook.isApocryphalBook(bookId);

        if (isApocryphal) {
          return true;
        }
      }

      return false;
    });

    this._ipcMain.add('nsi_getModuleBookStatus', (bookCode) => {
      var allModules = this._nsi.getAllLocalModules('BIBLE');
      var moduleBookStatus = {};

      for (let i = 0; i < allModules.length; i++) {
        const currentModuleName = allModules[i].name;
        const currentModuleHasBook = this._nsi.moduleHasBook(currentModuleName, bookCode);
        moduleBookStatus[currentModuleName] = currentModuleHasBook;
      }

      return moduleBookStatus;
    });

    this._ipcMain.addWithProgressCallback(
      'nsi_getModuleSearchResults',
      async (progressCB,
             moduleCode,
             searchTerm,
             searchType,
             searchScope,
             isCaseSensitive,
             useWordBoundaries,
             useExtendedVerseBoundaries) => {

        const results = await this._nsi.getModuleSearchResults(moduleCode,
                                                               searchTerm,
                                                               progressCB,
                                                               searchType,
                                                               searchScope,
                                                               isCaseSensitive,
                                                               useExtendedVerseBoundaries,
                                                               useWordBoundaries,
                                                               true); // Do not search in headers

        return results;
      },
      'nsi_updateSearchProgress'
    );

    this._ipcMain.add('nsi_terminateModuleSearch', () => {
      return this._nsi.terminateModuleSearch();
    });

    this._ipcMain.add('nsi_hebrewStrongsAvailable', () => {
      return this._nsi.hebrewStrongsAvailable();
    });

    this._ipcMain.add('nsi_greekStrongsAvailable', () => {
      return this._nsi.greekStrongsAvailable();
    });

    this._ipcMain.add('nsi_strongsAvailable', () => {
      return this._nsi.strongsAvailable();
    });

    this._ipcMain.add('nsi_getStrongsEntry', (strongsKey) => {
      return this._nsi.getStrongsEntry(strongsKey);
    });

    this._ipcMain.add('nsi_strongsIndexExists', (moduleCode) => {
      return this._strongsIndexHelper.indexExists(moduleCode);
    });

    this._ipcMain.addWithProgressCallback('nsi_generateStrongsIndex', async (progressCB, moduleCode) => {
      await this._strongsIndexHelper.generateIndex(moduleCode, this._nsi, progressCB);
      return 0;
    }, 'nsi_strongsIndexProgress');

    this._ipcMain.add('nsi_getStrongsOccurrences', (moduleCode, strongsKey) => {
      return this._strongsIndexHelper.getOccurrences(moduleCode, strongsKey);
    });

    this._ipcMain.add('nsi_deleteStrongsIndex', (moduleCode) => {
      this._strongsIndexHelper.deleteIndex(moduleCode);
      return 0;
    });

    this._ipcMain.add('nsi_vinesIndexExists', () => {
      return this._vinesHelper.indexExists();
    });

    this._ipcMain.addWithProgressCallback('nsi_buildVinesIndex', async (progressCB) => {
      await this._vinesHelper.buildIndex(this._nsi, progressCB);
      return 0;
    }, 'nsi_vinesIndexProgress');

    this._ipcMain.add('nsi_deleteVinesIndex', () => {
      this._vinesHelper.deleteIndex();
      return 0;
    });

    this._ipcMain.add('nsi_getVinesKeysForStrongs', (strongsKey) => {
      return this._vinesHelper.getVinesKeysForStrongs(strongsKey);
    });

    this._ipcMain.add('nsi_getLocalModule', (moduleCode) => {
      if (moduleCode == null) {
        return null;
      } else {
        return this._nsi.getLocalModule(moduleCode);
      }
    });

    this._ipcMain.add('nsi_getLocalModuleChecked', (moduleCode) => {
      return { module: this._nsi.getLocalModule(moduleCode) || null };
    });

    this._ipcMain.add('nsi_isModuleInUserDir', (moduleCode) => {
      return this._nsi.isModuleInUserDir(moduleCode);
    });

    this._ipcMain.add('nsi_getSwordTranslation', (originalString, localeCode) => {
      localeCode = this.getSwordLocaleCode(localeCode);
      return this._nsi.getSwordTranslation(originalString, localeCode);
    });

    this._ipcMain.add('nsi_getBookAbbreviation', (moduleCode, bookCode, localeCode) => {
      localeCode = this.getSwordLocaleCode(localeCode);
      return this._nsi.getBookAbbreviation(moduleCode, bookCode, localeCode);
    });

    this._ipcMain.add('nsi_getSwordVersion', () => {
      return this._nsi.getSwordVersion();
    });

    this._ipcMain.add('nsi_getSwordPath', () => {
      return this._nsi.getSwordPath();
    });

    this._ipcMain.add('nsi_validateCustomModuleRepo', async (customModuleRepo, settingsOverride={}) => {
      return await this._cloudModuleHelper.validateCustomModuleRepo(customModuleRepo, settingsOverride);
    });

    this._ipcMain.add('nsi_getCustomRepositories', () => {
      return this._customRepositoryHelper.getCustomRepositories();
    });

    this._ipcMain.add('nsi_addCustomRepository', async (protocol, name, host, repoPath) => {
      if (!await this.ensureRepositoryData()) {
        return { success: false, error: 'repository-refresh-failed' };
      }
      return await this._customRepositoryHelper.addCustomRepository(protocol, name, host, repoPath);
    });

    this._ipcMain.add('nsi_removeCustomRepository', (name) => {
      return this._customRepositoryHelper.removeCustomRepository(name);
    });
  }

  setMainWindow(mainWindow) {
    this._ipcMain.setMainWindow(mainWindow);
  }
}

module.exports = IpcNsiHandler;