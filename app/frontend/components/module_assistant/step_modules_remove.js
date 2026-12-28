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


const { html } = require('../../helpers/ezra_helper.js');
const assistantController = require('./assistant_controller.js');
const i18nHelper = require('../../helpers/i18n_helper.js');
const assistantHelper = require('./assistant_helper.js');
const moduleCatalog = require('./module_catalog.js');
require('../generic/loading_indicator.js');
require('../generic/text_field.js');

const template = html`
<style>
  step-modules-remove .intro {
    margin: 0 5em 1em 0em;
  }
  step-modules-remove .module-name-filter {
    width: 100%;
    max-width: 20em;
    margin-bottom: 1em;
  }
</style>

<loading-indicator></loading-indicator>
<p class="intro" i18n="module-assistant.remove.select-module-to-be-removed"></p>
<text-field class="module-name-filter"></text-field>
<div id="remove-module-list"></div>
`;

/**
 * component displays installed modules available to remove
 * @module StepModulesRemove
 * @example
 * <step-modules-remove></step-modules-remove>
 * @category Component
 */
class StepModulesRemove extends HTMLElement {

  async connectedCallback() {
    this.appendChild(template.content.cloneNode(true));
    assistantHelper.localizeContainer(this, assistantController.get('moduleType'));

    this.addEventListener('itemChanged', (e) => this._handleCheckboxClick(e));
    const filter = this.querySelector('.module-name-filter');
    filter.setAttribute('placeholder', i18n.t('dictionary-panel.filter-placeholder'));
    const applyFilter = () => assistantHelper.filterModuleList(this.querySelector('#remove-module-list'), filter.value);
    filter.addEventListener('input', applyFilter);
    filter.addEventListener('keyup', applyFilter);
  }

  async listModules() {
    const installedModulesByLanguage = await getInstalledModulesByLanguage();
    const languages = Object.keys(installedModulesByLanguage).sort(assistantHelper.sortByText);
    assistantController.init('selectedModules');

    this.querySelector('loading-indicator').hide();

    const moduleList = this.querySelector('#remove-module-list');

    for (let languageName of languages) {
      const modules = installedModulesByLanguage[languageName];

      const langModuleSection = assistantHelper.listCheckboxSection(modules,
                                                                    assistantController.get('selectedModules'),
                                                                    languageName,
                                                                    { columns: 1, rowGap: '1.5em', extraIndent: true });
      moduleList.append(langModuleSection);
    }
    assistantHelper.filterModuleList(moduleList, this.querySelector('.module-name-filter').value);
  }

  _handleCheckboxClick(event) {
    const moduleId = event.detail.code;
    const checked = event.detail.checked;
    
    if (checked) {
      assistantController.add('selectedModules', moduleId, null);
    } else {
      assistantController.remove('selectedModules', moduleId);
    }
  }
}

customElements.define('step-modules-remove', StepModulesRemove);
module.exports = StepModulesRemove;

async function getInstalledModulesByLanguage() {
  const moduleType = assistantController.get('moduleType');
  const modules = await moduleCatalog.getInstalledModules(moduleType);

  var moduleList = {};
  const fixedDictionaries = [ "StrongsHebrew", "StrongsGreek" ];

  for (const swordModule of modules) {
    let moduleInfo = {
      code: swordModule.name,
      text: `${swordModule.description} [${swordModule.name}]`,
      description: `${i18n.t('general.module-version')}: ${swordModule.version}; ${i18n.t("general.module-size")}: ${Math.round(swordModule.size / 1024)} KB`,
    };

    const moduleIsInUserDir = await ipcNsi.isModuleInUserDir(swordModule.name);
    if (!moduleIsInUserDir ||
        (moduleType == "DICT" && fixedDictionaries.includes(swordModule.name))) {

      moduleInfo.disabled = true;
      moduleInfo.title = assistantHelper.localizeText("module-assistant.remove.disable-remove-note", moduleType);
    }

    const languageName = i18nHelper.getLanguageName(swordModule.language);

    moduleList[languageName] = moduleList[languageName] || new Map();

    // Use module name + repository as unique key to prevent collisions
    // (description is not unique across repositories)
    let moduleKey = assistantHelper.getModuleKey(swordModule.repository, swordModule.name);
    moduleList[languageName].set(moduleKey, moduleInfo);
  }

  return moduleList;
}