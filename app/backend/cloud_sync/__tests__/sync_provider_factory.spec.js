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

const {
  getActiveCloudSyncProvider,
  hasCloudStorageCredentials,
  hasValidSyncConfig,
  createCloudStorageProvider,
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
  describe('getActiveCloudSyncProvider', () => {
    it('returns null when nothing is configured', () => {
      expect(getActiveCloudSyncProvider(makeConfig())).toBeNull();
    });

    it('treats a legacy install with a Dropbox token and no cloudSyncProvider as dropbox', () => {
      expect(getActiveCloudSyncProvider(makeConfig(DROPBOX))).toBe('dropbox');
    });

    it('returns the explicitly selected provider', () => {
      expect(getActiveCloudSyncProvider(makeConfig({ cloudSyncProvider: 'nextcloud', ...NEXTCLOUD }))).toBe('nextcloud');
      expect(getActiveCloudSyncProvider(makeConfig({ cloudSyncProvider: 'dropbox', ...DROPBOX }))).toBe('dropbox');
    });

    it('honours an explicit nextcloud selection even if old Dropbox tokens are still present', () => {
      expect(getActiveCloudSyncProvider(makeConfig({ cloudSyncProvider: 'nextcloud', ...DROPBOX, ...NEXTCLOUD })))
        .toBe('nextcloud');
    });

    it('returns null for an unknown provider value', () => {
      expect(getActiveCloudSyncProvider(makeConfig({ cloudSyncProvider: 'gdrive' }))).toBeNull();
    });
  });

  describe('hasValidSyncConfig', () => {
    it('is false when nothing is configured', () => {
      expect(hasValidSyncConfig(makeConfig())).toBe(false);
    });

    it('is true for a linked Dropbox (legacy, no cloudSyncProvider)', () => {
      expect(hasValidSyncConfig(makeConfig(DROPBOX))).toBe(true);
    });

    it.each([
      [{ dropboxToken: '' }],
      [{ dropboxToken: null }],
    ])('is false for Dropbox with empty token %p', (values) => {
      expect(hasValidSyncConfig(makeConfig({ cloudSyncProvider: 'dropbox', ...values }))).toBe(false);
    });

    it('is true for a complete Nextcloud config', () => {
      expect(hasValidSyncConfig(makeConfig({ cloudSyncProvider: 'nextcloud', ...NEXTCLOUD }))).toBe(true);
    });

    it.each(['nextcloudUrl', 'nextcloudUsername', 'nextcloudPassword'])(
      'is false for Nextcloud when %s is missing or empty', (key) => {
        expect(hasValidSyncConfig(makeConfig({ cloudSyncProvider: 'nextcloud', ...NEXTCLOUD, [key]: '' }))).toBe(false);
      }
    );

    it('is false whenever a customDatabaseDir is set (existing rule), for either provider', () => {
      expect(hasValidSyncConfig(makeConfig({ ...DROPBOX, customDatabaseDir: '/x' }))).toBe(false);
      expect(hasValidSyncConfig(makeConfig({ cloudSyncProvider: 'nextcloud', ...NEXTCLOUD, customDatabaseDir: '/x' })))
        .toBe(false);
    });
  });

  describe('createSyncProvider', () => {
    it('returns null when the config is not valid', () => {
      expect(createSyncProvider(makeConfig())).toBeNull();
      expect(createSyncProvider(makeConfig({ cloudSyncProvider: 'nextcloud', nextcloudUrl: 'https://x' }))).toBeNull();
    });

    it('creates a DropboxSync for Dropbox', () => {
      expect(createSyncProvider(makeConfig(DROPBOX))).toBeInstanceOf(DropboxSync);
    });

    it('creates a NextcloudSync pointed at the configured server', () => {
      const provider = createSyncProvider(makeConfig({ cloudSyncProvider: 'nextcloud', ...NEXTCLOUD }));

      expect(provider).toBeInstanceOf(NextcloudSync);
      expect(provider.davRoot).toBe('https://cloud.example.org/remote.php/dav/files/alice/');
    });

    it('passes the persisted Nextcloud sync state into the provider', () => {
      const provider = createSyncProvider(makeConfig({
        cloudSyncProvider: 'nextcloud',
        ...NEXTCLOUD,
        nextcloudLastSyncEtag: '"e1"',
        nextcloudLastSyncLocalHash: 'h1',
      }));

      expect(provider.getSyncState()).toEqual({ etag: '"e1"', localHash: 'h1' });
    });

    it('returns null (does not throw) for a malformed Nextcloud URL', () => {
      jest.spyOn(console, 'error').mockImplementation(() => {});
      expect(createSyncProvider(makeConfig({ cloudSyncProvider: 'nextcloud', ...NEXTCLOUD, nextcloudUrl: 'nope' })))
        .toBeNull();
      jest.restoreAllMocks();
    });
  });

  describe('hasCloudStorageCredentials / createCloudStorageProvider', () => {
    it('is false / null when nothing is configured', () => {
      expect(hasCloudStorageCredentials(makeConfig())).toBe(false);
      expect(createCloudStorageProvider(makeConfig())).toBeNull();
    });

    it('ignores customDatabaseDir (the cloud storage is also used for the custom module repo)', () => {
      const dropbox = makeConfig({ ...DROPBOX, customDatabaseDir: '/x' });
      const nextcloud = makeConfig({ cloudSyncProvider: 'nextcloud', ...NEXTCLOUD, customDatabaseDir: '/x' });

      expect(hasValidSyncConfig(dropbox)).toBe(false);
      expect(hasCloudStorageCredentials(dropbox)).toBe(true);
      expect(createCloudStorageProvider(dropbox)).toBeInstanceOf(DropboxSync);

      expect(hasValidSyncConfig(nextcloud)).toBe(false);
      expect(hasCloudStorageCredentials(nextcloud)).toBe(true);
      expect(createCloudStorageProvider(nextcloud)).toBeInstanceOf(NextcloudSync);
    });

    it('requires complete Nextcloud credentials', () => {
      const config = makeConfig({ cloudSyncProvider: 'nextcloud', ...NEXTCLOUD, nextcloudPassword: '' });
      expect(hasCloudStorageCredentials(config)).toBe(false);
      expect(createCloudStorageProvider(config)).toBeNull();
    });
  });

  describe('saveSyncState', () => {
    it('persists the Nextcloud etag and local hash', () => {
      const config = makeConfig({ cloudSyncProvider: 'nextcloud', ...NEXTCLOUD });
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
