/* This file is part of Ezra Bible App.
   Licensed under the GNU General Public License, version 2 or later. */

const fs = require('fs');
const path = require('path');

it('places General above Display while retaining the two-column row breaks', () => {
  const menuPath = path.join(__dirname, '../../../../../html/display_options_menu.html');
  document.body.innerHTML = fs.readFileSync(menuPath, 'utf8');
  const groups = Array.from(document.querySelectorAll('.options-group'));
  const headings = groups.map(group => group.querySelector('.options-header').getAttribute('i18n'));
  expect(headings.slice(0, 5)).toEqual([
    'bible-browser.module-configuration',
    'bible-browser.text-options',
    'general.general-options',
    'bible-browser.bible-browser-layout',
    'bible-browser.display'
  ]);
  expect(groups[2].style.clear).toBe('both');
  expect(groups[4].style.clear).toBe('both');
  expect(groups[2].querySelector('#select-app-features-button')).not.toBeNull();
  expect(groups[4].querySelector('#useSystemTheme')).not.toBeNull();
});
