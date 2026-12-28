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

const TabSearch = require('../components/tab_search/tab_search.js');
const verseListController = require('../controllers/verse_list_controller.js');
const PlatformHelper = require('../../lib/platform_helper.js');
const platformHelper = new PlatformHelper();

/**
 * Mutable UI state for one Bible tab. A tab may display a book, tagged
 * verses, module-search results, or cross references, as indicated by
 * `textType` (`book`, `tagged_verses`, `search_results`, or `xrefs`).
 *
 * The controller owns transitions between these modes: setters update only
 * their documented fields and do not clear all state from the previous mode.
 * The model also tracks translation IDs, search settings, navigation
 * position, and cached rendered HTML. Fields are public because tab
 * persistence and controllers also read and update them directly.
 *
 * TabController saves a shallow copy, replacing the non-serializable
 * `tab_search` with null and adding cached HTML. `fromJsonObject` restores
 * those properties and recreates the tab search UI; it does not validate the
 * saved object.
 *
 * @category UI Model
 */
class Tab {
  /**
   * @param {?string} [defaultBibleTranslationId] - Initial translation ID
   * @param {boolean} [interactive=true] - Whether the user added the tab
   */
  constructor(defaultBibleTranslationId, interactive=true) {
    this.elementId = null;
    this.book = null;
    this.previousBook = null;
    this.bookTitle = null;
    this.chapter = null;
    this.referenceBookTitle = null;
    this.tagIdList = "";
    this.tagTitleList = "";
    this.taggedVersesTitle = null;
    this.searchTerm = null;
    this.searchResults = null;
    this.searchResultsInTab = false;
    this.searchResultsDisplayMode = platformHelper.isCordova() ? 'popup' :
      (platformHelper.isElectron() ? 'new-tab' : 'current-tab');
    this.searchOptions = {};
    this.searchScopeBookCode = null;
    this.searchScopeBookTitle = null;
    this.searchCancelled = false;
    this.xrefs = null;
    this.referenceVerseElementId = null;
    this.xrefTitle = null;
    this.textType = null;
    this.previousTextType = null;
    this.lastHighlightedNavElementIndex = null;
    this.bibleTranslationId = defaultBibleTranslationId;
    this.secondBibleTranslationId = null;
    this.selectCount = 0;
    this.addedInteractively = interactive;
    this.cachedText = null;
    this.cachedReferenceVerse = null;
    this.location = null;
    this.headersLoaded = false;
  }

  /**
   * A tab is valid when it has a translation and a non-null book, search term
   * or cross-reference value, or a tag ID list other than the empty string.
   * This checks stored values, not whether they match the current text type.
   *
   * @returns {boolean}
   */
  isValid() {
    return this.getBibleTranslationId() != null &&
           (this.getBook() != null ||
            this.getTagIdList() != "" ||
            this.getSearchTerm() != null ||
            this.getXrefs() != null);
  }

  /**
   * Return the title for the current text type, or an empty string for an
   * unrecognized type. Search titles are localized at the time of this call.
   *
   * @returns {?string}
   */
  getTitle() {
    var tabTitle = "";

    if (this.textType == 'book') {
      tabTitle = this.bookTitle;
    } else if (this.textType == 'tagged_verses') {
      tabTitle = this.getTaggedVersesTitle();
    } else if (this.textType == 'search_results') {
      tabTitle = this.getSearchTabTitle(this.searchTerm);
    } else if (this.textType == 'xrefs') {
      tabTitle = this.getXrefTitle();
    }

    return tabTitle;
  }

  getTaggedVersesTitle() {
    return this.taggedVersesTitle;
  }

  /**
   * @param {string} searchTerm
   * @returns {string} Localized search label followed by the search term
   */
  getSearchTabTitle(searchTerm) {
    return i18n.t("menu.search") + ": " + searchTerm;
  }

  /**
   * Set the book and its displayed/reference titles and optional chapter.
   * Saves the old book as `previousBook` and clears stored search results.
   *
   * @param {?string} bookCode
   * @param {?string} bookTitle
   * @param {?string} referenceBookTitle
   * @param {number|string} [chapter]
   */
  setBook(bookCode, bookTitle, referenceBookTitle, chapter=undefined) {
    this.previousBook = this.book;
    this.searchResults = null;
    this.book = bookCode;
    this.bookTitle = bookTitle;
    this.referenceBookTitle = referenceBookTitle;
    this.chapter = chapter;
  }

