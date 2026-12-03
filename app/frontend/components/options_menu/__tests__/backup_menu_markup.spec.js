const fs = require('fs');
const path = require('path');

const ROOT = path.join(__dirname, '../../../../..');
const read = (rel) => fs.readFileSync(path.join(ROOT, rel), 'utf8');

function loadHtml(rel) {
  document.body.innerHTML = read(rel);
  return document.body;
}

describe('Setup backup UI markup', () => {
  describe('options menu', () => {
    let body;
    beforeEach(() => { body = loadHtml('html/display_options_menu.html'); });

    it('labels the sync button "Setup backup" instead of "Setup Dropbox"', () => {
      const button = body.querySelector('#setup-db-sync-button');
      expect(button).not.toBeNull();
      expect(button.getAttribute('i18n')).toBe('backup.setup-backup');
    });
  });

  describe('backup dialog', () => {
    let body;
    beforeEach(() => { body = loadHtml('html/boxes.html'); });

    it('offers Dropbox and Nextcloud as provider radio buttons', () => {
      const radios = [...body.querySelectorAll('#db-sync-box input[type="radio"][name="backup-provider"]')];
      expect(radios.map(r => r.value).sort()).toEqual(['dropbox', 'nextcloud']);
    });

    it('keeps the existing Dropbox controls inside a Dropbox section', () => {
      const section = body.querySelector('#db-sync-box #dropbox-backup-settings');
      expect(section).not.toBeNull();
      expect(section.querySelector('#link-dropbox-account')).not.toBeNull();
      expect(section.querySelector('#reset-dropbox-account-link')).not.toBeNull();
      expect(section.querySelector('#use-custom-module-repo')).not.toBeNull();
    });

    it('has a Nextcloud section with url, username, password and a test button', () => {
      const section = body.querySelector('#db-sync-box #nextcloud-backup-settings');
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

    it('keeps the shared sync options outside the provider sections', () => {
      ['database-sync', 'sync-dropbox-after-changes', 'only-sync-on-wifi'].forEach((id) => {
        const el = body.querySelector(`#db-sync-box #${id}`);
        expect(el).not.toBeNull();
        expect(el.closest('#dropbox-backup-settings')).toBeNull();
        expect(el.closest('#nextcloud-backup-settings')).toBeNull();
      });
    });
  });

  describe('i18n', () => {
    const en = JSON.parse(read('locales/en/translation.json'));

    it.each([
      'setup-backup',
      'provider',
      'provider-dropbox',
      'provider-nextcloud',
      'nextcloud-url',
      'nextcloud-username',
      'nextcloud-password',
      'nextcloud-test-connection',
    ])('defines backup.%s in English', (key) => {
      expect(en.backup && en.backup[key]).toEqual(expect.any(String));
    });

    it('every i18n key referenced in the backup dialog exists in English', () => {
      const body = loadHtml('html/boxes.html');
      const keys = [...body.querySelectorAll('#db-sync-box [i18n]')]
        .map(el => el.getAttribute('i18n').replace(/^\[html\]/, ''));

      const missing = keys.filter((k) => {
        const [ns, name] = k.split('.');
        return !(en[ns] && typeof en[ns][name] === 'string');
      });

      expect(missing).toEqual([]);
    });
  });
});
