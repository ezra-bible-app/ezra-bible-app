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

const Mousetrap = require('mousetrap');
const eventController = require('../../../controllers/event_controller.js');
const verseListController = require('../../../controllers/verse_list_controller.js');
const lazyLibraryHelper = require('../../../helpers/lazy_library_helper.js');

/**
 * The WordStudyEventHandler handles functionality for the lookup of dictionary information based on Strong's keys.
 * It handles the mouse move events when the user is hovering individual words in the text while holding SHIFT.
 * It handles the state of the word study panel.
 * 
 * The registry-owned word study panel creates and exposes this handler.
 * 
 * @category Component
 */
class WordStudyEventHandler {
  constructor(wordStudyPanel) {
    this._isDictionaryOpen = false;
    this._currentStrongsIds = null;
    this._currentWordElement = null;
    this._wordInfoRequestId = 0;
    /**@type {HTMLElement} */
    this._currentVerseText = null;
    this.strongsBox = $('#strongs-box');
    this.shiftKeyPressed = false;
    this.strongsAvailable = false;
    this.strongsAvailabilityChecked = false;
    this._wordStudyPanel = wordStudyPanel;
    this._lastSelection = null;
    this._hoverLockedVerseText = null;

    this.bindEvents();
    this.runAvailabilityCheck();
    this.featureObserver = new MutationObserver(() => {
      if (!document.documentElement.classList.contains('feature-ezraWordStudy')) {
        this._wordInfoRequestId++;
        this.hideStrongsBox(true);
        this.removeHighlight();
        this._currentWordElement = null;
        this._hoverLockedVerseText = null;
      }
    });
    this.featureObserver.observe(document.documentElement, { attributes: true, attributeFilter: ['class'] });
  }

  bindEvents() {
    // The selectable overlay can trigger mouseleave while the pointer is still inside the verse.
    document.addEventListener('mousemove', (event) => {
      if (this._hoverLockedVerseText == null) return;

      const bounds = this._hoverLockedVerseText.getBoundingClientRect();
      if (event.clientX < bounds.left || event.clientX >= bounds.right ||
          event.clientY < bounds.top || event.clientY >= bounds.bottom) {
        this._hoverLockedVerseText = null;
      }
    }, true);

    Mousetrap.bind('shift', () => {
      this.shiftKeyPressed = true;
    });

    $(document).on('keyup', (e) => {
      if (e.key == 'Shift') {
        this.shiftKeyPressed = false;
        this.removeHighlight();
      }
    });

    this.strongsBox.bind('mouseout', () => {
      this.hideStrongsBox();
    });

    document.body.addEventListener('touchmove', () => {
      this.hideStrongsBox();
    });

    window.addEventListener('scroll', () => {
      this.hideStrongsBox();
    });

    window.addEventListener('selectionchange', () => {
      const selection = window.getSelection();
      let textSelected = selection && selection.rangeCount > 0 && !selection.isCollapsed;

      if (textSelected) {
        this.hideStrongsBox();
      }
    });

    eventController.subscribeMultiple(['on-dictionary-added', 'on-dictionary-removed'], () => {
      return this.runAvailabilityCheck();
    });

    eventController.subscribe('on-bible-text-loaded', (context) => {
      return this.bindAfterBibleTextLoaded(context.tabIndex);
    });

    eventController.subscribe('on-tab-selected', () => {
      this.hideStrongsBox();
    });

    eventController.subscribe('on-word-study-panel-fullscreen-entered', () => {
      this.hideStrongsBox();
    });

    eventController.subscribe('on-tab-search-results-available', async () => {
      // We need to re-initialize the Strong's event handlers, because the search function rewrote the verse html elements
      await this.initMouseMoveOnWElements();
    });

    eventController.subscribe('on-tab-search-reset', async () => {
      // We need to re-initialize the Strong's event handlers, because the search function rewrote the verse html elements
      await this.initMouseMoveOnWElements();
    });

    eventController.subscribe('on-word-study-panel-switched', isOpen => {
      this._isDictionaryOpen = isOpen;

      if (isOpen) {
        if (this._lastSelection != null) {
          this.highlightStrongsFromSelection(this._lastSelection);
        }
      } else {
        this.hideStrongsBox(true);
        this.removeHighlight();
      }
    });

    eventController.subscribe('on-verses-selected', (selectionDetails) => {
      this._lastSelection = selectionDetails;
      this.removeHighlight();
      this.highlightStrongsFromSelection(selectionDetails);
    });
  }

