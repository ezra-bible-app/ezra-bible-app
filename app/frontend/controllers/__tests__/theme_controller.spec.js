/* This file is part of Ezra Bible App.

   Copyright (C) 2026 Ezra Bible App Development Team <contact@ezrabibleapp.net>

   Ezra Bible App is free software: you can redistribute it and/or modify
   it under the terms of the GNU General Public License as published by
   the Free Software Foundation, either version 2 of the License, or
   (at your option) any later version. */

jest.mock('darkmode-js', () => jest.fn().mockImplementation(() => ({
  isActivated: () => global.document.body.classList.contains('darkmode--activated'),
  toggle: () => {
    global.document.body.classList.toggle('darkmode--activated');
    const color = global.document.body.classList.contains('darkmode--activated') ? '#1e1e1e' : '#f2f5f7';
    global.document.body.style.setProperty('--background-color', color);
  }
})));
jest.mock('../../helpers/ui_helper.js', () => jest.fn().mockImplementation(() => ({
  switchToTheme: jest.fn()
})));

const ThemeController = require('../theme_controller.js');

describe('Android status bar theme', () => {
  let controller;

  beforeEach(() => {
    document.body.className = '';
    document.body.style.setProperty('--background-color', '#f2f5f7');
    window.platformHelper = {
      isCordova: jest.fn().mockReturnValue(true),
      isAndroid: jest.fn().mockReturnValue(true),
      isMacOsMojaveOrLater: jest.fn().mockReturnValue(false)
    };
    window.StatusBar = {
      backgroundColorByHexString: jest.fn(),
      styleDefault: jest.fn(),
      styleLightContent: jest.fn()
    };
    window.app_controller = {
      optionsMenu: { _nightModeOption: { isChecked: false } },
      verse_statistics_chart: { repaintAllCharts: jest.fn().mockResolvedValue() }
    };
    window.ipcSettings = { get: jest.fn().mockResolvedValue(false) };
    controller = new ThemeController();
  });

  afterEach(() => {
    delete window.platformHelper;
    delete window.StatusBar;
    delete window.app_controller;
    delete window.ipcSettings;
    document.body.removeAttribute('style');
    document.body.className = '';
  });

  it('initializes the regular status bar even when no night mode is saved', async () => {
    ipcSettings.get.mockImplementation(async (key) => key === 'useNightMode' ? null : false);

    await controller.initNightMode();

    expect(StatusBar.backgroundColorByHexString).toHaveBeenLastCalledWith('#f2f5f7');
    expect(StatusBar.styleDefault).toHaveBeenCalledTimes(1);
    expect(StatusBar.styleLightContent).not.toHaveBeenCalled();
  });

  it('restores a saved night theme at startup', async () => {
    ipcSettings.get.mockImplementation(async (key) => key === 'useNightMode');
    app_controller.optionsMenu._nightModeOption.isChecked = true;

    await controller.initNightMode();

    expect(StatusBar.backgroundColorByHexString).toHaveBeenLastCalledWith('#1e1e1e');
    expect(StatusBar.styleLightContent).toHaveBeenCalledTimes(1);
  });

  it('updates icon and background colors on theme changes and repeated updates', async () => {
    app_controller.optionsMenu._nightModeOption.isChecked = true;
    await controller.useNightModeBasedOnOption();
    expect(StatusBar.backgroundColorByHexString).toHaveBeenLastCalledWith('#1e1e1e');
    expect(StatusBar.styleLightContent).toHaveBeenCalledTimes(1);

    await controller.useNightModeBasedOnOption();
    expect(StatusBar.styleLightContent).toHaveBeenCalledTimes(2);

    app_controller.optionsMenu._nightModeOption.isChecked = false;
    await controller.useNightModeBasedOnOption();
    expect(StatusBar.backgroundColorByHexString).toHaveBeenLastCalledWith('#f2f5f7');
    expect(StatusBar.styleDefault).toHaveBeenCalledTimes(1);
  });

  it.each([
    [false, true],
    [true, false]
  ])('does not change status bar outside Android Cordova (cordova=%s, android=%s)', (cordova, android) => {
    platformHelper.isCordova.mockReturnValue(cordova);
    platformHelper.isAndroid.mockReturnValue(android);

    controller.syncAndroidStatusBar();

    expect(StatusBar.backgroundColorByHexString).not.toHaveBeenCalled();
    expect(StatusBar.styleDefault).not.toHaveBeenCalled();
    expect(StatusBar.styleLightContent).not.toHaveBeenCalled();
  });

  it('logs when the status bar plugin is unavailable', () => {
    delete window.StatusBar;
    const log = jest.spyOn(console, 'error').mockImplementation(() => {});

    controller.syncAndroidStatusBar();

    expect(log).toHaveBeenCalledWith('Cannot update Android status bar: StatusBar plugin is unavailable.');
    log.mockRestore();
  });

  it('logs a missing background color and still updates the icons', () => {
    document.body.style.removeProperty('--background-color');
    const log = jest.spyOn(console, 'error').mockImplementation(() => {});

    controller.syncAndroidStatusBar();

    expect(log).toHaveBeenCalledWith('Cannot update Android status bar background: app background color is unavailable.');
    expect(StatusBar.backgroundColorByHexString).not.toHaveBeenCalled();
    expect(StatusBar.styleDefault).toHaveBeenCalledTimes(1);
    log.mockRestore();
  });
});
