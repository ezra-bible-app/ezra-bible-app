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

/* global iziToast */
const eventController = require('../../../controllers/event_controller.js');
const { html, getPlatform } = require('../../../helpers/ezra_helper.js');
const WordStudyEventHandler = require('./word_study_event_handler.js');
const RobinsonGreekMorphologyParser = require('./robinson_greek_morphology_parser.js');
const PackardGreekMorphologyParser = require('./packard_greek_morphology_parser.js');
const OpenScripturesHebrewMorphologyParser = require('./oshm_morphology_parser.js');
const StrongsOccurrencesHelper = require('./strongs_occurrences_helper.js');
const VinesHelper = require('./vines_helper.js');
const { renderVerseContext, updateVerseContextReference } = require('../verse_context.js');
const lazyLibraryHelper = require('../../../helpers/lazy_library_helper.js');
const quickModuleInstallController = require('../../../controllers/quick_module_install_controller.js');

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

/**
 * The WordStudyPanel component handles all event handling and updates of the
 * word study panel component.
 * 
 * @category Component
 */
class WordStudyPanel {
  constructor() {
    this.wordStudyPanel = $('#word-study-panel');
    this.wordStudyPanelWrapper = $('#word-study-panel-wrapper');
    this.wordStudyPanelHeader = $('#word-study-panel-header');
    this.wordStudyPanelHelp = $('#word-study-panel-help');
    this.wordStudyPanelContent = $('#word-study-panel-content');
    this.wordStudyPanelBreadcrumbs = $('#word-study-panel-breadcrumbs');
    this.wordStudyPanelCopyButton = $('#word-study-panel-copy-button');
    this.wordStudyPanelStack = [];
    this.currentStrongsEntry = null;
    this.currentFirstStrongsEntry = null;
    this.currentAdditionalStrongsEntries = [];
    this.currentLemma = null;
    this.currentMorphMap = {};
    this._strongsInstallInProgress = false;
    this._robinsonMorphologyParser = new RobinsonGreekMorphologyParser();
    this._packardMorphologyParser = new PackardGreekMorphologyParser();
    this._oshmMorphologyParser = new OpenScripturesHebrewMorphologyParser();
    this._occurrencesHelper = new StrongsOccurrencesHelper(this);
    this._vinesHelper = new VinesHelper(this);

    this.wordStudyPanelCopyButton.on('click', (event) => {
      event.preventDefault();
      event.stopPropagation();
      this.handleCopyButtonClick();
    });

    this.wordStudyPanelHelp.on('click', '.install-strongs-button', async () => {
      await this.installMissingStrongsModules();
    });

    this.wordStudyPanel.on('click', 'a[data-word-study-action]', (event) => {
      event.preventDefault();
      const link = event.currentTarget;
      const action = link.getAttribute('data-word-study-action');
      if (action === 'update') {
        this.updateWithKey(decodeURIComponent(link.getAttribute('data-key')));
      } else if (action === 'rewind') {
        this.rewindStack(Number(link.getAttribute('data-count')));
      } else if (action === 'reference') {
        this.openStrongsReference(decodeURIComponent(link.getAttribute('data-key')));
      }
    });

    eventController.subscribe('on-locale-changed', async () => {
      if (this.currentStrongsEntry == null) {
        this.clear();
      } else if (this._contextBookCode) {
        await this.updateVerseContextReference();
      }
    });

    this.wordStudyEventHandler = new WordStudyEventHandler(this);
    this.clear();
  }

  getJsStrongs() {
    return lazyLibraryHelper.get('strongs');
  }