  getJsStrongs() {
    return lazyLibraryHelper.get('strongs');
  }

  async runAvailabilityCheck() {
    var oldStatus = this.strongsAvailable;
    const wasChecked = this.strongsAvailabilityChecked;
    this.strongsAvailable = await ipcNsi.strongsAvailable();
    this.strongsAvailabilityChecked = true;

    if (this.strongsAvailable != oldStatus || (!wasChecked && this._wordStudyPanel.currentStrongsEntry == null)) {
      this._wordStudyPanel.clear();
    }
  }

  hideStrongsBox(removeHl=false) {
    if (this._currentWordElement != null && removeHl) {
      this._currentWordElement.removeClass('strongs-hl');
    }

    this.strongsBox.hide();
  }

  clearInfoBox() {
    this._wordStudyPanel.clear();
  }

  async bindAfterBibleTextLoaded(tabIndex=undefined) {
    var currentTab = app_controller.tab_controller.getTab(tabIndex);
    if (currentTab == null) {
      return;
    }
    
    const currentBibleTranslationId = currentTab.getBibleTranslationId();
    const secondBibleTranslationId = currentTab.getSecondBibleTranslationId();
    const swordModuleHelper = require('../../../helpers/sword_module_helper.js');

    const firstTranslationHasStrongs = await swordModuleHelper.moduleHasStrongs(currentBibleTranslationId);
    const secondTranslationHasStrongs = await swordModuleHelper.moduleHasStrongs(secondBibleTranslationId);

    if (!firstTranslationHasStrongs && !secondTranslationHasStrongs) { 
      return;
    }
    
    if (platformHelper.isElectron()) {
      /**@type {HTMLElement}*/
      const currentVerseListFrame = verseListController.getCurrentVerseListFrame(tabIndex)[0];
      const verseTextElements = currentVerseListFrame.querySelectorAll('.verse-text');

      for (let i = 0; i < verseTextElements.length; i++) {
        let verseElement = verseTextElements[i];

        verseElement.addEventListener('mousemove', (event) => {
          if (!document.documentElement.classList.contains('feature-ezraWordStudy')) return;
          var currentTab = app_controller.tab_controller.getTab();
          currentTab.tab_search.blurInputField();
          this.highlightStrongsInVerse(verseElement);
        });

        // The selectable overlay can intercept mouseup and prevent a click event.
        verseElement.addEventListener('mousedown', (event) => {
          if (!this._isDictionaryOpen || !this.strongsAvailable ||
              !document.documentElement.classList.contains('feature-ezraWordStudy') || event.button !== 0 ||
              (!this.shiftKeyPressed && !this.currentVerseSelected(verseElement.closest('.verse-text-container')))) {
            return;
          }

          const wordElement = event.target.closest('w');

          if (wordElement != null && this.getStrongsIdsFromWordElement(wordElement).length > 0) {
            this._hoverLockedVerseText = verseElement;
          }
        });

        verseElement.addEventListener('click', (event) => {
          if (!document.documentElement.classList.contains('feature-ezraWordStudy')) return;
          event.preventDefault();
          event.stopPropagation();
        });
      }
    }

    this.initMouseMoveOnWElements(tabIndex);
  }

  initMouseMoveOnWElements(tabIndex=undefined) {
    /**@type {HTMLElement}*/
    const currentVerseListFrame = verseListController.getCurrentVerseListFrame(tabIndex)[0];

    if (currentVerseListFrame != null) {
      const wElements = currentVerseListFrame.querySelectorAll('w');

      for (let i = 0; i < wElements.length; i++) {
        let wElement = wElements[i];

        wElement.classList.remove('strongs-hl');

        wElement.addEventListener('mousemove', async (e) => {
          if (!document.documentElement.classList.contains('feature-ezraWordStudy')) return;
          let currentTab = app_controller.tab_controller.getTab();
          currentTab.tab_search.blurInputField();

          if (platformHelper.isCordova() || this._hoverLockedVerseText !== wElement.closest('.verse-text')) {
            await this._handleMouseMove(e);
          }
        });

        this.initStrongsSup(wElement);
      }
    }
  }

  initStrongsForContainer(container) {
    if (container == null) {
      return;
    }

    let wElements = container.querySelectorAll('w');
    wElements.forEach(wElement => {
      this.initStrongsSup(wElement);
    });
  }

