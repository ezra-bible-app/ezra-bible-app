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


const { html, waitUntilIdle } = require('../../helpers/ezra_helper.js');
const assistantController = require('./assistant_controller.js');
const i18nController = require('../../controllers/i18n_controller.js');
const eventController = require('../../controllers/event_controller.js');
const languageMapper = require('../../../lib/language_mapper.js');
const assistantHelper = require('./assistant_helper.js');
const swordModuleHelper = require('../../helpers/sword_module_helper.js');
require('./update_repositories.js');
require('../generic/loading_indicator.js');
require('../generic/fuzzy_search.js');

const MANY_MODULES_THRESHOLD = 5;

const template = html`
<style>
  #language-step-wrapper {
    height: 100%;
    display: flex;
    flex-direction: column;
  }

  #language-list-wrapper {
    border-radius: 5px;
    flex-grow: 1;
  }
  #language-list-wrapper .intro {
    margin: 0 3em 1em;
    text-align: center;
  }
  #language-list-wrapper .update-repository-data-failed {
    text-align: center;
  }

  #language-list-wrapper fuzzy-search {
    display: none;
    text-align: end;
    margin-top: 1.5em;
    margin-inline-end: 2em;
    font-size: 0.8em;
  }
  step-languages .language-list > assistant-checkbox,
  preferred-languages .language-list > assistant-checkbox {
    /* Auto-sized rows need the dimensions of off-screen checkbox content. */
    --assistant-checkbox-content-visibility: visible;
    min-width: 0;
    overflow-wrap: anywhere;
  }
  .language-extra-info-container {
    min-height: 3em;
  }
  .language-preferences-actions {
    display: flex;
    flex-wrap: wrap;
    justify-content: center;
    gap: 1em;
  }
  .language-preferences-actions button {
    min-height: 2em;
    height: auto;
    max-width: 100%;
    box-sizing: border-box;
    line-height: 1.2;
    white-space: normal;
    padding: 0.4em 1em;
  }
</style>

<div id="language-step-wrapper">
  <update-repositories></update-repositories>

  <div id="language-list-wrapper" class="scrollable">
    <p class="intro" i18n="module-assistant.step-languages.select-language"></p> 
    <p class="assistant-note" i18n="module-assistant.step-languages.total-modules-language"></p>

    <div class="language-preferences-actions">
      <button class="configure-preferred-languages fg-button ui-corner-all ui-state-default" i18n="general.configure-preferred-languages" disabled></button>
      <button class="toggle-language-view fg-button ui-corner-all ui-state-default" i18n="module-assistant.step-languages.show-all-languages" hidden></button>
    </div>

    <div class="language-extra-info-container">
    <fuzzy-search max-result="12" style="display: none;" title="search-menu.search" style="display: none;"></fuzzy-search>
    <div class="search-result"></div>
    
    <loading-indicator></loading-indicator>
    <p class="loading-text" i18n="module-assistant.step-languages.loading-languages"></p>
    <p class="update-repository-data-failed error" style="display: none" i18n="module-assistant.update-data.update-repository-data-failed"></p>
    </div>

    <div class="all-languages"></div>
  </div>

</div>
`;

/**
 * component retrieves, sorts and displays all available languages for module installation
 * @module StepLanguages
 * @example
 * <step-languages></step-languages>
 * @category Component
 */
class StepLanguages extends HTMLElement {
  
  constructor() {
    super();
    this._initialized = false;
    this._showAllLanguages = false;
  }

