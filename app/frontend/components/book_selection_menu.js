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

const eventController = require('../controllers/event_controller.js');
const cacheController = require('../controllers/cache_controller.js');
const swordModuleHelper = require('../helpers/sword_module_helper.js');

/**
 * The BookSelectionMenu component implements all event handling for the book selection menu.
 * 
 * @category Component
 */
class BookSelectionMenu {
  constructor() {
    this.book_menu_is_opened = false;
    this.init_completed = false;
    this.recentPassagesKey = 'recentPassages';
    this.chapterMenuOpenedFromBookMenu = false;
    this.inlineMenuVersion = 0;
    this.inlineMenuRevision = 0;

    // NOTE: init() is invoked explicitly from startup.initApplication (before the
    // on-startup-completed event is published) so that the book menu is usable
    // from cache without having to wait for SWORD/DB initialization, which on
    // Cordova may run deferred via on-startup-completed subscribers.
  }

  getBookSelectionMenuList() {
    return document.getElementById('book-selection-menu-book-list');
  }

  /**
   * Removes transient availability and selection state before reusing cached menu markup.
   *
   * @param {HTMLElement} menuBookList - The root element containing the book menu lists.
   */
  sanitizeBookSelectionMenuState(menuBookList) {
    if (menuBookList == null) {
      return;
    }

    const transientClasses = [
      'book-available',
      'book-unavailable',
      'book-selected'
    ];

    const bookLinks = menuBookList.querySelectorAll('li');

    for (let i = 0; i < bookLinks.length; i++) {
      bookLinks[i].classList.remove(...transientClasses);
    }

    const apocryphalBookList = menuBookList.querySelector('.apocryphal-books');

    if (apocryphalBookList != null) {
      apocryphalBookList.style.display = '';
      apocryphalBookList.style.removeProperty('--apocryphal-book-rows');
      apocryphalBookList.style.removeProperty('--apocryphal-book-rows-mobile');
    }
  }

  /**
   * Refreshes the menu for the current tab and reapplies the current-book highlight when applicable.
   *
   * @param {number|undefined} tabIndex - The tab to sync against, or the active tab if omitted.
   * @param {string|undefined} moduleCode - An optional module code to use instead of the tab translation.
   */
  async syncCurrentBookMenuState(tabIndex=undefined, moduleCode=undefined) {
    await this.updateAvailableBooks(tabIndex, moduleCode);

    const currentTab = app_controller.tab_controller.getTab(tabIndex);

    if (currentTab == null) {
      return;
    }

    const textType = currentTab.getTextType();

    if (textType == 'book') {
      this.highlightCurrentlySelectedBookInMenu(tabIndex);
    } else {
      this.clearSelectedBookInMenu();
    }
  }

  async init() {
    if (this.init_completed) return;

    const menuBookList = this.getBookSelectionMenuList();
    menuBookList.addEventListener('click', app_controller.handleBodyClick);

    var cachedHtml = await cacheController.getCachedItem('bookSelectionMenuCache');

    if (cachedHtml) {
      const cachedMenu = document.createElement('div');
      cachedMenu.innerHTML = cachedHtml;
      const bookLinks = menuBookList.querySelectorAll('.book-list-column a[href]');
      const cachedBooks = new Set(Array.from(cachedMenu.querySelectorAll('.book-list-column a[href]'), link => link.getAttribute('href')));
      if (Array.from(bookLinks).every(link => cachedBooks.has(link.getAttribute('href')))) {
        menuBookList.innerHTML = cachedHtml;
        this.sanitizeBookSelectionMenuState(menuBookList);
      } else {
        cachedHtml = null;
      }
    }

    if (!cachedHtml) {
      console.log("Localizing book selection menu ...");
      await this.localizeBookSelectionMenu();
    }

    document.getElementById('bookMenuBackButton').addEventListener('click', () => {
      setTimeout(() => { this.hideBookMenu(); }, 100);
    });

    this.initLinks();
    this.subscribeForEvents();
    await this.renderRecentPassages(); // Render recent passages on initialization
    this.init_completed = true;

    // Now that initialization is complete, enable the book selection button
    // (it was kept disabled during startup to prevent clicks before the menu is ready).
    await this.enableBookSelectButtonIfTranslationsAvailable();

    // Unblock the rest of the verse-list menu and hide the text loading indicator.
    // We intentionally wait for the BookSelectionMenu to be initialized (rather
    // than only for SWORD) so that the menu is fully functional before the user
    // can interact with it. We do NOT wait for the database initialization to
    // complete here.
    document.body.classList.remove('startup-in-progress');
    uiHelper.hideTextLoadingIndicator();

    await this.refreshInlineMenus();
  }

