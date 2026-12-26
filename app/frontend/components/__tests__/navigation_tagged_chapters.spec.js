/* This file is part of Ezra Bible App.
   Copyright (C) 2026 Ezra Bible App Development Team <contact@ezrabibleapp.net>
   Licensed under the GNU General Public License, version 2 or later. */

jest.mock('../tool_panel/tool_panels.js', () => ({ getInstance: jest.fn() }));

const toolPanels = require('../tool_panel/tool_panels.js');
const NavigationPane = require('../navigation_pane.js');

describe('chapter tag indicators', () => {
  let pane;
  let tagPanel;
  let navigation;

  beforeEach(() => {
    navigation = document.createElement('div');
    navigation.innerHTML = '<i id="tag-indicator-chapter-1"></i><i id="tag-indicator-chapter-2"></i><i id="tag-indicator-chapter-3"></i>';
    pane = Object.create(NavigationPane.prototype);
    pane.getCurrentNavigationPane = () => [navigation];
    tagPanel = {
      tagGroupUsed: jest.fn().mockReturnValue(false),
      currentTagGroupId: 7,
      tag_store: { getTagGroupMemberIds: jest.fn().mockResolvedValue([2, 3]) }
    };
    toolPanels.getInstance.mockReturnValue(tagPanel);
    window.app_controller = {
      tab_controller: { getTab: () => ({
        getBibleTranslationId: () => 'module',
        getBook: () => 'book',
        isBookUnchanged: () => false
      }) },
      optionsMenu: { _tagGroupFilterOption: { isChecked: false } }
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
    jest.clearAllMocks();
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
});