  connectedCallback() {
    if (this._initialized) {
      return;
    }

    const content = template.content.cloneNode(true);
    if (this.isPreferencesList()) {
      content.querySelector('update-repositories').remove();
      content.querySelector('.language-preferences-actions').remove();
    }
    this.appendChild(content);
    
    this._loading = this.querySelector('loading-indicator');
    this._loadingText = this.querySelector('.loading-text');
    this._errorText = this.querySelector('.update-repository-data-failed');
    /**@type {import('../generic/fuzzy_search')} */
    this._search = this.querySelector('fuzzy-search');
    this._searchResults = this.querySelector('.search-result');
    this._allLanguages = this.querySelector('.all-languages');
    this._localize();

    /** @type {import('./update_repositories')} */
    this.updateRepositories = this.querySelector('update-repositories');

    this.addEventListener('itemChanged', (e) => this._handleCheckboxClick(e));
    this.addEventListener('searchResultsReady', (e) => this._handleSearchResult(e));

    if (!this.isPreferencesList()) {
      this._configurePreferencesButton = this.querySelector('.configure-preferred-languages');
      this._toggleLanguageViewButton = this.querySelector('.toggle-language-view');
      uiHelper.configureButtonStyles(this);
      this._configurePreferencesButton.addEventListener('click', async () => {
        const previousPreferences = this.getPreferredLanguages();
        const preferredLanguagesDialog = require('./preferred_languages_dialog.js');
        await preferredLanguagesDialog.showDialog();
        await assistantController.refreshPreferredLanguages();
        const currentPreferences = this.getPreferredLanguages();
        if (previousPreferences.size !== currentPreferences.size ||
            [...previousPreferences].some(code => !currentPreferences.has(code))) {
          this._showAllLanguages = false;
        }
        this.resetView();
        await this.listLanguages();
      });
      this._toggleLanguageViewButton.addEventListener('click', async () => {
        this._showAllLanguages = !this._showAllLanguages;
        const label = this._showAllLanguages ? 'show-preferred-languages' : 'show-all-languages';
        this._toggleLanguageViewButton.textContent = i18n.t(`module-assistant.step-languages.${label}`);
        this.resetView(true);
        await this.listLanguages();
      });

      eventController.subscribe('on-repo-update-started', () => this.resetView(true));
      eventController.subscribe('on-repo-update-completed', async status => {
        console.log('Ready to list languages, repos updated:', status);
        if (status == 0) {
          await this.listLanguages();
        } else {
          this._loadingText.style.display = 'none';
          this._loading.hide();
          this._errorText.style.display = 'block';
        }
      });
    }

    this._initialized = true;
  }

  getSelectedLanguages() {
    return assistantController.get('selectedLanguages');
  }

  isPreferencesList() {
    return false;
  }

  getModuleTypes() {
    return [assistantController.get('moduleType')];
  }

  getPreferredLanguages() {
    return assistantController.get('preferredLanguages');
  }

  showsModuleCounts() {
    return true;
  }

  resetView(keepToggleVisible=false) {
    if (this._configurePreferencesButton) {
      this._configurePreferencesButton.disabled = true;
      this._toggleLanguageViewButton.disabled = true;
      if (!keepToggleVisible) {
        this._toggleLanguageViewButton.hidden = true;
      }
    }
    this._allLanguages.innerHTML = '';
    this._searchResults.innerHTML = '';
    this._search.style.display = 'none';
    this._errorText.style.display = 'none';
    
    this._loading.show();
    this._loadingText.style.display = 'block';
  }

