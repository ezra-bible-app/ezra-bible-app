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
const RemoteFileSync = require('../remote_file_sync.js');

const REMOTE_PATH = '/ezra.sqlite';

function sha256(buf) {
  return crypto.createHash('sha256').update(buf).digest('hex');
}

/**
 * Minimal in-memory provider used to exercise the base class logic.
 */
class InMemorySync extends RemoteFileSync {
  constructor() {
    super();
    this.remote = new Map();
    this.failDownload = false;
    this.failUpload = false;
    this.corruptUpload = false;
    this.failStatusCheck = false;
    this.downloadCalls = 0;
    this.uploadCalls = 0;
  }

  setRemote(remotePath, content, modified) {
    this.remote.set(remotePath, { content: Buffer.from(content), modified });
  }

  async getRemoteFileInfo(remotePath) {
    const entry = this.remote.get(remotePath);
    if (!entry) return null;
    return { size: entry.content.length, modified: entry.modified };
  }

  async downloadFile(remotePath, localDir) {
    this.downloadCalls++;
    if (this.failDownload) throw new Error('download failed');
    const entry = this.remote.get(remotePath);
    fs.writeFileSync(path.join(localDir, path.basename(remotePath)), entry.content);
  }

  async uploadFile(localPath, remotePath) {
    this.uploadCalls++;
    if (this.failUpload) throw new Error('upload failed');
    let content = fs.readFileSync(localPath);
    if (this.corruptUpload) content = Buffer.concat([content, Buffer.from('garbage')]);
    this.remote.set(remotePath, { content, modified: new Date() });
  }

  async getLocalFileHash(localPath) {
    return sha256(fs.readFileSync(localPath));
  }

  async isFileSynced(localPath, remotePath) {
    if (this.failStatusCheck) throw new Error('network down');
    const entry = this.remote.get(remotePath);
    if (!entry) return false;
    return (await this.getLocalFileHash(localPath)) === sha256(entry.content);
  }

  async testAuthentication() {}
}

