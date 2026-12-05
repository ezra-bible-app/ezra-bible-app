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
const {
  validateNextcloudConfig,
  buildCloudSyncSettingsUpdate,
} = require('../cloud_sync_config_helper.js');

const VALID = { url: 'https://cloud.example.org', username: 'alice', password: 'secret' };

const SYNC_HISTORY_KEYS = [
  'lastDropboxSyncResult',
  'lastDropboxSyncTime',
  'lastDropboxDownloadTime',
  'lastDropboxUploadTime',
  'nextcloudLastSyncEtag',
  'nextcloudLastSyncLocalHash',
];

describe('cloud_sync_config_helper', () => {
  describe('validateNextcloudConfig', () => {
    it('accepts a complete https config with no warnings', () => {
      expect(validateNextcloudConfig(VALID)).toEqual({ valid: true, errors: {}, warnings: [] });
    });

    it('accepts a server URL with a sub-path', () => {
      expect(validateNextcloudConfig({ ...VALID, url: 'https://example.org/nextcloud' }).valid).toBe(true);
    });

    it.each([
      ['', 'cloud-sync.nextcloud-url-required'],
      ['   ', 'cloud-sync.nextcloud-url-required'],
      [undefined, 'cloud-sync.nextcloud-url-required'],
      ['cloud.example.org', 'cloud-sync.nextcloud-url-invalid'],
      ['ftp://cloud.example.org', 'cloud-sync.nextcloud-url-invalid'],
      ['https://', 'cloud-sync.nextcloud-url-invalid'],
    ])('rejects url %p with %s', (url, key) => {
      const result = validateNextcloudConfig({ ...VALID, url });
      expect(result.valid).toBe(false);
      expect(result.errors.url).toBe(key);
    });

    it('accepts plain http but warns that credentials are sent unencrypted', () => {
      const result = validateNextcloudConfig({ ...VALID, url: 'http://192.168.1.10' });
      expect(result.valid).toBe(true);
      expect(result.warnings).toContain('cloud-sync.nextcloud-insecure-http');
    });

    it.each(['', '   ', undefined])('requires a username (%p)', (username) => {
      const result = validateNextcloudConfig({ ...VALID, username });
      expect(result.valid).toBe(false);
      expect(result.errors.username).toBe('cloud-sync.nextcloud-username-required');
    });

    it.each(['', undefined])('requires a password (%p)', (password) => {
      const result = validateNextcloudConfig({ ...VALID, password });
      expect(result.valid).toBe(false);
      expect(result.errors.password).toBe('cloud-sync.nextcloud-password-required');
    });

    it('does not trim the password (spaces may be significant)', () => {
      expect(validateNextcloudConfig({ ...VALID, password: '  ' }).valid).toBe(true);
    });

    it('reports all field errors at once', () => {
      const result = validateNextcloudConfig({ url: '', username: '', password: '' });
      expect(Object.keys(result.errors).sort()).toEqual(['password', 'url', 'username']);
    });
  });

  describe('buildCloudSyncSettingsUpdate', () => {
    const baseForm = {
      provider: 'nextcloud',
      nextcloud: { ...VALID },
      onlyWifi: true,
      enableBackgroundSync: true,
      syncAfterChanges: false,
    };

    it('stores the selected provider and shared options under the existing keys', () => {
      const { set } = buildCloudSyncSettingsUpdate(
        { cloudSyncProvider: 'nextcloud', nextcloudUrl: VALID.url, nextcloudUsername: VALID.username },
        baseForm
      );

      expect(set).toMatchObject({
        cloudSyncProvider: 'nextcloud',
        dropboxOnlyWifi: true,
        dropboxEnableBackgroundSync: true,
        dropboxSyncAfterChanges: false,
      });
    });

    it('stores normalised Nextcloud credentials (trimmed url without trailing slash, trimmed username)', () => {
      const { set } = buildCloudSyncSettingsUpdate({ cloudSyncProvider: null }, {
        ...baseForm,
        nextcloud: { url: '  https://cloud.example.org/  ', username: ' alice ', password: ' pw ' },
      });

      expect(set.nextcloudUrl).toBe('https://cloud.example.org');
      expect(set.nextcloudUsername).toBe('alice');
      expect(set.nextcloudPassword).toBe(' pw ');
    });

    it('resets sync history when switching from Dropbox to Nextcloud', () => {
      const { set, remove } = buildCloudSyncSettingsUpdate({ cloudSyncProvider: 'dropbox' }, baseForm);

      expect(remove).toEqual(expect.arrayContaining(SYNC_HISTORY_KEYS));
      expect(set.firstDropboxSyncDone).toBe(false);
    });

    it('removes Dropbox credentials when switching to Nextcloud', () => {
      const { remove } = buildCloudSyncSettingsUpdate({ cloudSyncProvider: 'dropbox' }, baseForm);

      expect(remove).toEqual(expect.arrayContaining(['dropboxToken', 'dropboxRefreshToken', 'dropboxLinkStatus']));
    });

    it('removes Nextcloud credentials when switching to Dropbox', () => {
      const { set, remove } = buildCloudSyncSettingsUpdate(
        { cloudSyncProvider: 'nextcloud', nextcloudUrl: VALID.url, nextcloudUsername: VALID.username },
        { ...baseForm, provider: 'dropbox' }
      );

      expect(set.cloudSyncProvider).toBe('dropbox');
      expect(remove).toEqual(expect.arrayContaining(['nextcloudUrl', 'nextcloudUsername', 'nextcloudPassword']));
      expect(remove).toEqual(expect.arrayContaining(SYNC_HISTORY_KEYS));
      expect(set).not.toHaveProperty('nextcloudPassword');
    });

    it('resets sync history when the Nextcloud server changes', () => {
      const { set, remove } = buildCloudSyncSettingsUpdate(
        { cloudSyncProvider: 'nextcloud', nextcloudUrl: 'https://old.example.org', nextcloudUsername: 'alice' },
        baseForm
      );

      expect(remove).toEqual(expect.arrayContaining(SYNC_HISTORY_KEYS));
      expect(set.firstDropboxSyncDone).toBe(false);
    });

    it('resets sync history when the Nextcloud username changes', () => {
      const { remove } = buildCloudSyncSettingsUpdate(
        { cloudSyncProvider: 'nextcloud', nextcloudUrl: VALID.url, nextcloudUsername: 'bob' },
        baseForm
      );

      expect(remove).toEqual(expect.arrayContaining(SYNC_HISTORY_KEYS));
    });

    it('treats a URL that differs only by trailing slash/whitespace as unchanged', () => {
      const { set, remove } = buildCloudSyncSettingsUpdate(
        { cloudSyncProvider: 'nextcloud', nextcloudUrl: VALID.url, nextcloudUsername: 'alice' },
        { ...baseForm, nextcloud: { ...VALID, url: VALID.url + '/ ' } }
      );

      expect(remove).not.toEqual(expect.arrayContaining(['lastDropboxSyncResult']));
      expect(set).not.toHaveProperty('firstDropboxSyncDone');
    });

    it('keeps sync history when only the password changes', () => {
      const { set, remove } = buildCloudSyncSettingsUpdate(
        { cloudSyncProvider: 'nextcloud', nextcloudUrl: VALID.url, nextcloudUsername: VALID.username },
        { ...baseForm, nextcloud: { ...VALID, password: 'rotated' } }
      );

      expect(set.nextcloudPassword).toBe('rotated');
      expect(remove).toEqual([]);
      expect(set).not.toHaveProperty('firstDropboxSyncDone');
    });

    it('keeps everything when re-saving Dropbox unchanged', () => {
      const { set, remove } = buildCloudSyncSettingsUpdate(
        { cloudSyncProvider: 'dropbox' },
        { ...baseForm, provider: 'dropbox' }
      );

      expect(remove).toEqual([]);
      expect(set).not.toHaveProperty('firstDropboxSyncDone');
      expect(set).not.toHaveProperty('nextcloudUrl');
    });

    it('leaves the (provider-agnostic) custom module repo settings untouched', () => {
      const { set, remove } = buildCloudSyncSettingsUpdate({ cloudSyncProvider: 'dropbox' }, baseForm);

      expect(set).not.toHaveProperty('dropboxUseCustomModuleRepo');
      expect(set).not.toHaveProperty('dropboxCustomModuleRepo');
      expect(set).not.toHaveProperty('dropboxCustomModuleRepoValidated');
      expect(remove).not.toContain('dropboxUseCustomModuleRepo');
      expect(remove).not.toContain('dropboxCustomModuleRepo');
    });
  });

  describe('i18n', () => {
    it('every key the validator can emit exists in the English locale', () => {
      const en = JSON.parse(fs.readFileSync(path.join(__dirname, '../../../../locales/en/translation.json'), 'utf8'));
      const keys = [
        'cloud-sync.nextcloud-url-required',
        'cloud-sync.nextcloud-url-invalid',
        'cloud-sync.nextcloud-username-required',
        'cloud-sync.nextcloud-password-required',
        'cloud-sync.nextcloud-insecure-http',
        'cloud-sync.nextcloud-auth-failed',
        'cloud-sync.nextcloud-not-found',
        'cloud-sync.nextcloud-connection-failed',
        'cloud-sync.nextcloud-connection-success',
      ];

      keys.forEach((key) => {
        const [ns, name] = key.split('.');
        expect(en[ns] && en[ns][name]).toEqual(expect.any(String));
      });
    });
  });
});