  async listLanguages() {    
    const preferredLanguages = this.getPreferredLanguages();
    const languageData = await getAvailableLanguagesFromRepos(this.getModuleTypes(), this._showAllLanguages ? new Set() : preferredLanguages);

    if (!this.isPreferencesList()) {
      assistantController.init('languageRepositories', languageData.languageRepositories);
    }
    
    this._loadingText.style.display = 'none';

    this._initSearch(languageData.allLanguages);

    const selectedLanguages = this.getSelectedLanguages();

    if (languageData.isLimited) {
      // Do not keep languages selected which the user cannot see
      for (const languageCode of selectedLanguages) {
        if (!languageData.allLanguages.has(languageCode)) {
          selectedLanguages.delete(languageCode);
        }
      }
    }

    if (preferredLanguages.size > 0 && !this._showAllLanguages) {
      const heading = languageData.isLimited
        ? i18n.t('module-assistant.step-languages.preferred-languages')
        : i18n.t('module-assistant.step-languages.all-languages');
      this._appendList(this._allLanguages, languageData.allLanguages, selectedLanguages, heading, (item) => item.code);
      this._allLanguages.animate({opacity: [0, 1]}, 500);
      await waitUntilIdle();
      const languageModuleCount = await getLanguageCount([...languageData.allLanguages.keys()], this.getModuleTypes());
      this._updateLanguageCount(languageModuleCount, this._allLanguages);
      this._loading.hide();
      this._configurePreferencesButton.disabled = false;
      this._toggleLanguageViewButton.disabled = false;
      this._toggleLanguageViewButton.textContent = i18n.t('module-assistant.step-languages.show-all-languages');
      this._toggleLanguageViewButton.hidden = !languageData.isLimited;
      return;
    }
    
    this._appendList(this._allLanguages, 
             languageData.appSystemLanguages, 
             selectedLanguages, 
             i18n.t('module-assistant.step-languages.app-system-languages'),
             (item) => item.code);

    this._allLanguages.animate({opacity: [0, 1]}, 500);


    const languages = languageData.languages;

    const containerSmallList = document.createElement('div');
    for(const category of ['bible-languages', 'most-spoken-languages']) {
      this._appendList(containerSmallList, 
                       languages[category], 
                       selectedLanguages, 
                       i18n.t(`module-assistant.step-languages.${category}`),
                       (item) => item.code);
    }
      
    this._allLanguages.appendChild(containerSmallList);
    containerSmallList.animate({opacity: [0, 1]}, 500);
      
      
    // schedule other work for idle loop; browser should do layout and paint and be ready to interact with user
    await waitUntilIdle();    
    const languageModuleCount = await getLanguageCount([...languageData.allLanguages.keys()], this.getModuleTypes());
    const languagesWithManyModules = new Map(
      [...languageData.allLanguages].filter(([code]) => languageModuleCount[code] >= MANY_MODULES_THRESHOLD)
    );
    this._appendList(containerSmallList,
                     languagesWithManyModules,
                     selectedLanguages,
                     i18n.t('module-assistant.step-languages.languages-with-many-modules'),
                     (item) => item.code);
    this._appendList(containerSmallList,
                     languages['historical-languages'],
                     selectedLanguages,
                     i18n.t('module-assistant.step-languages.historical-languages'),
                     (item) => item.code);

    await waitUntilIdle();
    const containerLongList = document.createElement('div');
    const otherLanguages = new Map();
    for (const category of ['iso6391-languages', 'iso6392T-languages', 'iso6393-languages', 'unknown-languages']) {
      for (const [key, language] of languages[category]) {
        otherLanguages.set(`${category}:${key}`, language);
      }
    }
    this._appendList(containerLongList,
                     otherLanguages,
                     selectedLanguages,
                     i18n.t('module-assistant.step-languages.other-languages'),
                     (item) => item.code);

    await waitUntilIdle();
    this._allLanguages.appendChild(containerLongList);

    if (this.showsModuleCounts()) {
      this._updateLanguageCount(languageModuleCount, this._allLanguages);
    }
    
    this._loading.hide();
    if (this._configurePreferencesButton) {
      this._configurePreferencesButton.disabled = false;
      this._toggleLanguageViewButton.disabled = false;
      const hasPreferredLanguage = [...languageData.allLanguages.keys()].some(code => preferredLanguages.has(code));
      this._toggleLanguageViewButton.textContent = i18n.t('module-assistant.step-languages.show-preferred-languages');
      this._toggleLanguageViewButton.hidden = !this._showAllLanguages || !hasPreferredLanguage;
    }
  }

  _appendList(container, languageMap, selectedLanguages, sectionHeader, keyFn) {
    if (languageMap.size > 0) {
      container.appendChild(assistantHelper.listCheckboxSection(languageMap, selectedLanguages, sectionHeader, {spanLongLabels: false, keyFn: keyFn}));
    }
  }

  _updateLanguageCount(languageModuleCount, container) {
    container.querySelectorAll('assistant-checkbox').forEach(checkbox => {
      checkbox.count = languageModuleCount[checkbox.code];
    });
  }

