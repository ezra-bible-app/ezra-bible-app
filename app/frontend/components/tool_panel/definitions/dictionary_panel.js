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

const { html } = require('../../../helpers/ezra_helper.js');

const template = html`
<section id="dictionary-panel" class="accordion-panel ui-accordion ui-widget ui-helper-reset ui-accordion-icons">
  <h3 class="ui-accordion-header ui-helper-reset ui-state-default ui-state-active ui-corner-top">
    <a href="#" id="dictionary-panel-header" i18n="[html]dictionary-panel.default-header"></a>
    <div id="dictionary-panel-fullscreen-button" class="panel-header-icon panel-fullscreen-button fg-button ui-corner-all ui-state-default" i18n="[title]menu.fullscreen">
      <i class="fas fa-expand"></i>
    </div>
  </h3>
  <div id="dictionary-panel-wrapper" class="ui-accordion-content ui-helper-reset ui-widget-content ui-accordion-content-active">
    <div id="dictionary-panel-help-no-dicts" style="padding-top: 0.5em; padding-left: 0.5em;" class="hidden" i18n="dictionary-panel.help-no-dicts"></div>
    <div id="dictionary-panel-navigation">
      <select id="dictionary-panel-select">
      </select>
      <div id="dictionary-panel-info-button" class="fg-button module-info-button ui-corner-all ui-state-default" i18n="[title]menu.show-module-info">
        <i class="fas fa-info"></i>
      </div>
      <text-field id="dictionary-panel-filter" i18n="[placeholder]dictionary-panel.filter-placeholder" style="--input-height: 1.5em;" />
    </div>
  </div>

  <div id="dictionary-panel-keys" class="scrollable ui-widget-content dictionary-content"></div>
  <div id="dictionary-panel-content" class="scrollable sword-module ui-widget-content dictionary-content reference-box hidden"></div>
  <div id="dictionary-panel-reference-box" class="tool-panel-reference-box reference-box scrollable ui-corner-bottom ui-widget-content"></div>
</section>
`;

module.exports = {
  id: 'dictionary-panel',
  initialize(appController) {
    const DictionaryPanel = require('../dictionary_panel.js');
    appController.dictionaryPanel = new DictionaryPanel();
  },
  event: 'on-dictionary-panel-switched',
  title: 'bible-browser.show-dictionary',
  icon: 'fa fa-book',
  markup: template.innerHTML
};
