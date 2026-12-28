/* This file is part of Ezra Bible App.
   Copyright (C) 2026 Ezra Bible App Development Team <contact@ezrabibleapp.net>
   Licensed under the GNU General Public License, version 2 or later. */

jest.mock('dropbox', () => ({ DropboxAuth: jest.fn() }));

require('../../../../lib/jquery/jquery.js');
const $ = window.jQuery;
const eventController = require('../event_controller.js');
const verseListController = require('../verse_list_controller.js');
const cacheController = require('../cache_controller.js');
const TabController = require('../tab_controller.js');
const UiHelper = require('../../helpers/ui_helper.js');
const CloudSyncDropboxAdapter = require('../cloud_sync/cloud_sync_dropbox_adapter.js');

describe('database refresh with an open book', () => {
  let controller;
  let populateFinished;

  beforeEach(() => {
    document.body.innerHTML = `
      <div id="tab">
        <div class="verse-list-menu"><span class="loader"></span></div>
        <div class="verse-list-frame">
          <div class="reference-verse">Old reference</div>
          <div class="verse-list-header"></div>
          <div class="verse-list-loading-indicator">Loading ...</div>
          <div class="verse-list">Old book</div>
          <tag-distribution-matrix></tag-distribution-matrix>
        </div>
      </div>`;
    document.querySelector('tag-distribution-matrix').reset = jest.fn();
    window.$ = $;
    window.platformHelper = { isMac: () => false };
    window.uiHelper = new UiHelper();
    jest.spyOn(cacheController, 'isCacheOutdated').mockResolvedValue(true);
    jest.spyOn(cacheController, 'isCacheInvalid').mockResolvedValue(false);

    controller = new TabController();
    jest.spyOn(controller, 'initFirstTab').mockImplementation(() => {
      controller.metaTabs = [{ isValid: () => true, getTextType: () => 'book' }];
    });
    jest.spyOn(controller, 'initTabs').mockImplementation(() => {});
    controller.init('tabs', '', '', '', 'translation');
    controller.loadingCompleted = true;

    window.app_controller = {
      tab_controller: controller,
      getCurrentVerseListTabs: () => $('#tab'),
      getCurrentVerseListMenu: () => $('.verse-list-menu'),
      docxExport: { disableExportButton: jest.fn() }
    };
    jest.spyOn(controller, 'getTab').mockReturnValue(controller.metaTabs[0]);
    jest.spyOn(controller, 'populateFromMetaTabs').mockImplementation(() => {
      $('.verse-list').text('Reloaded book').hide();
      return new Promise(resolve => { populateFinished = resolve; });
    });
  });

  afterEach(() => {
    eventController.unsubscribeAll(/.*/);
    jest.restoreAllMocks();
    delete window.$;
    delete window.platformHelper;
    delete window.uiHelper;
    delete window.app_controller;
    delete window.ipcDb;
    document.body.innerHTML = '';
  });

  it('reveals the reloaded book and hides both loading indicators only after population completes', async () => {
    const refresh = eventController.publishAsync('on-db-refresh');
    await new Promise(resolve => setTimeout(resolve, 0));

    expect(controller.populateFromMetaTabs).toHaveBeenCalledWith(true);
    expect($('.verse-list').text()).toBe('Reloaded book');
    expect($('.verse-list')[0].style.display).toBe('none');
    expect($('.verse-list-loading-indicator')[0].style.display).not.toBe('none');
    expect($('.verse-list-menu .loader').hasClass('hidden')).toBe(false);

    populateFinished();
    await refresh;

    expect($('.verse-list')[0].style.display).not.toBe('none');
    expect($('.verse-list').text()).toBe('Reloaded book');
    expect($('.verse-list-loading-indicator')[0].style.display).toBe('none');
    expect($('.verse-list-menu .loader').hasClass('hidden')).toBe(true);
  });

  it('does not clear or repopulate the book when a tab is invalid', async () => {
    controller.metaTabs[0].isValid = () => false;
    const reset = jest.spyOn(verseListController, 'resetVerseListView');

    await eventController.publishAsync('on-db-refresh');

    expect(reset).not.toHaveBeenCalled();
    expect(controller.populateFromMetaTabs).not.toHaveBeenCalled();
    expect($('.verse-list').text()).toBe('Old book');
  });

  it('refreshes the open book after the first Dropbox sync completes', async () => {
    let finishSync;
    window.ipcCloudSync = {
      syncDatabase: jest.fn(() => new Promise(resolve => { finishSync = resolve; }))
    };
    const showSyncResultMessage = jest.fn().mockResolvedValue();
    const adapter = new CloudSyncDropboxAdapter({
      firstSyncDone: false,
      eventController,
      showSyncResultMessage
    });
    adapter.linkStatus = 'LINKED';

    const save = adapter.syncAfterSave();
    expect(ipcCloudSync.syncDatabase).toHaveBeenCalledTimes(1);
    expect(controller.populateFromMetaTabs).not.toHaveBeenCalled();

    finishSync();
    await new Promise(resolve => setTimeout(resolve, 0));
    expect(controller.populateFromMetaTabs).toHaveBeenCalledWith(true);
    expect(showSyncResultMessage).not.toHaveBeenCalled();

    populateFinished();
    await save;

    expect($('.verse-list').text()).toBe('Reloaded book');
    expect($('.verse-list')[0].style.display).not.toBe('none');
    expect($('.verse-list-loading-indicator')[0].style.display).toBe('none');
    expect($('.verse-list-menu .loader').hasClass('hidden')).toBe(true);
    expect(showSyncResultMessage).toHaveBeenCalledTimes(1);
  });
});