  _initSearch(languages) {
    if (languages.size < 25) { // no need for search if language count is small
      return;
    }

    this._search.style.display = 'block';
    // this._search.animate([{transform: "translateY(-60%)", opacity: 0}, {transform: "translateY(0)", opacity: 1}], 200);

    this._search.init([...languages.values()], 
                      [{name: 'text', weight: 1}, 
                       {name: 'code', weight: 0.5}, 
                       {name: 'description', weight: 0.1}]);
  }

  _handleSearchResult(event) {
    const result = event.detail.results.map(r => r.item);

    this._searchResults.innerHTML = '';
    this._searchResults.append(assistantHelper.listCheckboxSection(result, 
                                                                   this.getSelectedLanguages(),
                                                                   i18n.t('module-assistant.step-languages.language-search-results'),
                                                                   {spanLongLabels: false}));
  }

  _handleCheckboxClick(event) {
    const languageCode = event.detail.code;
    const checked = event.detail.checked;

    this.querySelectorAll(`assistant-checkbox[code="${languageCode}"]`).forEach(checkbox => {
      if (checkbox !== event.target) {
        checkbox.checked = checked;
      }
    });
    
    if (checked) {
      this.getSelectedLanguages().add(languageCode);
    } else {
      this.getSelectedLanguages().delete(languageCode);
    }
  }

  _localize() {
    var title = this._search && this._search.getAttribute('title');
    if (title) {
      this._search.setAttribute('title', i18n.t(title));
    }

    assistantHelper.localizeContainer(this, assistantController.get('moduleType'));    
  }
}

customElements.define('step-languages', StepLanguages);
module.exports = StepLanguages;

async function getAvailableLanguagesFromRepos(moduleTypes, preferredLanguages) {
  var appSystemLanguageCodes = new Set([i18nController.getLocale(), i18nController.getSystemLocale(), ...(await getInstalledLanguages())]);
  var bibleLanguages = new Set(['grc', 'hbo']);
  var mostSpeakingLanguages = new Set(['en', 'zh', 'hi', 'es', 'ar', 'bn', 'fr', 'ru', 'pt', 'ur']); // source: https://en.wikipedia.org/wiki/List_of_languages_by_total_number_of_speakers
  const historicalLanguageTypes = new Set(['ancient', 'extinct', 'historical']);

  var appSystemLanguages = new Map();
  var languages = {
    'bible-languages': new Map(),
    'most-spoken-languages': new Map(),
    'historical-languages': new Map(),
    'iso6391-languages': new Map(),
    'iso6392T-languages': new Map(),
    'iso6393-languages': new Map(),
    'unknown-languages': new Map(),
  };
  
  var allLanguages = new Map();
  var languageRepositories = {};

  const repositories = assistantController.get('allRepositories');
  const languagesByRepository = new Map();

  for (const repository of repositories) {
    languagesByRepository.set(repository, await getRepositoryLanguages(repository, moduleTypes));
  }

  // Fall back to the full list if none of the preferred languages is available
  const isLimited = [...languagesByRepository.values()].some(codes => codes.some(code => preferredLanguages.has(code)));

  for (const [currentRepo, availableLanguages] of languagesByRepository) {
    const repoLanguages = isLimited ? availableLanguages.filter(code => preferredLanguages.has(code)) : availableLanguages;

    for (const currentLanguageCode of repoLanguages) {
      const languageInfo = languageMapper.getLanguageDetails(currentLanguageCode, i18nController.getLocale());

      let starred = false;

      if (appSystemLanguageCodes.has(languageInfo.languageCode)) {
        starred = true;
        addLanguage(appSystemLanguages, languageInfo, currentLanguageCode, starred);
      } 
      
      if (bibleLanguages.has(languageInfo.languageCode)) {
        addLanguage(languages['bible-languages'], languageInfo, currentLanguageCode, starred);
      } else if (mostSpeakingLanguages.has(languageInfo.languageCode)) {
        addLanguage(languages['most-spoken-languages'], languageInfo, currentLanguageCode, starred);
      } else if (historicalLanguageTypes.has(languageInfo.type)) {
        addLanguage(languages['historical-languages'], languageInfo, currentLanguageCode, starred);
      } else if (languageInfo.iso6391) {
        addLanguage(languages['iso6391-languages'], languageInfo, currentLanguageCode, starred);
      } else if (languageInfo.localized || languageInfo.iso6392T) {
        addLanguage(languages['iso6392T-languages'], languageInfo, currentLanguageCode, starred);
      } else if (languageInfo.iso6393) {
        addLanguage(languages['iso6393-languages'], languageInfo, currentLanguageCode, starred);
      } else {
        console.log("Non-standard language code:", currentLanguageCode, languageInfo);
        addLanguage(languages['unknown-languages'], languageInfo, currentLanguageCode, starred);          
      }

      addLanguage(allLanguages, languageInfo, currentLanguageCode, false, false); 

      languageRepositories[currentLanguageCode] = languageRepositories[currentLanguageCode] || [];
      languageRepositories[currentLanguageCode].push(currentRepo);
  
    }
  }

  return {
    appSystemLanguages,
    languages,
    allLanguages,
    languageRepositories,
    isLimited,
  };
}

