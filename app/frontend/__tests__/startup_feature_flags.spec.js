/* This file is part of Ezra Bible App.

   Copyright (C) 2026 Ezra Bible App Development Team <contact@ezrabibleapp.net>

   Ezra Bible App is free software: you can redistribute it and/or modify
   it under the terms of the GNU General Public License as published by
   the Free Software Foundation, either version 2 of the License, or
   (at your option) any later version. */

jest.mock('../helpers/ui_helper.js');
jest.mock('../controllers/cloud_sync/cloud_sync_controller.js', () => ({}));
jest.mock('../components/feature_selection.js', () => ({
  toggleFeatureFlag: jest.fn((name, enabled) => { global.window.featureFlags[name] = enabled; })
}));

const Startup = require('../startup.js');

describe('startup feature flag overrides', () => {
  afterEach(() => {
    delete window.ipcSettings;
    delete window.featureFlags;
    delete window.featureFlagOverrides;
    document.body.innerHTML = '';
  });

  test.each([
    [true, true, false],
    [false, false, false],
    [true, false, true],
    [false, true, true],
    [null, true, true]
  ])('saved cloud state %s and effective state %s', async (saved, effective, shouldWrite) => {
    const startup = new Startup();
    window.featureFlags = { ezraCloudSync: true };
    window.ipcSettings = {
      get: jest.fn(async key => key === 'featureFlags' ? { ezraCloudSync: effective } : saved),
      set: jest.fn().mockResolvedValue(undefined)
    };

    await startup.loadFeatureFlagOverrides();

    expect(window.featureFlags.ezraCloudSync).toBe(effective);
    if (shouldWrite) {
      expect(window.ipcSettings.set).toHaveBeenCalledWith('cloudSyncFeatureEnabled', effective);
    } else {
      expect(window.ipcSettings.set).not.toHaveBeenCalled();
    }
  });

  test('rejects invalid overrides without changing the saved cloud state', async () => {
    const startup = new Startup();
    document.body.innerHTML = '<div id="startup-loading-indicator"></div>';
    window.featureFlags = { ezraCloudSync: true };
    window.ipcSettings = {
      get: jest.fn().mockResolvedValue({ ezraCloudSync: 'false' }),
      set: jest.fn()
    };
    const error = jest.spyOn(console, 'error').mockImplementation(() => {});
    try {
      await expect(startup.loadFeatureFlagOverrides()).rejects.toThrow('Invalid saved feature flag settings');
      expect(window.ipcSettings.set).not.toHaveBeenCalled();
    } finally {
      error.mockRestore();
    }
  });
});
