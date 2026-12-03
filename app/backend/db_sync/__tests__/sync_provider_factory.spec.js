const {
  getActiveBackupProvider,
  hasValidSyncConfig,
  createSyncProvider,
  saveSyncState,
} = require('../sync_provider_factory.js');
const DropboxSync = require('../dropbox_sync.js');
const NextcloudSync = require('../nextcloud_sync.js');

function makeConfig(values = {}) {
  const store = new Map(Object.entries(values));
  return {
    store,
    has: (k) => store.has(k),
    get: (k, d) => (store.has(k) ? store.get(k) : d),
    set: (k, v) => store.set(k, v),
    delete: (k) => store.delete(k),
  };
}

const DROPBOX = { dropboxToken: 'tok', dropboxRefreshToken: 'refresh' };
const NEXTCLOUD = {
  nextcloudUrl: 'https://cloud.example.org',
  nextcloudUsername: 'alice',
  nextcloudPassword: 'secret',
};

describe('sync_provider_factory', () => {
  describe('getActiveBackupProvider', () => {
    it('returns null when nothing is configured', () => {
      expect(getActiveBackupProvider(makeConfig())).toBeNull();
    });

    it('treats a legacy install with a Dropbox token and no backupProvider as dropbox', () => {
      expect(getActiveBackupProvider(makeConfig(DROPBOX))).toBe('dropbox');
    });

    it('returns the explicitly selected provider', () => {
      expect(getActiveBackupProvider(makeConfig({ backupProvider: 'nextcloud', ...NEXTCLOUD }))).toBe('nextcloud');
      expect(getActiveBackupProvider(makeConfig({ backupProvider: 'dropbox', ...DROPBOX }))).toBe('dropbox');
    });

    it('honours an explicit nextcloud selection even if old Dropbox tokens are still present', () => {
      expect(getActiveBackupProvider(makeConfig({ backupProvider: 'nextcloud', ...DROPBOX, ...NEXTCLOUD })))
        .toBe('nextcloud');
    });

    it('returns null for an unknown provider value', () => {
      expect(getActiveBackupProvider(makeConfig({ backupProvider: 'gdrive' }))).toBeNull();
    });
  });

  describe('hasValidSyncConfig', () => {
    it('is false when nothing is configured', () => {
      expect(hasValidSyncConfig(makeConfig())).toBe(false);
    });

    it('is true for a linked Dropbox (legacy, no backupProvider)', () => {
      expect(hasValidSyncConfig(makeConfig(DROPBOX))).toBe(true);
    });

    it.each([
      [{ dropboxToken: '' }],
      [{ dropboxToken: null }],
    ])('is false for Dropbox with empty token %p', (values) => {
      expect(hasValidSyncConfig(makeConfig({ backupProvider: 'dropbox', ...values }))).toBe(false);
    });

    it('is true for a complete Nextcloud config', () => {
      expect(hasValidSyncConfig(makeConfig({ backupProvider: 'nextcloud', ...NEXTCLOUD }))).toBe(true);
    });

    it.each(['nextcloudUrl', 'nextcloudUsername', 'nextcloudPassword'])(
      'is false for Nextcloud when %s is missing or empty', (key) => {
        expect(hasValidSyncConfig(makeConfig({ backupProvider: 'nextcloud', ...NEXTCLOUD, [key]: '' }))).toBe(false);
      }
    );

    it('is false whenever a customDatabaseDir is set (existing rule), for either provider', () => {
      expect(hasValidSyncConfig(makeConfig({ ...DROPBOX, customDatabaseDir: '/x' }))).toBe(false);
      expect(hasValidSyncConfig(makeConfig({ backupProvider: 'nextcloud', ...NEXTCLOUD, customDatabaseDir: '/x' })))
        .toBe(false);
    });
  });

  describe('createSyncProvider', () => {
    it('returns null when the config is not valid', () => {
      expect(createSyncProvider(makeConfig())).toBeNull();
      expect(createSyncProvider(makeConfig({ backupProvider: 'nextcloud', nextcloudUrl: 'https://x' }))).toBeNull();
    });

    it('creates a DropboxSync for Dropbox', () => {
      expect(createSyncProvider(makeConfig(DROPBOX))).toBeInstanceOf(DropboxSync);
    });

    it('creates a NextcloudSync pointed at the configured server', () => {
      const provider = createSyncProvider(makeConfig({ backupProvider: 'nextcloud', ...NEXTCLOUD }));

      expect(provider).toBeInstanceOf(NextcloudSync);
      expect(provider.davRoot).toBe('https://cloud.example.org/remote.php/dav/files/alice/');
    });

    it('passes the persisted Nextcloud sync state into the provider', () => {
      const provider = createSyncProvider(makeConfig({
        backupProvider: 'nextcloud',
        ...NEXTCLOUD,
        nextcloudLastSyncEtag: '"e1"',
        nextcloudLastSyncLocalHash: 'h1',
      }));

      expect(provider.getSyncState()).toEqual({ etag: '"e1"', localHash: 'h1' });
    });

    it('returns null (does not throw) for a malformed Nextcloud URL', () => {
      jest.spyOn(console, 'error').mockImplementation(() => {});
      expect(createSyncProvider(makeConfig({ backupProvider: 'nextcloud', ...NEXTCLOUD, nextcloudUrl: 'nope' })))
        .toBeNull();
      jest.restoreAllMocks();
    });
  });

  describe('saveSyncState', () => {
    it('persists the Nextcloud etag and local hash', () => {
      const config = makeConfig({ backupProvider: 'nextcloud', ...NEXTCLOUD });
      const provider = createSyncProvider(config);
      jest.spyOn(provider, 'getSyncState').mockReturnValue({ etag: '"e2"', localHash: 'h2' });

      saveSyncState(provider, config);

      expect(config.get('nextcloudLastSyncEtag')).toBe('"e2"');
      expect(config.get('nextcloudLastSyncLocalHash')).toBe('h2');
    });

    it('is a no-op for Dropbox', () => {
      const config = makeConfig(DROPBOX);
      const before = new Map(config.store);

      saveSyncState(createSyncProvider(config), config);

      expect(config.store).toEqual(before);
    });
  });
});
