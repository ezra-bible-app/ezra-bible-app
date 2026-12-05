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
const os = require('os');
const path = require('path');
const CloudModuleHelper = require('../cloud_module_helper.js');
const NextcloudSync = require('../nextcloud_sync.js');
const syncProviderFactory = require('../sync_provider_factory.js');
const { createFakeWebDavServer } = require('../test_support/fake_webdav_server.js');

const SERVER = 'https://cloud.example.org';
const USER = 'alice';
const PASS = 'secret';
const DAV_ROOT_PATH = '/remote.php/dav/files/alice/';
const appPath = (p) => `${DAV_ROOT_PATH}EzraBibleApp${p}`;

const NEXTCLOUD = {
  cloudSyncProvider: 'nextcloud',
  nextcloudUrl: SERVER,
  nextcloudUsername: USER,
  nextcloudPassword: PASS,
};

const KJV_CONF = '[KJV]\nDescription=King James Version\nLang=en\nModDrv=zText\nGlobalOptionFilter=OSISStrongs\n';
const STRONG_CONF = '[StrongsGreek]\nDescription=Strongs Greek\nLang=en\nModDrv=zLD\n';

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

describe('CloudModuleHelper', () => {
  let server;
  let config;
  let helper;
  let nsi;
  let userDataDir;
  let tempDir;
  let swordDir;

  beforeEach(() => {
    server = createFakeWebDavServer({ username: USER, password: PASS, davRootPath: DAV_ROOT_PATH });
    userDataDir = fs.mkdtempSync(path.join(os.tmpdir(), 'ezra-cloud-modules-userdata-'));
    tempDir = fs.mkdtempSync(path.join(os.tmpdir(), 'ezra-cloud-modules-tmp-'));
    swordDir = fs.mkdtempSync(path.join(os.tmpdir(), 'ezra-cloud-modules-sword-'));
    config = makeConfig();

    nsi = {
      // Simulates extracting mods.d.tar.gz: the archive content is a JSON map of conf file name => content
      unTarGZ: jest.fn((tarball, extractDir) => {
        const confs = JSON.parse(fs.readFileSync(tarball, 'utf8'));
        fs.mkdirSync(path.join(extractDir, 'mods.d'), { recursive: true });
        Object.entries(confs).forEach(([name, content]) => {
          fs.writeFileSync(path.join(extractDir, 'mods.d', name), content);
        });
      }),
      // Simulates extracting a module zip: the zip content is the conf file content
      unZip: jest.fn((zipFile, targetDir) => {
        fs.mkdirSync(path.join(targetDir, 'mods.d'), { recursive: true });
        fs.mkdirSync(path.join(targetDir, 'modules'), { recursive: true });
        fs.writeFileSync(path.join(targetDir, 'mods.d', 'module.conf'), fs.readFileSync(zipFile));
        return true;
      }),
      getSwordPath: () => swordDir,
      getLocalModule: jest.fn(() => null),
      refreshLocalModules: jest.fn(),
    };

    const platformHelper = {
      getUserDataPath: () => userDataDir,
      getTempDir: () => tempDir,
    };

    helper = new CloudModuleHelper(platformHelper, nsi, () => config);

    // Route Nextcloud requests to the fake server
    const createCloudStorageProvider = syncProviderFactory.createCloudStorageProvider;
    jest.spyOn(syncProviderFactory, 'createCloudStorageProvider').mockImplementation((cfg) => {
      if (syncProviderFactory.getActiveCloudSyncProvider(cfg) === 'nextcloud' &&
          syncProviderFactory.hasCloudStorageCredentials(cfg)) {
        return new NextcloudSync(cfg.get('nextcloudUrl'), cfg.get('nextcloudUsername'), cfg.get('nextcloudPassword'),
                                 { fetch: server.fetch });
      }
      return createCloudStorageProvider(cfg);
    });

    jest.spyOn(console, 'log').mockImplementation(() => {});
    jest.spyOn(console, 'warn').mockImplementation(() => {});
    jest.spyOn(console, 'error').mockImplementation(() => {});
  });

  afterEach(() => {
    [userDataDir, tempDir, swordDir].forEach(d => fs.rmSync(d, { recursive: true, force: true }));
    jest.restoreAllMocks();
  });

  function createRepo(repo = '/custom_module_repo') {
    server.setFile(appPath(`${repo}/mods.d.tar.gz`), JSON.stringify({ 'kjv.conf': KJV_CONF, 'strongsgreek.conf': STRONG_CONF }));
    server.setFile(appPath(`${repo}/packages/kjv.zip`), KJV_CONF);
  }

  function enableRepo(values = {}) {
    Object.entries({
      ...NEXTCLOUD,
      cloudSyncUseCustomModuleRepo: true,
      cloudSyncCustomModuleRepo: 'custom_module_repo',
      cloudSyncCustomModuleRepoValidated: true,
      ...values,
    }).forEach(([k, v]) => config.set(k, v));
  }

  describe('repository name', () => {
    it.each([
      [{}, null],
      [{ dropboxToken: 'tok' }, 'Dropbox'],
      [{ cloudSyncProvider: 'dropbox', dropboxToken: 'tok' }, 'Dropbox'],
      [NEXTCLOUD, 'Nextcloud'],
    ])('is the name of the active provider for %p', (values, expected) => {
      Object.entries(values).forEach(([k, v]) => config.set(k, v));
      expect(helper.getRepositoryName()).toBe(expected);
    });

    it('only recognizes the repository of the active provider', () => {
      enableRepo();
      expect(helper.isCloudRepository('Nextcloud')).toBe(true);
      expect(helper.isCloudRepository('Dropbox')).toBe(false);
      expect(helper.isCloudRepository('CrossWire')).toBe(false);
      expect(helper.isCloudRepository(null)).toBe(false);
    });
  });

  describe('isCustomModuleRepoEnabled', () => {
    it('is true for a validated Nextcloud repository', () => {
      enableRepo();
      expect(helper.isCustomModuleRepoEnabled()).toBe(true);
    });

    it('requires the validation only if asked to', () => {
      enableRepo({ cloudSyncCustomModuleRepoValidated: false });
      expect(helper.isCustomModuleRepoEnabled()).toBe(false);
      expect(helper.isCustomModuleRepoEnabled(false)).toBe(true);
    });

    it('is false without cloud storage credentials', () => {
      enableRepo({ nextcloudPassword: '' });
      expect(helper.isCustomModuleRepoEnabled()).toBe(false);
    });
  });

  describe('validateCustomModuleRepo (Nextcloud)', () => {
    beforeEach(() => {
      Object.entries(NEXTCLOUD).forEach(([k, v]) => config.set(k, v));
    });

    it('accepts a valid repository', async () => {
      createRepo();
      await expect(helper.validateCustomModuleRepo('custom_module_repo')).resolves.toEqual({ valid: true, errorKey: '' });
    });

    it.each(['/custom_module_repo', 'custom_module_repo/', '  custom_module_repo  '])(
      'normalizes the repository path %p', async (repo) => {
        createRepo();
        await expect(helper.validateCustomModuleRepo(repo)).resolves.toMatchObject({ valid: true });
      }
    );

    it('reports a missing repository folder', async () => {
      await expect(helper.validateCustomModuleRepo('missing'))
        .resolves.toMatchObject({ valid: false, errorKey: 'cloud-sync.repo-validation-error-not-found' });
    });

    it('reports a missing index file', async () => {
      server.setFile(appPath('/repo/packages/kjv.zip'), 'zip');
      await expect(helper.validateCustomModuleRepo('repo'))
        .resolves.toMatchObject({ valid: false, errorKey: 'cloud-sync.repo-validation-error-index-not-found' });
    });

    it('reports a missing packages folder', async () => {
      server.setFile(appPath('/repo/mods.d.tar.gz'), '{}');
      await expect(helper.validateCustomModuleRepo('repo'))
        .resolves.toMatchObject({ valid: false, errorKey: 'cloud-sync.repo-validation-error-packages-not-found' });
    });

    it('reports an empty packages folder', async () => {
      server.setFile(appPath('/repo/mods.d.tar.gz'), '{}');
      server.mkdir(appPath('/repo/packages'));
      await expect(helper.validateCustomModuleRepo('repo'))
        .resolves.toMatchObject({ valid: false, errorKey: 'cloud-sync.repo-validation-error-packages-empty' });
    });

    it('reports an empty path', async () => {
      await expect(helper.validateCustomModuleRepo('  '))
        .resolves.toMatchObject({ valid: false, errorKey: 'cloud-sync.repo-validation-error-empty-path' });
    });

    it('reports other errors (e.g. wrong credentials) as unknown errors', async () => {
      config.set('nextcloudPassword', 'wrong');
      await expect(helper.validateCustomModuleRepo('repo'))
        .resolves.toMatchObject({ valid: false, errorKey: 'cloud-sync.repo-validation-error-unknown' });
    });
  });

  describe('validateCustomModuleRepo with unsaved dialog settings', () => {
    it('reports a missing cloud storage configuration', async () => {
      await expect(helper.validateCustomModuleRepo('repo'))
        .resolves.toMatchObject({ valid: false, errorKey: 'cloud-sync.repo-validation-error-not-configured' });
    });

    it('validates against the Nextcloud settings passed by the dialog', async () => {
      config.set('dropboxToken', 'tok'); // saved configuration: Dropbox
      createRepo();

      await expect(helper.validateCustomModuleRepo('custom_module_repo', NEXTCLOUD))
        .resolves.toEqual({ valid: true, errorKey: '' });
      expect(server.requests.length).toBeGreaterThan(0);
    });

    it('ignores settings that the dialog must not override', async () => {
      await expect(helper.validateCustomModuleRepo('repo', { dropboxToken: 'injected' }))
        .resolves.toMatchObject({ valid: false, errorKey: 'cloud-sync.repo-validation-error-not-configured' });
    });
  });

  describe('modules cache', () => {
    it('caches the modules of the repository, labelled with the provider name', async () => {
      enableRepo();
      createRepo();

      await helper.updateCloudModulesCache();
      const modules = await helper.getCloudModules();

      expect(modules.map(m => m.name).sort()).toEqual(['KJV', 'StrongsGreek']);
      expect(modules.every(m => m.repository === 'Nextcloud')).toBe(true);
      expect(modules.find(m => m.name === 'KJV')).toMatchObject({
        description: 'King James Version', language: 'en', type: 'Biblical Texts', hasStrongs: true
      });
    });

    it('ignores the cache after switching the provider or the repository', async () => {
      enableRepo();
      createRepo();
      await helper.updateCloudModulesCache();

      config.set('cloudSyncCustomModuleRepo', 'other_repo');
      await expect(helper.getCloudModules()).resolves.toEqual([]);

      config.set('cloudSyncCustomModuleRepo', 'custom_module_repo');
      config.set('cloudSyncProvider', 'dropbox');
      await expect(helper.getCloudModules()).resolves.toEqual([]);
    });

    it('clears the cache when the custom module repo is disabled', async () => {
      enableRepo();
      createRepo();
      await helper.updateCloudModulesCache();

      config.set('cloudSyncUseCustomModuleRepo', false);
      await helper.updateCloudModulesCache();

      expect(fs.existsSync(helper.getCacheFilePath())).toBe(false);
    });

    it('reads the legacy Dropbox cache of earlier versions', async () => {
      config.set('dropboxToken', 'tok');
      fs.writeFileSync(helper.getLegacyDropboxCacheFilePath(), JSON.stringify([{ name: 'KJV', repository: 'Dropbox' }]));

      await expect(helper.getCloudModules()).resolves.toEqual([{ name: 'KJV', repository: 'Dropbox' }]);
    });

    it('does not use the legacy Dropbox cache for Nextcloud', async () => {
      enableRepo();
      fs.writeFileSync(helper.getLegacyDropboxCacheFilePath(), JSON.stringify([{ name: 'KJV' }]));

      await expect(helper.getCloudModules()).resolves.toEqual([]);
    });
  });

  describe('installCloudModule', () => {
    it('downloads the package of the module and extracts it into the SWORD directory', async () => {
      enableRepo();
      createRepo();
      const progressCB = jest.fn();

      await expect(helper.installCloudModule('KJV', progressCB)).resolves.toBe(0);

      expect(nsi.unZip).toHaveBeenCalledWith(path.join(tempDir, 'kjv.zip'), swordDir);
      expect(nsi.refreshLocalModules).toHaveBeenCalled();
      expect(progressCB).toHaveBeenLastCalledWith({ totalPercent: 100, message: '' });
    });

    it('fails for a missing package', async () => {
      enableRepo();
      createRepo();

      await expect(helper.installCloudModule('ESV')).resolves.toBe(-1);
    });
  });

  describe('zip files', () => {
    beforeEach(() => {
      Object.entries(NEXTCLOUD).forEach(([k, v]) => config.set(k, v));
    });

    it('lists the zip files of the app folder recursively', async () => {
      server.setFile(appPath('/ezra.sqlite'), 'db');
      server.setFile(appPath('/modules/kjv.zip'), KJV_CONF);
      server.setFile(appPath('/modules/more/strongs.ZIP'), STRONG_CONF);

      const files = await helper.listZipFiles();

      expect(files.map(f => f.path).sort()).toEqual(['/modules/kjv.zip', '/modules/more/strongs.ZIP']);
    });

    it('returns no files if the app folder does not exist yet', async () => {
      await expect(helper.listZipFiles()).resolves.toEqual([]);
    });

    it('rethrows errors for the app folder (e.g. wrong credentials)', async () => {
      config.set('nextcloudPassword', 'wrong');
      await expect(helper.listZipFiles()).rejects.toMatchObject({ status: 401 });
    });

    it('fails without cloud storage', async () => {
      config.set('nextcloudPassword', '');
      await expect(helper.listZipFiles()).rejects.toMatchObject({ code: 'not-configured' });
    });

    it('installs a module from a zip file', async () => {
      server.setFile(appPath('/modules/kjv.zip'), KJV_CONF);
      nsi.getLocalModule.mockImplementation((id) => (nsi.refreshLocalModules.mock.calls.length > 0 ? { name: id, type: 'Biblical Texts' } : null));

      const result = await helper.installModuleFromZip('/modules/kjv.zip');

      expect(result).toEqual({ success: true, alreadyInstalled: false, moduleId: 'KJV', moduleType: 'Biblical Texts' });
      expect(nsi.unZip).toHaveBeenLastCalledWith(path.join(tempDir, 'kjv.zip'), swordDir);
      expect(fs.existsSync(path.join(tempDir, 'kjv.zip'))).toBe(false);
    });

    it('skips a module that is already installed', async () => {
      server.setFile(appPath('/modules/kjv.zip'), KJV_CONF);
      nsi.getLocalModule.mockReturnValue({ name: 'KJV' });

      await expect(helper.installModuleFromZip('/modules/kjv.zip'))
        .resolves.toEqual({ success: false, alreadyInstalled: true, moduleId: 'KJV' });
    });
  });
});
