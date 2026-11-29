/* This file is part of Ezra Bible App. Licensed under GPL-2.0-or-later. */

const IpcRenderer = require('./ipc_renderer.js');

class IpcExtensions {
  constructor() {
    this.ipc = new IpcRenderer();
  }

  async call(name, ...args) {
    const response = await this.ipc.call(name, ...args);
    if (!response || response.ok !== true) {
      throw new Error(response && response.error ? response.error : `Extension IPC failed: ${name}`);
    }
    return response.value;
  }

  discover() {
    return this.call('extensions_discover');
  }

  read(directory, file) {
    return this.call('extensions_read', directory, file);
  }
}

module.exports = IpcExtensions;
