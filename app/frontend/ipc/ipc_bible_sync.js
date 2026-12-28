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

const IpcRenderer = require('./ipc_renderer.js');
const PlatformHelper = require('../../lib/platform_helper.js');

/**
 * Frontend IPC facade for BibleSync sessions and navigation.
 *
 * Exposes session configuration and stopping, navigation broadcasts, speaker
 * discovery, and per-speaker listening controls through `bibleSync_*` channels.
 * The backend serializes these operations and returns success/value or
 * failure/error responses; this facade unwraps successful values and throws
 * an Error for failed or missing responses.
 *
 * `onEvent` registers a platform-specific listener for `bibleSync_event`
 * messages, which carry a type and payload for speaker, navigation, diagnostic,
 * and error events. BibleSync is separate from cloud database synchronization.
 */
class IpcBibleSync {
  constructor() {
    this._ipcRenderer = new IpcRenderer();
    this._platformHelper = new PlatformHelper();
  }

  onEvent(callback) {
    if (this._platformHelper.isElectron()) {
      this._ipcRenderer.addElectronListenerWithCallback('bibleSync_event', callback);
    } else if (this._platformHelper.isCordova()) {
      this._ipcRenderer.addCordovaListenerWithCallback('bibleSync_event', callback);
    }
  }

  async call(name, ...args) {
    const result = await this._ipcRenderer.call(name, ...args);
    if (!result || !result.success) {
      throw new Error(result && result.error ? result.error : 'BibleSync IPC request failed');
    }
    return result.value;
  }

  configure(options) { return this.call('bibleSync_configure', options); }
  stop() { return this.call('bibleSync_stop'); }
  sendNavigation(navigation) { return this.call('bibleSync_sendNavigation', navigation); }
  setSpeakerListening(id, listening) { return this.call('bibleSync_setSpeakerListening', id, listening); }
  getSpeakers() { return this.call('bibleSync_getSpeakers'); }
}

module.exports = IpcBibleSync;