  clear() {
    this._updateSequence = (this._updateSequence || 0) + 1;
    this._contextReferenceSequence = (this._contextReferenceSequence || 0) + 1;
    this._contextBookCode = null;
    this.currentStrongsEntry = null;
    this.wordStudyPanelCopyButton.hide();

    var strongsAvailable = this.wordStudyEventHandler.strongsAvailable;
    var dictionaryInstallStatus = i18n.t("general.installed");
    var dictionaryInstallStatusClass = 'dict-installed';

    if (!strongsAvailable) {
      dictionaryInstallStatus = i18n.t("general.not-installed");
      dictionaryInstallStatusClass = "dict-not-installed";
    }

    this.wordStudyPanelWrapper.find('div').empty();
    this.wordStudyPanelHeader[0].innerHTML = i18n.t("word-study-panel.default-header",
                                                       { interpolation: {escapeValue: false} });

    let helpInstructionPart1 = i18n.t("word-study-panel.help-instruction-part1", {
      install_status_class: dictionaryInstallStatusClass,
      install_status: dictionaryInstallStatus,
      interpolation: {escapeValue: false}
    });

    let helpInstructionPart2 = i18n.t("word-study-panel.help-instruction-part2");
    let helpInstructionPart3 = "";
    let helpInstructionPart4 = "";
   
    if (platformHelper.isCordova()) {
      helpInstructionPart3 = i18n.t("word-study-panel.help-instruction-part3-cordova");
    } else {
      helpInstructionPart3 = i18n.t("word-study-panel.help-instruction-part3");
      helpInstructionPart4 = `<li>${i18n.t("word-study-panel.help-instruction-part4-desktop")}</li>`;
    }
    
    let helpInstruction = html`
      <p>${i18n.t("word-study-panel.help-instruction-intro")}</p>
      <ol>
        <li>${helpInstructionPart1}</li>
        <li>${helpInstructionPart2}</li>
        <li>${helpInstructionPart3}</li>
        ${helpInstructionPart4}
      </ol>
    `;

    this.wordStudyPanelHelp[0].innerHTML = helpInstruction.innerHTML;
    if (this.wordStudyEventHandler.strongsAvailabilityChecked && !strongsAvailable) {
      const button = document.createElement('button');
      button.type = 'button';
      button.className = 'install-strongs-button fg-button ui-corner-all ui-state-default';
      button.textContent = i18n.t('quick-module-install.install-strongs');
      button.disabled = this._strongsInstallInProgress;
      const status = this.wordStudyPanelHelp[0].querySelector('.dict-not-installed');
      const statusGroup = document.createElement('span');
      statusGroup.className = 'strongs-install-status';
      status.parentNode.insertBefore(statusGroup, status);
      statusGroup.appendChild(status);
      const punctuation = statusGroup.nextSibling;
      if (punctuation && punctuation.nodeType === Node.TEXT_NODE && /^[\s.,;:!?]*$/.test(punctuation.textContent)) {
        statusGroup.appendChild(punctuation);
      }
      statusGroup.appendChild(button);
      uiHelper.configureButtonStyles(this.wordStudyPanelHelp[0]);
    }
    this.wordStudyPanelHelp[0].style.display = 'block';
  }

  async installMissingStrongsModules() {
    if (this._strongsInstallInProgress) return;
    this._strongsInstallInProgress = true;
    this.wordStudyPanelHelp.find('.install-strongs-button').prop('disabled', true);
    try {
      const [greek, hebrew] = await Promise.all([
        ipcNsi.greekStrongsAvailable(), ipcNsi.hebrewStrongsAvailable()
      ]);
      if (typeof greek !== 'boolean' || typeof hebrew !== 'boolean') {
        throw new Error('Unable to check Strong\'s dictionary availability');
      }
      const modules = [];
      if (!greek) modules.push({ repository: 'CrossWire', moduleCode: 'StrongsGreek' });
      if (!hebrew) modules.push({ repository: 'CrossWire', moduleCode: 'StrongsHebrew' });
      if (modules.length) await quickModuleInstallController.installModules(modules);
      await this.wordStudyEventHandler.runAvailabilityCheck();
    } catch (error) {
      console.error('Unable to start Strong\'s installation:', error);
      iziToast.error({
        message: error.message === i18n.t('quick-module-install.busy')
          ? i18n.t('quick-module-install.busy') : i18n.t('quick-module-install.start-failed'),
        position: platformHelper.getIziPosition()
      });
    } finally {
      this._strongsInstallInProgress = false;
      this.wordStudyPanelHelp.find('.install-strongs-button').prop('disabled', false);
    }
  }

