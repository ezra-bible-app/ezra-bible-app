/* This file is part of Ezra Bible App.

   Copyright (C) 2026 Ezra Bible App Development Team <contact@ezrabibleapp.net>

   Ezra Bible App is free software: you can redistribute it and/or modify
   it under the terms of the GNU General Public License as published by
   the Free Software Foundation, either version 2 of the License, or
   (at your option) any later version. */

jest.mock('../../ipc/ipc_general.js');
jest.mock('../../ipc/ipc_i18n.js');
jest.mock('../../controllers/i18n_controller.js');
jest.mock('../../controllers/verse_list_controller.js');

const CordovaPlatform = require('../cordova_platform.js');

describe('Cordova fullscreen', () => {
  afterEach(() => {
    delete window.device;
    delete window.AndroidFullScreen;
    delete window.theme_controller;
  });

  it('restores the Android status bar theme after leaving fullscreen', () => {
    window.device = { platform: 'Android' };
    window.AndroidFullScreen = {
      immersiveMode: jest.fn((success) => success()),
      showSystemUI: jest.fn((success) => success())
    };
    window.theme_controller = { syncAndroidStatusBar: jest.fn() };
    const cordovaPlatform = new CordovaPlatform();

    cordovaPlatform.toggleFullScreen();
    expect(theme_controller.syncAndroidStatusBar).not.toHaveBeenCalled();

    cordovaPlatform.toggleFullScreen();
    expect(theme_controller.syncAndroidStatusBar).toHaveBeenCalledTimes(1);
  });
});

describe('Cordova startup', () => {
  afterEach(() => {
    delete window.platformHelper;
    delete window.StatusBar;
    delete window.uiHelper;
    document.body.removeAttribute('style');
    jest.restoreAllMocks();
  });

  it('updates the status bar on deviceready before waiting for startup', () => {
    document.body.style.setProperty('--background-color', '#f2f5f7');
    window.platformHelper = { isCordova: () => true, isAndroid: () => true };
    window.StatusBar = {
      backgroundColorByHexString: jest.fn(),
      styleDefault: jest.fn(),
      styleLightContent: jest.fn()
    };
    window.uiHelper = { showGlobalLoadingIndicator: jest.fn() };
    const addListener = jest.spyOn(document, 'addEventListener');
    const cordovaPlatform = new CordovaPlatform();
    cordovaPlatform.isDebug = jest.fn(() => new Promise(() => {}));

    cordovaPlatform.init();
    const ready = addListener.mock.calls.find(([event]) => event === 'deviceready')[1];
    expect(StatusBar.styleDefault).not.toHaveBeenCalled();

    ready();

    expect(StatusBar.backgroundColorByHexString).toHaveBeenCalledWith('#f2f5f7');
    expect(StatusBar.styleDefault).toHaveBeenCalledTimes(1);
    expect(StatusBar.styleLightContent).not.toHaveBeenCalled();
    expect(cordovaPlatform.isDebug).toHaveBeenCalledTimes(1);
    expect(StatusBar.styleDefault.mock.invocationCallOrder[0]).toBeLessThan(cordovaPlatform.isDebug.mock.invocationCallOrder[0]);
    document.removeEventListener('deviceready', ready);
  });
});
