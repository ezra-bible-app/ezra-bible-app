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
const { getAlias } = require('../../lib/cloud_sync_settings.js');

/**
 * Frontend IPC facade for reading and updating persisted application settings.
 *
 * Settings are organized into named configuration files, with `config` as the
 * default. The class can preload a complete configuration into an in-memory
 * cache, then serve reads and existence checks without additional IPC calls.
 * Writes update the native settings backend and apply the same value to the
 * local cache, including cloud-sync aliases where applicable. Deletes remove
 * both the native and cached entries.
 *
 * Test and unsupported platforms receive the requested default value without
 * invoking IPC. Legacy cloud-sync setting aliases are intentionally resolved
 * through live IPC reads rather than cached lookups, ensuring compatibility.
 * The class also exposes convenience operations for the last-used app version
 * and the settings configuration-file path.
 */
class IpcSettings {
  constructor() {
    this._ipcRenderer = new IpcRenderer();
    this._cache = {};
  }

  async preloadAll(configName='config') {
    if (platformHelper.isTest()) {
      return;
    }

    const allSettings = await this._ipcRenderer.call('settings_getAll', configName);
    if (allSettings !== null && allSettings !== undefined) {
      this._cache[configName] = allSettings;
    }
  }

  async set(settingsKey, settingsValue, configName='config') {
    const result = await this._ipcRenderer.call('settings_set', configName, settingsKey, settingsValue);
    if (this._cache[configName] !== undefined) {
      this._cache[configName][settingsKey] = settingsValue;
      const alias = configName === 'config' && getAlias(settingsKey);
      if (alias) {
        this._cache[configName][alias] = settingsValue;
      }
    }
    return result;
  }

  async get(settingsKey, defaultValue=false, configName='config') {
    if (platformHelper.isTest() || !platformHelper.isSupportedPlatform()) {
      return defaultValue;
    }

    if (this._cache[configName] !== undefined && !(configName === 'config' && getAlias(settingsKey))) {
      const cachedValue = this._cache[configName][settingsKey];
      return cachedValue !== undefined ? cachedValue : defaultValue;
    }

    return await this._ipcRenderer.call('settings_get', configName, settingsKey, defaultValue);
  }

  async has(settingsKey, configName='config') {
    if (this._cache[configName] !== undefined && !(configName === 'config' && getAlias(settingsKey))) {
      return Object.prototype.hasOwnProperty.call(this._cache[configName], settingsKey);
    }
    return await this._ipcRenderer.call('settings_has', configName, settingsKey);
  }

  async delete(settingsKey, configName='config') {
    const result = await this._ipcRenderer.call('settings_delete', configName, settingsKey);
    if (this._cache[configName] !== undefined) {
      delete this._cache[configName][settingsKey];
      const alias = configName === 'config' && getAlias(settingsKey);
      if (alias) {
        delete this._cache[configName][alias];
      }
    }
    return result;
  }

  async storeLastUsedVersion() {
    return await this._ipcRenderer.call('settings_storeLastUsedVersion');
  }

  async getConfigFilePath() {
    return await this._ipcRenderer.call('settings_getConfigFilePath');
  }
}

module.exports = IpcSettings;