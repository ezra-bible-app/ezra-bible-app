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

const eventController = require('../../controllers/event_controller.js');
const VerseBox = require("../../ui_models/verse_box.js");
const { html, getPlatform } = require('../../helpers/ezra_helper.js');
const VerseBoxHelper = require('../../helpers/verse_box_helper.js');
const ReferenceBoxHelper = require('./reference_box_helper.js');
const Mousetrap = require('mousetrap');
const swordModuleHelper = require('../../helpers/sword_module_helper.js');
const swordUrlHelper = require('../../helpers/sword_url_helper.js');
const i18nHelper = require('../../helpers/i18n_helper.js');
const VerseReferenceHelper = require('../../helpers/verse_reference_helper.js');
const verseListController = require('../../controllers/verse_list_controller.js');
const { renderVerseContext, updateVerseContextReference } = require('./verse_context.js');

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

/**
 * The CommentaryPanel component implements a tool panel that shows Bible commentaries for selected verses
 * 
 * @category Component
 */
class CommentaryPanel {
  constructor() {
    this.refreshBlocked = false;
    this._refreshSequence = 0;

    eventController.subscribe('on-verses-selected', async (verseSelectionDetails) => {
      if (!this.refreshBlocked) {
        await this.performRefresh(verseSelectionDetails.selectedElements);
      }
    });

    let refreshWithSelection = () => {
      let selectedVerseBoxes = app_controller.verse_selection.getSelectedElements();
      this.performRefresh(selectedVerseBoxes);
    };

    eventController.subscribe('on-commentary-panel-switched', () => {
      refreshWithSelection();
    });

    eventController.subscribe('on-locale-changed', () => {
      refreshWithSelection();
      this.initCommentarySettingsDialog();
    });

    eventController.subscribe('on-commentary-added', async (moduleCode) => {
      let shownCommentaries = await ipcSettings.get('shownCommentaries', null);
      if (shownCommentaries != null && !shownCommentaries.includes(moduleCode)) {
        shownCommentaries.push(moduleCode);
        await ipcSettings.set('shownCommentaries', shownCommentaries);
      }

      let commentaryOrder = await ipcSettings.get('commentaryOrder', null);
      if (commentaryOrder != null && !commentaryOrder.includes(moduleCode)) {
        commentaryOrder.push(moduleCode);
        await ipcSettings.set('commentaryOrder', commentaryOrder);
      }

      refreshWithSelection();
    });

    eventController.subscribe('on-commentary-removed', async (moduleCode) => {
      let shownCommentaries = await ipcSettings.get('shownCommentaries', null);
      if (shownCommentaries != null) {
        shownCommentaries = shownCommentaries.filter(c => c !== moduleCode);
        await ipcSettings.set('shownCommentaries', shownCommentaries);
      }

      let commentaryOrder = await ipcSettings.get('commentaryOrder', null);
      if (commentaryOrder != null) {
        commentaryOrder = commentaryOrder.filter(c => c !== moduleCode);
        await ipcSettings.set('commentaryOrder', commentaryOrder);
      }

      refreshWithSelection();
    });

    this._verseBoxHelper = new VerseBoxHelper();
    this._referenceBoxHelper = new ReferenceBoxHelper(this.getMainContent(), this.getReferenceBox());
    this.initCommentarySettingsDialog();
    this.featureObserver = new MutationObserver(() => {
      if (!document.documentElement.classList.contains('feature-ezraCommentaryPanel')) {
        $('#commentary-settings-dialog').dialog('close');
      }
    });
    this.featureObserver.observe(document.documentElement, { attributes: true, attributeFilter: ['class'] });
  }

  setRefreshBlocked(refreshBlocked) {
    this.refreshBlocked = refreshBlocked;
  }

  initCommentarySettingsDialog() {
    let width = 500;
    let height = null;
    let draggable = true;

    let dialogOptions = uiHelper.getDialogOptions(width, height, draggable);
    
    dialogOptions.autoOpen = false;
    dialogOptions.dialogClass = 'ezra-dialog commentary-settings-dialog';
    dialogOptions.title = i18n.t('commentary-panel.configure-commentaries');

    dialogOptions.buttons = uiHelper.getDialogButtons(
      i18n.t('general.cancel'),
      {
        text: i18n.t('general.cancel'),
        click: () => {
          $('#commentary-settings-dialog').dialog('close');
        }
      },
      i18n.t('general.ok'),
      {
        text: i18n.t('general.ok'),
        click: async () => {
          await this.saveCommentarySettings();
          $('#commentary-settings-dialog').dialog('close');

          let selectedVerseBoxes = app_controller.verse_selection.getSelectedElements();
          this.performRefresh(selectedVerseBoxes);
        }
      }
    );

    $('#commentary-settings-dialog').dialog(dialogOptions);

    $('#commentary-panel-settings-button').on('click', async (event) => {
      event.preventDefault();
      event.stopPropagation();
      await this.showCommentarySettingsDialog();
    });
  }

