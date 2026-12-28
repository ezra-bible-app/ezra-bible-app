/* This file is part of Ezra Bible App.
   Copyright (C) 2026 Ezra Bible App Development Team <contact@ezrabibleapp.net>
   Licensed under the GNU General Public License, version 2 or later. */

jest.mock('node-sword-interface', () => jest.fn());
jest.mock('../ipc_main.js', () => jest.fn());
jest.mock('../custom_repository_helper.js', () => jest.fn());
jest.mock('../../cloud_sync/cloud_module_helper.js', () => jest.fn());

const IpcNsiHandler = require('../ipc_nsi_handler.js');

describe('module search IPC', () => {
  let handler;
  let search;

  beforeEach(() => {
    handler = Object.create(IpcNsiHandler.prototype);
    handler._ipcMain = {
      add: jest.fn(),
      addSync: jest.fn(),
      addWithProgressCallback: jest.fn()
    };
    handler._nsi = { getModuleSearchResults: jest.fn().mockResolvedValue(['result']) };
    handler.initIpcInterface();
    search = handler._ipcMain.addWithProgressCallback.mock.calls
      .find(([name]) => name === 'nsi_getModuleSearchResults')[1];
  });

  test.each([
    ['phrase', false, false, false],
    ['multiWord', true, true, true],
    ['strongsNumber', false, true, false]
  ])('excludes headings for %s searches and preserves other options', async (type, caseSensitive, wordBoundaries, extendedBoundaries) => {
    const progress = jest.fn();

    await expect(search(progress, 'KJV', 'term', type, 'Gen', caseSensitive, wordBoundaries, extendedBoundaries))
      .resolves.toEqual(['result']);

    expect(handler._nsi.getModuleSearchResults).toHaveBeenCalledWith(
      'KJV', 'term', progress, type, 'Gen', caseSensitive, extendedBoundaries, wordBoundaries, true
    );
  });
});