  async enableBookSelectButtonIfTranslationsAvailable() {
    try {
      const bibleTranslations = await ipcNsi.getAllLocalModuleIds('BIBLE');
      if (bibleTranslations != null && bibleTranslations.length > 0) {
        $('.book-select-button').removeClass('ui-state-disabled');
      }
    } catch (e) {
      console.warn("Could not enable book selection button after init:", e);
    }
  }

  initLinks(menuElement=this.getBookSelectionMenuList(), targetTab=null, inlineMenu=null) {
    var menu = $(menuElement);
    var links = menu.find('a');

    for (var i = 0; i < links.length; i++) {
      var current_link = $(links[i]);

      current_link.click((event) => {
        event.preventDefault();
        event.stopPropagation();

        var current_link_href = $(event.target).attr('href');
        var current_book_title = $(event.target).html();
        var current_reference_book_title = $(event.target).attr('book-name');

        this.selectBibleBook(current_link_href, current_book_title, current_reference_book_title, null, true, targetTab, inlineMenu);
      });
    }
  }

  subscribeForEvents() {
    eventController.subscribe('on-translation1-changed', async () => {
      await this.syncCurrentBookMenuState();
      await this.refreshInlineMenus();
    });

    eventController.subscribe('on-translation-added', async (moduleCode) => {
      const bibleModules = await ipcNsi.getAllLocalModuleIds('BIBLE');

      if (bibleModules.length == 1) { // First Bible module added. In this case we need to update the book list
        await this.syncCurrentBookMenuState(undefined, moduleCode);
      }
      await this.refreshInlineMenus();
    });

    eventController.subscribe('on-tab-selected', async (tabIndex) => {
      var metaTab = app_controller.tab_controller.getTab(tabIndex);

      if (metaTab != null && metaTab.selectCount >= 2) {
        // Only perform the following action from the 2nd select (The first is done when the tab is created)
        this.clearSelectedBookInMenu();
      }

      await this.syncCurrentBookMenuState(tabIndex);
      await this.refreshInlineMenus();
    });

    eventController.subscribe('on-tab-added', async () => {
      this.clearSelectedBookInMenu();
      await this.refreshInlineMenus();
    });

    eventController.subscribe('on-locale-changed', async () => {
      await this.localizeBookSelectionMenu();
      await this.syncCurrentBookMenuState();
      await this.renderRecentPassages();
      await this.refreshInlineMenus(true);
    });

    eventController.subscribeMultiple(['on-tab-controller-loaded', 'on-tab-removed', 'on-translation-removed', 'on-all-translations-removed', 'on-bible-text-loaded', 'on-startup-completed'], async () => {
      await this.refreshInlineMenus();
    });
  }

  async refreshInlineMenus(rebuild=false) {
    if (!this.init_completed) {
      return;
    }

    const version = ++this.inlineMenuVersion;
    if (rebuild) {
      this.inlineMenuRevision++;
    }
    // Both the options menu and the Cordova SWORD backend can initialize later.
    if (!app_controller.optionsMenu._bookMenuInEmptyTabsOption ||
        (window.cordovaSwordReady && !window.swordInitialized)) {
      return;
    }
    const revision = this.inlineMenuRevision;
    const tabs = app_controller.tab_controller.getAllTabs();
    const enabled = app_controller.optionsMenu._bookMenuInEmptyTabsOption.isChecked;

    for (const tab of tabs) {
      const tabElement = document.getElementById(tab.elementId);
      const container = tabElement && tabElement.querySelector('.inline-book-menu');
      if (!container) {
        continue;
      }

      const translationId = tab.getBibleTranslationId();
      if (!enabled || tab.getTextType() != null || !translationId) {
        container.style.display = 'none';
        container.classList.remove('select-chapter');
        container.replaceChildren();
        delete container.translationId;
        delete container.menuRevision;
        continue;
      }

      if (container.menuRevision === revision && container.translationId === translationId && container.childElementCount > 0) {
        container.style.display = '';
        continue;
      }

      container.style.display = 'none';
      container.classList.remove('select-chapter');
      const list = this.getBookSelectionMenuList().cloneNode(true);
      list.removeAttribute('id');
      list.className = 'inline-book-list';
      const backButton = list.querySelector('#bookMenuBackButton');
      if (backButton) {
        backButton.parentElement.remove();
      }
      this.sanitizeBookSelectionMenuState(list);
      await this.updateAvailableBooksForList(list, translationId);
      if (version !== this.inlineMenuVersion) {
        return;
      }

      const chapterList = document.createElement('div');
      chapterList.className = 'inline-book-chapters';
      this.initLinks(list, tab, container);
      await this.renderRecentPassages(list, tab, container);
      if (version !== this.inlineMenuVersion || !container.isConnected ||
          !app_controller.tab_controller.getAllTabs().includes(tab) ||
          tab.getTextType() != null || tab.getBibleTranslationId() !== translationId ||
          !app_controller.optionsMenu._bookMenuInEmptyTabsOption.isChecked) {
        return;
      }
      container.replaceChildren(list, chapterList);
      container.translationId = translationId;
      container.menuRevision = revision;
      container.style.display = '';
    }
  }

