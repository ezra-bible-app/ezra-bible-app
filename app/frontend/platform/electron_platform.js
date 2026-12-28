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

/**
 * This class controls Electron platform specific functionality:
 * - Full screen toggling, clipboard access, app version and external links
 * - Dropbox authentication redirect subscription
 */
class ElectronPlatform {
  constructor() {}

  getWindow() {
    const remote = require('@electron/remote');
    var window = remote.getCurrentWindow();
    return window;
  }

  toggleFullScreen() {
    const remote = require('@electron/remote');
    var window = remote.getCurrentWindow();

    if (window.isFullScreen()) {
      window.setFullScreen(false);
    } else {
      window.setFullScreen(true);
    }
  }

  isFullScreen() {
    var window = this.getWindow();
    return window.isFullScreen();
  }

  openLinkInBrowser(link) {
    require('electron').shell.openExternal(link);
  }

  async getAppVersion() {
    return require('@electron/remote').app.getVersion();
  }

  onDropboxAuthRedirect(callback) {
    require('electron').ipcRenderer.on('dropbox-auth-callback', (event, url) => {
      callback(url);
    });
  }

  async copyTextToClipboard(text) {
    const { clipboard } = require('electron');
    clipboard.writeText(text);
  }

  async copyHtmlToClipboard(html) {
    const { clipboard } = require('electron');
    clipboard.writeHTML(html);
  }

  async copyToClipboard(text, html) {
    const { clipboard } = require('electron');

    clipboard.write({
      'text': text,
      'html': html
    });
  }
}

module.exports = ElectronPlatform;