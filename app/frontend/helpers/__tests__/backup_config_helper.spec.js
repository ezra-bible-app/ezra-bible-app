const fs = require('fs');
const path = require('path');
const {
  validateNextcloudConfig,
  buildBackupSettingsUpdate,
} = require('../backup_config_helper.js');

const VALID = { url: 'https://cloud.example.org', username: 'alice', password: 'secret' };

const SYNC_HISTORY_KEYS = [
  'lastDropboxSyncResult',
  'lastDropboxSyncTime',
  'lastDropboxDownloadTime',
  'lastDropboxUploadTime',
  'nextcloudLastSyncEtag',
  'nextcloudLastSyncLocalHash',
];

describe('backup_config_helper', () => {
  describe('validateNextcloudConfig', () => {
    it('accepts a complete https config with no warnings', () => {
      expect(validateNextcloudConfig(VALID)).toEqual({ valid: true, errors: {}, warnings: [] });
    });

    it('accepts a server URL with a sub-path', () => {
      expect(validateNextcloudConfig({ ...VALID, url: 'https://example.org/nextcloud' }).valid).toBe(true);
    });

    it.each([
      ['', 'backup.nextcloud-url-required'],
      ['   ', 'backup.nextcloud-url-required'],
      [undefined, 'backup.nextcloud-url-required'],
      ['cloud.example.org', 'backup.nextcloud-url-invalid'],
      ['ftp://cloud.example.org', 'backup.nextcloud-url-invalid'],
      ['https://', 'backup.nextcloud-url-invalid'],
    ])('rejects url %p with %s', (url, key) => {
      const result = validateNextcloudConfig({ ...VALID, url });
      expect(result.valid).toBe(false);
      expect(result.errors.url).toBe(key);
    });

    it('accepts plain http but warns that credentials are sent unencrypted', () => {
      const result = validateNextcloudConfig({ ...VALID, url: 'http://192.168.1.10' });
      expect(result.valid).toBe(true);
      expect(result.warnings).toContain('backup.nextcloud-insecure-http');
    });

    it.each(['', '   ', undefined])('requires a username (%p)', (username) => {
      const result = validateNextcloudConfig({ ...VALID, username });
      expect(result.valid).toBe(false);
      expect(result.errors.username).toBe('backup.nextcloud-username-required');
    });

    it.each(['', undefined])('requires a password (%p)', (password) => {
      const result = validateNextcloudConfig({ ...VALID, password });
      expect(result.valid).toBe(false);
      expect(result.errors.password).toBe('backup.nextcloud-password-required');
    });

    it('does not trim the password (spaces may be significant)', () => {
      expect(validateNextcloudConfig({ ...VALID, password: '  ' }).valid).toBe(true);
    });

    it('reports all field errors at once', () => {
      const result = validateNextcloudConfig({ url: '', username: '', password: '' });
      expect(Object.keys(result.errors).sort()).toEqual(['password', 'url', 'username']);
    });
  });

  describe('buildBackupSettingsUpdate', () => {
    const baseForm = {
      provider: 'nextcloud',
      nextcloud: { ...VALID },
      onlyWifi: true,
      enableBackgroundSync: true,
      syncAfterChanges: false,
    };

    it('stores the selected provider and shared options under the existing keys', () => {
      const { set } = buildBackupSettingsUpdate(
        { backupProvider: 'nextcloud', nextcloudUrl: VALID.url, nextcloudUsername: VALID.username },
        baseForm
      );

      expect(set).toMatchObject({
        backupProvider: 'nextcloud',
        dropboxOnlyWifi: true,
        dropboxEnableBackgroundSync: true,
        dropboxSyncAfterChanges: false,
      });
    });

    it('stores normalised Nextcloud credentials (trimmed url without trailing slash, trimmed username)', () => {
      const { set } = buildBackupSettingsUpdate({ backupProvider: null }, {
        ...baseForm,
        nextcloud: { url: '  https://cloud.example.org/  ', username: ' alice ', password: ' pw ' },
      });

      expect(set.nextcloudUrl).toBe('https://cloud.example.org');
      expect(set.nextcloudUsername).toBe('alice');
      expect(set.nextcloudPassword).toBe(' pw ');
    });

    it('resets sync history when switching from Dropbox to Nextcloud', () => {
      const { set, remove } = buildBackupSettingsUpdate({ backupProvider: 'dropbox' }, baseForm);

      expect(remove).toEqual(expect.arrayContaining(SYNC_HISTORY_KEYS));
      expect(set.firstDropboxSyncDone).toBe(false);
    });

    it('removes Dropbox credentials when switching to Nextcloud', () => {
      const { remove } = buildBackupSettingsUpdate({ backupProvider: 'dropbox' }, baseForm);

      expect(remove).toEqual(expect.arrayContaining(['dropboxToken', 'dropboxRefreshToken', 'dropboxLinkStatus']));
    });

    it('removes Nextcloud credentials when switching to Dropbox', () => {
      const { set, remove } = buildBackupSettingsUpdate(
        { backupProvider: 'nextcloud', nextcloudUrl: VALID.url, nextcloudUsername: VALID.username },
        { ...baseForm, provider: 'dropbox' }
      );

      expect(set.backupProvider).toBe('dropbox');
      expect(remove).toEqual(expect.arrayContaining(['nextcloudUrl', 'nextcloudUsername', 'nextcloudPassword']));
      expect(remove).toEqual(expect.arrayContaining(SYNC_HISTORY_KEYS));
      expect(set).not.toHaveProperty('nextcloudPassword');
    });

    it('resets sync history when the Nextcloud server changes', () => {
      const { set, remove } = buildBackupSettingsUpdate(
        { backupProvider: 'nextcloud', nextcloudUrl: 'https://old.example.org', nextcloudUsername: 'alice' },
        baseForm
      );

      expect(remove).toEqual(expect.arrayContaining(SYNC_HISTORY_KEYS));
      expect(set.firstDropboxSyncDone).toBe(false);
    });

    it('resets sync history when the Nextcloud username changes', () => {
      const { remove } = buildBackupSettingsUpdate(
        { backupProvider: 'nextcloud', nextcloudUrl: VALID.url, nextcloudUsername: 'bob' },
        baseForm
      );

      expect(remove).toEqual(expect.arrayContaining(SYNC_HISTORY_KEYS));
    });

    it('treats a URL that differs only by trailing slash/whitespace as unchanged', () => {
      const { set, remove } = buildBackupSettingsUpdate(
        { backupProvider: 'nextcloud', nextcloudUrl: VALID.url, nextcloudUsername: 'alice' },
        { ...baseForm, nextcloud: { ...VALID, url: VALID.url + '/ ' } }
      );

      expect(remove).not.toEqual(expect.arrayContaining(['lastDropboxSyncResult']));
      expect(set).not.toHaveProperty('firstDropboxSyncDone');
    });

    it('keeps sync history when only the password changes', () => {
      const { set, remove } = buildBackupSettingsUpdate(
        { backupProvider: 'nextcloud', nextcloudUrl: VALID.url, nextcloudUsername: VALID.username },
        { ...baseForm, nextcloud: { ...VALID, password: 'rotated' } }
      );

      expect(set.nextcloudPassword).toBe('rotated');
      expect(remove).toEqual([]);
      expect(set).not.toHaveProperty('firstDropboxSyncDone');
    });

    it('keeps everything when re-saving Dropbox unchanged', () => {
      const { set, remove } = buildBackupSettingsUpdate(
        { backupProvider: 'dropbox' },
        { ...baseForm, provider: 'dropbox' }
      );

      expect(remove).toEqual([]);
      expect(set).not.toHaveProperty('firstDropboxSyncDone');
      expect(set).not.toHaveProperty('nextcloudUrl');
    });

    it('disables the (Dropbox-only) custom module repo when Nextcloud is selected', () => {
      const { set } = buildBackupSettingsUpdate({ backupProvider: 'dropbox' }, baseForm);

      expect(set.dropboxUseCustomModuleRepo).toBe(false);
      expect(set.dropboxCustomModuleRepoValidated).toBe(false);
    });
  });

  describe('i18n', () => {
    it('every key the validator can emit exists in the English locale', () => {
      const en = JSON.parse(fs.readFileSync(path.join(__dirname, '../../../../locales/en/translation.json'), 'utf8'));
      const keys = [
        'backup.nextcloud-url-required',
        'backup.nextcloud-url-invalid',
        'backup.nextcloud-username-required',
        'backup.nextcloud-password-required',
        'backup.nextcloud-insecure-http',
        'backup.nextcloud-auth-failed',
        'backup.nextcloud-not-found',
        'backup.nextcloud-connection-failed',
        'backup.nextcloud-connection-success',
      ];

      keys.forEach((key) => {
        const [ns, name] = key.split('.');
        expect(en[ns] && en[ns][name]).toEqual(expect.any(String));
      });
    });
  });
});