  async localizeBookSelectionMenu() {
    const menuBookList = this.getBookSelectionMenuList();
    var aElements = menuBookList.querySelectorAll('a');

    // Collect all books and fetch all localized names in a single batch IPC call
    var booksToTranslate = [];
    for (var i = 0; i < aElements.length; i++) {
      var currentBook = aElements[i];
      var bookCode = currentBook.getAttribute('href');
      var longTitle = currentBook.getAttribute('book-name');

      if (bookCode != null && longTitle != null) {
        booksToTranslate.push({ shortTitle: bookCode, longTitle: longTitle });
      }
    }

    var bookTranslations = {};
    if (booksToTranslate.length > 0) {
      bookTranslations = await ipcGeneral.getBookNames(booksToTranslate);

      // Reset bookTranslations if it is undefined or null
      if (!bookTranslations) {
        bookTranslations = {};
      }
    }

    // Update the DOM in one pass using the pre-fetched translations
    for (var i = 0; i < aElements.length; i++) {
      var currentBook = aElements[i];
      var bookCode = currentBook.getAttribute('href');

      if (bookCode != null && bookTranslations[bookCode] != null) {
        currentBook.textContent = bookTranslations[bookCode];
      }
    }

    this.sanitizeBookSelectionMenuState(menuBookList);

    var html = menuBookList.innerHTML;
    await cacheController.setCachedItem('bookSelectionMenuCache', html);
  }

  async updateAvailableBooks(tabIndex=undefined, moduleCode=undefined) {
    var currentTab = app_controller.tab_controller.getTab(tabIndex);

    if (currentTab != null) {
      var currentBibleTranslationId = currentTab.getBibleTranslationId();

      if (moduleCode !== undefined) {
        currentBibleTranslationId = moduleCode;
      }

      await this.updateAvailableBooksForList(this.getBookSelectionMenuList(), currentBibleTranslationId);
    }
  }

  async updateAvailableBooksForList(menuBookList, currentBibleTranslationId) {
    var moduleHasApocryphalBooks = await swordModuleHelper.moduleHasApocryphalBooks(currentBibleTranslationId);

    if (currentBibleTranslationId != null) {
      const books = await ipcNsi.getBookList(currentBibleTranslationId);
      if (books == null) {
        return;
      }
      let bookLinks = menuBookList.querySelectorAll('li');

      for (let i = 0; i < bookLinks.length; i++) {
        let currentBookLink = bookLinks[i];

        if (currentBookLink.getAttribute('class') != null) {
          let currentBook = currentBookLink.getAttribute('class').split(' ')[0];
          let currentBookId = currentBook.split('-')[1];

          if (books.includes(currentBookId)) {
            currentBookLink.classList.remove('book-unavailable');
            currentBookLink.classList.add('book-available');
          } else {
            currentBookLink.classList.add('book-unavailable');
            currentBookLink.classList.remove('book-available');
          }
        }
      }
    }

    let apocryphalBookList = menuBookList.querySelector('.apocryphal-books');

    if (apocryphalBookList != null) {
      if (moduleHasApocryphalBooks) {
        const availableBooks = apocryphalBookList.querySelectorAll('li.book-available').length;
        apocryphalBookList.style.setProperty('--apocryphal-book-rows', Math.max(14, availableBooks));
        apocryphalBookList.style.setProperty('--apocryphal-book-rows-mobile', Math.max(7, Math.ceil(availableBooks / 2)));
        apocryphalBookList.style.display = '';
      } else {
        apocryphalBookList.style.display = 'none';
      }
    }
  }

