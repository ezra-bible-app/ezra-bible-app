/* This file is part of Ezra Bible App.

   Copyright (C) 2026 Ezra Bible App Development Team <contact@ezrabibleapp.net>

   Ezra Bible App is free software: you can redistribute it and/or modify
   it under the terms of the GNU General Public License as published by
   the Free Software Foundation, either version 2 of the License, or
   (at your option) any later version. */

jest.mock('../helpers/ui_helper.js');
jest.mock('../helpers/android_status_bar.js');
jest.mock('../controllers/cloud_sync/cloud_sync_controller.js', () => ({}));

const syncAndroidStatusBar = require('../helpers/android_status_bar.js');
const Startup = require('../startup.js');

describe('early startup theme', () => {
  afterEach(() => {
    delete window.ipcSettings;
    document.body.className = '';
    jest.clearAllMocks();
  });

  it.each([true, false])('synchronizes the status bar after restoring night mode=%s', async (nightMode) => {
    window.ipcSettings = { get: jest.fn().mockResolvedValue(nightMode) };
    syncAndroidStatusBar.mockImplementation(() => {
      expect(document.body.classList.contains('darkmode--activated')).toBe(nightMode);
    });

    await Startup.prototype.earlyInitNightMode();

    expect(ipcSettings.get).toHaveBeenCalledWith('useNightMode', false);
    expect(syncAndroidStatusBar).toHaveBeenCalledTimes(1);
  });
});