  async update(strongsEntry, additionalStrongsEntries=[], firstUpdate=false, morphMap={}, wordElement=null) {
    if (strongsEntry == null) {
      return;
    }

    if (!lazyLibraryHelper.get('strongs')) {
      const sequenceBeforeLoading = this._updateSequence;
      await lazyLibraryHelper.load('strongs');
      if (sequenceBeforeLoading !== this._updateSequence) return;
    }

    var jsStrongsEntry = this.getJsStrongs()[strongsEntry.key];
    if (jsStrongsEntry == null) {
      return;
    }

    const updateSequence = this._updateSequence = (this._updateSequence || 0) + 1;

    let contextReferenceUpdate = null;
    if (firstUpdate) {
      this.wordStudyPanelStack = [ strongsEntry.rawKey ];
      this.currentMorphMap = morphMap;
      renderVerseContext(document.getElementById('word-study-panel-verse-context'),
        wordElement && wordElement.closest('.verse-text'), wordElement);
      const verseBox = wordElement && wordElement.closest('.verse-box');
      this._contextBookCode = verseBox && verseBox.getAttribute('verse-bible-book-short');
      this._contextReferenceSequence = (this._contextReferenceSequence || 0) + 1;
      if (this._contextBookCode) {
        contextReferenceUpdate = this.updateVerseContextReference();
      }
    }

    this.currentStrongsEntry = strongsEntry;
    this.currentAdditionalStrongsEntries = additionalStrongsEntries;
    this.currentLemma = jsStrongsEntry.lemma;

    var dictInfoHeader = this.getHeader(strongsEntry);
    this.wordStudyPanelHeader.html(dictInfoHeader);
    this.wordStudyPanelHelp.hide();
    this.wordStudyPanelBreadcrumbs.html(this.getBreadcrumbs(additionalStrongsEntries));

    var morphCode = this.currentMorphMap[strongsEntry.rawKey] || null;
    let [extendedStrongsInfo] = await Promise.all([
      this.getExtendedStrongsInfo(strongsEntry, this.currentLemma, morphCode),
      contextReferenceUpdate
    ]);

    if (updateSequence !== this._updateSequence) {
      return;
    }

    this.wordStudyPanelContent.html(extendedStrongsInfo);
    document.getElementById('word-study-panel-wrapper').scrollTop = 0;

    // Handle sword:// links by attaching click handlers that navigate to the referenced module
    const swordUrlHelper = require('../../../helpers/sword_url_helper.js');
    swordUrlHelper.initSwordUrlLinks(this.wordStudyPanelContent[0], null);

    uiHelper.configureButtonStyles(this.wordStudyPanelContent[0]);

    let moduleInfoButtons = this.wordStudyPanelContent[0].querySelectorAll('.module-info-button');
    moduleInfoButtons.forEach((button) => {
      button.addEventListener('click', (event) => {
        this.handleModuleInfoButtonClick(event);
      });
    });

    let copyDictButtons = this.wordStudyPanelContent[0].querySelectorAll('.copy-dict-button');
    copyDictButtons.forEach((button) => {
      button.addEventListener('click', (event) => {
        this.handleCopyDictButtonClick(event);
      });
    });

    this.wordStudyPanelCopyButton.show();

    this._occurrencesHelper.attachOccurrencesEventHandlers();
    this._vinesHelper.attachVinesEventHandlers();
  }

  async updateVerseContextReference() {
    const sequence = ++this._contextReferenceSequence;
    await updateVerseContextReference(document.getElementById('word-study-panel-verse-context'),
      this._contextBookCode, () => sequence === this._contextReferenceSequence);
  }

  handleCopyButtonClick() {
    const headerText = this.wordStudyPanelHeader[0].innerText;
    const breadcrumbsText = this.wordStudyPanelBreadcrumbs[0].innerText;

    let contentParts = [];
    let contentHtmlParts = [];
    let children = this.wordStudyPanelContent[0].children;

    for (let i = 0; i < children.length; i++) {
      let child = children[i];
      if (child.tagName === 'HR' || child.classList.contains('word-study-links')) {
        continue;
      }
      contentParts.push(child.innerText);
      contentHtmlParts.push(child.outerHTML);
    }

    const contentText = contentParts.join('\n\n');
    const contentHtml = contentHtmlParts.join('<br/><br/>');

    const plainText = `${headerText} - ${breadcrumbsText}\n\n${contentText}`;
    const htmlText = `<b>${headerText} - ${breadcrumbsText}</b><br/><br/>${contentHtml}`;

    getPlatform().copyToClipboard(plainText, htmlText);
    uiHelper.showSuccessMessage(i18n.t('word-study-panel.copy-to-clipboard-success'));
  }

