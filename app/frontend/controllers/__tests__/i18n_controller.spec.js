/* This file is part of Ezra Bible App.

   Copyright (C) 2026 Ezra Bible App Development Team <contact@ezrabibleapp.net>

   Ezra Bible App is distributed in the hope that it will be useful,
   but WITHOUT ANY WARRANTY; without even the implied warranty of
   MERCHANTABILITY or FITNESS FOR A PARTICULAR PURPOSE.  See the
   GNU General Public License for more details.

   You should have received a copy of the GNU General Public License
   along with Ezra Bible App. See the file LICENSE.
   If not, see <http://www.gnu.org/licenses/>. */

jest.mock('jquery-i18next', () => ({ init: jest.fn() }));
jest.mock('../../ipc/i18n_ipc_backend.js', () => {
  class Backend {
    init() {}
    read(language, namespace, callback) {
      const translations = { en: 'English', ar: 'Arabic', de: 'German', 'pt-BR': 'Portuguese' };
      callback(null, { greeting: translations[language] || translations.en });
    }
  }
  Backend.type = 'backend';
  return Backend;
});

describe('application locale', () => {
  let controller;

  beforeEach(() => {
    jest.resetModules();
    global.platformHelper = {
      isElectron: () => false,
      isElectronRenderer: () => false,
      isElectronMain: () => false,
      isCordova: () => false,
      isTest: () => false,
      isMac: () => false
    };
    global.$ = jest.fn(() => ({ localize: jest.fn() }));
    global.ipcSettings = {
      get: jest.fn().mockResolvedValue(null),
      set: jest.fn().mockResolvedValue(),
      delete: jest.fn().mockResolvedValue()
    };
    controller = require('../i18n_controller.js');
  });

  test.each([
    ['it-IT', 'en', 'English'],
    ['en-US', 'en', 'English'],
    ['ar', 'ar', 'Arabic'],
    ['pt-PT', 'pt-BR', 'Portuguese']
  ])('detects %s as the displayed locale %s', async (systemLocale, expectedLocale, greeting) => {
    Object.defineProperty(navigator, 'language', { configurable: true, value: systemLocale });

    await controller.initI18N();

    expect(controller.getLocale()).toBe(expectedLocale);
    expect(controller.getSystemLocale()).toBe(expectedLocale);
    expect(i18n.t('greeting')).toBe(greeting);
  });

  test('uses the English fallback for an unsupported saved locale', async () => {
    Object.defineProperty(navigator, 'language', { configurable: true, value: 'de-DE' });
    ipcSettings.get.mockResolvedValue('it-IT');
    await controller.initI18N();

    await controller.initLocale();

    expect(controller.getLocale()).toBe('en');
    expect(i18n.t('greeting')).toBe('English');
  });

  test('publishes the effective locale and restores automatic detection', async () => {
    Object.defineProperty(navigator, 'language', { configurable: true, value: 'it-IT' });
    await controller.initI18N();
    const publish = jest.spyOn(require('../event_controller.js'), 'publishAsync');

    await controller.changeLocale('de');
    expect(controller.getLocale()).toBe('de');
    expect(i18n.t('greeting')).toBe('German');

    await controller.changeLocale('it-IT');
    expect(publish).toHaveBeenLastCalledWith('on-locale-changed', 'en');
    expect(controller.getLocale()).toBe('en');

    await controller.changeLocale('de');
    await controller.detectLocale();
    expect(controller.getLocale()).toBe('en');
    expect(publish).toHaveBeenLastCalledWith('on-locale-changed', 'en');
    expect(ipcSettings.delete).toHaveBeenCalledWith('appLocale');
  });
});
