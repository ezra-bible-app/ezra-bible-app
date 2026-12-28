/* This file is part of Ezra Bible App.
   Copyright (C) 2026 Ezra Bible App Development Team <contact@ezrabibleapp.net>
   Licensed under the GNU General Public License, version 2 or later. */

jest.mock('../tool_panel/tool_panels.js', () => ({ getInstance: jest.fn() }));

const toolPanels = require('../tool_panel/tool_panels.js');
const NavigationPane = require('../navigation_pane.js');
const verseListController = require('../../controllers/verse_list_controller.js');
const swordModuleHelper = require('../../helpers/sword_module_helper.js');

describe('chapter tag indicators', () => {
  let pane;
  let tagPanel;
  let navigation;
  let currentTab;
  let navigationView;

  beforeEach(() => {
    navigation = document.createElement('div');
    navigation.innerHTML = '<i class="tag-indicator" id="tag-indicator-chapter-1"></i><i class="tag-indicator" id="tag-indicator-chapter-2"></i><i class="tag-indicator" id="tag-indicator-chapter-3"></i>';
    pane = Object.create(NavigationPane.prototype);
    navigationView = [navigation];
    navigationView.show = jest.fn();
    pane.getCurrentNavigationPane = () => navigationView;
    pane.platformHelper = { isMobile: jest.fn().mockReturnValue(false) };
    pane.deferredTagIndicatorPanes = new WeakSet();
    pane.deferredChapterPanes = new WeakSet();
    tagPanel = {
      tagGroupUsed: jest.fn().mockReturnValue(false),
      currentTagGroupId: 7,
      tag_store: { getTagGroupMemberIds: jest.fn().mockResolvedValue([2, 3]) }
    };
    toolPanels.getInstance.mockReturnValue(tagPanel);
    currentTab = {
      getBibleTranslationId: () => 'module',
      getBook: () => 'book',
      getTextType: () => 'book',
      getTagTitleList: () => null,
      getXrefs: () => null,
      getChapter: () => 1,
      isBookUnchanged: jest.fn().mockReturnValue(false)
    };
    window.app_controller = {
      tab_controller: { getTab: () => currentTab },
      optionsMenu: {
        _tagGroupFilterOption: { isChecked: false },
        _bookChapterNavOption: { isChecked: true }
      }
    };
    window.ipcDb = {
      getBibleBook: jest.fn().mockResolvedValue({ id: 4 }),
      getBookTaggedChapters: jest.fn().mockResolvedValue([1, 3])
    };
    window.ipcNsi = { getBookChapterCount: jest.fn().mockResolvedValue(3) };
  });

  afterEach(() => {
    delete window.app_controller;
    delete window.ipcDb;
    delete window.ipcNsi;
    delete window.i18n;
    jest.restoreAllMocks();
  });

  it('updates indicators from distinct chapters without a group filter', async () => {
    await pane.updateChapterTagIndicators(0);
    expect(ipcDb.getBookTaggedChapters).toHaveBeenCalledWith(4, null);
    expect([...navigation.children].map(element => element.style.visibility)).toEqual(['visible', 'hidden', 'visible']);
  });

  it('passes selected group members to the query', async () => {
    tagPanel.tagGroupUsed.mockReturnValue(true);
    app_controller.optionsMenu._tagGroupFilterOption.isChecked = true;
    ipcDb.getBookTaggedChapters.mockResolvedValue([2]);
    await pane.updateChapterTagIndicators(0);
    expect(tagPanel.tag_store.getTagGroupMemberIds).toHaveBeenCalledWith(7);
    expect(ipcDb.getBookTaggedChapters).toHaveBeenCalledWith(4, [2, 3]);
    expect([...navigation.children].map(element => element.style.visibility)).toEqual(['hidden', 'visible', 'hidden']);
  });

  it('hides indicators when the book is absent from the database', async () => {
    ipcDb.getBibleBook.mockResolvedValue(null);
    await pane.updateChapterTagIndicators(0);
    expect(ipcDb.getBookTaggedChapters).not.toHaveBeenCalled();
    expect([...navigation.children].map(element => element.style.visibility)).toEqual(['hidden', 'hidden', 'hidden']);
  });

  it('defers indicator lookups for a disabled mobile pane and refreshes when shown', async () => {
    pane.platformHelper.isMobile.mockReturnValue(true);
    app_controller.optionsMenu._bookChapterNavOption.isChecked = false;
    tagPanel.tagGroupUsed.mockReturnValue(true);
    app_controller.optionsMenu._tagGroupFilterOption.isChecked = true;
    navigation.children[0].style.visibility = 'visible';
    await pane.updateChapterTagIndicators(0);
    expect(ipcDb.getBibleBook).not.toHaveBeenCalled();
    expect(ipcNsi.getBookChapterCount).not.toHaveBeenCalled();
    expect(tagPanel.tag_store.getTagGroupMemberIds).not.toHaveBeenCalled();

    currentTab.isBookUnchanged.mockReturnValue(true);
    app_controller.optionsMenu._bookChapterNavOption.isChecked = true;
    jest.spyOn(verseListController, 'getCurrentVerseListFrame').mockReturnValue({ removeClass: jest.fn() });
    const refresh = pane.show(0);
    expect([...navigation.children].map(element => element.style.visibility)).toEqual(['hidden', 'hidden', 'hidden']);
    await refresh;
    expect(navigationView.show).toHaveBeenCalled();
    expect(ipcDb.getBookTaggedChapters).toHaveBeenCalledWith(4, [2, 3]);
    expect([...navigation.children].map(element => element.style.visibility)).toEqual(['visible', 'hidden', 'visible']);
    pane.show(0);
    expect(ipcDb.getBookTaggedChapters).toHaveBeenCalledTimes(1);
  });

  it('does not defer a disabled desktop pane', async () => {
    app_controller.optionsMenu._bookChapterNavOption.isChecked = false;
    await pane.updateChapterTagIndicators(0);
    expect(ipcDb.getBookTaggedChapters).toHaveBeenCalledWith(4, null);
  });

  it('does not defer an enabled mobile pane', async () => {
    pane.platformHelper.isMobile.mockReturnValue(true);
    await pane.updateChapterTagIndicators(0);
    expect(ipcDb.getBookTaggedChapters).toHaveBeenCalledWith(4, null);
  });

  it('refreshes each deferred tab independently when shown', async () => {
    const secondNavigation = navigation.cloneNode(true);
    const secondView = [secondNavigation];
    secondView.show = jest.fn();
    pane.getCurrentNavigationPane = index => index === 1 ? secondView : navigationView;
    pane.platformHelper.isMobile.mockReturnValue(true);
    app_controller.optionsMenu._bookChapterNavOption.isChecked = false;
    await pane.updateChapterTagIndicators(0);
    await pane.updateChapterTagIndicators(1);

    app_controller.optionsMenu._bookChapterNavOption.isChecked = true;
    jest.spyOn(verseListController, 'getCurrentVerseListFrame').mockReturnValue({ removeClass: jest.fn() });
    await pane.show(0);
    expect(ipcDb.getBookTaggedChapters).toHaveBeenCalledTimes(1);
    expect(secondNavigation.children[0].style.visibility).toBe('');
    await pane.show(1);
    expect(ipcDb.getBookTaggedChapters).toHaveBeenCalledTimes(2);
    expect(secondNavigation.children[0].style.visibility).toBe('visible');
  });

  it('reports a failed deferred refresh and retries when the pane is shown again', async () => {
    pane.platformHelper.isMobile.mockReturnValue(true);
    app_controller.optionsMenu._bookChapterNavOption.isChecked = false;
    await pane.updateChapterTagIndicators(0);
    app_controller.optionsMenu._bookChapterNavOption.isChecked = true;
    jest.spyOn(verseListController, 'getCurrentVerseListFrame').mockReturnValue({ removeClass: jest.fn() });
    const error = new Error('database unavailable');
    const log = jest.spyOn(console, 'error').mockImplementation(() => {});
    ipcDb.getBibleBook.mockRejectedValueOnce(error);

    await pane.show(0);
    expect(log).toHaveBeenCalledWith('Failed to refresh navigation pane tag indicators', error);
    await pane.show(0);
    expect(ipcDb.getBookTaggedChapters).toHaveBeenCalledTimes(1);
    expect(navigation.children[0].style.visibility).toBe('visible');
  });

  it('keeps chapter loading available when indicator work is deferred', async () => {
    pane.platformHelper.isMobile.mockReturnValue(true);
    app_controller.optionsMenu._bookChapterNavOption.isChecked = false;
    await pane.updateChapterTagIndicators(0);
    currentTab.getChapter = () => 1;
    currentTab.getBibleTranslationId = () => 'module';
    currentTab.getSecondBibleTranslationId = () => null;
    currentTab.getBookTitle = () => 'Book';
    currentTab.getReferenceBookTitle = () => 'Book';
    pane.getHighlightedChapter = () => 1;
    pane.highlightNavElement = jest.fn();
    app_controller.translation_controller = { isInstantLoadingBook: jest.fn().mockResolvedValue(false) };
    app_controller.text_controller = { loadBook: jest.fn().mockResolvedValue() };
    app_controller.book_selection_menu = { updateRecentPassages: jest.fn().mockResolvedValue() };

    await pane.goToChapter(2, false, false);
    expect(app_controller.text_controller.loadBook).toHaveBeenCalledWith('book', 'Book', 'Book', false, 2, true);
    expect(app_controller.book_selection_menu.updateRecentPassages).toHaveBeenCalledWith('book', 2);
    expect(ipcDb.getBibleBook).not.toHaveBeenCalled();
  });

  it('defers chapter pane initialization and construction while mobile navigation is disabled', async () => {
    pane.platformHelper.isMobile.mockReturnValue(true);
    app_controller.optionsMenu._bookChapterNavOption.isChecked = false;
    app_controller.optionsMenu._headerNavOption = { isChecked: false };
    await pane.initNavigationPaneForCurrentView(0);
    await pane.updateChapterNavigation(0);
    expect(pane.deferredChapterPanes.has(navigation)).toBe(true);
    expect(ipcNsi.getBookChapterCount).not.toHaveBeenCalled();
    expect(navigation.children).toHaveLength(3);
  });

  it('rebuilds deferred chapter links and indicators when the pane is shown', async () => {
    pane.deferredChapterPanes.add(navigation);
    pane.deferredTagIndicatorPanes.add(navigation);
    const init = jest.spyOn(pane, 'initNavigationPaneForCurrentView').mockResolvedValue();
    const chapters = jest.spyOn(pane, 'updateChapterNavigation').mockResolvedValue();
    const indicators = jest.spyOn(pane, 'updateChapterTagIndicators').mockResolvedValue();
    pane.highlightNavElement = jest.fn();
    jest.spyOn(verseListController, 'getCurrentVerseListFrame').mockReturnValue({ removeClass: jest.fn() });
    await pane.show(0);
    expect(init).toHaveBeenCalledWith(0);
    expect(chapters).toHaveBeenCalledWith(0, true);
    expect(indicators).toHaveBeenCalledWith(0, true);
    expect(pane.highlightNavElement).toHaveBeenCalledWith(0, 1, false);
    expect(pane.deferredChapterPanes.has(navigation)).toBe(false);
  });

  it('uses the current chapter rather than stale hidden links when changing chapters', async () => {
    pane.deferredChapterPanes.add(navigation);
    pane.getHighlightedChapter = jest.fn().mockReturnValue(2);
    pane.highlightNavElement = jest.fn();
    app_controller.translation_controller = { isInstantLoadingBook: jest.fn().mockResolvedValue(false) };
    app_controller.text_controller = { loadBook: jest.fn().mockResolvedValue() };
    app_controller.book_selection_menu = { updateRecentPassages: jest.fn().mockResolvedValue() };
    currentTab.getSecondBibleTranslationId = () => null;
    currentTab.getBookTitle = () => 'Book';
    currentTab.getReferenceBookTitle = () => 'Book';
    await pane.goToChapter(2, false, false);
    expect(app_controller.text_controller.loadBook).toHaveBeenCalledWith('book', 'Book', 'Book', false, 2, true);
    expect(pane.getHighlightedChapter).not.toHaveBeenCalled();
  });

  it('constructs the real chapter links and indicators when a deferred pane is enabled', async () => {
    pane.platformHelper.isMobile.mockReturnValue(true);
    app_controller.optionsMenu._bookChapterNavOption.isChecked = false;
    app_controller.optionsMenu._headerNavOption = { isChecked: false };
    app_controller.verse_context_controller = { hide_verse_expand_box: jest.fn() };
    window.i18n = { t: () => 'Chapters' };
    navigationView.addClass = jest.fn();
    navigationView.removeClass = jest.fn();
    navigationView.bind = jest.fn();
    navigationView.append = value => {
      if (typeof value === 'string') navigation.insertAdjacentHTML('beforeend', value);
      else navigation.append(value);
    };
    pane.resetNavigationPane = jest.fn(() => { navigation.innerHTML = ''; });
    pane.getCachedVerseListTabId = jest.fn().mockReturnValue(null);
    pane.highlightNavElement = jest.fn();
    jest.spyOn(swordModuleHelper, 'bookHasHeaders').mockResolvedValue(false);
    jest.spyOn(verseListController, 'getCurrentVerseListFrame').mockReturnValue({ removeClass: jest.fn() });

    await pane.initNavigationPaneForCurrentView(0);
    await pane.updateChapterNavigation(0);
    await pane.updateChapterTagIndicators(0);
    expect(swordModuleHelper.bookHasHeaders).not.toHaveBeenCalled();
    expect(ipcNsi.getBookChapterCount).not.toHaveBeenCalled();

    app_controller.optionsMenu._bookChapterNavOption.isChecked = true;
    await pane.show(0);
    expect([...navigation.querySelectorAll('.chapter-link')].map(link => link.textContent)).toEqual(['1', '2', '3']);
    expect([...navigation.querySelectorAll('.tag-indicator')].map(indicator => indicator.style.visibility))
      .toEqual(['visible', 'hidden', 'visible']);
    expect(pane.highlightNavElement).toHaveBeenCalledWith(0, 1, false);
  });

  it('keeps reconstruction deferred if the pane is disabled during initialization', async () => {
    pane.deferredChapterPanes.add(navigation);
    let finishInitialization;
    jest.spyOn(pane, 'initNavigationPaneForCurrentView').mockImplementation(() => new Promise(resolve => {
      finishInitialization = resolve;
    }));
    const chapters = jest.spyOn(pane, 'updateChapterNavigation').mockResolvedValue();
    jest.spyOn(verseListController, 'getCurrentVerseListFrame').mockReturnValue({ removeClass: jest.fn() });

    const restoration = pane.show(0);
    app_controller.optionsMenu._bookChapterNavOption.isChecked = false;
    finishInitialization();
    await restoration;
    expect(chapters).not.toHaveBeenCalled();
    expect(pane.deferredChapterPanes.has(navigation)).toBe(true);
  });

  it('restarts reconstruction if the book changes during initialization', async () => {
    pane.deferredChapterPanes.add(navigation);
    let book = 'book';
    currentTab.getBook = () => book;
    jest.spyOn(pane, 'initNavigationPaneForCurrentView').mockImplementationOnce(async () => {
      book = 'other';
    }).mockResolvedValue();
    const chapters = jest.spyOn(pane, 'updateChapterNavigation').mockResolvedValue();
    jest.spyOn(pane, 'updateChapterTagIndicators').mockResolvedValue();
    pane.highlightNavElement = jest.fn();
    jest.spyOn(verseListController, 'getCurrentVerseListFrame').mockReturnValue({ removeClass: jest.fn() });

    await pane.show(0);
    expect(pane.initNavigationPaneForCurrentView).toHaveBeenCalledTimes(2);
    expect(chapters).toHaveBeenCalledTimes(1);
    expect(pane.deferredChapterPanes.has(navigation)).toBe(false);
  });
});