  handleModuleInfoButtonClick(event) {
    let moduleCode = event.target.closest('.module-info-button').getAttribute('module');
    app_controller.info_popup.showAppInfo(moduleCode);
  }

  handleCopyDictButtonClick(event) {
    let section = event.target.closest('.dictionary-section');
    if (section == null) {
      return;
    }

    let titleElement = section.querySelector('.word-study-title');
    let contentElement = section.querySelector('.dictionary-content');

    if (titleElement == null || contentElement == null) {
      return;
    }

    let headerText = this.wordStudyPanelHeader[0].innerText;
    let breadcrumbsText = this.wordStudyPanelBreadcrumbs[0].innerText;
    let shortInfoElement = this.wordStudyPanelContent[0].querySelector('.word-study-title');
    let shortInfoText = shortInfoElement ? shortInfoElement.innerText : '';
    let titleText = titleElement.innerText;
    let contentText = contentElement.innerText;
    let contentHtml = contentElement.innerHTML;

    let plainText = `${headerText} - ${breadcrumbsText}\n${shortInfoText}\n\n${titleText}\n\n${contentText}`;
    let htmlText = `<b>${headerText} - ${breadcrumbsText}</b><br/>${shortInfoText}<br/><br/><b>${titleText}</b><br/><br/>${contentHtml}`;

    getPlatform().copyToClipboard(plainText, htmlText);
    uiHelper.showSuccessMessage(i18n.t('word-study-panel.copy-dict-entry-to-clipboard-success'));
  }

  getAlternativeStrongsLink(strongsKey) {
    var currentLink = `<a href="#" data-word-study-action="update" data-key="${encodeURIComponent(strongsKey)}">${strongsKey}</a>`;
    return currentLink;
  }

  getBreadCrumbEntry(strongsEntry) {
    var breadCrumbEntry = "";

    if (strongsEntry.rawKey == this.currentStrongsEntry.rawKey) {
      breadCrumbEntry = this.currentStrongsEntry.rawKey;
    } else {
      breadCrumbEntry = this.getAlternativeStrongsLink(strongsEntry.rawKey);
    }

    return breadCrumbEntry;
  }

  getAdditionalStrongsEntryLinks(additionalStrongsEntries) {
    var additionalStrongsLinks = "";

    if (additionalStrongsEntries.length > 0) {
      for (var i = 0;  i < additionalStrongsEntries.length; i++) {
        additionalStrongsLinks += ' | ';

        var breadCrumbEntry = this.getBreadCrumbEntry(additionalStrongsEntries[i]);

        if (this.wordStudyPanelStack.length == 1) {
          breadCrumbEntry = "<b>" + breadCrumbEntry + "</b>";
        }

        additionalStrongsLinks += breadCrumbEntry;
      }
    }

    return additionalStrongsLinks;
  }

  getBreadcrumbs(additionalStrongsEntries=[]) {
    var crumbArray = [];
    var additionalStrongsLinks = this.getAdditionalStrongsEntryLinks(additionalStrongsEntries);

    for (var i = 0; i < this.wordStudyPanelStack.length; i++) {
      let currentCrumb;
      if (i < this.wordStudyPanelStack.length - 1) {
        const currentRewindNumber = this.wordStudyPanelStack.length - i - 1;
        currentCrumb = `<a href="#" data-word-study-action="rewind" data-count="${currentRewindNumber}">`;

        if (i == 0) {
          currentCrumb += this.currentFirstStrongsEntry.rawKey;
        } else {
          currentCrumb += this.wordStudyPanelStack[i];
        }

        currentCrumb += "</a>";
      } else {
        if (this.wordStudyPanelStack[i] == this.currentStrongsEntry.rawKey) {
          currentCrumb = "<b>" + this.wordStudyPanelStack[i] + "</b>";
        } else {
          currentCrumb = "<b>" + this.getAlternativeStrongsLink(this.wordStudyPanelStack[i]) + "</b>";
        }
      }

      if (i == 0 && this.wordStudyPanelStack.length == 1) {
        currentCrumb += additionalStrongsLinks;
      }

      crumbArray.push(currentCrumb);
    }

    return crumbArray.join(' &rarr; ');
  }