  initStrongsSup(wElement) {
    if (!wElement.classList.contains('strongsInitDone')) {
      let strongsIds = this.getStrongsIdsFromWordElement(wElement);
      for (let i = strongsIds.length - 1; i >= 0; i--) {
        let strongsSup = document.createElement('sup');
        strongsSup.classList.add('strongs');
        strongsSup.innerText = strongsIds[i];
        wElement.insertAdjacentElement('afterend', strongsSup);
      }

      wElement.classList.add('strongsInitDone');
    }
  }

  async getStrongsEntryWithRawKey(rawKey, normalizedKey=undefined) {
    if (normalizedKey == undefined) {
      normalizedKey = this.getNormalizedStrongsId(rawKey);
    }

    var strongsEntry = null;

    try {
      strongsEntry = await ipcNsi.getStrongsEntry(normalizedKey);
      //console.log(normalizedKey, strongsEntry);
      if (!strongsEntry.key) {
        throw(new Error());
      }

      strongsEntry['rawKey'] = rawKey;
    } catch (e) {
      console.log("WordStudyEventHandler.getStrongsEntryWithRawKey: Got exception when getting strongs entry for key " + normalizedKey);
    }

    return strongsEntry;
  }

  /**
   * 
   * @param {HTMLElement} wordElement element to extract Strongs Numbers from
   * @returns {Array} an array of Strongs Ids or an empty array 
   */
  getStrongsIdsFromWordElement(wordElement) {
    let strongsIds = [];

    if (wordElement) {
      wordElement.classList.forEach(cls => {
        if (cls.startsWith('strong:')) {
          let strongsId = cls.slice(7);

          // In some translations like the KJV, the Hebrew Strong's id markup in the text contains
          // leading zeros in front of the actual Strong's number. Here we check for that
          // condition and fix the strongsId accordingly.
          if (strongsId.startsWith('H0')) {
            strongsId = strongsId.replace('H0', 'H');
          }

          strongsIds.push(strongsId);
        }
      });
    }

    return strongsIds;
  }

  getNormalizedStrongsId(strongsId) {
    if (strongsId == undefined) {
      return undefined;
    }

    var strongsNumber = parseInt(strongsId.substring(1));
    strongsId = strongsId[0] + strongsNumber;
    return strongsId;
  }

  isValidStrongsKey(strongsKey) {
    return strongsKey in this.getJsStrongs();
  }

  async showWordInfo(strongsIds, showStrongsBox=true, morphEntries=[], wordElement=null) {
    if (!document.documentElement.classList.contains('feature-ezraWordStudy')) return;
    const requestId = ++this._wordInfoRequestId;
    var normalizedStrongsIds = [];

    if (!lazyLibraryHelper.get('strongs')) {
      await lazyLibraryHelper.load('strongs');
      if (requestId !== this._wordInfoRequestId) return;
    }

    for (var i = 0; i < strongsIds.length; i++) {
      var normalizedStrongsId = this.getNormalizedStrongsId(strongsIds[i]);
      normalizedStrongsIds.push(normalizedStrongsId);

      if (!this.isValidStrongsKey(normalizedStrongsId)) {
        console.log(normalizedStrongsId + " is not a valid Strong's key! Issue with rawKey " + strongsIds[i] + "?");
        return;
      }
    }

    var lemma = this.getJsStrongs()[normalizedStrongsIds[0]].lemma;
    var strongsShortInfo = lemma;

    try {
      var shortInfos = [];
      var firstStrongsEntry = null;
      var additionalStrongsEntries = [];

      for (let i = 0; i < normalizedStrongsIds.length; i++) {
        var strongsEntry = await this.getStrongsEntryWithRawKey(strongsIds[i], normalizedStrongsIds[i]);

        if (i == 0) {
          firstStrongsEntry = strongsEntry;
        } else {
          additionalStrongsEntries.push(strongsEntry);
        }

        var currentShortInfo = strongsEntry.rawKey + ": " + strongsEntry.transcription + " &mdash; " + strongsShortInfo;
        shortInfos.push(currentShortInfo);
      }

      if (requestId !== this._wordInfoRequestId ||
          !document.documentElement.classList.contains('feature-ezraWordStudy')) {
        return;
      }

      if (shortInfos.length > 1) {
        strongsShortInfo = "<table>";

        for (let i = 0; i < shortInfos.length; i++) {
          strongsShortInfo += "<tr>";
          strongsShortInfo += "<td>" + shortInfos[i].split(":")[0] + ":</td>";
          strongsShortInfo += "<td style='text-align: left;'>" + shortInfos[i].split(":")[1] + "</td>";
          strongsShortInfo += "</tr>";
        }

        strongsShortInfo += "</table>";

      } else {
        strongsShortInfo = shortInfos[0];
      }

      this.strongsBox.html(strongsShortInfo);

      var morphMap = {};
      for (let i = 0; i < strongsIds.length; i++) {
        if (morphEntries[i]) {
          morphMap[strongsIds[i]] = morphEntries[i];
        }
      }

      this._wordStudyPanel.update(firstStrongsEntry, additionalStrongsEntries, true, morphMap, wordElement);
    } catch (e) {
      console.log(e);
    }

    if (requestId === this._wordInfoRequestId &&
        document.documentElement.classList.contains('feature-ezraWordStudy') &&
        this._currentWordElement != null) {
      this._currentWordElement.bind('mouseout', () => {
        if (!this.shiftKeyPressed) {
          this.hideStrongsBox();
        }
      });

      if (showStrongsBox && !document.body.classList.contains('tool-panel-fullscreen')) {
        this.strongsBox.show().position({
          my: "bottom",
          at: "center top",
          of: this._currentWordElement
        });
      }
    }
  }