  async getOrderedCommentaries(allCommentaries) {
    let sortedCommentaries = allCommentaries.filter(commentary => {
      return commentary.category != swordModuleHelper.SWORD_MODULE_TYPE.IMAGES;
    });

    sortedCommentaries.sort((a, b) => {
      if (a.description < b.description) return -1;
      if (a.description > b.description) return 1;
      return 0;
    });

    let commentaryOrder = await ipcSettings.get('commentaryOrder', null);
    if (commentaryOrder == null) {
      return sortedCommentaries;
    }

    let commentariesByName = new Map(sortedCommentaries.map(commentary => [commentary.name, commentary]));
    let orderedCommentaries = [];

    for (let moduleName of commentaryOrder) {
      if (commentariesByName.has(moduleName)) {
        orderedCommentaries.push(commentariesByName.get(moduleName));
        commentariesByName.delete(moduleName);
      }
    }

    for (let commentary of sortedCommentaries) {
      if (commentariesByName.has(commentary.name)) {
        orderedCommentaries.push(commentary);
      }
    }

    return orderedCommentaries;
  }

  updateCommentaryOrderButtons() {
    let rows = document.querySelectorAll('#commentary-settings-list .commentary-settings-row');

    for (let i = 0; i < rows.length; i++) {
      let upButton = rows[i].querySelector('.commentary-order-up');
      let downButton = rows[i].querySelector('.commentary-order-down');

      upButton.disabled = i == 0;
      downButton.disabled = i == rows.length - 1;
    }
  }

  async showCommentarySettingsDialog() {
    if (!document.documentElement.classList.contains('feature-ezraCommentaryPanel')) return;
    let allCommentaries = await ipcNsi.getAllLocalModules('COMMENTARY');
    allCommentaries = await this.getOrderedCommentaries(allCommentaries);

    let shownCommentaries = await ipcSettings.get('shownCommentaries', null);
    if (!document.documentElement.classList.contains('feature-ezraCommentaryPanel')) return;

    let commentarySettingsList = document.getElementById('commentary-settings-list');
    commentarySettingsList.innerHTML = '';

    for (let commentary of allCommentaries) {
      const isVisible = shownCommentaries === null || shownCommentaries.includes(commentary.name);
      let checkboxId = `commentary-checkbox-${commentary.name}`;

      let row = document.createElement('div');
      row.className = 'commentary-settings-row';

      let label = document.createElement('label');
      label.className = 'commentary-settings-label';
      label.setAttribute('for', checkboxId);

      let checkbox = document.createElement('input');
      checkbox.type = 'checkbox';
      checkbox.id = checkboxId;
      checkbox.checked = isVisible;
      checkbox.setAttribute('data-commentary-name', commentary.name);

      label.appendChild(checkbox);
      label.appendChild(document.createTextNode(commentary.description));

      let controls = document.createElement('div');
      controls.className = 'commentary-order-controls';

      let upButton = document.createElement('button');
      upButton.type = 'button';
      upButton.className = 'commentary-order-button commentary-order-up fg-button ui-state-default ui-corner-all';
      upButton.title = i18n.t('commentary-panel.move-commentary-up');
      upButton.setAttribute('aria-label', upButton.title);
      upButton.innerHTML = '<i class="fas fa-chevron-up"></i>';
      upButton.addEventListener('click', () => {
        let previousRow = row.previousElementSibling;
        if (previousRow != null) {
          commentarySettingsList.insertBefore(row, previousRow);
          this.updateCommentaryOrderButtons();
        }
      });

      let downButton = document.createElement('button');
      downButton.type = 'button';
      downButton.className = 'commentary-order-button commentary-order-down fg-button ui-state-default ui-corner-all';
      downButton.title = i18n.t('commentary-panel.move-commentary-down');
      downButton.setAttribute('aria-label', downButton.title);
      downButton.innerHTML = '<i class="fas fa-chevron-down"></i>';
      downButton.addEventListener('click', () => {
        let nextRow = row.nextElementSibling;
        if (nextRow != null) {
          commentarySettingsList.insertBefore(nextRow, row);
          this.updateCommentaryOrderButtons();
        }
      });

      controls.appendChild(upButton);
      controls.appendChild(downButton);
      row.appendChild(label);
      row.appendChild(controls);
      commentarySettingsList.appendChild(row);
    }

    this.updateCommentaryOrderButtons();

    $('#commentary-settings-dialog').dialog('open');

    uiHelper.fixDialogCloseIconOnCordova('commentary-settings-dialog');
    Mousetrap.bind('esc', () => { $('#commentary-settings-dialog').dialog('close'); });
  }

  async saveCommentarySettings() {
    let rows = document.querySelectorAll('#commentary-settings-list .commentary-settings-row');
    let shownCommentaries = [];
    let commentaryOrder = [];

    for (let row of rows) {
      let checkbox = row.querySelector('input[type="checkbox"]');
      let commentaryName = checkbox.getAttribute('data-commentary-name');
      commentaryOrder.push(commentaryName);

      if (checkbox.checked) {
        shownCommentaries.push(commentaryName);
      }
    }

    await ipcSettings.set('commentaryOrder', commentaryOrder);
    await ipcSettings.set('shownCommentaries', shownCommentaries);
  }