describe('RemoteFileSync', () => {
  let tmpDir;
  let localPath;
  let sync;

  const writeLocal = (content, mtime) => {
    fs.writeFileSync(localPath, content);
    if (mtime) fs.utimesSync(localPath, mtime, mtime);
  };

  const OLD = new Date('2020-01-01T00:00:00Z');
  const NEW = new Date('2030-01-01T00:00:00Z');

  beforeEach(() => {
    tmpDir = fs.mkdtempSync(path.join(os.tmpdir(), 'ezra-remote-sync-'));
    localPath = path.join(tmpDir, 'ezra.sqlite');
    sync = new InMemorySync();
    jest.spyOn(console, 'log').mockImplementation(() => {});
    jest.spyOn(console, 'warn').mockImplementation(() => {});
    jest.spyOn(console, 'error').mockImplementation(() => {});
  });

  afterEach(() => {
    fs.rmSync(tmpDir, { recursive: true, force: true });
    jest.restoreAllMocks();
  });

  describe('abstract primitives', () => {
    it.each([
      ['getRemoteFileInfo', ['/x']],
      ['downloadFile', ['/x', '/tmp']],
      ['uploadFile', ['/tmp/x', '/x']],
      ['isFileSynced', ['/tmp/x', '/x']],
      ['getLocalFileHash', ['/tmp/x']],
      ['testAuthentication', []],
    ])('%s rejects with "not implemented" on the base class', async (method, args) => {
      const base = new RemoteFileSync();
      await expect(base[method](...args)).rejects.toThrow(/not implemented/i);
    });
  });

  describe('syncFileTwoWay', () => {
    it('returns -5 when the local file does not exist', async () => {
      expect(await sync.syncFileTwoWay(localPath, REMOTE_PATH)).toBe(-5);
    });

    it('returns -6 when the sync status cannot be determined', async () => {
      writeLocal('local');
      sync.failStatusCheck = true;
      expect(await sync.syncFileTwoWay(localPath, REMOTE_PATH)).toBe(-6);
    });

    it('returns 0 and transfers nothing when already in sync', async () => {
      writeLocal('same');
      sync.setRemote(REMOTE_PATH, 'same', OLD);

      expect(await sync.syncFileTwoWay(localPath, REMOTE_PATH)).toBe(0);
      expect(sync.uploadCalls).toBe(0);
      expect(sync.downloadCalls).toBe(0);
    });

    it('uploads (2) when the remote file does not exist', async () => {
      writeLocal('local data');

      expect(await sync.syncFileTwoWay(localPath, REMOTE_PATH)).toBe(2);
      expect(sync.remote.get(REMOTE_PATH).content.toString()).toBe('local data');
    });

    it('uploads (2) when the remote file does not exist, even if prioritizeRemote is set', async () => {
      writeLocal('local data');

      expect(await sync.syncFileTwoWay(localPath, REMOTE_PATH, true)).toBe(2);
    });

    it('downloads (1) when the remote file is newer', async () => {
      writeLocal('old local', OLD);
      sync.setRemote(REMOTE_PATH, 'new remote', NEW);

      expect(await sync.syncFileTwoWay(localPath, REMOTE_PATH)).toBe(1);
      expect(fs.readFileSync(localPath, 'utf8')).toBe('new remote');
    });

    it('uploads (2) when the local file is newer and not smaller than remote', async () => {
      writeLocal('newer local content', NEW);
      sync.setRemote(REMOTE_PATH, 'old', OLD);

      expect(await sync.syncFileTwoWay(localPath, REMOTE_PATH)).toBe(2);
      expect(sync.remote.get(REMOTE_PATH).content.toString()).toBe('newer local content');
    });

    it('downloads (1) when prioritizeRemote is set even though local is newer', async () => {
      writeLocal('newer local content', NEW);
      sync.setRemote(REMOTE_PATH, 'old', OLD);

      expect(await sync.syncFileTwoWay(localPath, REMOTE_PATH, true)).toBe(1);
      expect(fs.readFileSync(localPath, 'utf8')).toBe('old');
    });

    it('downloads (1) when the remote file is larger, even though local is newer (data-loss guard)', async () => {
      writeLocal('small', NEW);
      sync.setRemote(REMOTE_PATH, 'a much larger remote database', OLD);

      expect(await sync.syncFileTwoWay(localPath, REMOTE_PATH)).toBe(1);
      expect(fs.readFileSync(localPath, 'utf8')).toBe('a much larger remote database');
    });

    it('returns -1 when the download throws', async () => {
      writeLocal('old local', OLD);
      sync.setRemote(REMOTE_PATH, 'new remote', NEW);
      sync.failDownload = true;

      expect(await sync.syncFileTwoWay(localPath, REMOTE_PATH)).toBe(-1);
    });

    it('returns -4 when the upload throws (upload failed and file still not in sync)', async () => {
      // Matches existing DropboxSync behaviour: -2 is escalated to -4 when the post-check fails.
      writeLocal('local data', NEW);
      sync.failUpload = true;

      expect(await sync.syncFileTwoWay(localPath, REMOTE_PATH)).toBe(-4);
    });

    it('returns -4 when the upload "succeeds" but the remote does not match afterwards', async () => {
      writeLocal('local data', NEW);
      sync.corruptUpload = true;

      expect(await sync.syncFileTwoWay(localPath, REMOTE_PATH)).toBe(-4);
    });
  });

  describe('_withRetry', () => {
    beforeEach(() => {
      jest.spyOn(sync, '_sleep').mockResolvedValue();
    });

    it('returns the result on first success', async () => {
      const fn = jest.fn().mockResolvedValue('ok');
      await expect(sync._withRetry(fn, 'op')).resolves.toBe('ok');
      expect(fn).toHaveBeenCalledTimes(1);
    });

    it('retries on 5xx and succeeds', async () => {
      const fn = jest.fn()
        .mockRejectedValueOnce({ status: 503 })
        .mockResolvedValueOnce('ok');

      await expect(sync._withRetry(fn, 'op')).resolves.toBe('ok');
      expect(fn).toHaveBeenCalledTimes(2);
    });

    it('retries on transient network errors', async () => {
      const fn = jest.fn()
        .mockRejectedValueOnce({ code: 'ECONNRESET' })
        .mockResolvedValueOnce('ok');

      await expect(sync._withRetry(fn, 'op')).resolves.toBe('ok');
    });

    it('gives up after 3 attempts', async () => {
      const fn = jest.fn().mockRejectedValue({ status: 500 });

      await expect(sync._withRetry(fn, 'op')).rejects.toEqual({ status: 500 });
      expect(fn).toHaveBeenCalledTimes(3);
    });

    it('does not retry on auth errors', async () => {
      const fn = jest.fn().mockRejectedValue({ status: 401 });

      await expect(sync._withRetry(fn, 'op')).rejects.toEqual({ status: 401 });
      expect(fn).toHaveBeenCalledTimes(1);
    });

    it('respects retry-after on 429', async () => {
      const fn = jest.fn()
        .mockRejectedValueOnce({ status: 429, headers: { 'retry-after': '7' } })
        .mockResolvedValueOnce('ok');

      await sync._withRetry(fn, 'op');
      expect(sync._sleep).toHaveBeenCalledWith(7000);
    });
  });
});
