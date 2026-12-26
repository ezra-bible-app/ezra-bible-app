/* This file is part of Ezra Bible App.
   Copyright (C) 2026 Ezra Bible App Development Team <contact@ezrabibleapp.net>
   Licensed under the GNU General Public License, version 2 or later. */

jest.mock('../tool_panel/tool_panels.js', () => ({ getInstance: jest.fn() }));

const toolPanels = require('../tool_panel/tool_panels.js');
const NavigationPane = require('../navigation_pane.js');
const verseListController = require('../../controllers/verse_list_controller.js');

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
    tagPanel = {
      tagGroupUsed: jest.fn().mockReturnValue(false),
      currentTagGroupId: 7,
      tag_store: { getTagGroupMemberIds: jest.fn().mockResolvedValue([2, 3]) }
    };
    toolPanels.getInstance.mockReturnValue(tagPanel);
    currentTab = {
      getBibleTranslationId: () => 'module',
      getBook: () => 'book',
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
    expect(app_controller.text_controller.loadBook).toHaveBeenCalledWith('book', 'Book', 'Book', false, 2);
    expect(app_controller.book_selection_menu.updateRecentPassages).toHaveBeenCalledWith('book', 2);
    expect(ipcDb.getBibleBook).not.toHaveBeenCalled();
  });
});
