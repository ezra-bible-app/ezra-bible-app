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
<section id="word-study-panel" class="accordion-panel ui-accordion ui-widget ui-helper-reset ui-accordion-icons">
  <h3 class="ui-accordion-header ui-helper-reset ui-state-default ui-state-active ui-corner-top">
    <a href="#" id="word-study-panel-header" i18n="[html]word-study-panel.default-header"></a>
    <div id="word-study-panel-fullscreen-button" class="panel-header-icon panel-fullscreen-button fg-button ui-corner-all ui-state-default" i18n="[title]menu.fullscreen">
      <i class="fas fa-expand"></i>
    </div>
    <div id="word-study-panel-copy-button" class="panel-header-icon fg-button ui-corner-all ui-state-default" i18n="[title]word-study-panel.copy-to-clipboard" style="display: none;">
      <i class="fas fa-copy"></i>
    </div>
  </h3>
  <div id="word-study-panel-wrapper" class="scrollable panel-wrapper ui-accordion-content ui-helper-reset ui-widget-content ui-corner-bottom ui-accordion-content-active">
    <div id="word-study-panel-verse-context" class="tool-panel-verse-context"></div>
    <div id="word-study-panel-help" style="padding-left: 0.5em;"></div>
    <div id="word-study-panel-breadcrumbs" class="word-study-title panel-content"></div>
    <div id="word-study-panel-content" class="panel-content"></div>
  </div>
</section>
`;

module.exports = {
  id: 'word-study-panel',
  initialize(appController) {
    const WordStudyController = require('../../../controllers/word_study_controller.js');
    appController.word_study_controller = new WordStudyController();
  },
  event: 'on-word-study-panel-switched',
  title: 'bible-browser.show-wordstudy',
  icon: 'fa fa-scroll',
  markup: template.innerHTML
};
