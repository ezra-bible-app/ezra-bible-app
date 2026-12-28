/* This file is part of Ezra Bible App.
   Copyright (C) 2026 Ezra Bible App Development Team <contact@ezrabibleapp.net>
   Licensed under the GNU General Public License, version 2 or later. */

jest.mock('../ipc_main.js', () => jest.fn().mockImplementation(() => ({ add: jest.fn() })));
jest.mock('../../database/db_helper.js', () => jest.fn());
jest.mock('../../cloud_sync/dropbox_sync.js', () => jest.fn());
jest.mock('../../cloud_sync/sync_provider_factory.js', () => ({
  hasValidSyncConfig: jest.fn(),
  getActiveCloudSyncProvider: jest.fn(),
  createSyncProvider: jest.fn(),
  saveSyncState: jest.fn()
}));

const DbHelper = require('../../database/db_helper.js');
const DropboxSync = require('../../cloud_sync/dropbox_sync.js');
const syncProviderFactory = require('../../cloud_sync/sync_provider_factory.js');
const IpcDbHandler = require('../ipc_db_handler.js');

describe('Dropbox database refresh notification', () => {
  let handler;
  let dbHelper;
  let provider;
  let config;
  let post;

  beforeEach(async () => {
    jest.useFakeTimers();
    jest.spyOn(console, 'log').mockImplementation(() => {});
    const values = {
      dropboxRefreshToken: 'refresh-token',
      dropboxToken: 'access-token',
      firstCloudSyncDone: false
    };
    config = {
      get: jest.fn((key, fallback) => key in values ? values[key] : fallback),
      set: jest.fn((key, value) => { values[key] = value; })
    };
    global.ipc = { ipcSettingsHandler: { getConfig: () => config } };
    post = jest.fn();
    global.cordova = { channel: { post } };
    dbHelper = {
      getDatabaseDir: () => '/tmp',
      initDatabase: jest.fn().mockResolvedValue(),
      createDatabaseBackup: jest.fn()
    };
    DbHelper.mockImplementation(() => dbHelper);
    syncProviderFactory.hasValidSyncConfig.mockReturnValue(false);
    syncProviderFactory.getActiveCloudSyncProvider.mockReturnValue('dropbox');

    handler = new IpcDbHandler();
    jest.spyOn(handler.platformHelper, 'getUserDataPath').mockReturnValue('/tmp');
    jest.spyOn(handler.platformHelper, 'isElectron').mockReturnValue(false);
    jest.spyOn(handler.platformHelper, 'isCordova').mockReturnValue(true);
    jest.spyOn(handler, 'initModels').mockImplementation(() => {});
    await handler.initDatabase(false);
    handler.initModels.mockClear();
    dbHelper.initDatabase.mockClear();
    jest.spyOn(handler, 'isDatabaseEmpty').mockResolvedValue(false);

    provider = new DropboxSync();
    Object.assign(provider, {
      providerName: 'Dropbox',
      refreshAccessToken: jest.fn().mockResolvedValue('access-token'),
      testAuthentication: jest.fn().mockResolvedValue(),
      getLocalFileHash: jest.fn().mockResolvedValueOnce('before').mockResolvedValueOnce('after'),
      syncFileTwoWay: jest.fn().mockResolvedValue(1)
    });
    syncProviderFactory.createSyncProvider.mockReturnValue(provider);
  });

  afterEach(() => {
    jest.clearAllTimers();
    jest.useRealTimers();
    jest.restoreAllMocks();
    jest.clearAllMocks();
    delete global.ipc;
    delete global.cordova;
  });

  it('reinitializes the downloaded database and notifies Cordova after the first sync', async () => {
    await expect(handler.syncDatabase('wifi')).resolves.toBe('DOWNLOAD');

    expect(provider.syncFileTwoWay).toHaveBeenCalledWith('/tmp/ezra.sqlite', '/ezra.sqlite', true);
    expect(dbHelper.initDatabase).toHaveBeenCalledWith('/tmp');
    expect(handler.initModels).toHaveBeenCalledTimes(1);
    expect(dbHelper.initDatabase.mock.invocationCallOrder[0]).toBeLessThan(handler.initModels.mock.invocationCallOrder[0]);
    expect(config.set).toHaveBeenCalledWith('firstCloudSyncDone', true);
    expect(post).not.toHaveBeenCalled();

    jest.advanceTimersByTime(9999);
    expect(post).not.toHaveBeenCalled();
    jest.advanceTimersByTime(1);
    expect(post).toHaveBeenCalledTimes(1);
    expect(post).toHaveBeenCalledWith('database-updated', '');
  });

  it.each([[0, 'NONE'], [2, 'UPLOAD']])('does not request a database reload for sync result %i', async (result, expected) => {
    provider.syncFileTwoWay.mockResolvedValue(result);

    await expect(handler.syncDatabase('wifi')).resolves.toBe(expected);
    jest.runAllTimers();

    expect(dbHelper.initDatabase).not.toHaveBeenCalled();
    expect(handler.initModels).not.toHaveBeenCalled();
    expect(post).not.toHaveBeenCalled();
  });
});
