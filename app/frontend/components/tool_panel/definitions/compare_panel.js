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
<section id="compare-panel" class="accordion-panel ui-accordion ui-widget ui-helper-reset ui-accordion-icons">
  <h3 class="ui-accordion-header ui-helper-reset ui-state-default ui-state-active ui-corner-top">
    <a href="#" id="compare-panel-header" i18n="[html]compare-panel.default-header"></a>
    <div id="compare-panel-fullscreen-button" class="panel-header-icon panel-fullscreen-button fg-button ui-corner-all ui-state-default" i18n="[title]menu.fullscreen">
      <i class="fas fa-expand"></i>
    </div>
  </h3>

  <div id="compare-panel-wrapper" class="scrollable panel-wrapper ui-accordion-content ui-helper-reset ui-widget-content ui-corner-bottom ui-accordion-content-active">
    <div id="compare-translations-loading-indicator">
      <div style="float: left;" i18n="bible-browser.loading-verse-translations"></div>

      <div class="loader">
        <div class="bounce1"></div>
        <div class="bounce2"></div>
        <div class="bounce3"></div>
      </div>
    </div>

    <div id="compare-panel-help" style="padding-left: 0.5em;">
      <p i18n="[html]compare-panel.help-instruction"></p>
    </div>

    <div id="compare-panel-content" class="panel-content"></div>
  </div>
</section>
`;

module.exports = {
  id: 'compare-panel',
  initialize(appController) {
    const TranslationComparison = require('../translation_comparison.js');
    appController.translationComparison = new TranslationComparison();
  },
  event: 'on-compare-panel-switched',
  title: 'compare-panel.show-parallel-translations',
  icon: 'fa fa-align-left',
  markup: template.innerHTML
};
