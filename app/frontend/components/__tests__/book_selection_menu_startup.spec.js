/* This file is part of Ezra Bible App.
   Copyright (C) 2026 Ezra Bible App Development Team <contact@ezrabibleapp.net>
   Licensed under the GNU General Public License, version 2 or later. */

jest.mock('dropbox', () => ({ DropboxAuth: jest.fn() }));
jest.mock('../../controllers/event_controller.js', () => ({
  subscribe: jest.fn(),
  subscribeMultiple: jest.fn()
}));
jest.mock('../../controllers/cache_controller.js', () => ({
  getCachedItem: jest.fn().mockResolvedValue(false)
}));

require('../../../../lib/jquery/jquery.js');
const BookSelectionMenu = require('../book_selection_menu.js');
const OptionsMenu = require('../options_menu/options_menu.js');
const eventController = require('../../controllers/event_controller.js');

describe('inline book menu startup', () => {
  let bookMenu;
  let optionsMenu;
  let option;
  let tab;
  let container;
  let changeOption;

  beforeEach(() => {
    document.body.innerHTML = `
      <div id="book-selection-menu-book-list"><div class="book-list-column"><a href="Gen">Genesis</a></div></div>
      <button id="bookMenuBackButton"></button>
      <div id="tab"><div class="inline-book-menu" style="display: none"></div></div>
    `;
    container = document.querySelector('.inline-book-menu');
    tab = {
      elementId: 'tab',
      getBibleTranslationId: () => 'KJV',
      getTextType: () => null
    };
    bookMenu = new BookSelectionMenu();
    optionsMenu = Object.create(OptionsMenu.prototype);
    optionsMenu.platformHelper = { isCordova: () => false, isMobile: () => false };
    option = { isChecked: false, loadOptionFromSettings: jest.fn() };
    optionsMenu.initConfigOption = jest.fn((id, handler) => {
      if (id === 'showBookMenuInEmptyTabsOption') {
        changeOption = handler;
        return option;
      }
      return {};
    });
    optionsMenu.initLocaleSwitchOption = jest.fn();
    optionsMenu.initNightModeOption = jest.fn();
    optionsMenu.adjustOptionsMenuForPlatform = jest.fn();
    optionsMenu.refreshViewBasedOnOptions = jest.fn();
    window.app_controller = {
      optionsMenu,
      book_selection_menu: bookMenu,
      tab_controller: { getAllTabs: () => [tab] },
      handleBodyClick: jest.fn()
    };
    window.uiHelper = { hideTextLoadingIndicator: jest.fn() };
    jest.spyOn(bookMenu, 'localizeBookSelectionMenu').mockResolvedValue();
    jest.spyOn(bookMenu, 'initLinks').mockImplementation(() => {});
    jest.spyOn(bookMenu, 'renderRecentPassages').mockResolvedValue();
    jest.spyOn(bookMenu, 'enableBookSelectButtonIfTranslationsAvailable').mockResolvedValue();
    jest.spyOn(bookMenu, 'updateAvailableBooksForList').mockResolvedValue();
  });

  afterEach(() => {
    document.body.innerHTML = '';
    delete window.app_controller;
    delete window.uiHelper;
    delete window.cordovaSwordReady;
    delete window.swordInitialized;
    jest.restoreAllMocks();
    jest.clearAllMocks();
  });

  it.each([true, false])('finishes early initialization and applies saved option %s', async savedValue => {
    let finishLoading;
    let loadingStarted;
    const loading = new Promise(resolve => { loadingStarted = resolve; });
    option.loadOptionFromSettings.mockImplementation(() => new Promise(resolve => {
      finishLoading = () => {
        option.isChecked = savedValue;
        resolve();
      };
      loadingStarted();
    }));

    await expect(bookMenu.init()).resolves.toBeUndefined();
    expect(bookMenu.init_completed).toBe(true);
    expect(container.children).toHaveLength(0);

    const optionsReady = optionsMenu.init();
    await loading;
    expect(container.children).toHaveLength(0);
    finishLoading();
    await optionsReady;

    expect(container.style.display).toBe(savedValue ? '' : 'none');
    expect(container.querySelector('.inline-book-list') != null).toBe(savedValue);

    option.isChecked = !savedValue;
    await changeOption();
    expect(container.style.display).toBe(savedValue ? 'none' : '');
    expect(container.querySelector('.inline-book-list') != null).toBe(!savedValue);
  });

  it('waits for the Cordova backend before rendering the inline menu', async () => {
    window.cordovaSwordReady = new Promise(() => {});
    window.swordInitialized = false;
    option.loadOptionFromSettings.mockImplementation(async () => { option.isChecked = true; });

    await bookMenu.init();
    await optionsMenu.init();
    expect(container.children).toHaveLength(0);
    expect(bookMenu.updateAvailableBooksForList).not.toHaveBeenCalled();

    window.swordInitialized = true;
    const startupSubscription = eventController.subscribeMultiple.mock.calls.find(
      ([events]) => events.includes('on-startup-completed')
    );
    expect(startupSubscription).toBeDefined();
    await startupSubscription[1]();
    expect(container.querySelector('.inline-book-list')).not.toBeNull();
    expect(bookMenu.updateAvailableBooksForList).toHaveBeenCalledWith(expect.any(HTMLElement), 'KJV');
  });

  it('does not render a stale menu when the option is disabled during loading', async () => {
    option.loadOptionFromSettings.mockImplementation(async () => { option.isChecked = false; });
    await bookMenu.init();
    await optionsMenu.init();

    let finishLoading;
    bookMenu.updateAvailableBooksForList.mockImplementation(() => new Promise(resolve => {
      finishLoading = resolve;
    }));
    option.isChecked = true;
    const pendingRefresh = changeOption();
    option.isChecked = false;
    await changeOption();
    finishLoading();
    await pendingRefresh;

    expect(container.style.display).toBe('none');
    expect(container.children).toHaveLength(0);
  });
});