  isInTabMenuValid(targetTab, inlineMenu, translationId) {
    return inlineMenu && inlineMenu.isConnected &&
      app_controller.optionsMenu._bookMenuInEmptyTabsOption.isChecked &&
      app_controller.tab_controller.getTab() === targetTab &&
      targetTab.getTextType() == null &&
      targetTab.getBibleTranslationId() === translationId;
  }

  /**
   * Selects a Bible book and optionally a chapter.
   *
   * @param {string} bookCode - The short code of the book (e.g., "Gen" for Genesis).
   * @param {string} bookTitle - The localized title of the book.
   * @param {string} referenceBookTitle - The reference title of the book.
   * @param {number|null} currentChapter - The chapter to load (default is null).
   * @param {boolean} interactive - Whether the selection is interactive.
   * @param {Tab|null} targetTab - The originating tab for an inline menu.
   * @param {HTMLElement|null} inlineMenu - The originating inline menu.
   * @returns {Promise<void>}
   */
  async selectBibleBook(bookCode, bookTitle, referenceBookTitle, currentChapter = null, interactive=true, targetTab=null, inlineMenu=null) {
    const tab = targetTab || app_controller.tab_controller.getTab();
    const translationId = tab.getBibleTranslationId();
    const secondTranslationId = tab.getSecondBibleTranslationId();
    if (targetTab && !this.isInTabMenuValid(targetTab, inlineMenu, translationId)) {
      return;
    }
    if (!targetTab) {
      this.currentBibleTranslationId = translationId;
      this.currentSecondBibleTranslationId = secondTranslationId;
    }

    if (translationId == null) {
      return;
    }

    if (window.Sentry != null) {
      Sentry.addBreadcrumb({
        category: "app",
        message: `Selected book ${bookCode} using translation ${translationId}`,
        level: "info",
      });
    }

    var books = await ipcNsi.getBookList(translationId);
    if (books == null || !books.includes(bookCode)) {
      return;
    }

    const selectChapterBeforeLoading = app_controller.optionsMenu._selectChapterBeforeLoadingOption;
    const bookChapterCount = await ipcNsi.getBookChapterCount(translationId, bookCode);
    if (targetTab && !this.isInTabMenuValid(targetTab, inlineMenu, translationId)) {
      return;
    }

    if ((selectChapterBeforeLoading.isChecked || currentChapter != null) && bookChapterCount > 1 && interactive) {
      if (targetTab) {
        await this.loadChapterList(bookChapterCount, currentChapter, inlineMenu, targetTab, {
          bookCode, bookTitle, referenceBookTitle, translationId, secondTranslationId
        });
        return;
      }
      const bookMenu = document.getElementById('book-selection-menu');
      bookMenu.classList.add('select-chapter');

      this.currentBookCode = bookCode;
      this.currentBookTitle = bookTitle;
      this.currentReferenceBookTitle = referenceBookTitle;

      // Remember whether the chapter menu was opened from the book menu
      this.chapterMenuOpenedFromBookMenu = this.book_menu_is_opened;

      await this.loadChapterList(bookChapterCount, currentChapter);
    } else {
      const instantLoad = await app_controller.translation_controller.isInstantLoadingBook(
        translationId,
        secondTranslationId,
        bookCode
      );

      if (targetTab && !this.isInTabMenuValid(targetTab, inlineMenu, translationId)) {
        return;
      }
      const chapterToLoad = currentChapter || 1; // Use the selected chapter or default to 1
      const loaded = await app_controller.text_controller.loadBook(
        bookCode,
        bookTitle,
        referenceBookTitle,
        instantLoad,
        chapterToLoad,
        true,
        targetTab,
        inlineMenu
      );

      // Update recent passages with the correct chapter
      if (loaded !== false) {
        await this.updateRecentPassages(bookCode, chapterToLoad);
        await require('../controllers/bible_sync_controller.js').sendNavigation(bookCode, chapterToLoad, null, translationId);
      }
    }
  }

