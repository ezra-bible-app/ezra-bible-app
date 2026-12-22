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
<section id="commentary-panel" class="accordion-panel ui-accordion ui-widget ui-helper-reset ui-accordion-icons">
  <h3 class="ui-accordion-header ui-helper-reset ui-state-default ui-state-active ui-corner-top">
    <a href="#" id="commentary-panel-header" i18n="[html]commentary-panel.default-header"></a>
    <div id="commentary-panel-fullscreen-button" class="panel-header-icon panel-fullscreen-button fg-button ui-corner-all ui-state-default" i18n="[title]menu.fullscreen">
      <i class="fas fa-expand"></i>
    </div>
    <div id="commentary-panel-settings-button" class="panel-header-icon fg-button ui-corner-all ui-state-default" i18n="[title]commentary-panel.configure-commentaries">
      <i class="fas fa-cog"></i>
    </div>
  </h3>

  <div id="commentary-panel-wrapper">
    <div id="commentary-panel-main-content" class="scrollable
                                                   panel-wrapper
                                                   ui-accordion-content
                                                   ui-helper-reset
                                                   ui-widget-content
                                                   ui-accordion-content-active">
      <div id="commentary-panel-verse-context" class="tool-panel-verse-context"></div>
      <div id="commentary-panel-loading-indicator">
        <div style="float: left;" i18n="bible-browser.loading-commentaries"></div>

        <div class="loader">
          <div class="bounce1"></div>
          <div class="bounce2"></div>
          <div class="bounce3"></div>
        </div>
      </div>

      <div id="commentary-panel-help" style="padding-left: 0.5em;">
        <p i18n="[html]commentary-panel.help-instruction"></p>
        <p id="commentary-panel-help-no-commentaries" class="warning-text"
            i18n="[html]commentary-panel.help-instruction-no-commentaries"
            style="display: none;"></p>
      </div>

      <div id="commentary-panel-content" class="panel-content"></div>
    </div>

    <div id="commentary-panel-reference-box" class="tool-panel-reference-box reference-box scrollable ui-corner-bottom ui-widget-content"></div>
  </div>
</section>
`;

module.exports = {
  id: 'commentary-panel',
  initialize(appController) {
    const CommentaryPanel = require('../commentary_panel.js');
    appController.commentaryPanel = new CommentaryPanel();
  },
  event: 'on-commentary-panel-switched',
  title: 'commentary-panel.show-commentaries',
  icon: 'fas fa-comment-alt',
  markup: template.innerHTML
};
