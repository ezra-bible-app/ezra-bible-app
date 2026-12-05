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
const crypto = require('crypto');
const NextcloudSync = require('../nextcloud_sync.js');
const RemoteFileSync = require('../remote_file_sync.js');
const { createFakeWebDavServer } = require('../test_support/fake_webdav_server.js');

const SERVER = 'https://cloud.example.org';
const USER = 'alice';
const PASS = 'app-password-123';
const DAV_ROOT_PATH = '/remote.php/dav/files/alice/';
const FOLDER = 'EzraBibleApp';
const REMOTE_PATH = '/ezra.sqlite';
const REMOTE_FILE_PATHNAME = `${DAV_ROOT_PATH}${FOLDER}/ezra.sqlite`;

const sha256 = (buf) => crypto.createHash('sha256').update(buf).digest('hex');

describe('NextcloudSync', () => {
  describe('buildDavRoot', () => {
    it.each([
      ['https://cloud.example.org', 'alice', 'https://cloud.example.org/remote.php/dav/files/alice/'],
      ['https://cloud.example.org/', 'alice', 'https://cloud.example.org/remote.php/dav/files/alice/'],
      ['https://example.org/nextcloud', 'alice', 'https://example.org/nextcloud/remote.php/dav/files/alice/'],
      ['https://example.org/nextcloud/', 'alice', 'https://example.org/nextcloud/remote.php/dav/files/alice/'],
      ['  https://cloud.example.org  ', 'alice', 'https://cloud.example.org/remote.php/dav/files/alice/'],
      ['http://localhost:8080', 'alice', 'http://localhost:8080/remote.php/dav/files/alice/'],
    ])('builds the Nextcloud DAV root from server URL %p', (url, user, expected) => {
      expect(NextcloudSync.buildDavRoot(url, user)).toBe(expected);
    });

    it('URL-encodes the username', () => {
      expect(NextcloudSync.buildDavRoot(SERVER, 'alice@example.org'))
        .toBe('https://cloud.example.org/remote.php/dav/files/alice%40example.org/');
    });

    it.each([
      'https://cloud.example.org/remote.php/dav/files/alice',
      'https://cloud.example.org/remote.php/dav/files/alice/',
    ])('uses a URL that already contains /remote.php/ as-is (with trailing slash): %p', (url) => {
      expect(NextcloudSync.buildDavRoot(url, 'alice'))
        .toBe('https://cloud.example.org/remote.php/dav/files/alice/');
    });

    it('accepts the legacy /remote.php/webdav endpoint as-is', () => {
      expect(NextcloudSync.buildDavRoot('https://cloud.example.org/remote.php/webdav', 'alice'))
        .toBe('https://cloud.example.org/remote.php/webdav/');
    });

    it.each(['', 'not a url', 'ftp://cloud.example.org', 'cloud.example.org'])(
      'throws for invalid server URL %p', (url) => {
        expect(() => NextcloudSync.buildDavRoot(url, 'alice')).toThrow();
      }
    );
  });

  describe('with a fake server', () => {
    let server;
    let sync;
    let tmpDir;
    let localPath;

    const makeSync = (opts = {}) => new NextcloudSync(SERVER, USER, PASS, {
      fetch: server.fetch,
      ...opts,
    });

    beforeEach(() => {
      server = createFakeWebDavServer({ username: USER, password: PASS, davRootPath: DAV_ROOT_PATH });
      sync = makeSync();
      jest.spyOn(sync, '_sleep').mockResolvedValue();
      tmpDir = fs.mkdtempSync(path.join(os.tmpdir(), 'ezra-nextcloud-'));
      localPath = path.join(tmpDir, 'ezra.sqlite');
      jest.spyOn(console, 'log').mockImplementation(() => {});
      jest.spyOn(console, 'warn').mockImplementation(() => {});
      jest.spyOn(console, 'error').mockImplementation(() => {});
    });

    afterEach(() => {
      fs.rmSync(tmpDir, { recursive: true, force: true });
      jest.restoreAllMocks();
    });

    it('is a RemoteFileSync', () => {
      expect(sync).toBeInstanceOf(RemoteFileSync);
    });

    it('defaults the remote folder to EzraBibleApp', () => {
      expect(sync.resolveRemoteUrl(REMOTE_PATH))
        .toBe(`https://cloud.example.org${REMOTE_FILE_PATHNAME}`);
    });

    it('allows overriding the remote folder', () => {
      const custom = makeSync({ folderName: 'Sync/Ezra' });
      expect(custom.resolveRemoteUrl(REMOTE_PATH))
        .toBe('https://cloud.example.org/remote.php/dav/files/alice/Sync/Ezra/ezra.sqlite');
    });

    it('sends HTTP Basic auth on every request', async () => {
      await sync.testAuthentication();

      const expected = 'Basic ' + Buffer.from(`${USER}:${PASS}`).toString('base64');
      expect(server.requests.length).toBeGreaterThan(0);
      server.requests.forEach(r => expect(r.headers.get('authorization')).toBe(expected));
    });

    describe('testAuthentication', () => {
      it('resolves when credentials are valid', async () => {
        await expect(sync.testAuthentication()).resolves.not.toThrow();
        expect(server.requests[0].method).toBe('PROPFIND');
        expect(server.requests[0].headers.get('depth')).toBe('0');
      });

      it('rejects with status 401 on bad credentials', async () => {
        const bad = new NextcloudSync(SERVER, USER, 'wrong', { fetch: server.fetch });
        await expect(bad.testAuthentication()).rejects.toMatchObject({ status: 401 });
      });
    });

    describe('testConnection', () => {
      it('reports success', async () => {
        await expect(sync.testConnection()).resolves.toEqual({ success: true });
      });

      it('reports auth failure', async () => {
        const bad = new NextcloudSync(SERVER, USER, 'wrong', { fetch: server.fetch });
        await expect(bad.testConnection())
          .resolves.toEqual({ success: false, errorKey: 'cloud-sync.nextcloud-auth-failed' });
      });

      it('reports a missing DAV endpoint (wrong URL)', async () => {
        const wrong = new NextcloudSync('https://cloud.example.org/remote.php/dav/files/bob', USER, PASS,
          { fetch: server.fetch });
        await expect(wrong.testConnection())
          .resolves.toEqual({ success: false, errorKey: 'cloud-sync.nextcloud-not-found' });
      });

      it('reports network failures', async () => {
        jest.spyOn(sync, '_sleep').mockResolvedValue();
        server.setNetworkDown(true);
        await expect(sync.testConnection())
          .resolves.toEqual({ success: false, errorKey: 'cloud-sync.nextcloud-connection-failed' });
      });

      it('never puts the password in the returned result', async () => {
        const bad = new NextcloudSync(SERVER, USER, 'wrong', { fetch: server.fetch });
        const result = await bad.testConnection();
        expect(JSON.stringify(result)).not.toContain('wrong');
      });
    });

    describe('getRemoteFileInfo', () => {
      it('returns null when the file does not exist', async () => {
        await expect(sync.getRemoteFileInfo(REMOTE_PATH)).resolves.toBeNull();
      });

      it('parses size, modified date and etag from PROPFIND', async () => {
        const modified = new Date('2026-11-30T12:34:56Z');
        server.setFile(REMOTE_FILE_PATHNAME, 'hello world', modified);

        const info = await sync.getRemoteFileInfo(REMOTE_PATH);

        expect(info.size).toBe(11);
        expect(info.modified).toBeInstanceOf(Date);
        expect(info.modified.getTime()).toBe(modified.getTime());
        expect(info.etag).toBe(server.files.get(REMOTE_FILE_PATHNAME).etag);
      });

      it('rethrows non-404 errors instead of treating them as "missing"', async () => {
        server.failNext('PROPFIND', 403);
        await expect(sync.getRemoteFileInfo(REMOTE_PATH)).rejects.toMatchObject({ status: 403 });
      });

      it('retries on 503', async () => {
        server.setFile(REMOTE_FILE_PATHNAME, 'x');
        server.failNext('PROPFIND', 503);

        await expect(sync.getRemoteFileInfo(REMOTE_PATH)).resolves.toMatchObject({ size: 1 });
      });
    });

    describe('uploadFile', () => {
      it('creates the remote folder if missing and PUTs the file content', async () => {
        fs.writeFileSync(localPath, 'local db bytes');

        await sync.uploadFile(localPath, REMOTE_PATH);

        expect(server.dirs.has(`${DAV_ROOT_PATH}${FOLDER}`)).toBe(true);
        expect(server.files.get(REMOTE_FILE_PATHNAME).content.toString()).toBe('local db bytes');
      });

      it('tolerates an already existing folder (MKCOL 405)', async () => {
        server.dirs.add(`${DAV_ROOT_PATH}${FOLDER}`);
        fs.writeFileSync(localPath, 'v1');

        await expect(sync.uploadFile(localPath, REMOTE_PATH)).resolves.not.toThrow();
        expect(server.files.get(REMOTE_FILE_PATHNAME).content.toString()).toBe('v1');
      });

      it('overwrites an existing remote file', async () => {
        server.setFile(REMOTE_FILE_PATHNAME, 'old');
        fs.writeFileSync(localPath, 'new');

        await sync.uploadFile(localPath, REMOTE_PATH);

        expect(server.files.get(REMOTE_FILE_PATHNAME).content.toString()).toBe('new');
      });

      it('rejects when the server refuses the upload', async () => {
        fs.writeFileSync(localPath, 'x');
        server.failNext('PUT', 413); // Payload Too Large (non-retryable)
        await expect(sync.uploadFile(localPath, REMOTE_PATH)).rejects.toMatchObject({ status: 413 });
      });

      it('records the new etag and local hash in the sync state', async () => {
        fs.writeFileSync(localPath, 'payload');

        await sync.uploadFile(localPath, REMOTE_PATH);

        expect(sync.getSyncState()).toEqual({
          etag: server.files.get(REMOTE_FILE_PATHNAME).etag,
          localHash: sha256(Buffer.from('payload')),
        });
      });
    });

    describe('downloadFile', () => {
      it('writes the remote file into the destination directory using its basename', async () => {
        server.setFile(REMOTE_FILE_PATHNAME, 'remote db bytes');

        await sync.downloadFile(REMOTE_PATH, tmpDir);

        expect(fs.readFileSync(localPath, 'utf8')).toBe('remote db bytes');
      });

      it('handles binary content byte-for-byte', async () => {
        const bytes = crypto.randomBytes(4096);
        server.setFile(REMOTE_FILE_PATHNAME, bytes);

        await sync.downloadFile(REMOTE_PATH, tmpDir);

        expect(fs.readFileSync(localPath).equals(bytes)).toBe(true);
      });

      it('records the etag and local hash in the sync state', async () => {
        server.setFile(REMOTE_FILE_PATHNAME, 'remote');

        await sync.downloadFile(REMOTE_PATH, tmpDir);

        expect(sync.getSyncState()).toEqual({
          etag: server.files.get(REMOTE_FILE_PATHNAME).etag,
          localHash: sha256(Buffer.from('remote')),
        });
      });

      it('rejects on 404', async () => {
        await expect(sync.downloadFile(REMOTE_PATH, tmpDir)).rejects.toMatchObject({ status: 404 });
      });
    });

    describe('isFileSynced', () => {
      it('is false when the remote file does not exist', async () => {
        fs.writeFileSync(localPath, 'x');
        await expect(sync.isFileSynced(localPath, REMOTE_PATH)).resolves.toBe(false);
      });

      it('is false without any previous sync state (first sync)', async () => {
        fs.writeFileSync(localPath, 'same');
        server.setFile(REMOTE_FILE_PATHNAME, 'same');
        await expect(sync.isFileSynced(localPath, REMOTE_PATH)).resolves.toBe(false);
      });

      it('is true when neither the remote etag nor the local hash changed since last sync', async () => {
        fs.writeFileSync(localPath, 'db');
        server.setFile(REMOTE_FILE_PATHNAME, 'db');
        const s = makeSync({
          syncState: { etag: server.files.get(REMOTE_FILE_PATHNAME).etag, localHash: sha256(Buffer.from('db')) },
        });

        await expect(s.isFileSynced(localPath, REMOTE_PATH)).resolves.toBe(true);
      });

      it('is false when the local file changed since last sync', async () => {
        fs.writeFileSync(localPath, 'db-edited');
        server.setFile(REMOTE_FILE_PATHNAME, 'db');
        const s = makeSync({
          syncState: { etag: server.files.get(REMOTE_FILE_PATHNAME).etag, localHash: sha256(Buffer.from('db')) },
        });

        await expect(s.isFileSynced(localPath, REMOTE_PATH)).resolves.toBe(false);
      });

      it('is false when the remote file changed since last sync (etag differs)', async () => {
        fs.writeFileSync(localPath, 'db');
        server.setFile(REMOTE_FILE_PATHNAME, 'db-from-other-device');
        const s = makeSync({ syncState: { etag: '"stale-etag"', localHash: sha256(Buffer.from('db')) } });

        await expect(s.isFileSynced(localPath, REMOTE_PATH)).resolves.toBe(false);
      });

      it('throws (rather than returning false) on auth/network errors', async () => {
        fs.writeFileSync(localPath, 'db');
        server.failNext('PROPFIND', 401);
        await expect(sync.isFileSynced(localPath, REMOTE_PATH)).rejects.toMatchObject({ status: 401 });
      });
    });

    describe('getLocalFileHash', () => {
      it('returns the SHA-256 hex digest of the file', async () => {
        fs.writeFileSync(localPath, 'hash me');
        await expect(sync.getLocalFileHash(localPath)).resolves.toBe(sha256(Buffer.from('hash me')));
      });
    });

    describe('syncFileTwoWay (end-to-end against fake server)', () => {
      it('uploads on first sync when the remote is empty (2), then reports in-sync (0)', async () => {
        fs.writeFileSync(localPath, 'my notes and tags');

        expect(await sync.syncFileTwoWay(localPath, REMOTE_PATH)).toBe(2);
        expect(await sync.syncFileTwoWay(localPath, REMOTE_PATH)).toBe(0);
      });

      it('downloads on first sync when prioritizeRemote is set and remote exists (1)', async () => {
        fs.writeFileSync(localPath, 'empty local');
        server.setFile(REMOTE_FILE_PATHNAME, 'remote data from another device', new Date('2020-01-01'));

        expect(await sync.syncFileTwoWay(localPath, REMOTE_PATH, true)).toBe(1);
        expect(fs.readFileSync(localPath, 'utf8')).toBe('remote data from another device');
      });

      it('downloads when another device uploaded a newer version since our last sync', async () => {
        fs.writeFileSync(localPath, 'v1');
        await sync.syncFileTwoWay(localPath, REMOTE_PATH);           // upload v1
        const past = new Date(Date.now() - 60 * 60 * 1000);
        fs.utimesSync(localPath, past, past);

        server.setFile(REMOTE_FILE_PATHNAME, 'v2 from phone', new Date()); // other device

        expect(await sync.syncFileTwoWay(localPath, REMOTE_PATH)).toBe(1);
        expect(fs.readFileSync(localPath, 'utf8')).toBe('v2 from phone');
      });

      it('returns -6 when the server is unreachable', async () => {
        fs.writeFileSync(localPath, 'x');
        server.setNetworkDown(true);

        expect(await sync.syncFileTwoWay(localPath, REMOTE_PATH)).toBe(-6);
      });
    });
  });
});

