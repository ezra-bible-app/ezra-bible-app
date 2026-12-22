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
<section id="tag-statistics-panel" class="accordion-panel ui-accordion ui-widget ui-helper-reset ui-accordion-icons">
  <h3 class="ui-accordion-header ui-helper-reset ui-state-default ui-state-active ui-corner-top">
    <a href="#" id="tag-statistics-panel-header" i18n="[html]tag-statistics-panel.default-header"></a>
    <div id="tag-statistics-panel-fullscreen-button" class="panel-header-icon panel-fullscreen-button fg-button ui-corner-all ui-state-default" i18n="[title]menu.fullscreen">
      <i class="fas fa-expand"></i>
    </div>
  </h3>
  <div id="tag-statistics-panel-wrapper">
    <tag-list-menu box="true"
                   tag-group-link-event="on-tag-group-list-activated"
                   tag-group-selection-event="on-tag-group-selected"
                   tag-group-select-all-event="on-tag-group-all-selected">
    </tag-list-menu>

    <tag-group-list id="tag-statistics-panel-tag-group-list"
                    persist="false"
                    editable="false"
                    show-tag-count="true"
                    activation-event="on-tag-group-list-activated"
                    selection-event="on-tag-group-selected"
                    select-all-event="on-tag-group-all-selected"
                    hide-top-border="true"
                    rounded-bottom-corners="true"
                    book-filter="true"
                    style="height: calc(100% - 2.6em); display: none;">
    </tag-group-list>

    <div id="tag-statistics-panel-content" class="scrollable panel-wrapper panel-content ui-accordion-content ui-helper-reset ui-widget-content ui-corner-bottom ui-accordion-content-active">
    </div>
  </div>
</section>
`;

module.exports = {
  id: 'tag-statistics-panel',
  initialize(appController) {
    const TagStatistics = require('../tag_statistics.js');
    appController.tag_statistics = new TagStatistics();
  },
  event: 'on-tag-statistics-panel-switched',
  title: 'tag-statistics-panel.default-header',
  icon: 'fas fa-chart-line',
  markup: template.innerHTML
};
