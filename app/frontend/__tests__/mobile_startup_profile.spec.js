/* This file is part of Ezra Bible App.

   Copyright (C) 2026 Ezra Bible App Development Team <contact@ezrabibleapp.net>

   Ezra Bible App is free software: you can redistribute it and/or modify
   it under the terms of the GNU General Public License as published by
   the Free Software Foundation, either version 2 of the License, or
   (at your option) any later version. */

const fs = require('fs');
const path = require('path');
const vm = require('vm');

const script = fs.readFileSync(path.join(__dirname, '../../../lib/startup_profile.js'), 'utf8');

function runProfile(setting, entries=[]) {
  const listeners = {};
  const performance = {
    now: jest.fn().mockReturnValue(12.5),
    mark: jest.fn(),
    getEntriesByName: jest.fn().mockReturnValue(entries)
  };
  const window = { localStorage: { getItem: jest.fn().mockReturnValue(setting) }, performance };
  const document = { addEventListener: jest.fn((name, callback) => { listeners[name] = callback; }) };
  const console = { log: jest.fn(), warn: jest.fn() };
  vm.runInNewContext(script, { window, document, console });
  return { window, document, performance, listeners, console };
}

describe('mobile startup profiling', () => {
  it('does nothing unless explicitly enabled', () => {
    const result = runProfile(null);
    expect(result.window.startupProfile).toBeUndefined();
    expect(result.document.addEventListener).not.toHaveBeenCalled();
    expect(result.console.log).not.toHaveBeenCalled();
  });

  it('records navigation-relative milestones once', () => {
    const result = runProfile('1');
    result.listeners.DOMContentLoaded();
    result.listeners.deviceready();
    result.window.startupProfile.mark('node-ready');
    result.window.startupProfile.mark('node-ready');
    const events = result.console.log.mock.calls.map(([line]) =>
      JSON.parse(line.slice('STARTUP_PROFILE '.length)));
    expect(events).toEqual([
      { name: 'web-entry', ms: 12.5 },
      { name: 'dom-ready', ms: 12.5 },
      { name: 'device-ready', ms: 12.5 },
      { name: 'node-ready', ms: 12.5 }
    ]);
    expect(result.performance.mark).toHaveBeenCalledTimes(4);
  });

  it.each([[[], null], [[{ startTime: 42 }], 42]])(
    'reports paint entries or an unavailable value',
    (entries, expected) => {
      const result = runProfile('1', entries);
      result.window.startupProfile.reportPaint();
      expect(result.console.log).toHaveBeenLastCalledWith(
        'STARTUP_PROFILE ' + JSON.stringify({ name: 'first-contentful-paint', ms: expected })
      );
    }
  );

  it('does not prevent startup when storage is inaccessible', () => {
    const console = { log: jest.fn(), warn: jest.fn() };
    const window = { localStorage: { getItem: () => { throw new Error('unavailable'); } } };
    expect(() => vm.runInNewContext(script, { window, document: {}, console })).not.toThrow();
    expect(window.startupProfile).toBeUndefined();
    expect(console.warn).toHaveBeenCalledTimes(1);
  });

  it('reports an unavailable paint entry when the API is missing', () => {
    const result = runProfile('1');
    delete result.performance.getEntriesByName;
    result.window.startupProfile.reportPaint();
    expect(result.console.log).toHaveBeenLastCalledWith(
      'STARTUP_PROFILE ' + JSON.stringify({ name: 'first-contentful-paint', ms: null })
    );
  });
});