  currentVerseSelected(verseText) {
    if (verseText == null) {
      return false;
    } else {
      return verseText.classList.contains('ui-selected');
    }
  }

  async _handleMouseMove(event) {
    if (!this._isDictionaryOpen || !document.documentElement.classList.contains('feature-ezraWordStudy')) {
      return;
    }

    // We do not handle mouse move for verses that are not selected, unless the shift key is pressed.
    if (!this.shiftKeyPressed && !this.currentVerseSelected(event.target.closest('.verse-text-container'))) {
      return;
    }

    await this._handleWord(event.currentTarget);
  }

  async _handleWord(wordElement) {
    if (this.strongsAvailable) {
      var strongsIds = this.getStrongsIdsFromWordElement(wordElement);

      var morphEntries = [];
      var morphAttr = wordElement.getAttribute('morph');
      if (morphAttr) {
        morphEntries = morphAttr.split(' ');
      }
      
      if (this._currentWordElement != null && 
          this._currentWordElement[0] == wordElement) {
        return;
      }

      this._currentStrongsIds = strongsIds;

      if (this._currentWordElement != null) {
        this._currentWordElement.removeClass('strongs-hl');
      }
        
      this._currentWordElement = $(wordElement);

      if (strongsIds.length > 0) {
        this._currentWordElement.addClass('strongs-hl');    
        this.strongsBox.css({
          'fontSize': this._currentWordElement.css('fontSize')
        });

        await this.showWordInfo(strongsIds, true, morphEntries, wordElement);
      }
    }
  }

  highlightStrongsFromSelection(selectionDetails) {
    if (selectionDetails == null || selectionDetails.selectedElements == null) {
      return;
    }
    
    if (selectionDetails.selectedElements.length == 1) {
      this.highlightStrongsInVerse(selectionDetails.selectedElements[0], true);
    }
  }

  highlightStrongsInVerse(verseTextElement, force=false) {
    if (!this._isDictionaryOpen || !document.documentElement.classList.contains('feature-ezraWordStudy')) {
      return;
    }

    if (!force && !this.shiftKeyPressed && !this.currentVerseSelected(verseTextElement)) {
      return;
    }

    if (this._currentVerseText != null) {
      this._currentVerseText.classList.remove('strongs-current-verse');
    }

    this._currentVerseText = verseTextElement;
    this._currentVerseText.classList.add('strongs-current-verse');
  }

  removeHighlight() {
    if (this._currentVerseText) {
      this._currentVerseText.classList.remove('strongs-current-verse');
    }
  }

  logDoubleStrongs() {
    var currentVerseList = verseListController.getCurrentVerseList();
    var currentWElements = currentVerseList.find('w');

    for (var i = 0; i < currentWElements.length; i++) {
      var el = currentWElements[i];
      var strongWord = $(el).text();
      var currentVerseBox = $(el).closest('.verse-box');
      var reference = currentVerseBox.find('.verse-reference-content').text();
      var classData = $(el).prop('class');

      var classes = classData.split(' ');
      if (classes.length > 1) {
        console.log(reference + ' | ' + strongWord + ' | ' + classData);
      }
    }
  }
}

module.exports = WordStudyEventHandler;