  getBook() {
    return this.book;
  }

  /**
   * Return the current book code, tag title list, search term, or cross
   * references according to `textType`; return null for other types.
   *
   * @returns {*} The stored content identifier or null
   */
  getContentId() {
    var contentId = null;

    switch (this.textType) {
      case 'book':
        contentId = this.book;
        break;
      
      case 'tagged_verses':
        contentId = this.tagTitleList;
        break;

      case 'search_results':
        contentId = this.searchTerm;
        break;
      
      case 'xrefs':
        contentId = this.xrefs;
        break;
    }

    return contentId;
  }

  setPreviousBook(previousBook) {
    this.previousBook = previousBook;
  }

  getPreviousBook() {
    return this.previousBook;
  }

  /**
   * Compare the current book and primary translation with their previous
   * values. The previous translation is set by `setBibleTranslationId` or
   * during restoration; it is not initialized by the constructor.
   *
   * @returns {boolean}
   */
  isBookChanged() {
    return this.book != this.previousBook || this.bibleTranslationId != this.previousBibleTranslationId;
  }

  isBookUnchanged() {
    return !this.isBookChanged();
  }

  getBookTitle() {
    return this.bookTitle;
  }

  getChapter() {
    return this.chapter;
  }

  setChapter(chapter) {
    this.chapter = chapter;
  }

  getReferenceBookTitle() {
    return this.referenceBookTitle;
  }

  /**
   * Set the tag ID list and clear stored search results.
   * @param {?string} tagIdList
   */
  setTagIdList(tagIdList) {
    this.searchResults = null;
    this.tagIdList = tagIdList;
  }

  getTagIdList() {
    return this.tagIdList;
  }

  /**
   * Set the tag title list and clear stored search results.
   * @param {string} tagTitleList
   */
  setTagTitleList(tagTitleList) {
    this.searchResults = null;
    this.tagTitleList = tagTitleList;
  }

  /** @returns {string} The stored tag title list; `index` is ignored. */
  // eslint-disable-next-line no-unused-vars
  getTagTitleList(index=undefined) {
    return this.tagTitleList;
  }

  setTaggedVersesTitle(taggedVersesTitle) {
    this.taggedVersesTitle = taggedVersesTitle;
  }

  setSearchTerm(searchTerm) {
    this.searchTerm = searchTerm;
  }

  getSearchTerm() {
    return this.searchTerm;
  }

  /**
   * Store module-search results and mark them as not yet displayed in the tab.
   * @param {*} searchResults
   */
  setSearchResults(searchResults) {
    this.searchResults = searchResults;
    this.searchResultsInTab = false;
  }

  getSearchResults() {
    return this.searchResults;
  }

  setSearchResultsInTab(searchResultsInTab) {
    this.searchResultsInTab = searchResultsInTab;
  }

  getSearchResultsInTab() {
    return this.searchResultsInTab;
  }

  setSearchResultsDisplayMode(displayMode) {
    this.searchResultsDisplayMode = displayMode;
  }

  /**
   * @returns {string} Stored mode, falling back to `current-tab` when falsy
   */
  getSearchResultsDisplayMode() {
    return this.searchResultsDisplayMode || 'current-tab';
  }

  /**
   * Update the module-search options retained for this tab.
   * @param {string} searchType
   * @param {string} searchScope
   * @param {boolean} caseSensitive
   * @param {boolean} wordBoundaries
   * @param {boolean} extendedVerseBoundaries
   */
  setSearchOptions(searchType, searchScope, caseSensitive, wordBoundaries, extendedVerseBoundaries) {
    this.searchOptions['searchType'] = searchType;
    this.searchOptions['searchScope'] = searchScope;
    this.searchOptions['caseSensitive'] = caseSensitive;
    this.searchOptions['wordBoundaries'] = wordBoundaries;
    this.searchOptions['extendedVerseBoundaries'] = extendedVerseBoundaries;
  }

  getSearchOptions() {
    return this.searchOptions;
  }

  /**
   * Store the book used when the module-search scope is the current book.
   * @param {?string} bookCode
   * @param {?string} bookTitle
   */
  setSearchScopeBook(bookCode, bookTitle) {
    this.searchScopeBookCode = bookCode;
    this.searchScopeBookTitle = bookTitle;
  }