  async rewindStack(rewindNumber) {
    for (var i = 0; i < rewindNumber; i++) {
      this.wordStudyPanelStack.pop();

      var key = null;

      if (this.wordStudyPanelStack.length >= 2) {
        key = this.wordStudyPanelStack[this.wordStudyPanelStack.length - 1];
      } else {
        key = this.currentFirstStrongsEntry.rawKey;
      }

      this.currentStrongsEntry = await this.wordStudyEventHandler.getStrongsEntryWithRawKey(key);
      this.currentLemma = this.getJsStrongs()[this.currentStrongsEntry.key].lemma;
    }

    await this.update(this.currentStrongsEntry, this.currentAdditionalStrongsEntries);
  }

  async updateWithKey(strongsKey, firstUpdate=false) {
    var strongsEntry = await this.wordStudyEventHandler.getStrongsEntryWithRawKey(strongsKey);

    if (strongsEntry == null) {
      console.log("WordStudyPanel.updateWithKey: Got null strongsEntry for key " + strongsKey);
      console.log("Cannot update dict info box!");
      return;
    }

    // Remove existing entries from wordStudyPanelStack
    while (this.wordStudyPanelStack.length > 1) {
      this.wordStudyPanelStack.pop();
    }

    await this.update(strongsEntry, this.currentAdditionalStrongsEntries, firstUpdate);
  }

  getHeader(strongsEntry) {
    var infoHeader = "";
    var languageDict;

    if (strongsEntry.key[0] == 'G') {
      languageDict = i18n.t('word-study-panel.greek-dict');
    } else {
      languageDict = i18n.t('word-study-panel.hebrew-dict');
    }

    infoHeader += "<b>" + languageDict + "</b>";
    return infoHeader;
  }

  getShortInfo(strongsEntry, lemma) {
    return `${strongsEntry.transcription} &mdash; ${strongsEntry.phoneticTranscription} &mdash; ${lemma}`;
  }

  getBlueletterLink(strongsEntry) {
    var bible = app_controller.tab_controller.getTab().getBibleTranslationId();

    var blueLetterTranslations = ['KJV', 'NASB', 'ASV', 'WEB'];
    if (!blueLetterTranslations.includes(bible)) {
      bible = 'KJV';
    } else if (bible === 'NASB') {
      bible = 'NASB20'; // There are two versions NASB1995 and NASB2020 on BLB
    }


    var blueLetterLink = `https://www.blueletterbible.org/lang/lexicon/lexicon.cfm?Strongs=${strongsEntry.key}&t=${bible}`;
    var blueLetterLinkText = i18n.t("word-study-panel.open-in-blueletter");
    var htmlBlueLetterLink = `<a class='external' href='${blueLetterLink}'>${blueLetterLinkText}</a>`;
    return htmlBlueLetterLink;
  }

  async getStrongsReferenceTableRow(strongsReference, isLastRow=false) {
    var referenceTableRow = "";
    var referenceKey = strongsReference.key;
    var referenceStrongsEntry = null;

    try {
      referenceStrongsEntry = await ipcNsi.getStrongsEntry(referenceKey);
    } catch (e) {
      console.log("WordStudyPanel.getStrongsReferenceTableRow: Could not get strongs entry for key " + referenceKey);
      return null;
    }
    
    var jsStrongsEntry = this.getJsStrongs()[referenceKey];
    if (jsStrongsEntry == null) {
      return null;
    }

    var referenceStrongsLemma = jsStrongsEntry.lemma;

    var referenceLink = `<a href="#" data-word-study-action="reference" data-key="${encodeURIComponent(referenceKey)}">${referenceKey}</a>`;
    var trClass = (isLastRow ? "" : "class='td-underline'");

    referenceTableRow += "<tr + " + trClass + ">" +
                         "<td>" + referenceLink + "</td>" + 
                         "<td>" + referenceStrongsEntry.transcription + "</td>" +
                         "<td>" + referenceStrongsEntry.phoneticTranscription + "</td>" + 
                         "<td>" + referenceStrongsLemma + "</td>" +
                         "</tr>";

    return referenceTableRow;
  }

