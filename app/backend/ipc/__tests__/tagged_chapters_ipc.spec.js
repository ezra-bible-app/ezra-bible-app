/* This file is part of Ezra Bible App.
   Copyright (C) 2026 Ezra Bible App Development Team <contact@ezrabibleapp.net>
   Licensed under the GNU General Public License, version 2 or later. */

jest.mock('../ipc_main.js', () => jest.fn().mockImplementation(() => ({ add: jest.fn() })));

const IpcDbHandler = require('../ipc_db_handler.js');
const IpcDb = require('../../../frontend/ipc/ipc_db.js');

describe('tagged chapter IPC', () => {
  let previousIpc;
  let previousModels;

  beforeEach(() => {
    previousIpc = global.ipc;
    previousModels = global.models;
    global.ipc = { ipcSettingsHandler: { getConfig: () => ({}) } };
  });

  afterEach(() => {
    global.ipc = previousIpc;
    global.models = previousModels;
  });

  it('passes the book and tag filter through frontend and backend', async () => {
    const book = { getTaggedChapters: jest.fn().mockResolvedValue([1, 3]) };
    global.models = { BibleBook: { findByPk: jest.fn().mockResolvedValue(book) } };
    const handler = new IpcDbHandler();
    const registration = handler._ipcMain.add.mock.calls.find(([name]) => name === 'db_getBookTaggedChapters');
    const backend = registration[1];
    const client = { _ipcRenderer: { call: jest.fn((name, ...args) => backend(...args)) } };

    await expect(IpcDb.prototype.getBookTaggedChapters.call(client, 4, [2])).resolves.toEqual([1, 3]);
    expect(client._ipcRenderer.call).toHaveBeenCalledWith('db_getBookTaggedChapters', 4, [2]);
    expect(global.models.BibleBook.findByPk).toHaveBeenCalledWith(4);
    expect(book.getTaggedChapters).toHaveBeenCalledWith([2]);
  });

  it('reports a missing Bible book', async () => {
    global.models = { BibleBook: { findByPk: jest.fn().mockResolvedValue(null) } };
    const handler = new IpcDbHandler();
    const backend = handler._ipcMain.add.mock.calls.find(([name]) => name === 'db_getBookTaggedChapters')[1];
    await expect(backend(999)).rejects.toThrow('Bible book 999 not found');
  });
});