async function getRepositoryLanguages(repository, moduleTypes) {
  const moduleCatalog = require('./module_catalog.js');
  const languageCodes = new Set();

  for (const type of moduleTypes) {
    let typeLanguages;

    if (type === 'DEVOTIONAL' || type === 'DICT') {
      typeLanguages = (await moduleCatalog.getRepositoryModules(repository, type)).map(module => module.language);
    } else {
      typeLanguages = await ipcNsi.getRepoLanguages(repository, type);
    }

    // Ensure typeLanguages is iterable
    if (!typeLanguages || !Array.isArray(typeLanguages)) {
      console.warn(`getRepoLanguages returned non-iterable value for repository ${repository}:`, typeLanguages);
      typeLanguages = [];
    }

    typeLanguages.forEach(code => languageCodes.add(code));
  }

  return [...languageCodes];
}

function addLanguage(languageMap, info, fullLanguageCode, starred=false, keyAsLanguageName=true) {
  var descriptionArr = [];
  if (info.languageRegion) {
    descriptionArr.push(info.languageRegion);
  }
  if (info.languageScript) {
    descriptionArr.push(info.languageScript);
  }

  const checkboxInfo = {
    code: fullLanguageCode,
    text: info.languageName,
    description: descriptionArr.join(' – ') 
  };
  if (starred) {
    checkboxInfo.icon = 'star';
  }
  
  const key = keyAsLanguageName ? info.languageName + (info.languageScript || '') + (info.languageRegion || '') : fullLanguageCode;
  languageMap.set(key, checkboxInfo);
}

async function getInstalledLanguages() {
  const installedModules = assistantController.get('installedModules');
  return Promise.all(installedModules.map(async moduleId => await swordModuleHelper.getModuleLanguage(moduleId)));
}

async function getLanguageCount(allLanguageCodes, moduleTypes) {
  const repositories = assistantController.get('allRepositories');
  const counts = Object.fromEntries(allLanguageCodes.map(code => [code, 0]));

  for (const type of moduleTypes) {
    if (type === 'DEVOTIONAL' || type === 'DICT') {
      const moduleCatalog = require('./module_catalog.js');
      for (const repository of repositories) {
        for (const module of await moduleCatalog.getRepositoryModules(repository, type)) {
          if (Object.prototype.hasOwnProperty.call(counts, module.language)) counts[module.language]++;
        }
      }
    } else {
      const typeCounts = await ipcNsi.getAllLanguageModuleCount(repositories, allLanguageCodes, type);
      for (const code of allLanguageCodes) {
        const count = typeCounts[code];
        if (!Number.isInteger(count) || count < 0) {
          throw new Error(`Invalid ${type} module count for language ${code}: ${count}`);
        }

        counts[code] += count;
      }
    }
  }

  return counts;
}