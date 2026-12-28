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

/* eslint-disable no-undef */

const PlatformHelper = require('../../lib/platform_helper.js');

/**
 * Platform-neutral frontend IPC transport facade.
 *
 * Electron calls are forwarded through Electron's synchronous or asynchronous
 * IPC APIs. Cordova calls are posted through the Node.js channel and correlated
 * with a callback registered for the function name. Each function name has a
 * mutex on Cordova, preventing overlapping calls with the same reply channel.
 *
 * Calls beginning with `db_` wait for Cordova database readiness and may trigger
 * deferred database initialization. Calls beginning with `nsi_` wait for SWORD
 * readiness. Cordova calls support optional timeouts, and timed-out or otherwise
 * failed requests normally return `null` or propagate posting errors according
 * to the transport path.
 *
 * Progress callbacks may be registered for a named channel while a request is in
 * flight. Electron and Cordova listeners dispatch channel messages to the current
 * callback, which is removed after the request completes. Synchronous Electron
 * calls are supported; synchronous Cordova calls are not implemented.
 */
class IpcRenderer {
  constructor() {
    var platformHelper = new PlatformHelper();
    this._isElectron = platformHelper.isElectron();
    this._isCordova = platformHelper.isCordova();
    this._progressCallbacks = new Map();
    this._progressChannels = new Set();

    if (this._isElectron) {
      const { ipcRenderer } = require('electron');
      this._electronIpcRenderer = ipcRenderer;
    } else if (this._isCordova) {
      this.responseListeners = new Set();
      this.pendingResponses = new Map();
      this.ipcLocks = {};
    }
  }

  async call(functionName, ...args) {
    if (this._isElectron) {
      return this.electronIpcCall(functionName, ...args);
    } else if (this._isCordova) {
      return this.cordovaIpcCall(functionName, undefined, ...args);
    }
  }

  async callWithTimeout(functionName, timeoutMs, ...args) {
    if (this._isElectron) {
      return this.electronIpcCall(functionName, ...args);
    } else if (this._isCordova) {
      return this.cordovaIpcCall(functionName, timeoutMs, ...args);
    }
  }

  async callWithProgressCallback(functionName, callbackChannel, callbackFunction, timeoutMs, ...args) {
    if (callbackFunction !== undefined) {
      if (this._progressCallbacks.has(callbackChannel)) {
        throw new Error(`Progress channel ${callbackChannel} is already in use`);
      }
      this._progressCallbacks.set(callbackChannel, callbackFunction);
      if (!this._progressChannels.has(callbackChannel)) {
        const dispatch = (message) => {
          const callback = this._progressCallbacks.get(callbackChannel);
          if (callback) callback(message);
        };
        if (this._isElectron) {
          this.addElectronListenerWithCallback(callbackChannel, dispatch);
        } else if (this._isCordova) {
          this.addCordovaListenerWithCallback(callbackChannel, dispatch);
        }
        this._progressChannels.add(callbackChannel);
      }
    }

    try {
      if (this._isElectron) {
        return await this.electronIpcCall(functionName, ...args);
      } else if (this._isCordova) {
        return await this.cordovaIpcCall(functionName, timeoutMs, ...args);
      }
    } finally {
      if (callbackFunction !== undefined) this._progressCallbacks.delete(callbackChannel);
    }
  }

  callSync(functionName, ...args) {
    if (this._isElectron) {
      return this.electronIpcCallSync(functionName, ...args);
    } else if (this._isCordova) {
      return this.cordovaIpcCallSync(functionName, ...args);
    }
  }

  async electronIpcCall(functionName, ...args) {
    return this._electronIpcRenderer.invoke(functionName, ...args);
  }

  /**
   * Cordova specific method that returns a Mutex for a given function name, ensuring that always the same
   * Mutex is used per function name.
   */
  getFunctionLock(functionName) {
    if (!Object.prototype.hasOwnProperty.call(this.ipcLocks, functionName)) {
      const { Mutex } = require('async-mutex');
      this.ipcLocks[functionName] = new Mutex();
    }

    return this.ipcLocks[functionName];
  }

  async cordovaIpcCall(functionName, timeoutMs, ...args) {
    if (window.cordovaBackendReady && functionName.startsWith('db_')) {
      if (window.cordovaStartDatabase) window.cordovaStartDatabase();
      await window.cordovaBackendReady;
    } else if (window.cordovaSwordReady && functionName.startsWith('nsi_')) {
      await window.cordovaSwordReady;
    }

    /* What follows is a critical section and this code is not re-entrant per function.
       The reason is that the functionName we are using as reference is unique for this function call.
       If the same function would be executed twice (asynchronously) we would not be able to match the response
       with the correct calling instance. Therefore we use a lock/semaphore to protect this critical section and release
       it again before returning.
     */
    const ipcLock = this.getFunctionLock(functionName);
    const releaseIpcLock = await ipcLock.acquire();

    try {
      if (!this.responseListeners.has(functionName)) {
        this.registerNodeCallback(functionName);
      }

      const timeout = Symbol('ipcTimeout');
      try {
        return await new Promise((resolve, reject) => {
          const timer = setTimeout(() => {
            this.pendingResponses.delete(functionName);
            reject(timeout);
          }, timeoutMs === undefined ? 40000 : timeoutMs);

          this.pendingResponses.set(functionName, (returnValue) => {
            if (returnValue === undefined) return;
            clearTimeout(timer);
            this.pendingResponses.delete(functionName);
            resolve(returnValue);
          });

          try {
            nodejs.channel.post(functionName, ...args);
          } catch (error) {
            clearTimeout(timer);
            this.pendingResponses.delete(functionName);
            reject(error);
          }
        });
      } catch (error) {
        if (error !== timeout) throw error;
        console.error("Did not get node response for " + functionName);
        return null;
      }
    } finally {
      releaseIpcLock();
    }
  }

  electronIpcCallSync(functionName, ...args) {
    return this._electronIpcRenderer.sendSync(functionName, ...args);
  }

  cordovaIpcCallSync(functionName, ...args) {
    // TODO
  }

  addElectronListenerWithCallback(channel, callbackFunction) {
    this._electronIpcRenderer.on(channel, (event, message) => {
      if (callbackFunction !== undefined) {
        callbackFunction(message);
      }
    });
  }

  addCordovaListenerWithCallback(channel, callbackFunction) {
    nodejs.channel.on(channel, (message) => {
      if (callbackFunction !== undefined) {
        callbackFunction(message);
      }
    });
  }

  // Cordova specific method
  registerNodeCallback(functionName) {
    nodejs.channel.on(functionName, (returnValue) => {
      const resolve = this.pendingResponses.get(functionName);
      if (resolve) resolve(returnValue);
    });
    this.responseListeners.add(functionName);
  }
}

module.exports = IpcRenderer;