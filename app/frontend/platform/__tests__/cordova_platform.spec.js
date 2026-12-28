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
    delete window.device;
    delete window.startupProfile;
    document.head.querySelector('meta[name="viewport"]')?.remove();
    document.body.removeAttribute('style');
    document.body.classList.remove('ios-simulator-viewport');
    jest.restoreAllMocks();
  });

  it.each([
    ['iOS Simulator', 'iOS', true, 'cover'],
    ['physical iOS device', 'iOS', false, 'contain'],
    ['Android emulator', 'Android', true, 'contain']
  ])('configures the viewport for %s', (description, platform, isVirtual, expectedFit) => {
    const viewport = document.createElement('meta');
    viewport.name = 'viewport';
    viewport.content = 'width=device-width, viewport-fit=contain';
    document.head.appendChild(viewport);
    window.device = { platform, isVirtual };
    window.platformHelper = { isCordova: () => true, isAndroid: () => false };
    window.uiHelper = { showGlobalLoadingIndicator: jest.fn() };
    const addListener = jest.spyOn(document, 'addEventListener');
    const cordovaPlatform = new CordovaPlatform();
    cordovaPlatform.isDebug = jest.fn(() => new Promise(() => {}));

    cordovaPlatform.init();
    const ready = addListener.mock.calls.find(([event]) => event === 'deviceready')[1];
    ready();

    expect(viewport.content).toBe(`width=device-width, viewport-fit=${expectedFit}`);
    expect(document.body.classList.contains('ios-simulator-viewport')).toBe(expectedFit === 'cover');
    document.removeEventListener('deviceready', ready);
  });

  it('reports a missing Simulator viewport instead of applying partial layout changes', () => {
    window.device = { platform: 'iOS', isVirtual: true };
    window.platformHelper = { isCordova: () => true, isAndroid: () => false };
    window.uiHelper = { showGlobalLoadingIndicator: jest.fn() };
    const logError = jest.spyOn(console, 'error').mockImplementation(() => {});
    const addListener = jest.spyOn(document, 'addEventListener');
    const cordovaPlatform = new CordovaPlatform();
    cordovaPlatform.isDebug = jest.fn(() => new Promise(() => {}));

    cordovaPlatform.init();
    const ready = addListener.mock.calls.find(([event]) => event === 'deviceready')[1];
    ready();

    expect(logError).toHaveBeenCalledWith('Cannot configure iOS Simulator viewport: expected viewport-fit=contain.');
    expect(document.body.classList.contains('ios-simulator-viewport')).toBe(false);
    document.removeEventListener('deviceready', ready);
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

  it('records backend readiness only when the Node initialization message arrives', () => {
    window.startupProfile = { mark: jest.fn() };
    const log = jest.spyOn(console, 'log').mockImplementation(() => {});
    const platform = new CordovaPlatform();
    platform.mainProcessListener('another message');
    platform.mainProcessListener('nodejs: cordova_main.js loaded / data dir: /app');
    expect(window.startupProfile.mark).toHaveBeenCalledTimes(1);
    expect(window.startupProfile.mark).toHaveBeenCalledWith('node-bridge-ready');
    expect(log).toHaveBeenCalledTimes(2);
  });
});
