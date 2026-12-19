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

const IpcMain = require('./ipc_main.js');

class IpcBibleSyncHandler {
  constructor() {
    this._ipcMain = new IpcMain();
    this._session = null;
    this._mode = 'off';
    this._queue = Promise.resolve();
    this._ipcMain.add('bibleSync_configure', (options) => this.execute(() => this.configure(options)));
    this._ipcMain.add('bibleSync_stop', () => this.execute(() => this.stop()));
    this._ipcMain.add('bibleSync_sendNavigation', (navigation) => this.execute(async () => {
      if (!this._session || !['speaker', 'personal'].includes(this._mode)) {
        throw new Error('BibleSync is not in a sending mode');
      }
      await this._session.sendNavigation(navigation);
    }));
    this._ipcMain.add('bibleSync_setSpeakerListening', (id, listening) => this.execute(async () => {
      if (!this._session) throw new Error('BibleSync is not running');
      await this._session.setSpeakerListening(id, listening);
    }));
    this._ipcMain.add('bibleSync_getSpeakers', () => this.execute(() => {
      return this._session ? this._session.getSpeakers() : [];
    }));
  }

  setMainWindow(window) {
    this._ipcMain.setMainWindow(window);
  }

  execute(operation) {
    const result = this._queue.then(operation);
    this._queue = result.catch((error) => {
      console.error('BibleSync:', error);
    });
    return result.then(
      (value) => ({ success: true, value: value === undefined ? null : value }),
      (error) => ({ success: false, error: error.message })
    );
  }

  async configure(options) {
    if (!options || !['off', 'speaker', 'audience', 'personal'].includes(options.mode)) {
      throw new Error('Invalid BibleSync mode');
    }
    await this.stop();
    if (options.mode === 'off') return;

    const BibleSync = require('node-bible-sync');
    const session = new BibleSync({
      application: 'Ezra Bible App',
      version: require('../../../package.json').version,
      user: options.user,
      passphrase: options.passphrase || 'BibleSync'
    });
    this._session = session;
    for (const type of ['speaker', 'speakerRemoved', 'navigation', 'diagnostic']) {
      session.on(type, (payload) => {
        if (this._session === session) this._ipcMain.message('bibleSync_event', { type, payload });
      });
    }
    session.on('error', (error) => {
      console.error('BibleSync session error:', error);
      if (this._session === session) {
        this._ipcMain.message('bibleSync_event', { type: 'error', payload: { message: error.message } });
      }
    });
    try {
      await session.start(options.mode);
      this._mode = options.mode;
    } catch (error) {
      this._session = null;
      this._mode = 'off';
      throw error;
    }
  }

  async stop() {
    if (this._session) {
      const session = this._session;
      await session.stop();
      this._session = null;
    }
    this._mode = 'off';
  }
}

module.exports = IpcBibleSyncHandler;
