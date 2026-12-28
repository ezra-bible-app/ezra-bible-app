/* This file is part of Ezra Bible App.
   Copyright (C) 2026 Ezra Bible App Development Team <contact@ezrabibleapp.net>
   Licensed under the GNU General Public License, version 2 or later. */

jest.mock('../../controllers/event_controller.js', () => ({
  subscribe: jest.fn(),
  subscribeMultiple: jest.fn()
}));
jest.mock('../../controllers/verse_list_controller.js', () => ({
  getCurrentVerseList: jest.fn(),
  getCurrentVerseListFrame: jest.fn()
}));
jest.mock('../../controllers/clipboard_controller.js', () => ({}));
jest.mock('../tags/assign_last_tag_button.js', () => jest.fn().mockImplementation(() => ({ init: jest.fn() })));
jest.mock('../../helpers/i18n_helper.js', () => ({
  getReferenceSeparator: jest.fn().mockResolvedValue(':')
}));
jest.mock('../../ui_models/verse_box.js', () => jest.fn().mockImplementation(() => ({
  getBibleBookShortTitle: () => 'Gen',
  getChapter: () => 3,
  getAbsoluteVerseNumber: () => 42
})));
jest.mock('../../controllers/i18n_controller.js', () => ({}));

const verseListController = require('../../controllers/verse_list_controller.js');
const UiHelper = require('../../helpers/ui_helper.js');
require('../verse_context_menu.js');

describe('opening a selected verse in a new tab', () => {
  let handler;
  let frame;
  let verse;
  let sourceTab;
  let newTab;
  let selectedTab;
  let finishLoading;
  let loadingStarted;

  beforeAll(() => {
    const menu = document.createElement('verse-context-menu');
    menu.id = 'verse-context-menu';
    const addListener = jest.spyOn(EventTarget.prototype, 'addEventListener');
    document.body.append(menu);
    handler = addListener.mock.calls.find(([type], index) =>
      type === 'click' && addListener.mock.contexts[index].classList?.contains('open-in-new-tab-button')
    )[1];
    addListener.mockRestore();
  });

  beforeEach(() => {
    frame = document.createElement('div');
    frame.innerHTML = '<div class="verse-list-content"><div class="verse-nr-42"><div class="verse-text-container"></div></div></div>';
    verse = frame.querySelector('.verse-nr-42');
    frame.scrollTop = 100;
    frame.getBoundingClientRect = () => ({ top: 20 });
    verse.getBoundingClientRect = () => ({ top: 420 });
    verseListController.getCurrentVerseList.mockReturnValue([frame.firstElementChild]);
    verseListController.getCurrentVerseListFrame.mockReturnValue([frame]);
    sourceTab = {
      getBibleTranslationId: () => 'primary',
      getSecondBibleTranslationId: () => 'secondary'
    };
    newTab = {
      setBibleTranslationId: jest.fn(),
      setSecondBibleTranslationId: jest.fn()
    };
    selectedTab = sourceTab;
    window.uiHelper = new UiHelper();
    window.ipcDb = {
      getBookLongTitle: jest.fn().mockResolvedValue('Genesis'),
      getBookTitleTranslation: jest.fn().mockResolvedValue('Genesis translated')
    };
    loadingStarted = new Promise(resolve => {
      window.app_controller = {
        hideAllMenus: jest.fn(),
        verse_selection: {
          getFirstSelectedVerseBox: jest.fn().mockReturnValue(document.createElement('div')),
          setVerseAsSelection: jest.fn().mockResolvedValue()
        },
        tab_controller: {
          getTab: () => selectedTab,
          addTab: jest.fn().mockImplementation(async () => {
            selectedTab = newTab;
            return newTab;
          }),
          waitForTabShow: jest.fn().mockResolvedValue()
        },
        translation_controller: { isInstantLoadingBook: jest.fn().mockResolvedValue(true) },
        text_controller: {
          loadBook: jest.fn().mockImplementation(() => {
            resolve();
            return new Promise(finish => { finishLoading = finish; });
          })
        }
      };
    });
  });

  afterEach(() => {
    delete window.uiHelper;
    delete window.ipcDb;
    delete window.app_controller;
    jest.clearAllMocks();
  });

  it.each([true, false])('selects and scrolls the verse after the text loads (instant: %s)', async (instant) => {
    app_controller.translation_controller.isInstantLoadingBook.mockResolvedValue(instant);
    const action = handler({ stopPropagation: jest.fn(), target: document.createElement('div') });
    await loadingStarted;

    expect(frame.scrollTop).toBe(100);
    expect(app_controller.verse_selection.setVerseAsSelection).not.toHaveBeenCalled();
    expect(app_controller.tab_controller.waitForTabShow).toHaveBeenCalledWith(newTab);
    expect(app_controller.text_controller.loadBook).toHaveBeenCalledWith('Gen', 'Genesis translated', 'Genesis', instant, 3);
    finishLoading(true);
    await action;

    expect(newTab.setBibleTranslationId).toHaveBeenCalledWith('primary');
    expect(newTab.setSecondBibleTranslationId).toHaveBeenCalledWith('secondary');
    expect(app_controller.verse_selection.setVerseAsSelection).toHaveBeenCalledWith(verse.firstElementChild);
    expect(frame.scrollTop).toBe(500);
  });

  it('does not select or scroll in another tab if the user switches while loading', async () => {
    const action = handler({ stopPropagation: jest.fn(), target: document.createElement('div') });
    await loadingStarted;
    selectedTab = sourceTab;
    finishLoading(true);
    await action;

    expect(app_controller.verse_selection.setVerseAsSelection).not.toHaveBeenCalled();
    expect(frame.scrollTop).toBe(100);
  });

  it('waits for the selection to finish before scrolling', async () => {
    let finishSelection;
    let selectionStarted;
    const selecting = new Promise(resolve => { selectionStarted = resolve; });
    app_controller.verse_selection.setVerseAsSelection.mockImplementation(() => {
      selectionStarted();
      return new Promise(resolve => { finishSelection = resolve; });
    });
    const action = handler({ stopPropagation: jest.fn(), target: document.createElement('div') });
    await loadingStarted;
    finishLoading(true);
    await selecting;
    expect(frame.scrollTop).toBe(100);
    finishSelection();
    await action;
    expect(frame.scrollTop).toBe(500);
  });

  it('reports an error if the loaded text does not contain the selected verse', async () => {
    verse.remove();
    const action = handler({ stopPropagation: jest.fn(), target: document.createElement('div') });
    await loadingStarted;
    finishLoading(true);
    await expect(action).rejects.toThrow('Could not select verse 42 in Gen');
    expect(app_controller.verse_selection.setVerseAsSelection).not.toHaveBeenCalled();
    expect(frame.scrollTop).toBe(100);
  });
});
