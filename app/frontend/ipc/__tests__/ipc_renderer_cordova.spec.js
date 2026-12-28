/* This file is part of Ezra Bible App.

   Copyright (C) 2026 Ezra Bible App Development Team <contact@ezrabibleapp.net>

   Ezra Bible App is free software: you can redistribute it and/or modify
   it under the terms of the GNU General Public License as published by
   the Free Software Foundation, either version 2 of the License, or
   (at your option) any later version. */

/* global nodejs */

jest.mock('../../../lib/platform_helper.js', () => class {
  isElectron() { return false; }
  isCordova() { return true; }
});

const IpcRenderer = require('../ipc_renderer.js');

describe('Cordova IPC responses', () => {
  let ipc;
  let listeners;

  beforeEach(() => {
    jest.useFakeTimers();
    listeners = {};
    global.nodejs = {
      channel: {
        on: jest.fn((name, callback) => { listeners[name] = callback; }),
        post: jest.fn()
      }
    };
    ipc = new IpcRenderer();
  });

  afterEach(() => {
    jest.useRealTimers();
    delete global.nodejs;
    delete window.cordovaBackendReady;
    delete window.cordovaStartDatabase;
    delete window.cordovaSwordReady;
  });

  async function flush() {
    for (let i = 0; i < 8; i++) await Promise.resolve();
  }

  test('resolves directly from the response without advancing timers', async () => {
    const result = ipc.call('test_function', 'argument');
    await flush();
    expect(nodejs.channel.post).toHaveBeenCalledWith('test_function', 'argument');
    listeners.test_function({ value: 42 });
    await expect(result).resolves.toEqual({ value: 42 });
    expect(jest.getTimerCount()).toBe(0);
  });

  test('handles a response delivered synchronously by post', async () => {
    nodejs.channel.post.mockImplementation(name => listeners[name](0));
    await expect(ipc.call('test_function')).resolves.toBe(0);
    expect(jest.getTimerCount()).toBe(0);
  });

  test('serializes calls on the same channel and allows different channels concurrently', async () => {
    const first = ipc.call('first', 1);
    const second = ipc.call('first', 2);
    const other = ipc.call('other', 3);
    await flush();
    expect(nodejs.channel.post.mock.calls).toEqual([['first', 1], ['other', 3]]);
    listeners.other('other result');
    listeners.first('first result');
    await expect(first).resolves.toBe('first result');
    await expect(other).resolves.toBe('other result');
    await flush();
    expect(nodejs.channel.post).toHaveBeenLastCalledWith('first', 2);
    listeners.first('second result');
    await expect(second).resolves.toBe('second result');
    expect(nodejs.channel.on).toHaveBeenCalledTimes(2);
  });

  test('ignores undefined responses and times out at the requested deadline', async () => {
    const error = jest.spyOn(console, 'error').mockImplementation(() => {});
    try {
      const result = ipc.callWithTimeout('test_function', 100);
      await flush();
      listeners.test_function(undefined);
      jest.advanceTimersByTime(99);
      expect(error).not.toHaveBeenCalled();
      jest.advanceTimersByTime(1);
      await expect(result).resolves.toBeNull();
      expect(error).toHaveBeenCalledWith('Did not get node response for test_function');
      listeners.test_function('late response');
      const retry = ipc.call('test_function');
      await flush();
      listeners.test_function('retry response');
      await expect(retry).resolves.toBe('retry response');
    } finally {
      error.mockRestore();
    }
  });

  test('uses the existing 40 second default timeout', async () => {
    const error = jest.spyOn(console, 'error').mockImplementation(() => {});
    try {
      const result = ipc.call('test_function');
      await flush();
      jest.advanceTimersByTime(39999);
      expect(error).not.toHaveBeenCalled();
      jest.advanceTimersByTime(1);
      await expect(result).resolves.toBeNull();
    } finally {
      error.mockRestore();
    }
  });

  test('releases the channel lock and timeout when posting throws', async () => {
    nodejs.channel.post.mockImplementationOnce(() => { throw new Error('bridge unavailable'); });
    await expect(ipc.call('test_function')).rejects.toThrow('bridge unavailable');
    expect(jest.getTimerCount()).toBe(0);
    const retry = ipc.call('test_function');
    await flush();
    listeners.test_function('ok');
    await expect(retry).resolves.toBe('ok');
  });

  test.each([
    ['db_read', 'cordovaBackendReady'],
    ['nsi_read', 'cordovaSwordReady']
  ])('waits for readiness before posting %s', async (name, readiness) => {
    let ready;
    window[readiness] = new Promise(resolve => { ready = resolve; });
    const result = ipc.call(name);
    await flush();
    expect(nodejs.channel.post).not.toHaveBeenCalled();
    ready();
    await flush();
    expect(nodejs.channel.post).toHaveBeenCalledWith(name);
    listeners[name]('ok');
    await expect(result).resolves.toBe('ok');
  });

  test('requests database initialization before waiting for a database response', async () => {
    let ready;
    window.cordovaBackendReady = new Promise(resolve => { ready = resolve; });
    window.cordovaStartDatabase = jest.fn();
    const result = ipc.call('db_read');
    await flush();
    expect(window.cordovaStartDatabase).toHaveBeenCalledTimes(1);
    expect(nodejs.channel.post).not.toHaveBeenCalled();
    ready();
    await flush();
    listeners.db_read('ok');
    await expect(result).resolves.toBe('ok');
  });
});
