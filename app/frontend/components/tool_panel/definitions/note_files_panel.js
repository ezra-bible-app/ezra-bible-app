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
<section id="notes-panel" class="accordion-panel ui-accordion ui-widget ui-helper-reset ui-accordion-icons">
  <h3 class="ui-accordion-header ui-helper-reset ui-state-default ui-state-active ui-corner-top">
    <a href="#" id="notes-panel-header" i18n="[html]notes-panel.default-header"></a>
  </h3>
  <div id="notes-panel-wrapper">
    <div id="notes-panel-menu" class="panel-menu">
      <!-- Empty menu area for now -->
      <button id="add-note-file-button" class="fg-button ui-state-default ui-corner-all" i18n="notes-panel.add-note-file"></button>
    </div>
  </div>
  <div id="notes-panel-content" class="scrollable ui-accordion-content ui-helper-reset ui-widget-content ui-corner-bottom ui-accordion-content-active">
    <!-- Empty content for note files -->
  </div>
</section>
`;

module.exports = {
  id: 'notes-panel',
  initialize(appController) {
    const NoteFilesPanel = require('../note_files_panel.js');
    appController.noteFilesPanel = new NoteFilesPanel();
  },
  event: 'on-notes-panel-switched',
  title: 'notes-panel.show-note-files',
  icon: 'fa-solid fa-file-lines',
  buttonId: 'note-files-panel-button',
  hidden: true,
  markup: template.innerHTML
};
