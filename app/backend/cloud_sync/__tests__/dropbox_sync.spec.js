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
const DropboxSync = require('../dropbox_sync.js');
const RemoteFileSync = require('../remote_file_sync.js');

const notFoundError = () => ({ status: 409, error: { error_summary: 'path/not_found/..' } });

describe('DropboxSync (on RemoteFileSync)', () => {
  let sync;
  let tmpDir;
  let localPath;

  beforeEach(() => {
    sync = new DropboxSync('client-id', 'token', 'refresh-token');
    sync._dbx = {
      filesGetMetadata: jest.fn(),
      filesDownload: jest.fn(),
      filesUpload: jest.fn(),
      filesListFolder: jest.fn(),
    };
    jest.spyOn(sync, '_sleep').mockResolvedValue();
    tmpDir = fs.mkdtempSync(path.join(os.tmpdir(), 'ezra-dropbox-'));
    localPath = path.join(tmpDir, 'ezra.sqlite');
    jest.spyOn(console, 'log').mockImplementation(() => {});
    jest.spyOn(console, 'warn').mockImplementation(() => {});
    jest.spyOn(console, 'error').mockImplementation(() => {});
  });

  afterEach(() => {
    fs.rmSync(tmpDir, { recursive: true, force: true });
    jest.restoreAllMocks();
  });

  it('extends RemoteFileSync', () => {
    expect(sync).toBeInstanceOf(RemoteFileSync);
  });

  describe('getRemoteFileInfo', () => {
    it('maps Dropbox metadata to { size, modified }', async () => {
      sync._dbx.filesGetMetadata.mockResolvedValue({
        result: { size: 42, server_modified: '2026-11-30T10:00:00Z', content_hash: 'abc' },
      });

      const info = await sync.getRemoteFileInfo('/ezra.sqlite');

      expect(info.size).toBe(42);
      expect(info.modified).toEqual(new Date('2026-11-30T10:00:00Z'));
    });

    it('returns null for a not_found error', async () => {
      sync._dbx.filesGetMetadata.mockRejectedValue(notFoundError());
      await expect(sync.getRemoteFileInfo('/ezra.sqlite')).resolves.toBeNull();
    });

    it('rethrows other errors', async () => {
      sync._dbx.filesGetMetadata.mockRejectedValue({ status: 401 });
      await expect(sync.getRemoteFileInfo('/ezra.sqlite')).rejects.toEqual({ status: 401 });
    });
  });

  describe('syncFileTwoWay behaviour is preserved', () => {
    it('returns 0 when the Dropbox content_hash matches the local hash', async () => {
      fs.writeFileSync(localPath, 'same content');
      const localHash = await sync.getLocalFileHash(localPath);
      sync._dbx.filesGetMetadata.mockResolvedValue({
        result: { size: 12, server_modified: '2026-01-01T00:00:00Z', content_hash: localHash },
      });

      expect(await sync.syncFileTwoWay(localPath, '/ezra.sqlite')).toBe(0);
      expect(sync._dbx.filesUpload).not.toHaveBeenCalled();
      expect(sync._dbx.filesDownload).not.toHaveBeenCalled();
    });

    it('uploads (2) when the file does not exist on Dropbox', async () => {
      fs.writeFileSync(localPath, 'local');
      const localHash = await sync.getLocalFileHash(localPath);
      let uploaded = false;

      sync._dbx.filesGetMetadata.mockImplementation(async () => {
        if (!uploaded) throw notFoundError();
        return { result: { size: 5, server_modified: new Date().toISOString(), content_hash: localHash } };
      });
      sync._dbx.filesUpload.mockImplementation(async () => { uploaded = true; return { result: {} }; });

      expect(await sync.syncFileTwoWay(localPath, '/ezra.sqlite')).toBe(2);
      expect(sync._dbx.filesUpload).toHaveBeenCalledWith(
        expect.objectContaining({ path: '/ezra.sqlite', mode: 'overwrite' })
      );
    });

    it('downloads (1) when prioritizeRemote is set', async () => {
      fs.writeFileSync(localPath, 'local');
      let downloaded = false;

      sync._dbx.filesGetMetadata.mockImplementation(async () => {
        const hash = downloaded ? await sync.getLocalFileHash(localPath) : 'remote-hash';
        return { result: { size: 6, server_modified: '2020-01-01T00:00:00Z', content_hash: hash } };
      });
      sync._dbx.filesDownload.mockImplementation(async () => {
        downloaded = true;
        return { result: { name: 'ezra.sqlite', fileBinary: Buffer.from('remote') } };
      });

      expect(await sync.syncFileTwoWay(localPath, '/ezra.sqlite', true)).toBe(1);
      expect(fs.readFileSync(localPath, 'utf8')).toBe('remote');
    });
  });

  describe('listFolderEntries', () => {
    it('maps Dropbox entries to the provider-neutral format', async () => {
      sync._dbx.filesListFolder.mockResolvedValue({
        result: {
          has_more: false,
          entries: [
            { '.tag': 'file', name: 'mods.d.tar.gz', path_display: '/Repo/mods.d.tar.gz', size: 12 },
            { '.tag': 'folder', name: 'packages', path_display: '/Repo/packages' },
            { '.tag': 'deleted', name: 'old.zip', path_display: '/Repo/old.zip' },
          ],
        },
      });

      const entries = await sync.listFolderEntries('/Repo');

      expect(sync._dbx.filesListFolder).toHaveBeenCalledWith({ path: '/Repo' });
      expect(entries).toEqual([
        { name: 'mods.d.tar.gz', path: '/Repo/mods.d.tar.gz', isFolder: false, size: 12 },
        { name: 'packages', path: '/Repo/packages', isFolder: true, size: 0 },
      ]);
    });

    it.each(['', '/'])('addresses the root folder with an empty path for %p', async (root) => {
      sync._dbx.filesListFolder.mockResolvedValue({ result: { has_more: false, entries: [] } });

      await sync.listFolderEntries(root);

      expect(sync._dbx.filesListFolder).toHaveBeenCalledWith({ path: '' });
    });

    it('marks not_found errors with notFound = true', async () => {
      sync._dbx.filesListFolder.mockRejectedValue(notFoundError());
      await expect(sync.listFolderEntries('/missing')).rejects.toMatchObject({ notFound: true });
    });

    it('rethrows other errors unchanged', async () => {
      sync._dbx.filesListFolder.mockRejectedValue({ status: 401 });
      const error = await sync.listFolderEntries('/x').catch(e => e);
      expect(error).toEqual({ status: 401 });
    });
  });
});
