/* This file is part of Ezra Bible App.

   Copyright (C) 2019 - 2026 Ezra Bible App Development Team <contact@ezrabibleapp.net>

   Ezra Bible App is free software: you can redistribute it and/or modify
   it under the terms of the GNU General Public License as published by
   the Free Software Foundation, either version 2 of the License, or
   (at your option) any later version.

   Ezra Bible App is distributed in the hope that it will be useful,
   but WITHOUT ANY WARRANTY; without even the implied warranty of
   MERCHANTABILITY or FITNESS FOR A PARTICULAR PURPOSE.  See the
   GNU General Public License for more details.

   You should have received a copy of the GNU General Public License
   along with Ezra Bible App. See the file LICENSE.
   If not, see <http://www.gnu.org/licenses/>. */

jest.mock('../../controllers/i18n_controller.js', () => ({}));

const UiHelper = require('../ui_helper.js');

describe('UiHelper.getDialogButtons', () => {
  const originalPlatform = process.platform;
  const cancelHandler = () => {};
  const actionHandler = () => {};

  // process.platform is not writable in the Jest jsdom environment, therefore it needs to be redefined
  function setPlatform(platform) {
    Object.defineProperty(process, 'platform', { value: platform });
  }

  afterEach(() => {
    setPlatform(originalPlatform);
    delete global.platformHelper;
    delete window.ipcGeneral;
  });

  it('returns the cancel button first on non-Windows platforms', () => {
    global.platformHelper = { isElectron: () => false };
    setPlatform('linux');

    const buttons = new UiHelper().getDialogButtons(
      'Cancel', cancelHandler,
      'Save', actionHandler
    );

    expect(Object.keys(buttons)).toEqual(['Cancel', 'Save']);
    expect(buttons['Cancel']).toBe(cancelHandler);
    expect(buttons['Save']).toBe(actionHandler);
  });

  it('returns the action button first on Windows', () => {
    global.platformHelper = { isElectron: () => true };
    setPlatform('win32');

    const buttons = new UiHelper().getDialogButtons(
      'Cancel', cancelHandler,
      'Save', actionHandler
    );

    expect(Object.keys(buttons)).toEqual(['Save', 'Cancel']);
    expect(buttons['Cancel']).toBe(cancelHandler);
    expect(buttons['Save']).toBe(actionHandler);
  });

  describe('on Linux', () => {
    beforeEach(() => {
      global.platformHelper = { isElectron: () => true };
      setPlatform('linux');
    });

    it('returns the action button first on KDE', async () => {
      window.ipcGeneral = { getDesktopEnvironment: async () => 'kde' };

      const uiHelper = new UiHelper();
      await uiHelper.initDesktopEnvironment();

      const buttons = uiHelper.getDialogButtons(
        'Cancel', cancelHandler,
        'Save', actionHandler
      );

      expect(Object.keys(buttons)).toEqual(['Save', 'Cancel']);
      expect(buttons['Cancel']).toBe(cancelHandler);
      expect(buttons['Save']).toBe(actionHandler);
    });

    it('returns the cancel button first on GNOME', async () => {
      window.ipcGeneral = { getDesktopEnvironment: async () => 'gnome' };

      const uiHelper = new UiHelper();
      await uiHelper.initDesktopEnvironment();

      const buttons = uiHelper.getDialogButtons(
        'Cancel', cancelHandler,
        'Save', actionHandler
      );

      expect(Object.keys(buttons)).toEqual(['Cancel', 'Save']);
      expect(buttons['Cancel']).toBe(cancelHandler);
      expect(buttons['Save']).toBe(actionHandler);
    });

    it('returns the cancel button first when the desktop environment is unknown', async () => {
      window.ipcGeneral = { getDesktopEnvironment: async () => 'unknown' };

      const uiHelper = new UiHelper();
      await uiHelper.initDesktopEnvironment();

      const buttons = uiHelper.getDialogButtons(
        'Cancel', cancelHandler,
        'Save', actionHandler
      );

      expect(Object.keys(buttons)).toEqual(['Cancel', 'Save']);
      expect(buttons['Cancel']).toBe(cancelHandler);
      expect(buttons['Save']).toBe(actionHandler);
    });

    it('keeps the default (cancel first) when the IPC client is not available yet', () => {
      const buttons = new UiHelper().getDialogButtons(
        'Cancel', cancelHandler,
        'Save', actionHandler
      );

      expect(Object.keys(buttons)).toEqual(['Cancel', 'Save']);
      expect(buttons['Cancel']).toBe(cancelHandler);
      expect(buttons['Save']).toBe(actionHandler);
    });
  });
});