  async getExtendedStrongsInfo(strongsEntry, lemma, morphCode=null) {

    let lang = "";
    let moduleCode = "";

    if (strongsEntry.key[0] == 'G') {
      lang = 'GREEK';
      moduleCode = 'StrongsGreek';
    } else if (strongsEntry.key[0] == 'H') {
      lang = 'HEBREW';
      moduleCode = 'StrongsHebrew';
    }

    let extraDictContent = await this.getExtraDictionaryContent(lang, strongsEntry);
    let vinesContent = await this._vinesHelper.getVinesContent(strongsEntry);
    let relatedStrongsContent = await this.getRelatedStrongsContent(strongsEntry.references);
    
    const moduleInfoButtonTitle = i18n.t('menu.show-module-info');
    let moduleInfoButton = this.getModuleInfoButton(moduleInfoButtonTitle, moduleCode);

    let copyDictButton = this.getCopyDictButton();

    let morphologyHtml = this.getMorphologyHtml(morphCode);

    let occurrencesHtml = await this._occurrencesHelper.getOccurrencesHtml(strongsEntry);

    let extendedStrongsInfo = `
      <div class='bold word-study-title'>${this.getShortInfo(strongsEntry, lemma)}</div>
      <p class='dictionary-content word-study-links'>${this.getBlueletterLink(strongsEntry)}</p>
      ${morphologyHtml}
      ${extraDictContent}
      ${vinesContent}
      <div class='dictionary-section'>
        <div class='bold word-study-title' style='margin-bottom: 1em'>Strong's
        ${moduleInfoButton}
        ${copyDictButton}
        </div>
        <div class='strongs-definition dictionary-content'>${strongsEntry.definition}</div>
      </div>
      ${occurrencesHtml}
      ${relatedStrongsContent}`;

    return extendedStrongsInfo;
  }

  getMorphologyHtml(morphCode) {
    if (!morphCode) {
      return '';
    }

    var code, parsed;

    if (morphCode.startsWith('robinson:')) {
      code = morphCode.slice('robinson:'.length);
      parsed = this._robinsonMorphologyParser.parse(code);
    } else if (morphCode.startsWith('packard:')) {
      code = morphCode.slice('packard:'.length);
      parsed = this._packardMorphologyParser.parse(code);
    } else if (morphCode.startsWith('oshm:')) {
      code = morphCode.slice('oshm:'.length);
      parsed = this._oshmMorphologyParser.parse(code);
    } else {
      return '';
    }

    return `
      <hr/>
      <div class='bold word-study-title' style='margin-bottom: 0.5em'>${i18n.t('word-study-panel.morphology')} (${code})</div>
      <div class='dictionary-content'>${parsed.readable}</div>`;
  }

  async getRelatedStrongsContent(strongsReferences) {
    if (!strongsReferences.length) {
      return '';
    }

    var relatedStrongsRows = (await Promise.all(strongsReferences.map(async (ref, i) => {
      const isLast = i == (strongsReferences.length - 1);
      return await this.getStrongsReferenceTableRow(ref, isLast);
    }))).join('');

    const relatedStrongsContent = `
      <hr/>
      <div class='bold word-study-title'>${i18n.t("word-study-panel.related-strongs")}</div>
      <div class='dictionary-content'>
        <table class="strongs-refs">
        ${relatedStrongsRows}
        </table>
      </div>`;

    return relatedStrongsContent;
  }

  async openStrongsReference(key) {
    if (key == "" || key == null) {
      return;
    } else {
      try {
        var previousIndex = this.wordStudyPanelStack.length - 2;
        var previousKey = null;

        if (previousIndex == 0) {
          if (this.currentFirstStrongsEntry != null) {
            previousKey = this.currentFirstStrongsEntry.rawKey;
          }
        } else {
          previousKey = this.wordStudyPanelStack[previousIndex];
        }

        if (this.wordStudyPanelStack.length >= 2 && previousKey == key) {

          // If the last element of the stack is the one that we want to navigate to ... just pop the stack
          this.rewindStack(1);

        } else {
          // Otherwise push on the stack

          var strongsEntry = await this.wordStudyEventHandler.getStrongsEntryWithRawKey(key);

          if (strongsEntry == null) {
            console.log("WordStudyPanel.openStrongsReference: Got null strongsEntry for key " + key);
            console.log("Cannot update dictionary panel!");
            return;
          }

          if (this.wordStudyPanelStack.length == 1) {
            this.currentFirstStrongsEntry = this.currentStrongsEntry;
          }

          this.wordStudyPanelStack.push(key);
          await this.update(strongsEntry, this.currentAdditionalStrongsEntries);
        }
      } catch (e) {
        console.log(e);
      }
    }
  }