  async loadChapterList(bookChapterCount, currentChapter=null, inlineMenu=null, targetTab=null, details=null) {
    var menuChapterList = inlineMenu ? inlineMenu.querySelector('.inline-book-chapters') : document.getElementById('book-selection-menu-chapter-list');
    const bookTitle = details ? details.bookTitle : this.currentBookTitle;
    if (inlineMenu) {
      inlineMenu.classList.add('select-chapter');
    }
    menuChapterList.innerHTML = `
      <div class="mobileButtonNavigation" style="margin-top: 1em; justify-content: center;">
        <button ${inlineMenu ? '' : 'id="chapterMenuBackButton"'} class="chapter-menu-back-button button" style="font-size: 0.9em">
          <i class="fas fa-angles-left"></i>
          <span i18n="general.back"></span>
        </button>
      </div>

      <h2></h2>
      <div class="chapter-list-chapters" ${inlineMenu ? '' : 'id="chapter-list-chapters"'}></div>
    `;
    menuChapterList.querySelector('h2').textContent = bookTitle;

    $(menuChapterList).localize();

    var chapters = menuChapterList.querySelector('.chapter-list-chapters');

    // Handle back button: close chapter list and optionally reopen book menu
    var chapterMenuBackButton = menuChapterList.querySelector('.chapter-menu-back-button');
    chapterMenuBackButton.addEventListener('click', (event) => {
      event.preventDefault();
      event.stopPropagation();

      var bookMenu = inlineMenu || document.getElementById('book-selection-menu');
      bookMenu.classList.remove('select-chapter');

      if (!inlineMenu && !this.chapterMenuOpenedFromBookMenu) {
        // Close book menu completely
        this.hideBookMenu(true);
      }
    });

    for (let c = 1; c <= bookChapterCount; c++) {
      let newLink = document.createElement('a');
      newLink.href = c;
      newLink.innerText = c;

      if (currentChapter != null && c == currentChapter) {
        newLink.setAttribute('class', 'current-chapter');
      }
      
      chapters.appendChild(newLink);

      newLink.addEventListener('click', async (event) => {
        event.preventDefault();
        event.stopPropagation();

        const selectedChapter = parseInt(event.target.getAttribute('href'));
        const translationId = details ? details.translationId : this.currentBibleTranslationId;
        const secondTranslationId = details ? details.secondTranslationId : this.currentSecondBibleTranslationId;
        const bookCode = details ? details.bookCode : this.currentBookCode;
        const instantLoad = await app_controller.translation_controller.isInstantLoadingBook(translationId, secondTranslationId, bookCode);

        if (targetTab && !this.isInTabMenuValid(targetTab, inlineMenu, translationId)) {
          return;
        }
        const loaded = await app_controller.text_controller.loadBook(
          bookCode,
          details ? details.bookTitle : this.currentBookTitle,
          details ? details.referenceBookTitle : this.currentReferenceBookTitle,
          instantLoad,
          selectedChapter,
          true,
          targetTab,
          inlineMenu
        );

        // Update recent passages with the correct chapter
        if (loaded !== false) {
          await this.updateRecentPassages(bookCode, selectedChapter);
          await require('../controllers/bible_sync_controller.js').sendNavigation(bookCode, selectedChapter, null, translationId);
        }
      });
    }
  }

  hideBookMenu(force=false) {
    if (this.book_menu_is_opened || force) {
      document.getElementById('app-container').classList.remove('fullscreen-menu');

      var bookMenu = document.querySelector('#app-container #book-selection-menu');
      bookMenu.style.display = 'none';
      bookMenu.classList.remove('select-chapter');
      this.book_menu_is_opened = false;

      if (app_controller.getCurrentVerseListMenu() != null) {
        var currentVerseListMenu = app_controller.getCurrentVerseListMenu()[0];
        var bookButton = currentVerseListMenu.querySelector('.book-select-button');
        bookButton.classList.remove('ui-state-active');
      }
    
      this.chapterMenuOpenedFromBookMenu = false;
    }
  }

  async handleBookMenuClick(event) {
    if ($('.book-select-button').hasClass('ui-state-disabled')) {
      return;
    }

    if (event != null) {
      event.stopPropagation();
    }

    if (this.book_menu_is_opened) {
      app_controller.handleBodyClick();
    } else {
      app_controller.hideAllMenus();
      await this.syncCurrentBookMenuState();
      
      var currentVerseListMenu = app_controller.getCurrentVerseListMenu();
      var book_button = currentVerseListMenu.find('.book-select-button');
      var menu = $('#app-container').find('#book-selection-menu');

      document.getElementById('app-container').classList.add('fullscreen-menu');

      uiHelper.showButtonMenu(book_button, menu);

      this.book_menu_is_opened = true;
    }
  }