  getMainContent() {
    return document.getElementById('commentary-panel-main-content');
  }

  getBoxContent() {
    return document.getElementById('commentary-panel-content');
  }

  getReferenceBox() {
    return document.getElementById('commentary-panel-reference-box');
  }

  showLoadingIndicator() {
    let loadingIndicator = document.getElementById('commentary-panel-loading-indicator');
    loadingIndicator.querySelector('.loader').style.display = 'block';
    loadingIndicator.style.display = 'block';
  }
  
  hideLoadingIndicator() {
    let loadingIndicator = document.getElementById('commentary-panel-loading-indicator');
    loadingIndicator.style.display = 'none';
  }

  isPanelActive() {
    let panelButtons = document.getElementById('panel-buttons');
    return panelButtons.activePanel == 'commentary-panel';
  }

  getHelpBox() {
    return document.getElementById('commentary-panel-help');
  }

  showHelpBox() {
    let helpBox = this.getHelpBox();
    helpBox.classList.remove('hidden');
  }

  hideHelpBox() {
    let helpBox = this.getHelpBox();
    helpBox.classList.add('hidden');
  }

  async performRefresh(selectedVerseBoxes) {
    const refreshSequence = ++this._refreshSequence;
    if (!this.isPanelActive()) {
      return;
    }

    const firstVerseBox = selectedVerseBoxes && selectedVerseBoxes[0];
    const verseContext = document.getElementById('commentary-panel-verse-context');
    renderVerseContext(verseContext,
      firstVerseBox && firstVerseBox.querySelector('.first-bible-text'));
    await updateVerseContextReference(verseContext,
      firstVerseBox && firstVerseBox.getAttribute('verse-bible-book-short'),
      () => refreshSequence === this._refreshSequence);
    if (refreshSequence !== this._refreshSequence) {
      return;
    }

    let helpMessageNoCommentariesInstalled = document.getElementById('commentary-panel-help-no-commentaries');
    let installPreconditionsFulfilled = true;

    let allCommentaries = await ipcNsi.getAllLocalModules('COMMENTARY');
    if (refreshSequence !== this._refreshSequence) {
      return;
    }

    if (allCommentaries.length == 0) {
      helpMessageNoCommentariesInstalled.style.display = '';
      installPreconditionsFulfilled = false;

    } else {
      helpMessageNoCommentariesInstalled.style.display = 'none';
    }

    let commentaryPreconditionsFulfilled = installPreconditionsFulfilled;

    let panelHeader = document.getElementById('commentary-panel-header');
    let panelTitle = "";
    let selectedVerseBoxElements = null;
   
    if (app_controller.verse_selection != null) {
      selectedVerseBoxElements = app_controller.verse_selection.getSelectedVerseBoxes();
    }

    if (selectedVerseBoxElements != null &&
        selectedVerseBoxElements.length > 0) {

      panelTitle = i18n.t("commentary-panel.commentaries-for") + " " + 
        await app_controller.verse_selection.getSelectedVerseLabelText();

      if (refreshSequence !== this._refreshSequence) {
        return;
      }

      if (commentaryPreconditionsFulfilled) {
        this.hideHelpBox();
      } else {
        this.showHelpBox();
      }

    } else {
      panelTitle = i18n.t("commentary-panel.default-header");

      this.getBoxContent().innerHTML = '';
      this.getReferenceBox().innerHTML = '';
      if (platformHelper.isCordova()) {
        this.hideLoadingIndicator();
      }
      this.showHelpBox();
      panelHeader.innerHTML = '<b>' + panelTitle + '</b>';
      return;
    }

    panelHeader.innerHTML = "<b>" + panelTitle + "</b>";

    if (platformHelper.isCordova()) {

      this.getBoxContent().innerHTML = '';
      this.showLoadingIndicator();
      this.performDelayedContentRefresh(selectedVerseBoxes, commentaryPreconditionsFulfilled, refreshSequence);

    } else {

      await this.performContentRefresh(selectedVerseBoxes, commentaryPreconditionsFulfilled, refreshSequence);
    }
  }

