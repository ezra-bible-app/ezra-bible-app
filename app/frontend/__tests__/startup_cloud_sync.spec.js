/* This file is part of Ezra Bible App.

   Copyright (C) 2026 Ezra Bible App Development Team <contact@ezrabibleapp.net>

   Ezra Bible App is free software: you can redistribute it and/or modify
   it under the terms of the GNU General Public License as published by
   the Free Software Foundation, either version 2 of the License, or
   (at your option) any later version. */

jest.mock('../helpers/ui_helper.js');
jest.mock('../controllers/cloud_sync/cloud_sync_controller.js', () => ({
  init: jest.fn(),
  showSyncResultMessage: jest.fn()
}));
jest.mock('../controllers/event_controller.js', () => ({ publishAsync: jest.fn() }));
jest.mock('../controllers/cache_controller.js', () => ({
  hasCachedItem: jest.fn().mockResolvedValue(false),
  saveLastUsedVersion: jest.fn()
}));
jest.mock('../controllers/i18n_controller.js', () => ({ initLocale: jest.fn() }));
jest.mock('../controllers/bible_sync_controller.js', () => ({ init: jest.fn() }));
jest.mock('../components/tool_panel/tool_panels.js', () => ({
  loadConfiguration: jest.fn(),
  loadStylesheets: jest.fn(),
  initialize: jest.fn()
}));
jest.mock('../components/tool_panel/panel_buttons.js', () => ({}));
jest.mock('../helpers/ezra_helper.js', () => ({
  ...jest.requireActual('../helpers/ezra_helper.js'),
  waitForRenderedFrame: jest.fn().mockResolvedValue()
}));

const cloudSyncController = require('../controllers/cloud_sync/cloud_sync_controller.js');
const eventController = require('../controllers/event_controller.js');
const bibleSyncController = require('../controllers/bible_sync_controller.js');
const Startup = require('../startup.js');

describe('Cordova startup', () => {
  afterEach(() => {
    jest.useRealTimers();
    jest.restoreAllMocks();
    delete window.$;
    delete window.ipcSettings;
    delete window.ipcDb;
    delete window.ipcCloudSync;
    delete window.app_controller;
    delete window.theme_controller;
    delete window.cordovaStartDatabase;
    delete window.startupProfile;
    document.body.innerHTML = '';
    document.body.className = '';
  });

  it('initializes cloud sync once and continues startup after publishing completion', async () => {
    jest.useFakeTimers();
    document.body.innerHTML = '<div id="main-content"></div><div id="panel-buttons"></div>';
    document.getElementById('panel-buttons')._ready = Promise.resolve();
    const jquery = { show: jest.fn(), hide: jest.fn(), localize: jest.fn() };
    jquery.find = jest.fn(() => jquery);
    window.$ = jest.fn(() => jquery);

    const startup = new Startup();
    startup._platformHelper = {
      isDebug: jest.fn().mockResolvedValue(false),
      isElectron: () => false,
      isCordova: () => true,
      isWin: () => false,
      isTest: () => true
    };
    for (const method of [
      'initFeatureFlags', 'recordStartupMilestone', 'initIpcClients',
      'migrateTagNotePreferences', 'loadFeatureFlagOverrides', 'loadHTML',
      'earlyInitNightMode', 'initExternalLinkHandling', 'initTest',
      'initControllers', 'initUi', 'saveMobileOSVersion',
      'showDropboxAccessUpgradeDialogIfNeeded', 'showDatabaseErrorsIfAny'
    ]) {
      jest.spyOn(startup, method).mockImplementation(() => {});
    }

    window.ipcSettings = { preloadAll: jest.fn(), get: jest.fn().mockResolvedValue(true) };
    window.ipcCloudSync = { isDropboxAccessUpgradeNeeded: jest.fn().mockResolvedValue(false) };
    window.app_controller = {
      optionsMenu: { init: jest.fn(), _checkNewReleasesOption: {} },
      loadSettings: jest.fn(),
      tab_controller: { restoreScrollPosition: jest.fn() }
    };
    window.theme_controller = { initNightMode: jest.fn() };
    let finishDatabase;
    const databaseReady = new Promise(resolve => { finishDatabase = resolve; });
    window.cordovaStartDatabase = jest.fn(() => finishDatabase(0));
    window.startupProfile = { mark: jest.fn(), reportPaint: jest.fn() };
    document.body.classList.add('startup-in-progress');

    await startup.initApplication(databaseReady);

    expect(window.cordovaStartDatabase).toHaveBeenCalledTimes(1);
    expect(cloudSyncController.init).toHaveBeenCalledTimes(1);
    expect(eventController.publishAsync).toHaveBeenCalledWith('on-startup-completed');
    expect(cloudSyncController.init.mock.invocationCallOrder[0])
      .toBeLessThan(eventController.publishAsync.mock.invocationCallOrder[0]);
    expect(app_controller.startupCompleted).toBe(true);
    expect(document.body.classList.contains('startup-in-progress')).toBe(false);
    expect(window.startupProfile.mark).toHaveBeenCalledWith('controls-unlocked');
    expect(bibleSyncController.init).toHaveBeenCalledTimes(1);
    jest.advanceTimersByTime(3000);
    expect(window.startupProfile.mark).toHaveBeenCalledWith('meaningful-content-frame');
    expect(window.startupProfile.reportPaint).toHaveBeenCalledTimes(1);
    expect(cloudSyncController.showSyncResultMessage).toHaveBeenCalledTimes(1);
  });
});
