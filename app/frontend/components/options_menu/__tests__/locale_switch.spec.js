/* This file is part of Ezra Bible App.

   Copyright (C) 2026 Ezra Bible App Development Team <contact@ezrabibleapp.net>

   Ezra Bible App is distributed in the hope that it will be useful,
   but WITHOUT ANY WARRANTY; without even the implied warranty of
   MERCHANTABILITY or FITNESS FOR A PARTICULAR PURPOSE.  See the
   GNU General Public License for more details.

   You should have received a copy of the GNU General Public License
   along with Ezra Bible App. See the file LICENSE.
   If not, see <http://www.gnu.org/licenses/>. */

jest.mock('../../../controllers/i18n_controller.js', () => ({
  getAvailableLocales: () => ['ar', 'de', 'en'],
  getLocale: () => 'en'
}));
jest.mock('../../../controllers/event_controller.js', () => ({ subscribe: jest.fn() }));
jest.mock('../../../helpers/i18n_helper.js', () => ({ getLanguageName: code => code }));

const LocaleSwitch = require('../locale_switch.js');

describe('locale switch', () => {
  let localeSwitch;
  let selectmenu;

  beforeEach(() => {
    global.i18n = { t: key => key };
    selectmenu = jest.fn();
    global.$ = jest.fn(() => ({ selectmenu }));
    localeSwitch = new LocaleSwitch();
  });

  test('selects the active locale even if setting an option attribute does not update the select', () => {
    localeSwitch.selectEl.value = 'ar';
    const english = localeSwitch.selectEl.querySelector('[value="en"]');
    jest.spyOn(english, 'setAttribute').mockImplementation(() => {});

    localeSwitch.setSelected('en');

    expect(localeSwitch.value).toBe('en');
    expect(localeSwitch.selectEl.selectedIndex).toBe(2);
  });

  test('updates the selection and menu after changing locale', () => {
    localeSwitch.selectEl.value = 'de';
    const english = localeSwitch.selectEl.querySelector('[value="en"]');
    jest.spyOn(english, 'setAttribute').mockImplementation(() => {});

    localeSwitch.updateOptions('en');

    expect(localeSwitch.value).toBe('en');
    expect(selectmenu).toHaveBeenLastCalledWith();
  });
});
