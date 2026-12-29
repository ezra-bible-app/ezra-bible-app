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
const StepLanguages = require('./step_languages.js');
const assistantHelper = require('./assistant_helper.js');
require('./assistant_checkbox.js');

const resetTemplate = html`
<style>
  .reset-language-preferences-wrapper {
    text-align: center;
  }
  .reset-language-preferences-wrapper button {
    min-height: 2em;
    height: auto;
    max-width: 100%;
    box-sizing: border-box;
    line-height: 1.2;
    white-space: normal;
    padding: 0.4em 1em;
  }
</style>

<div class="reset-language-preferences-wrapper">
  <button id="reset-language-preferences" class="fg-button ui-corner-all ui-state-default" i18n="module-assistant.preferred-languages.reset"></button>
</div>
`;

/**
 * The language listing of the module assistant, used to pre-select the languages
 * which are relevant to the user across all module types.
 * @extends StepLanguages
 * @example
 * <preferred-languages></preferred-languages>
 * @category Component
 */
class PreferredLanguages extends StepLanguages {
  constructor() {
    super();
    this.selectedLanguages = new Set();
  }

  connectedCallback() {
    if (this._initialized) {
      return;
    }

    super.connectedCallback();

    this.querySelector('.intro').textContent = i18n.t('module-assistant.preferred-languages.intro');
    this.querySelector('.assistant-note').remove();
    this._addResetButton();
  }

  _addResetButton() {
    const resetContent = resetTemplate.content.cloneNode(true);
    assistantHelper.localizeContainer(resetContent);
    this.querySelector('.intro').after(resetContent);
    uiHelper.configureButtonStyles(this.querySelector('.reset-language-preferences-wrapper'));
    this.querySelector('#reset-language-preferences').addEventListener('click', () => this._resetLanguagePreferences());
  }

  async _resetLanguagePreferences() {
    await assistantController.savePreferredLanguages([]);
    this.selectedLanguages.clear();
    this.querySelectorAll('assistant-checkbox').forEach(checkbox => checkbox.checked = false);
  }

  getSelectedLanguages() {
    return this.selectedLanguages;
  }

  isPreferencesList() {
    return true;
  }

  getModuleTypes() {
    return ['BIBLE', 'COMMENTARY', 'DICT', 'DEVOTIONAL'];
  }

  getPreferredLanguages() {
    return new Set();
  }

  showsModuleCounts() {
    return false;
  }
}

customElements.define('preferred-languages', PreferredLanguages);

let dialogOpen = false;

module.exports.showDialog = async function() {
  if (dialogOpen) {
    return;
  }

  dialogOpen = true;
  const preferredLanguages = await assistantController.getPreferredLanguages();

  const $dialogBox = $('<div id="preferred-languages-box"></div>').appendTo('#boxes');
  const width = Math.min(900, $(window).width() - 10);
  const height = $(window).height() * 0.8;
  const dialogOptions = uiHelper.getDialogOptions(width, height, true, null, false, platformHelper.isCordova());

  dialogOptions.title = i18n.t('general.configure-preferred-languages');
  dialogOptions.dialogClass = 'ezra-dialog preferred-languages-dialog';
  dialogOptions.modal = true;
  let resolveClosed;
  const closed = new Promise(resolve => { resolveClosed = resolve; });
  dialogOptions.close = () => {
    $dialogBox.dialog('destroy');
    $dialogBox.remove();
    dialogOpen = false;
    resolveClosed();
  };

  const close = () => $dialogBox.dialog('close');
  let languageList = null;

  // jQuery UI does not recognize async functions as button handlers, therefore they get wrapped below
  const showLanguageList = async () => {
    languageList = document.createElement('preferred-languages');
    languageList.selectedLanguages = new Set(preferredLanguages);

    const save = async () => {
      await assistantController.savePreferredLanguages(languageList.selectedLanguages);
      close();
    };

    $dialogBox.empty().append(languageList);
    $dialogBox.dialog('option', 'buttons', uiHelper.getDialogButtons(i18n.t('general.cancel'), close, i18n.t('general.save'), () => save()));

    await languageList.listLanguages();
  };

  $dialogBox.dialog(dialogOptions);
  $dialogBox.dialog('widget').on('keydown', event => {
    if (event.key === 'Escape') {
      event.stopPropagation();
    }
  });
  uiHelper.fixDialogCloseIconOnCordova('preferred-languages-dialog');

  await showLanguageList();
  return closed;
};
