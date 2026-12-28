/* This file is part of Ezra Bible App.

   Copyright (C) 2026 Ezra Bible App Development Team <contact@ezrabibleapp.net>

   Ezra Bible App is free software: you can redistribute it and/or modify
   it under the terms of the GNU General Public License as published by
   the Free Software Foundation, either version 2 of the License, or
   (at your option) any later version. */

jest.mock('../../../lib/platform_helper.js', () => class {
  isElectron() { return false; }
  isCordova() { return true; }
  isSupportedPlatform() { return true; }
});
jest.mock('../../controllers/i18n_controller.js', () => ({}));

const IpcNsi = require('../ipc_nsi.js');

describe('Cordova index generation', () => {
  let listeners;
  let ipc;

  beforeEach(() => {
    jest.useFakeTimers();
    listeners = {};
    global.nodejs = {
      channel: {
        on: jest.fn((channel, callback) => { listeners[channel] = callback; }),
        post: jest.fn()
      }
    };
    ipc = new IpcNsi();
  });

  afterEach(() => {
    jest.useRealTimers();
    delete global.nodejs;
  });

  test.each([
    ['Vines', 'nsi_buildVinesIndex', 'nsi_vinesIndexProgress',
      (progress) => ipc.buildVinesIndex(progress), []],
    ['Strong’s', 'nsi_generateStrongsIndex', 'nsi_strongsIndexProgress',
      (progress) => ipc.generateStrongsIndex('KJV', progress), ['KJV']]
  ])('%s waits for the backend and reports progress', async (_name, channel, progressChannel, start, args) => {
    const progress = jest.fn();
    const result = start(progress);
    await Promise.resolve();
    await Promise.resolve();

    expect(nodejs.channel.post).toHaveBeenCalledWith(channel, ...args);
    jest.advanceTimersByTime(20000);
    listeners[progressChannel]({ totalPercent: 50 });
    expect(progress).toHaveBeenCalledWith({ totalPercent: 50 });
    listeners[channel](0);
    jest.advanceTimersByTime(10);

    await expect(result).resolves.toBe(0);
  });

  test('reports a timeout if the backend never responds', async () => {
    const error = jest.spyOn(console, 'error').mockImplementation(() => {});
    try {
      const result = ipc.buildVinesIndex(jest.fn());
      await Promise.resolve();
      await Promise.resolve();
      jest.advanceTimersByTime(29990);
      expect(error).not.toHaveBeenCalled();
      jest.advanceTimersByTime(10);

      await expect(result).resolves.toBeNull();
      expect(error).toHaveBeenCalledWith('Did not get node response for nsi_buildVinesIndex');
    } finally {
      error.mockRestore();
    }
  });
});
