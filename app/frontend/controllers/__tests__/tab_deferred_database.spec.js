/* This file is part of Ezra Bible App.
   Copyright (C) 2026 Ezra Bible App Development Team <contact@ezrabibleapp.net>
   Licensed under the GNU General Public License, version 2 or later. */

const cacheController = require('../cache_controller.js');
const i18nController = require('../i18n_controller.js');
const TabController = require('../tab_controller.js');

describe('tab restoration with deferred database startup', () => {
  afterEach(() => {
    jest.restoreAllMocks();
    delete window.cordovaBackendReady;
    delete window.cordovaStartDatabase;
    delete window.dbInitialized;
    delete window.ipcDb;
    delete window.ipcSettings;
  });

  it.each([
    [true, false],
    [false, true]
  ])('starts the database before rebuilding an outdated=%s invalid=%s cache', async (outdated, invalid) => {
    const controller = new TabController();
    controller._platformHelper = { isCordova: () => true };
    controller.metaTabs = [{}];
    controller.populateTab = jest.fn().mockResolvedValue();
    jest.spyOn(cacheController, 'isCacheOutdated').mockResolvedValue(outdated);
    jest.spyOn(cacheController, 'isCacheInvalid').mockResolvedValue(invalid);
    jest.spyOn(i18nController, 'getLocale').mockReturnValue('en');
    let finishDatabase;
    let reportStarted;
    const started = new Promise(resolve => { reportStarted = resolve; });
    window.dbInitialized = false;
    window.cordovaBackendReady = new Promise(resolve => { finishDatabase = resolve; });
    window.cordovaStartDatabase = jest.fn(reportStarted);
    window.ipcDb = { getLastMetaRecordUpdate: jest.fn().mockResolvedValue(null) };
    window.ipcSettings = { get: jest.fn().mockResolvedValue('') };

    const loading = controller.populateFromMetaTabs();
    await started;
    expect(window.cordovaStartDatabase).toHaveBeenCalledTimes(1);
    expect(controller.populateTab).not.toHaveBeenCalled();
    window.dbInitialized = true;
    finishDatabase();
    await loading;
    expect(controller.populateTab).toHaveBeenCalledTimes(1);
  });
});
