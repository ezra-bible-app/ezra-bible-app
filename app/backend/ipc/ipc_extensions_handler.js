/* This file is part of Ezra Bible App. Licensed under GPL-2.0-or-later. */

const fs = require('fs');
const path = require('path');
const IpcMain = require('./ipc_main.js');
const PlatformHelper = require('../../lib/platform_helper.js');

class IpcExtensionsHandler {
  constructor(androidVersion) {
    this.root = path.join(new PlatformHelper().getUserDataPath(androidVersion), 'extensions');
    this.ipc = new IpcMain();
    this.ipc.add('extensions_discover', () => this.respond(() => this.discover()));
    this.ipc.add('extensions_read', (directory, file) => this.respond(() => this.read(directory, file)));
  }

  respond(callback) {
    try {
      return { ok: true, value: callback() };
    } catch (error) {
      console.error('Extension filesystem operation failed:', error);
      return { ok: false, error: error.message };
    }
  }

  resolveFile(directory, file) {
    if (typeof directory !== 'string' || !/^[a-z0-9][a-z0-9_-]*$/.test(directory) ||
        typeof file !== 'string' || path.isAbsolute(file) ||
        file.includes('\\') || file.split('/').some(part => !part || part === '.' || part === '..')) {
      throw new Error('Invalid extension path');
    }
    const root = fs.realpathSync(path.join(this.root, directory));
    const realRoot = fs.realpathSync(this.root);
    if (path.dirname(root) !== realRoot) throw new Error('Extension directory escapes its root');
    const resolved = fs.realpathSync(path.resolve(root, file));
    if (!resolved.startsWith(root + path.sep)) throw new Error('Extension asset escapes its directory');
    if (!fs.statSync(resolved).isFile()) throw new Error('Extension asset is not a file');
    return resolved;
  }

  read(directory, file) {
    return fs.readFileSync(this.resolveFile(directory, file), 'utf8');
  }

  discover() {
    fs.mkdirSync(this.root, { recursive: true });
    return fs.readdirSync(this.root, { withFileTypes: true })
      .filter(entry => entry.isDirectory())
      .map(entry => {
        try {
          return { directory: entry.name, manifest: JSON.parse(this.read(entry.name, 'manifest.json')) };
        } catch (error) {
          console.error(`Failed to discover extension ${entry.name}:`, error);
          return { directory: entry.name, error: error.message };
        }
      });
  }
}

module.exports = IpcExtensionsHandler;
