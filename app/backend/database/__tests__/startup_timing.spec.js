/** @jest-environment node */
'use strict';

const timing = require('../startup_timing');

describe('database startup timing', () => {
  const originalSetting = process.env.EZRA_DB_STARTUP_PROFILING;

  afterEach(() => {
    if (originalSetting === undefined) delete process.env.EZRA_DB_STARTUP_PROFILING;
    else process.env.EZRA_DB_STARTUP_PROFILING = originalSetting;
    jest.restoreAllMocks();
  });

  test('does not log unless enabled', () => {
    delete process.env.EZRA_DB_STARTUP_PROFILING;
    const time = jest.spyOn(console, 'time');
    const timeEnd = jest.spyOn(console, 'timeEnd');
    timing.start('test')();
    expect(time).not.toHaveBeenCalled();
    expect(timeEnd).not.toHaveBeenCalled();
  });

  test('uses distinct labels for overlapping timers', () => {
    process.env.EZRA_DB_STARTUP_PROFILING = '1';
    const time = jest.spyOn(console, 'time').mockImplementation(() => {});
    const timeEnd = jest.spyOn(console, 'timeEnd').mockImplementation(() => {});
    const first = timing.start('test');
    const second = timing.start('test');
    first();
    second();
    expect(time).toHaveBeenCalledTimes(2);
    expect(time.mock.calls[0][0]).not.toBe(time.mock.calls[1][0]);
    expect(timeEnd.mock.calls.map(call => call[0])).toEqual(time.mock.calls.map(call => call[0]));
  });
});