  async openBookChapterList(bookCode, currentChapter) {
    let bookLongTitle = await ipcDb.getBookLongTitle(bookCode);
    let bookTitleTranslation = await ipcDb.getBookTitleTranslation(bookCode);

    await this.handleBookMenuClick();
    this.chapterMenuOpenedFromBookMenu = false;
    this.book_menu_is_opened = false;
    await this.selectBibleBook(bookCode, bookTitleTranslation, bookLongTitle, currentChapter);
  }

  highlightCurrentlySelectedBookInMenu(tabIndex=undefined) {
    var currentTab = app_controller.tab_controller.getTab(tabIndex);
    
    if (currentTab != null) {
      var bookCode = currentTab.getBook();
      if (bookCode != null) {
        this.highlightSelectedBookInMenu(bookCode);
      }
    }
  }

  clearSelectedBookInMenu() {
    // Remove highlighting for previously selected book
    var selectedBook = document.getElementsByClassName('book-selected');
    if (selectedBook.length > 0) {
      selectedBook[0].classList.remove('book-selected');
    }
  }

  highlightSelectedBookInMenu(bookCode) {
    this.clearSelectedBookInMenu();
    
    // Highlight the newly selected book
    var bookId = '.book-' + bookCode;
    document.getElementById('book-selection-menu-book-list').querySelector(bookId).classList.add('book-selected');
  }

  async getLocalizedBookNames() {
    const bookElements = document.querySelectorAll('#book-selection-menu-book-list a');
    const localizedBookNames = {};

    bookElements.forEach((element) => {
      const shortTitle = element.getAttribute('href');
      const localizedTitle = element.textContent;
      localizedBookNames[shortTitle] = localizedTitle;
    });

    return localizedBookNames;
  }

  async renderRecentPassages(menuBookList=this.getBookSelectionMenuList(), targetTab=null, inlineMenu=null) {
    const recentPassages = await ipcSettings.get(this.recentPassagesKey, []);
    const recentPassagesContainer = menuBookList.querySelector('.recently-opened-passages ul');
    const recentPassagesSection = menuBookList.querySelector('.recently-opened-passages');

    if (recentPassagesSection == null || recentPassagesContainer == null) {
      console.warn('Could not render recent passages: section markup is unavailable.');
      return;
    }

    if (!recentPassages) {
      return;
    }

    if (recentPassages && recentPassages.length <= 1) {
      recentPassagesSection.style.display = 'none'; // Hide if no entries or only one entry
      return;
    }

    recentPassagesSection.style.display = 'block'; // Show if there are entries
    recentPassagesContainer.innerHTML = '';

    // Retrieve localized book names
    const localizedBookNames = await this.getLocalizedBookNames();

    // Exclude the most recent entry (first in the list)
    recentPassages.slice(1).forEach((passage) => {
      const [bookCode, chapter] = passage.split(' ');
      const displayText = chapter
        ? `${localizedBookNames[bookCode] || bookCode} ${chapter}`
        : localizedBookNames[bookCode] || bookCode; // Include chapter if present

      const listItem = document.createElement('li');
      listItem.className = 'recent-passage';
      listItem.setAttribute('passage', passage);
      listItem.textContent = displayText;

      listItem.addEventListener('click', async () => {
        let bookLongTitle = await ipcDb.getBookLongTitle(bookCode);
        let bookTitleTranslation = await ipcDb.getBookTitleTranslation(bookCode);
        this.selectBibleBook(bookCode, bookTitleTranslation, bookLongTitle, chapter ? parseInt(chapter) : null, false, targetTab, inlineMenu);
      });

      recentPassagesContainer.appendChild(listItem);
    });
  }

  async updateRecentPassages(bookCode, chapter) {
    const passage = `${bookCode} ${chapter}`;
    let recentPassages = await ipcSettings.get(this.recentPassagesKey, []);

    // Remove any existing passage with the same book code
    recentPassages = recentPassages.filter((item) => !item.startsWith(`${bookCode} `));

    // Add the new passage to the beginning
    recentPassages.unshift(passage);

    // Ensure the list does not exceed the maximum
    const maxEntries = platformHelper.isMobile() ? 4 : 10;
    recentPassages = recentPassages.slice(0, maxEntries);

    // Save updated list to settings
    await ipcSettings.set(this.recentPassagesKey, recentPassages);

    // Re-render the recent passages
    await this.renderRecentPassages();
    await this.refreshInlineMenus(true);
  }
}

module.exports = BookSelectionMenu;