  async performContentRefresh(selectedVerseBoxes=undefined, commentaryPreconditionsFulfilled=true, refreshSequence=this._refreshSequence) {
    const commentaryContent = await this.getCommentaryContent(selectedVerseBoxes, commentaryPreconditionsFulfilled);

    if (refreshSequence !== this._refreshSequence) {
      return;
    }

    if (platformHelper.isCordova()) {
      this.hideLoadingIndicator();
    }

    this.renderContentInPanel(commentaryContent);
    this.attachContentEventListeners();

    let moduleInfoButtons = this.getBoxContent().querySelectorAll('.module-info-button');
    moduleInfoButtons.forEach((button) => {
      button.addEventListener('click', (event) => {
        this.handleModuleInfoButtonClick(event);
      });
    });

    let commentaryCopyButtons = this.getBoxContent().querySelectorAll('.copy-commentary-button');
    commentaryCopyButtons.forEach((button) => {
      button.addEventListener('click', (event) => {
        this.handleCopyCommentaryButtonClick(event);
      });
    });

    let accordionButtons = this.getBoxContent().querySelectorAll('.commentary-accordion-button');

    accordionButtons.forEach(async (button) => {
      let moduleCode = button.closest('.commentary').getAttribute('module-context');

      // Check if the commentary is collapsed in the settings
      const isCollapsedInSettings = await ipcSettings.get(`commentaryCollapsed.${moduleCode}`, false);

      if (isCollapsedInSettings) {
        button.classList.remove('fa-circle-chevron-down');
        button.classList.add('fa-circle-chevron-right');
        button.closest('.commentary').querySelector('.commentary-content').style.display = 'none';
      }

      button.addEventListener('click', (event) => {
        event.preventDefault();
        event.stopPropagation();
        this.handleAccordionButtonClick(event.target);
      });
    });

    let commentaryHeaders = this.getBoxContent().querySelectorAll('.commentary-name');
    commentaryHeaders.forEach((header) => {
      header.addEventListener('click', (event) => {
        event.preventDefault();
        event.stopPropagation();

        let button = event.target.parentNode.querySelector('.commentary-accordion-button');
        this.handleAccordionButtonClick(button);
      });
    });
  }

  applyParagraphs() {
    const sIdElements = this.getBoxContent().querySelectorAll('.sword-sid');

    sIdElements.forEach((sIdElement) => {
      let elementType = sIdElement.getAttribute('type');
      
      if (elementType == 'x-p') {
        sIdElement.classList.add('sword-paragraph');
      }
    });
  }

  handleModuleInfoButtonClick(event) {
    let moduleCode = event.target.closest('.module-info-button').getAttribute('module');
    app_controller.info_popup.showAppInfo(moduleCode);
  }

  async handleCopyCommentaryButtonClick(event) {
    let verseLabelText = await app_controller.verse_selection.getSelectedVerseLabelText();

    const commentaryDiv = event.target.closest('.commentary');
    const commentaryName = commentaryDiv.querySelector('.commentary-name').innerText;
    const commentaryContentBox = commentaryDiv.querySelector('.commentary-content');

    let commentaryContent = commentaryContentBox.innerText;
    let lineBreak = this._verseBoxHelper.getLineBreak(false);
    let commentaryText = `${commentaryName} - ${verseLabelText} ${lineBreak}${lineBreak} ${commentaryContent}`;

    let commentaryTextHtml = this.processCommentaryHtml(commentaryContentBox.innerHTML);
    lineBreak = this._verseBoxHelper.getLineBreak(true);
    commentaryTextHtml = `<b>${commentaryName} - ${verseLabelText}</b> ${lineBreak}${lineBreak} ${commentaryTextHtml}`;

    getPlatform().copyToClipboard(commentaryText, commentaryTextHtml);

    uiHelper.showSuccessMessage(i18n.t('commentary-panel.copy-commentary-to-clipboard-success'));
  }

  async handleAccordionButtonClick(button) {
    let commentary = button.closest('.commentary');
    let commentaryContent = commentary.querySelector('.commentary-content');
    let moduleCode = commentary.getAttribute('module-context');

    let isCollapsed = commentaryContent.style.display == 'none';

    if (isCollapsed) {
      $(commentaryContent).slideDown(400, () => {
        button.classList.remove('fa-circle-chevron-right');
        button.classList.add('fa-circle-chevron-down');
      });

      await ipcSettings.set(`commentaryCollapsed.${moduleCode}`, false);

    } else {
      $(commentaryContent).slideUp(400, () => {
        button.classList.remove('fa-circle-chevron-down');
        button.classList.add('fa-circle-chevron-right');
      });

      await ipcSettings.set(`commentaryCollapsed.${moduleCode}`, true);
    }
  }

  processCommentaryHtml(htmlInput) {
    let processedHtml = '';

    processedHtml = htmlInput.replace(/&nbsp;/g, ' ');
    processedHtml = processedHtml.replaceAll('<reference', '<span');
    processedHtml = processedHtml.replaceAll('</reference', '</span');
    processedHtml = processedHtml.replaceAll('<hi', '<span');
    processedHtml = processedHtml.replaceAll('</hi>', '</span>');
    processedHtml = processedHtml.replaceAll('class="bold"', 'style="font-weight: bold;"');
    processedHtml = processedHtml.replaceAll('class="italic"', 'style="font-style: italic;"');
    processedHtml = processedHtml.replaceAll('sword-section-title"', 'sword-section-title"; style="font-weight: bold;"');
    processedHtml = processedHtml.replaceAll('<div class="sword-markup sword-sid sword-paragraph', '<br/><div class="sword-markup sword-sid sword-paragraph');

    return processedHtml;
  }

