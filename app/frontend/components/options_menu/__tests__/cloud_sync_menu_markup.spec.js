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

const fs = require('fs');
const path = require('path');

const ROOT = path.join(__dirname, '../../../../..');
const read = (rel) => fs.readFileSync(path.join(ROOT, rel), 'utf8');

function loadHtml(rel) {
  document.body.innerHTML = read(rel);
  return document.body;
}

describe('Setup cloud sync UI markup', () => {
  describe('options menu', () => {
    let body;
    beforeEach(() => { body = loadHtml('html/display_options_menu.html'); });

    it('labels the sync button "Setup cloud sync" instead of "Setup Dropbox"', () => {
      const button = body.querySelector('#setup-cloud-sync-button');
      expect(button).not.toBeNull();
      expect(button.getAttribute('i18n')).toBe('cloud-sync.setup-cloud-sync');
    });

    it('labels the zip install button provider-agnostically', () => {
      const button = body.querySelector('#install-cloud-zip-button');
      expect(button).not.toBeNull();
      expect(button.getAttribute('i18n')).toBe('cloud-sync.install-from-zip');
    });
  });

  describe('cloud sync dialog', () => {
    let body;
    beforeEach(() => { body = loadHtml('html/boxes.html'); });

    it('offers Dropbox and Nextcloud as provider radio buttons', () => {
      const radios = [...body.querySelectorAll('#cloud-sync-box input[type="radio"][name="cloud-sync-provider"]')];
      expect(radios.map(r => r.value).sort()).toEqual(['dropbox', 'nextcloud']);
    });

    it('keeps the existing Dropbox controls inside a Dropbox section', () => {
      const section = body.querySelector('#cloud-sync-box #dropbox-cloud-sync-settings');
      expect(section).not.toBeNull();
      expect(section.querySelector('#link-dropbox-account')).not.toBeNull();
      expect(section.querySelector('#reset-dropbox-account-link')).not.toBeNull();
    });

    it('has a Nextcloud section with url, username, password and a test button', () => {
      const section = body.querySelector('#cloud-sync-box #nextcloud-cloud-sync-settings');
      expect(section).not.toBeNull();
      expect(section.querySelector('#nextcloud-url')).not.toBeNull();
      expect(section.querySelector('#nextcloud-username')).not.toBeNull();
      expect(section.querySelector('#test-nextcloud-connection')).not.toBeNull();
      expect(section.querySelector('#nextcloud-connection-status')).not.toBeNull();
    });

    it('masks the Nextcloud password field', () => {
      const pw = body.querySelector('#nextcloud-password');
      expect(pw).not.toBeNull();
      expect(pw.getAttribute('type')).toBe('password');
      expect(pw.getAttribute('autocomplete')).toBe('off');
    });

    it('keeps the shared sync options and the custom module repo outside the provider sections', () => {
      ['database-sync', 'sync-dropbox-after-changes', 'only-sync-on-wifi',
       'use-custom-module-repo', 'custom-module-repo-folder', 'validate-custom-repo-button'].forEach((id) => {
        const el = body.querySelector(`#cloud-sync-box #${id}`);
        expect(el).not.toBeNull();
        expect(el.closest('#dropbox-cloud-sync-settings')).toBeNull();
        expect(el.closest('#nextcloud-cloud-sync-settings')).toBeNull();
      });
    });
  });

  describe('i18n', () => {
    const en = JSON.parse(read('locales/en/translation.json'));

    it.each([
      'setup-cloud-sync',
      'provider',
      'provider-dropbox',
      'provider-nextcloud',
      'nextcloud-url',
      'nextcloud-username',
      'nextcloud-password',
      'nextcloud-test-connection',
    ])('defines cloud-sync.%s in English', (key) => {
      expect(en['cloud-sync'] && en['cloud-sync'][key]).toEqual(expect.any(String));
    });

    it('every i18n key referenced in the cloud sync dialog exists in English', () => {
      const body = loadHtml('html/boxes.html');
      const keys = [...body.querySelectorAll('#cloud-sync-box [i18n]')]
        .map(el => el.getAttribute('i18n').replace(/^\[html\]/, ''));

      const missing = keys.filter((k) => {
        const [ns, name] = k.split('.');
        return !(en[ns] && typeof en[ns][name] === 'string');
      });

      expect(missing).toEqual([]);
    });
  });
});
