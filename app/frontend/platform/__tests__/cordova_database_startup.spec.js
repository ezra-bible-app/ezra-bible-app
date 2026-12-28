/* This file is part of Ezra Bible App.

   Copyright (C) 2026 Ezra Bible App Development Team <contact@ezrabibleapp.net>

   Ezra Bible App is free software: you can redistribute it and/or modify
   it under the terms of the GNU General Public License as published by
   the Free Software Foundation, either version 2 of the License, or
   (at your option) any later version. */

jest.mock('../../ipc/ipc_general.js');
jest.mock('../../ipc/ipc_settings.js');
jest.mock('../../ipc/ipc_i18n.js');
jest.mock('../../controllers/i18n_controller.js');
jest.mock('../../controllers/verse_list_controller.js');

const IpcGeneral = require('../../ipc/ipc_general.js');
const cacheController = require('../../controllers/cache_controller.js');
const eventController = require('../../controllers/event_controller.js');
const CordovaPlatform = require('../cordova_platform.js');

describe('Cordova database startup scheduling', () => {
  let general;
  let platform;

  beforeEach(() => {
    general = {
      initPersistentIpc: jest.fn().mockResolvedValue(true),
      initSword: jest.fn().mockResolvedValue(true),
      initDatabase: jest.fn().mockResolvedValue(0)
    };
    IpcGeneral.mockImplementation(() => general);
    jest.spyOn(cacheController, 'hasCachedItem').mockResolvedValue(true);
    localStorage.setItem('ezra.localModuleSnapshot', '{}');
    localStorage.setItem('ezra.dbStartupCache', '{}');
    window.uiHelper = { showGlobalLoadingIndicator: jest.fn(), updateLoadingSubtitle: jest.fn() };
    window.startup = { initApplication: jest.fn().mockResolvedValue(undefined) };
    platform = new CordovaPlatform();
    jest.spyOn(platform, 'getOSVersion').mockReturnValue(12);
  });

  afterEach(() => {
    eventController.unsubscribeAll('on-tab-controller-loaded');
    eventController.unsubscribeAll('on-startup-completed');
    localStorage.clear();
    delete window.uiHelper;
    delete window.startup;
    delete window.ipcGeneral;
    delete window.ipcSettings;
    delete window.dbInitialized;
    delete window.swordInitialized;
    delete window.cordovaSwordReady;
    delete window.cordovaBackendReady;
    delete window.cordovaStartDatabase;
    delete window.startupProfile;
    jest.restoreAllMocks();
  });

  it('starts on tab load with complete caches and only initializes once', async () => {
    window.startupProfile = { mark: jest.fn() };
    await platform.initPersistenceAndStart();
    await window.cordovaSwordReady;
    expect(general.initDatabase).not.toHaveBeenCalled();
    await eventController.publish('on-tab-controller-loaded');
    await expect(window.cordovaBackendReady).resolves.toBe(0);
    await eventController.publish('on-tab-controller-loaded');
    expect(general.initDatabase).toHaveBeenCalledTimes(1);
    expect(window.dbInitialized).toBe(true);
    expect(window.cordovaStartDatabase).toBeUndefined();
    expect(window.startupProfile.mark.mock.calls).toEqual([
      ['persistent-ipc-start'], ['persistent-ipc-ready'], ['sword-start'],
      ['sword-ready'], ['database-start'], ['database-ready']
    ]);
  });

  it('starts on demand without waiting for tab load', async () => {
    await platform.initPersistenceAndStart();
    window.cordovaStartDatabase();
    window.cordovaStartDatabase();
    await expect(window.cordovaBackendReady).resolves.toBe(0);
    expect(general.initDatabase).toHaveBeenCalledTimes(1);
  });

  it('waits for SWORD even if the database is requested first', async () => {
    let finishSword;
    general.initSword.mockReturnValue(new Promise(resolve => { finishSword = resolve; }));
    await platform.initPersistenceAndStart();
    window.cordovaStartDatabase();
    expect(general.initDatabase).not.toHaveBeenCalled();
    finishSword(true);
    await expect(window.cordovaBackendReady).resolves.toBe(0);
    expect(general.initDatabase).toHaveBeenCalledTimes(1);
  });

  it.each(['tabs', 'modules', 'database'])('starts immediately without cached %s', async missing => {
    if (missing === 'tabs') cacheController.hasCachedItem.mockResolvedValue(false);
    if (missing === 'modules') localStorage.removeItem('ezra.localModuleSnapshot');
    if (missing === 'database') localStorage.removeItem('ezra.dbStartupCache');
    await platform.initPersistenceAndStart();
    await expect(window.cordovaBackendReady).resolves.toBe(0);
    expect(general.initDatabase).toHaveBeenCalledTimes(1);
  });

  it('propagates database initialization failures', async () => {
    general.initDatabase.mockResolvedValue(null);
    const logError = jest.spyOn(console, 'error').mockImplementation(() => {});
    await platform.initPersistenceAndStart();
    window.cordovaStartDatabase();
    await expect(window.cordovaBackendReady).rejects.toThrow('Failed to initialize database');
    expect(window.dbInitialized).toBe(false);
    expect(logError).toHaveBeenCalled();
  });
});