  performDelayedContentRefresh(selectedVerseBoxes=undefined, commentaryPreconditionsFulfilled=true, refreshSequence=this._refreshSequence) {
    setTimeout(async () => {
      if (refreshSequence === this._refreshSequence) {
        await this.performContentRefresh(selectedVerseBoxes, commentaryPreconditionsFulfilled, refreshSequence);
      }
    }, 50);
  }

  async getCommentaryContent(selectedVerseBoxes=undefined, commentaryPreconditionsFulfilled=true) {
    let commentaryContent = '';

    if (selectedVerseBoxes != null) {
      if (selectedVerseBoxes.length != 0) {

        if (commentaryPreconditionsFulfilled) {
          let allCommentaries = await ipcNsi.getAllLocalModules('COMMENTARY');
          allCommentaries = await this.getOrderedCommentaries(allCommentaries);

          const moduleInfoButtonTitle = i18n.t('menu.show-module-info');
          const copyCommentaryButtonTitle = i18n.t('commentary-panel.copy-commentary-to-clipboard');

          let shownCommentaries = await ipcSettings.get('shownCommentaries', null);

          for (let i = 0; i < allCommentaries.length; i++) {
            let currentCommentary = allCommentaries[i];

            // We do not support Images
            if (currentCommentary.category == swordModuleHelper.SWORD_MODULE_TYPE.IMAGES) {
              continue;
            }

            // Check if commentary is visible in settings
            // If shownCommentaries is null (not set yet), show all commentaries by default
            if (shownCommentaries !== null && !shownCommentaries.includes(currentCommentary.name)) {
              continue;
            }

            let firstVerseBox = $(selectedVerseBoxes[0]);
            let verseCommentary = await this.getCommentaryForVerse(currentCommentary.name, firstVerseBox);

            if (verseCommentary != null && verseCommentary.length != 0) {
              commentaryContent += `
              <div class='sword-module commentary module-code-${currentCommentary.name.toLowerCase()}' module-context='${currentCommentary.name}'>
                <h3>
                  <i class="fa-solid fa-circle-chevron-down commentary-accordion-button"></i>

                  <div class='commentary-name'>${currentCommentary.description}</div>

                  <div class='module-info-button fg-button ui-corner-all ui-state-default'
                      i18n='[title]menu.show-module-info' title='${moduleInfoButtonTitle}' module='${currentCommentary.name}'>
                    <i class='fas fa-info'></i>
                  </div>

                  <div class='copy-commentary-button fg-button ui-corner-all ui-state-default'
                    i18n='[title]commentary-panel.copy-commentary-to-clipboard' title='${copyCommentaryButtonTitle}' module='${currentCommentary.name}'>
                    <i class='fas fa-copy copy-icon'></i>
                  </div>
                </h3>

                <div class='commentary-content'>
                ${verseCommentary}
                </div>
              </div>
              `;
            }
          }
        }

        let firstVerseBox = $(selectedVerseBoxes[0]);
        let footnotesHtml = await this.getFootnotesHtml(firstVerseBox);
        commentaryContent += footnotesHtml;

        if (commentaryContent.length == 0) {

          commentaryContent = "<div style='margin-top: 0.5em;'>" + 
                              i18n.t('commentary-panel.no-commentaries-available-for-this-verse') +
                              '</div>';
        }
      }
    }

    return commentaryContent;
  }

  async getFootnotesForTranslation(translationId, referenceVerseBox, sourceTranslationId) {
    const translationModule = await ipcNsi.getLocalModule(translationId);
    if (translationModule == null || !translationModule.hasFootnotes) {
      return [];
    }

    let bibleBookShortTitle = referenceVerseBox.getBibleBookShortTitle();
    let absoluteVerseNr;

    if (translationId !== sourceTranslationId) {
      absoluteVerseNr = await referenceVerseBox.getMappedAbsoluteVerseNumber(sourceTranslationId, translationId);
    } else {
      absoluteVerseNr = referenceVerseBox.getAbsoluteVerseNumber();
    }

    if (absoluteVerseNr == null) {
      return [];
    }

    let verses = await ipcNsi.getBookText(translationId, bibleBookShortTitle, absoluteVerseNr, 1);
    let verse = verses[0];

    if (verse == null || !verse.content) {
      return [];
    }

    let tempContainer = document.createElement('div');
    tempContainer.innerHTML = verse.content;

    let swordNotes = tempContainer.querySelectorAll('.sword-note');
    let footnotes = [];

    for (let i = 0; i < swordNotes.length; i++) {
      let note = swordNotes[i];

      if (note.hasAttribute('type') && note.getAttribute('type') == 'crossReference') {
        continue;
      }

      let marker = note.hasAttribute('n') ? note.getAttribute('n') : String(footnotes.length + 1);
      let text = note.textContent.trim();

      if (text.length > 0) {
        footnotes.push({ marker: marker, text: text });
      }
    }

    return footnotes;
  }