  getSearchScopeBookCode() {
    return this.searchScopeBookCode;
  }

  getSearchScopeBookTitle() {
    return this.searchScopeBookTitle;
  }

  setSearchCancelled(searchCancelled) {
    this.searchCancelled = searchCancelled;
  }

  isSearchCancelled() {
    return this.searchCancelled;
  }

  /**
   * Set cross references and clear stored search results.
   * @param {*} xrefs - Cross-reference data or null
   */
  setXrefs(xrefs) {
    this.searchResults = null;
    this.xrefs = xrefs;
  }

  getXrefs() {
    return this.xrefs;
  }

  setReferenceVerseElementId(referenceVerseElementId) {
    this.referenceVerseElementId = referenceVerseElementId;
  }

  getReferenceVerseElementId() {
    return this.referenceVerseElementId;
  }

  setXrefTitle(xrefTitle) {
    this.xrefTitle = xrefTitle;
  }

  getXrefTitle() {
    return this.xrefTitle;
  }

  /**
   * Record the old text type before setting the new one. Other content
   * fields are not reset.
   * @param {?string} textType
   */
  setTextType(textType) {
    this.previousTextType = this.textType;
    this.textType = textType;
  }

  getTextType() {
    return this.textType;
  }

  getPreviousTextType() {
    return this.previousTextType;
  }

  hasTextTypeChanged() {
    return this.textType != this.previousTextType;
  }

  getLastHighlightedNavElementIndex() {
    return this.lastHighlightedNavElementIndex;
  }

  /**
   * Record the current primary translation as previous before replacing it.
   * @param {?string} bibleTranslationId
   */
  setBibleTranslationId(bibleTranslationId) {
    this.previousBibleTranslationId = this.bibleTranslationId;
    this.bibleTranslationId = bibleTranslationId;
  }

  getBibleTranslationId() {
    return this.bibleTranslationId;
  }

  setSecondBibleTranslationId(secondBibleTranslationId) {
    this.secondBibleTranslationId = secondBibleTranslationId;
  }

  getSecondBibleTranslationId() {
    return this.secondBibleTranslationId;
  }

  getCachedText() {
    return this.cachedText;
  }

  /**
   * Whether the current mode represents a verse list. Tagged verses require a
   * non-null tag ID list (which may be empty); cross references require
   * non-null xrefs; search results need no additional value.
   * @returns {boolean}
   */
  isVerseList() {
    return this.textType == 'tagged_verses' && this.tagIdList != null ||
           this.textType == 'search_results' ||
           this.textType == 'xrefs' && this.xrefs != null;
  }

  isNew() {
    return this.textType == null;
  }

  isBook() {
    return this.textType == 'book';
  }

  hasReferenceVerse() {
    return this.getReferenceVerseElementId() != null;
  }

  getLocation() {
    return this.location;
  }

  /**
   * Store the scroll-restoration location supplied by the tab controller.
   * @param {*} value - Scroll position, anchor, `top`, or null
   */
  setLocation(value) {
    this.location = value;
  }

  /**
   * Create and initialize the in-tab search UI for the given verse-list frame.
   * This requires the corresponding tab DOM to exist.
   * @param {number} [tabIndex] - Defaults to the current tab
   */
  initTabSearch(tabIndex=undefined) {
    var verseListFrame = verseListController.getCurrentVerseListFrame(tabIndex);

    this.tab_search = new TabSearch();
    this.tab_search.init(
      verseListFrame.parent(),
      '.tab-search',
      '.tab-search-input',
      '.tab-search-occurances',
      '.tab-search-previous',
      '.tab-search-next',
      '.tab-search-is-case-sensitive',
      '.tab-search-word-boundaries',
      '.tab-search-type',
    );
  }
}

/**
 * Restore saved properties onto a new Tab, recreate its in-tab search UI, and
 * set the previous translation to the restored primary translation. The caller
 * is responsible for validation and ensuring the tab DOM exists.
 *
 * @param {Object} jsonObject - Saved tab properties
 * @param {number} tabIndex - Index used to locate the verse-list frame
 * @returns {Tab}
 */
Tab.fromJsonObject = function(jsonObject, tabIndex) {
  var tab = new Tab();

  Object.assign(tab, jsonObject);
  tab.initTabSearch(tabIndex);
  tab.previousBibleTranslationId = tab.bibleTranslationId;

  return tab;
};

module.exports = Tab;