  async getAllExtraDictModules(lang='GREEK') {
    var dictModules = await ipcNsi.getAllLocalModules('DICT');
    var filteredDictModules = [];
    var excludeList = [ 'StrongsGreek', 'StrongsHebrew', 'Vines' ];

    dictModules.forEach((module) => {
      var hasStrongsKeys = false;

      if (lang == 'GREEK') {
        hasStrongsKeys = module.hasGreekStrongsKeys;
      } else if (lang == 'HEBREW') {
        hasStrongsKeys = module.hasHebrewStrongsKeys;
      }

      if (hasStrongsKeys && !excludeList.includes(module.name)) {
        filteredDictModules.push(module);
      }
    });

    return filteredDictModules;
  }

  async getExtraDictionaryContent(lang='GREEK', strongsEntry) {
    let extraDictModules = await this.getAllExtraDictModules(lang);
    let extraDictContent = "<hr></hr>";

    const moduleInfoButtonTitle = i18n.t('menu.show-module-info');

    for (let i = 0; i < extraDictModules.length; i++) {
      let dict = extraDictModules[i];
      let currentDictContent = await this.getDictionaryEntry(dict.name, strongsEntry);

      if (currentDictContent != undefined) {
        currentDictContent = currentDictContent.trim();
        let moduleInfoButton = this.getModuleInfoButton(moduleInfoButtonTitle, dict.name);
        let copyDictButton = this.getCopyDictButton();

        let dictHeader = `
          <div class='dictionary-section'>
            <div class='bold' style='margin-bottom: 1em'>
              <span class='word-study-title'>${dict.description}</span>
              ${moduleInfoButton}
              ${copyDictButton}
            </div>
            <div class='dictionary-content'>${currentDictContent}</div>
          </div>
          <hr></hr>
        `;

        extraDictContent += dictHeader;
      }
    }

    return extraDictContent;
  }

  getModuleInfoButton(moduleInfoButtonTitle, moduleCode) {
    return `
      <div class='module-info-button fg-button ui-corner-all ui-state-default ui-state-default'
            i18n='[title]menu.show-module-info' title='${moduleInfoButtonTitle}' module='${moduleCode}'>
        <i class='fas fa-info'></i>
      </div>
    `;
  }

  getCopyDictButton() {
    let copyDictButtonTitle = i18n.t('word-study-panel.copy-dict-entry-to-clipboard');
    return `
      <div class='copy-dict-button fg-button ui-corner-all ui-state-default'
            title='${copyDictButtonTitle}'>
        <i class='fas fa-copy copy-icon'></i>
      </div>
    `;
  }

  async getDictionaryEntry(moduleCode, strongsEntry) {
    // We first try to fetch the dictionary entry by using the rawKey
    var currentDictContent = await ipcNsi.getRawModuleEntry(moduleCode, strongsEntry.rawKey.slice(1));

    // If the first attempt returned undefined we try again.
    // This time we try to fetch the dictionary entry by slicing off the first character of the Strong's key.
    if (currentDictContent == undefined) {
      currentDictContent = await ipcNsi.getRawModuleEntry(moduleCode, strongsEntry.key.slice(1));
    }

    // If the second attempt returned undefined we try again.
    // This time with the full Strong's key (including H or G as first character)
    if (currentDictContent == undefined) {
      currentDictContent = await ipcNsi.getRawModuleEntry(moduleCode, strongsEntry.key);
    }

    if (currentDictContent != undefined) {
      // Rename the title element, since this otherwise replaces the Window title
      currentDictContent = currentDictContent.replace(/<title>/g, "<entryTitle>");
      currentDictContent = currentDictContent.replace(/<\/title>/g, "</entryTitle>");
    }

    return currentDictContent;
  }
}

WordStudyPanel.panelDefinition = {
  id: 'word-study-panel',
  featureClass: 'feature-ezraWordStudy',
  init() {
    return new WordStudyPanel();
  },
  event: 'on-word-study-panel-switched',
  title: 'bible-browser.show-wordstudy',
  icon: 'fa fa-scroll',
  markup: template.innerHTML
};

module.exports = WordStudyPanel;