  async getFootnotesHtml(verseBox) {
    const tab = app_controller.tab_controller.getTab();
    if (tab == null) {
      return '';
    }

    const sourceTranslationId = tab.getBibleTranslationId();
    const secondTranslationId = tab.getSecondBibleTranslationId();

    let referenceVerseBox = new VerseBox(verseBox[0]);

    const primaryFootnotes = await this.getFootnotesForTranslation(sourceTranslationId, referenceVerseBox, sourceTranslationId);
    const secondaryFootnotes = secondTranslationId != null
      ? await this.getFootnotesForTranslation(secondTranslationId, referenceVerseBox, sourceTranslationId)
      : [];

    if (primaryFootnotes.length == 0 && secondaryFootnotes.length == 0) {
      return '';
    }

    const footnotesLabel = i18n.t('commentary-panel.footnotes');
    const hasSecondTranslation = secondTranslationId != null;

    const buildFootnotesListHtml = (footnotes) => {
      let html = '';
      for (let i = 0; i < footnotes.length; i++) {
        html += `
        <div class='footnote-entry'>
          <span class='footnote-number'>${footnotes[i].marker}</span>
          <span class='footnote-text'>${footnotes[i].text}</span>
        </div>`;
      }
      return html;
    };

    let contentHtml = '';
    const showLabels = hasSecondTranslation && primaryFootnotes.length > 0 && secondaryFootnotes.length > 0;

    if (showLabels) {
      contentHtml += `<div class='footnotes-translation-label'>${sourceTranslationId}</div>`;
      contentHtml += buildFootnotesListHtml(primaryFootnotes);
      contentHtml += `<div class='footnotes-translation-label'>${secondTranslationId}</div>`;
      contentHtml += buildFootnotesListHtml(secondaryFootnotes);
    } else {
      contentHtml = buildFootnotesListHtml(primaryFootnotes.length > 0 ? primaryFootnotes : secondaryFootnotes);
    }

    let footnotesHtml = `
      <div class='sword-module commentary footnotes-section' module-context='footnotes'>
        <h3>
          <i class="fa-solid fa-circle-chevron-down commentary-accordion-button"></i>
          <div class='commentary-name'>${footnotesLabel}</div>
        </h3>
        <div class='commentary-content'>
          ${contentHtml}
        </div>
      </div>
    `;

    return footnotesHtml;
  }

  async getCommentaryForVerse(commentaryId, verseBox) {
    const tab = app_controller.tab_controller.getTab();
    if (tab == null) {
      return;
    }

    const sourceTranslationId = tab.getBibleTranslationId();
    const moduleReferenceSeparator = await i18nHelper.getReferenceSeparator(sourceTranslationId);

    let referenceVerseBox = new VerseBox(verseBox[0]);
    let bibleBookShortTitle = referenceVerseBox.getBibleBookShortTitle();
    let chapter = referenceVerseBox.getChapter(moduleReferenceSeparator);
    let verseNumber = referenceVerseBox.getVerseNumber(moduleReferenceSeparator);

    let sourceOsisRef = bibleBookShortTitle + '.' + chapter + '.' + verseNumber;
    let mappedOsisRef = await ipcNsi.mapVerseReference(sourceOsisRef, sourceTranslationId, commentaryId);

    if (mappedOsisRef == null || mappedOsisRef == '') {
      return '';
    }

    const sourceBook = sourceOsisRef.split('.')[0];
    const mappedBook = mappedOsisRef.split('.')[0];
    if (sourceBook.toLowerCase() != mappedBook.toLowerCase()) {
      // Permit cross-book mappings only when they map back to the original book.
      const reverseMapping = await ipcNsi.mapVerseReference(mappedOsisRef, commentaryId, sourceTranslationId, true);
      if (!reverseMapping || reverseMapping.split('.')[0].toLowerCase() != sourceBook.toLowerCase()) {
        return '';
      }
    }

    // Convert OSIS-style reference (Gen.1.1) to the format expected by getReferenceText (Gen 1:1)
    let reference = mappedOsisRef.replace('.', ' ').replace('.', ':');
    return await this.fetchCommentaryEntry(commentaryId, reference);
  }

  /**
   * Fetch a commentary entry for a given module and reference.
   * Handles module readability checks and HTML sanitization.
   * @param {string} moduleName - The commentary module code
   * @param {string} reference - The reference string (e.g., 'Gen 1:1')
   * @returns {Promise<string>} The commentary content HTML, or empty string if unavailable
   */
  async fetchCommentaryEntry(moduleName, reference) {
    const referenceParts = /^(\d?[a-z][a-z0-9]*)\s+(\d+):(\d+)$/i.exec(reference);
    if (referenceParts == null || Number(referenceParts[2]) < 1 || Number(referenceParts[3]) < 1) {
      console.warn('Invalid commentary reference:', reference);
      return '';
    }

    const module = await ipcNsi.getLocalModule(moduleName);
    if (module == null) {
      return '';
    }

    if (module.locked) {
      let moduleReadable = await ipcNsi.isModuleReadable(moduleName);
      if (!moduleReadable) {
        return '';
      }
    }

    let commentaryEntry = await ipcNsi.getReferenceText(moduleName, reference);
    // SWORD may normalize an unsupported reference to an unrelated existing verse.
    if (commentaryEntry.bibleBookShortTitle.toLowerCase() != referenceParts[1].toLowerCase() ||
        commentaryEntry.chapter != Number(referenceParts[2]) ||
        commentaryEntry.verseNr != Number(referenceParts[3])) {
      return '';
    }

    let commentary = commentaryEntry.content || '';

    if (platformHelper.isElectron()) {
      commentary = this._verseBoxHelper.sanitizeHtmlCode(commentary);
    }

    return commentary;
  }