describe('NextcloudSync.listFolderEntries', () => {
  let server;
  let sync;

  beforeEach(() => {
    server = createFakeWebDavServer({ username: USER, password: PASS, davRootPath: DAV_ROOT_PATH });
    sync = new NextcloudSync(SERVER, USER, PASS, { fetch: server.fetch });
    jest.spyOn(sync, '_sleep').mockResolvedValue();
    jest.spyOn(console, 'log').mockImplementation(() => {});
  });

  afterEach(() => {
    jest.restoreAllMocks();
  });

  const appPath = (p) => `${DAV_ROOT_PATH}${FOLDER}${p}`;

  it('lists files and folders with paths relative to the app folder', async () => {
    server.setFile(appPath('/repo/mods.d.tar.gz'), 'index');
    server.setFile(appPath('/repo/packages/kjv.zip'), 'zip-content');

    const entries = await sync.listFolderEntries('/repo');

    expect(entries).toEqual(expect.arrayContaining([
      { name: 'mods.d.tar.gz', path: '/repo/mods.d.tar.gz', isFolder: false, size: 5 },
      { name: 'packages', path: '/repo/packages', isFolder: true, size: 0 },
    ]));
    expect(entries).toHaveLength(2);
  });

  it('sends a Depth: 1 PROPFIND to the folder URL', async () => {
    server.mkdir(appPath('/repo'));

    await sync.listFolderEntries('/repo');

    const request = server.requests.find(r => r.method === 'PROPFIND');
    expect(request.headers.get('depth')).toBe('1');
    expect(request.url).toBe(`${SERVER}${appPath('/repo/')}`);
  });

  it.each(['', '/'])('lists the app folder itself for root path %p', async (root) => {
    server.setFile(appPath('/ezra.sqlite'), 'db');
    server.mkdir(appPath('/custom_module_repo'));

    const entries = await sync.listFolderEntries(root);

    expect(entries.map(e => e.path).sort()).toEqual(['/custom_module_repo', '/ezra.sqlite']);
  });

  it('decodes percent-encoded names', async () => {
    server.setFile(appPath('/my modules/König & Co.zip'), 'zip');

    const entries = await sync.listFolderEntries('/my modules');

    expect(entries).toEqual([{ name: 'König & Co.zip', path: '/my modules/König & Co.zip', isFolder: false, size: 3 }]);
  });

  it('returned paths can be downloaded', async () => {
    server.setFile(appPath('/repo/packages/kjv.zip'), 'zip-content');
    const tmpDir = fs.mkdtempSync(path.join(os.tmpdir(), 'ezra-nextcloud-list-'));

    try {
      const [entry] = await sync.listFolderEntries('/repo/packages');
      await sync.downloadFile(entry.path, tmpDir);
      expect(fs.readFileSync(path.join(tmpDir, 'kjv.zip'), 'utf8')).toBe('zip-content');
    } finally {
      fs.rmSync(tmpDir, { recursive: true, force: true });
    }
  });

  it('throws an error with notFound = true for a missing folder', async () => {
    await expect(sync.listFolderEntries('/missing')).rejects.toMatchObject({ status: 404, notFound: true });
  });

  it('rethrows authentication errors without notFound', async () => {
    const wrong = new NextcloudSync(SERVER, USER, 'wrong', { fetch: server.fetch });
    const error = await wrong.listFolderEntries('/').catch(e => e);
    expect(error.status).toBe(401);
    expect(error.notFound).toBeUndefined();
  });
});
