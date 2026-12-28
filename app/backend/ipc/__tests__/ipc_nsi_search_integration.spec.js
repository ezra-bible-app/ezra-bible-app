/**
 * @jest-environment node
 */

/* This file is part of Ezra Bible App.
   Copyright (C) 2026 Ezra Bible App Development Team <contact@ezrabibleapp.net>
   Licensed under the GNU General Public License, version 2 or later. */

jest.mock('../ipc_main.js', () => jest.fn());
jest.mock('../custom_repository_helper.js', () => jest.fn());
jest.mock('../../cloud_sync/cloud_module_helper.js', () => jest.fn());

const fs = require('fs');
const os = require('os');
const path = require('path');
const NodeSwordInterface = require('node-sword-interface');
const IpcNsiHandler = require('../ipc_nsi_handler.js');

describe('module search heading exclusion', () => {
  let home;
  let nsi;
  let search;

  beforeAll(() => {
    home = fs.mkdtempSync(path.join(os.tmpdir(), 'ezra-search-'));
    const swordDir = path.join(home, '.sword');
    const dataDir = path.join(swordDir, 'modules', 'texts', 'rawtext', 'searchfixture');
    fs.mkdirSync(dataDir, { recursive: true });
    fs.mkdirSync(path.join(swordDir, 'mods.d'), { recursive: true });

    const entries = Array(12).fill('');
    entries[4] = '<title>unusualneedle</title>Unrelated body.';
    entries[5] = 'The unusualneedle is in the body.';
    const index = Buffer.alloc(entries.length * 6);
    let offset = 0;
    const data = entries.map((entry, i) => {
      const bytes = Buffer.from(entry);
      index.writeUInt32LE(offset, i * 6);
      index.writeUInt16LE(bytes.length, i * 6 + 4);
      offset += bytes.length;
      return bytes;
    });
    fs.writeFileSync(path.join(dataDir, 'ot'), Buffer.concat(data));
    fs.writeFileSync(path.join(dataDir, 'ot.vss'), index);
    fs.writeFileSync(path.join(dataDir, 'nt'), Buffer.alloc(0));
    fs.writeFileSync(path.join(dataDir, 'nt.vss'), Buffer.alloc(0));
    fs.writeFileSync(path.join(swordDir, 'mods.d', 'searchfixture.conf'), [
      '[SearchFixture]',
      'DataPath=./modules/texts/rawtext/searchfixture/',
      'ModDrv=RawText',
      'Encoding=UTF-8',
      'SourceType=OSIS',
      'Lang=en',
      'Description=Search fixture',
      'Versification=KJV',
      ''
    ].join('\n'));

    nsi = new NodeSwordInterface(home);
    const handler = Object.create(IpcNsiHandler.prototype);
    handler._ipcMain = {
      add: jest.fn(),
      addSync: jest.fn(),
      addWithProgressCallback: jest.fn()
    };
    handler._nsi = nsi;
    handler.initIpcInterface();
    search = handler._ipcMain.addWithProgressCallback.mock.calls
      .find(([name]) => name === 'nsi_getModuleSearchResults')[1];
  });

  afterAll(() => {
    fs.rmSync(home, { recursive: true, force: true });
  });

  test.each(['phrase', 'multiWord'])('%s search excludes heading-only hits but retains body hits', async (type) => {
    const progress = () => {};
    const withoutExclusion = await nsi.getModuleSearchResults('SearchFixture', 'unusualneedle', progress, type, 'Gen');
    const results = await search(progress, 'SearchFixture', 'unusualneedle', type, 'Gen', false, false, false);

    expect(withoutExclusion.map(verse => Number(verse.verseNr))).toEqual([1, 2]);
    expect(results.map(verse => Number(verse.verseNr))).toEqual([2]);
  });
});