  /**
   * Render HTML content in the commentary panel and reset the panel state.
   * @param {string} htmlContent - The HTML content to display
   */
  renderContentInPanel(htmlContent) {
    this.getBoxContent().innerHTML = htmlContent;
    this.getMainContent().scrollTop = 0;

    this._referenceBoxHelper.hideReferenceBox();
    this.getReferenceBox().innerHTML = '';

    this.applyParagraphs();
  }

  /**
   * Attach event listeners for interactive elements in the commentary panel content.
   * This handles sword:// links, scripture references, and button styles.
   */
  attachContentEventListeners() {
    swordUrlHelper.initSwordUrlLinks(this.getBoxContent(), this._referenceBoxHelper);

    let referenceElements = this.getBoxContent().querySelectorAll('reference');
    referenceElements.forEach((reference) => {
      reference.addEventListener('click', (event) => {
        const module = reference.closest('.commentary[module-context]');
        const osisRef = reference.getAttribute('osisref');
        const separator = osisRef && osisRef.indexOf(':');
        const moduleName = module && module.getAttribute('module-context');
        if (moduleName && separator > 0 &&
            osisRef.substring(0, separator).toLowerCase() === moduleName.toLowerCase()) {
          event.preventDefault();
          event.stopPropagation();
          this.navigateToCommentaryReference(moduleName, osisRef.substring(separator + 1)).catch(error => {
            console.error('Could not open commentary reference:', error);
            // eslint-disable-next-line no-undef
            iziToast.warning({
              title: i18n.t('general.warning'),
              message: i18n.t('dictionary-panel.warning-cross-reference-not-found'),
              position: platformHelper.getIziPosition(),
              timeout: 5000
            });
          });
        } else {
          this._referenceBoxHelper.handleReferenceClick(event);
        }
      });
    });

    let scripRefElements = this.getBoxContent().querySelectorAll('.sword-scripref');
    scripRefElements.forEach((scripRef) => {
      if (scripRef.matches('reference')) return;
      scripRef.addEventListener('click', (event) => {
        this._referenceBoxHelper.handleReferenceClick(event);
      });
    });

    uiHelper.configureButtonStyles(this.getBoxContent());
  }

  async navigateToCommentaryReference(moduleName, reference) {
    const match = /^\s*([1-3]?[a-z][a-z0-9]*)[.\s]+(\d+)[.:](\d+)\s*$/i.exec(reference);
    if (!match || Number(match[2]) < 1 || Number(match[3]) < 1) {
      throw new Error(`Invalid commentary reference: ${reference}`);
    }

    const tabController = app_controller.tab_controller;
    const tab = tabController.getTab();
    const translation = tab.getBibleTranslationId();
    const secondTranslation = tab.getSecondBibleTranslationId();
    const bookName = match[1].replace(/^([1-3]?)([a-z])/, (book, prefix, letter) => prefix + letter.toUpperCase());
    const sourceReference = swordModuleHelper.transformReferenceToOsis(`${bookName} ${match[2]}:${match[3]}`);
    const source = /^([1-3]?[a-z][a-z0-9]*)\.(\d+)\.(\d+)$/i.exec(sourceReference);
    if (!source) {
      throw new Error(`Invalid commentary reference: ${moduleName}:${reference}`);
    }
    const sourceEntry = await ipcNsi.getReferenceText(moduleName, `${source[1]} ${source[2]}:${source[3]}`);
    if (!sourceEntry || !sourceEntry.bibleBookShortTitle ||
        sourceEntry.bibleBookShortTitle.toLowerCase() !== source[1].toLowerCase() ||
        Number(sourceEntry.chapter) !== Number(source[2]) || Number(sourceEntry.verseNr) !== Number(source[3])) {
      throw new Error(`Invalid commentary reference: ${moduleName}:${reference}`);
    }
    const mapped = await ipcNsi.mapVerseReference(sourceReference, moduleName, translation);
    const target = mapped && /^([1-3]?[a-z][a-z0-9]*)\.(\d+)\.(\d+)$/i.exec(mapped);
    if (!target || Number(target[2]) < 1 || Number(target[3]) < 1) {
      throw new Error(`Could not map commentary reference ${moduleName}:${reference} to ${translation}`);
    }
    if (target[1].toLowerCase() !== source[1].toLowerCase()) {
      const reverse = await ipcNsi.mapVerseReference(mapped, translation, moduleName, true);
      if (!reverse || reverse.split('.')[0].toLowerCase() !== source[1].toLowerCase()) {
        throw new Error(`Could not map commentary reference ${moduleName}:${reference} to ${translation}`);
      }
    }

    const entry = await ipcNsi.getReferenceText(translation, `${target[1]} ${target[2]}:${target[3]}`);
    if (!entry || !entry.bibleBookShortTitle ||
        entry.bibleBookShortTitle.toLowerCase() !== target[1].toLowerCase() ||
        Number(entry.chapter) !== Number(target[2]) || Number(entry.verseNr) !== Number(target[3])) {
      throw new Error(`Commentary reference ${moduleName}:${reference} is unavailable in ${translation}`);
    }

    const book = await ipcDb.getBibleBookBySwordReference(target[1]);
    if (!book) {
      throw new Error(`Could not find Bible book ${target[1]}`);
    }
    const bookCode = book.shortTitle;
    const chapter = Number(target[2]);
    const verse = Number(target[3]);
    const absolute = await new VerseReferenceHelper(ipcNsi)
      .referenceToAbsoluteVerseNr(translation, bookCode, chapter, verse);
    const bookTitle = await ipcDb.getBookTitleTranslation(bookCode);
    const bookLongTitle = await ipcDb.getBookLongTitle(bookCode);
    const instant = await app_controller.translation_controller.isInstantLoadingBook(
      translation, secondTranslation, bookCode);
    if (tabController.getTab() !== tab || tab.getBibleTranslationId() !== translation ||
        tab.getSecondBibleTranslationId() !== secondTranslation) {
      return;
    }

    const newTab = await tabController.addTab(undefined, true, translation);
    if (!newTab) {
      throw new Error('Could not open a new tab for the commentary reference');
    }
    newTab.setSecondBibleTranslationId(secondTranslation);
    await tabController.waitForTabShow(newTab);
    if (tabController.getTab() !== newTab || newTab.getBibleTranslationId() !== translation) {
      return;
    }

    const loaded = await app_controller.text_controller.loadBook(bookCode, bookTitle, bookLongTitle, instant, chapter, true);
    if (loaded === false || tabController.getTab() !== newTab ||
        newTab.getBibleTranslationId() !== translation) {
      return;
    }
    const list = verseListController.getCurrentVerseList()[0];
    const verseElement = list && list.querySelector(`.verse-nr-${absolute}`);
    const verseText = verseElement && verseElement.querySelector('.verse-text-container');
    if (!verseText) {
      throw new Error(`Could not select ${mapped} in ${translation}`);
    }
    await app_controller.verse_selection.setVerseAsSelection(verseText);
    verseListController.scrollSelectedVerseIntoView();
  }

  /**
   * Open a specific entry from a commentary module.
   * This fetches the commentary content for the given reference key and
   * renders it in the commentary panel.
   * @param {string} moduleName - The commentary module code (e.g., 'MHC')
   * @param {string} key - The OSIS-style reference key (e.g., 'Gen.1.1')
   */
  async openModuleEntry(moduleName, key) {
    if (moduleName == null || key == null || key == '') {
      return;
    }

    // Convert OSIS-style key (Gen.1.1) to the reference format expected by getReferenceText (Gen 1:1)
    let reference = key.replace('.', ' ').replace('.', ':');

    let moduleInfo = await ipcNsi.getLocalModule(moduleName);
    if (moduleInfo == null) {
      return;
    }

    let commentary = await this.fetchCommentaryEntry(moduleName, reference);
    let panelHeader = document.getElementById('commentary-panel-header');
    let panelTitle = document.createElement('b');
    panelTitle.textContent = moduleInfo.description + ' – ' + reference;
    panelHeader.textContent = '';
    panelHeader.appendChild(panelTitle);

    this.hideHelpBox();

    if (commentary.length == 0) {
      this.renderContentInPanel("<div style='margin-top: 0.5em;'>" +
                                i18n.t('commentary-panel.no-commentaries-available-for-this-verse') +
                                '</div>');
      return;
    }

    let commentaryHtml = `
      <div class='sword-module commentary module-code-${moduleName.toLowerCase()}' module-context='${moduleName}'>
        <h3>
          <div class='commentary-name'>${moduleInfo.description}</div>
        </h3>
        <div class='commentary-content'>
          ${commentary}
        </div>
      </div>
    `;

    this.renderContentInPanel(commentaryHtml);
    this.attachContentEventListeners();
  }
}

CommentaryPanel.panelDefinition = {
  id: 'commentary-panel',
  featureClass: 'feature-ezraCommentaryPanel',
  init() {
    return new CommentaryPanel();
  },
  event: 'on-commentary-panel-switched',
  title: 'commentary-panel.show-commentaries',
  icon: 'fas fa-comment-alt',
  stylesheet: 'css/commentary_panel.css',
  markup: template.innerHTML
};

module.exports = CommentaryPanel;
