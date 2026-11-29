/* This file is part of Ezra Bible App. Licensed under GPL-2.0-or-later. */

const IpcExtensions = require('../ipc/ipc_extensions.js');
const fs = require('fs');
const events = require('./event_controller.js');
const VerseBox = require('../ui_models/verse_box.js');
const i18nHelper = require('../helpers/i18n_helper.js');
const swordModuleHelper = require('../helpers/sword_module_helper.js');
const { getPlatform } = require('../helpers/ezra_helper.js');
const VerseBoxHelper = require('../helpers/verse_box_helper.js');
const sectionLabelHelper = require('../helpers/section_label_helper.js');

const SETTINGS_KEY = 'extensionEnabled';
const ID_PATTERN = /^[a-z0-9][a-z0-9_-]*$/;

class ExtensionController {
  constructor() {
    this.ipc = new IpcExtensions();
    this.entries = new Map();
    this.errors = [];
    this.queue = Promise.resolve();
    this.services = {
      VerseBox, i18nHelper, swordModuleHelper, getPlatform, VerseBoxHelper, sectionLabelHelper,
      appController: window.app_controller, ipcNsi: window.ipcNsi, i18n: window.i18n,
      platformHelper: window.platformHelper, uiHelper: window.uiHelper, $: window.jQuery
    };
  }

  bundled() {
    let data;
    if (platformHelper.isElectron()) {
      data = require('../helpers/fs_helper.js').loadFile('app/extensions/index.json');
    } else {
      data = fs.readFileSync('app/extensions/index.json', 'utf8');
    }
    return JSON.parse(data.toString());
  }

  validate(manifest) {
    if (!manifest || typeof manifest.id !== 'string' || !ID_PATTERN.test(manifest.id) ||
        typeof manifest.name !== 'string' || !manifest.name ||
        (manifest.nameKey !== undefined && typeof manifest.nameKey !== 'string') ||
        manifest.apiVersion !== 1 ||
        (manifest.templates !== undefined && !Array.isArray(manifest.templates))) {
      throw new Error('Invalid extension manifest or unsupported API version');
    }
    if (manifest.templates === undefined) manifest.templates = [];
    for (const file of [manifest.main, manifest.style, ...manifest.templates]) {
      if (typeof file !== 'string' || !file || file.startsWith('/') ||
          file.includes('\\') || file.split('/').some(part => !part || part === '.' || part === '..')) {
        throw new Error('Invalid extension asset path');
      }
    }
  }

  async init() {
    this.preferences = await ipcSettings.get(SETTINGS_KEY, {});
    if (!this.preferences || typeof this.preferences !== 'object' || Array.isArray(this.preferences)) {
      throw new Error('Invalid extension preferences');
    }
    this.panelButtons = document.getElementById('panel-buttons');
    await this.panelButtons.ready;
    events.subscribe('extension-activate', request => this.activate(request.id));
    events.subscribe('extension-deactivate', request => this.deactivate(request.id));
    await this.refresh();
    for (const entry of this.entries.values()) {
      const enabled = Object.prototype.hasOwnProperty.call(this.preferences, entry.manifest.id) ?
        this.preferences[entry.manifest.id] === true : entry.bundled && entry.manifest.id === 'translation-comparison';
      if (enabled) {
        try {
          await events.publish('extension-activate', { id: entry.manifest.id }, true);
        } catch (error) {
          this.report(entry, error);
        }
      }
    }
    await this.panelButtons.restorePendingPanel();
    this.initialized = true;
  }

  report(entry, error) {
    entry.error = error.message || String(error);
    console.error(`Extension ${entry.manifest ? entry.manifest.id : entry.directory}:`, error);
  }

  enqueue(operation) {
    const result = this.queue.then(operation);
    this.queue = result.catch(() => {});
    return result;
  }

  refresh() {
    return this.enqueue(() => this.refreshEntries());
  }

  async refreshEntries() {
    const sources = this.bundled().map(entry => ({ ...entry, bundled: true }));
    this.errors = [];
    let discoveryFailed = false;
    try {
      const additional = await this.ipc.discover();
      sources.push(...additional.map(entry => ({ ...entry, bundled: false })));
    } catch (error) {
      console.error('Extension discovery failed:', error);
      this.errors.push(error.message);
      discoveryFailed = true;
    }
    const seen = new Set();
    for (const item of sources) {
      try {
        if (item.error) throw new Error(item.error);
        this.validate(item.manifest);
        if (seen.has(item.manifest.id)) throw new Error(`Duplicate extension ID: ${item.manifest.id}`);
        seen.add(item.manifest.id);
        const existing = this.entries.get(item.manifest.id);
        if (!existing || !existing.active) this.entries.set(item.manifest.id, item);
      } catch (error) {
        this.errors.push(`${item.directory}: ${error.message}`);
        console.error('Invalid extension:', item.directory, error);
      }
    }
    for (const [id, entry] of this.entries) {
      if (!seen.has(id) && !(discoveryFailed && !entry.bundled)) {
        if (entry.active) await this.deactivate(id);
        this.entries.delete(id);
      }
    }
    if (this.initialized) {
      for (const [id, entry] of this.entries) {
        if (!entry.active && this.preferences[id] === true) {
          try {
            await events.publish('extension-activate', { id }, true);
          } catch (error) {
            this.report(entry, error);
          }
        }
      }
    }
  }

  async asset(entry, file) {
    if (entry.bundled) {
      if (!Object.prototype.hasOwnProperty.call(entry.assets, file)) throw new Error(`Missing asset: ${file}`);
      return entry.assets[file];
    }
    return this.ipc.read(entry.directory, file);
  }

  async cleanup(instance, cleanups) {
    const errors = [];
    if (instance && typeof instance.deactivate === 'function') {
      try {
        await instance.deactivate();
      } catch (error) {
        errors.push(error);
      }
    }
    for (const dispose of cleanups.slice().reverse()) {
      try {
        await dispose();
      } catch (error) {
        errors.push(error);
      }
    }
    if (errors.length) {
      errors.forEach(error => console.error('Extension cleanup failed:', error));
      throw new Error(`Extension cleanup failed: ${errors.map(error => error.message).join('; ')}`);
    }
  }

  async activate(id) {
    const entry = this.entries.get(id);
    if (!entry) throw new Error(`Unknown extension: ${id}`);
    if (entry.active) return;
    entry.error = null;
    const { manifest } = entry;
    const files = [manifest.main, manifest.style, ...manifest.templates];
    const contents = {};
    for (const file of files) contents[file] = await this.asset(entry, file);
    const cleanups = [];
    let instance;
    let factory;
    const subscriptions = {
      subscribe: (event, callback) => {
        const subscription = events.subscribe(event, callback);
        cleanups.push(() => subscription.remove());
        return subscription;
      },
      subscribeMultiple: (list, callback) => list.map(event => subscriptions.subscribe(event, callback)),
      publish: (...args) => events.publish(...args),
      publishAsync: (...args) => events.publishAsync(...args)
    };
    const context = {
      events: subscriptions,
      services: this.services,
      listen: (target, event, callback, options) => {
        target.addEventListener(event, callback, options);
        cleanups.push(() => target.removeEventListener(event, callback, options));
      },
      setTimeout: (callback, delay) => {
        const timer = setTimeout(callback, delay);
        cleanups.push(() => clearTimeout(timer));
        return timer;
      },
      setInterval: (callback, delay) => {
        const timer = setInterval(callback, delay);
        cleanups.push(() => clearInterval(timer));
        return timer;
      },
      registerPanel: definition => {
        if (!definition || typeof definition.id !== 'string' || !ID_PATTERN.test(definition.id) ||
            typeof definition.event !== 'string' || !definition.event ||
            typeof definition.title !== 'string' || !definition.title ||
            typeof definition.icon !== 'string' || !manifest.templates.includes(definition.template)) {
          throw new Error('Invalid extension panel');
        }
        const container = document.createElement('div');
        container.innerHTML = contents[definition.template];
        const panel = container.firstElementChild;
        if (!panel || panel.id !== definition.id || container.children.length !== 1 ||
            document.getElementById(definition.id)) throw new Error('Invalid or duplicate panel template');
        const button = document.createElement('button');
        button.setAttribute('rel', definition.id);
        button.setAttribute('event', definition.event);
        button.setAttribute('i18n', `[title]${definition.title}`);
        const icon = document.createElement('i');
        icon.className = definition.icon;
        button.appendChild(icon);
        document.getElementById('tool-panel').appendChild(panel);
        try {
          this.panelButtons.registerPanel(button);
        } catch (error) {
          panel.remove();
          throw error;
        }
        cleanups.push(async () => {
          await this.panelButtons.unregisterPanel(definition.id);
          panel.remove();
        });
        $(panel).localize();
        $(button).localize();
        uiHelper.configureButtonStyles(panel);
      }
    };
    try {
      const style = document.createElement('style');
      style.textContent = contents[manifest.style];
      document.head.appendChild(style);
      cleanups.push(() => style.remove());
      const api = { register: (registeredId, callback) => {
        if (registeredId !== id || factory || typeof callback !== 'function') throw new Error('Invalid extension registration');
        factory = callback;
      } };
      new Function('EzraExtensions', contents[manifest.main])(api);
      if (!factory) throw new Error('Extension did not register a factory');
      instance = factory(context);
      if (!instance || typeof instance.activate !== 'function' || typeof instance.deactivate !== 'function') {
        throw new Error('Extension must provide activate and deactivate');
      }
      await instance.activate();
      if (app_controller.optionsMenu._redLetterOption) app_controller.optionsMenu.renderRedLettersBasedOnOption();
      entry.instance = instance;
      entry.cleanups = cleanups;
      entry.active = true;
    } catch (error) {
      try {
        await this.cleanup(instance, cleanups);
      } catch (cleanupError) {
        throw new Error(`${error.message}; ${cleanupError.message}`);
      }
      throw error;
    }
  }

  async deactivate(id) {
    const entry = this.entries.get(id);
    if (!entry || !entry.active) return;
    try {
      await this.cleanup(entry.instance, entry.cleanups);
    } finally {
      entry.active = false;
      entry.instance = null;
      entry.cleanups = [];
    }
  }

  setEnabled(id, enabled) {
    const operation = async () => {
      const entry = this.entries.get(id);
      if (!entry) throw new Error(`Unknown extension: ${id}`);
      const wasActive = !!entry.active;
      try {
        await events.publish(enabled ? 'extension-activate' : 'extension-deactivate', { id }, true);
        const updated = { ...this.preferences, [id]: enabled };
        await ipcSettings.set(SETTINGS_KEY, updated, 'config', true);
        this.preferences = updated;
      } catch (error) {
        if (wasActive !== !!entry.active) {
          try { await (wasActive ? this.activate(id) : this.deactivate(id)); }
          catch (rollbackError) { console.error('Extension rollback failed:', rollbackError); }
        }
        this.report(entry, error);
        throw error;
      }
    };
    return this.enqueue(operation);
  }

  showDialog() {
    const dialog = document.createElement('div');
    const note = document.createElement('p');
    note.textContent = i18n.t('extensions.trusted-warning');
    dialog.appendChild(note);
    const list = document.createElement('div');
    dialog.appendChild(list);
    const refresh = document.createElement('button');
    refresh.className = 'fg-button ui-corner-all ui-state-default';
    refresh.textContent = i18n.t('extensions.refresh');
    dialog.appendChild(refresh);
    document.getElementById('boxes').appendChild(dialog);
    const $dialog = $(dialog);
    const options = uiHelper.getDialogOptions(uiHelper.getMaxDialogWidth(), 500, true);
    options.title = i18n.t('extensions.manage');
    options.dialogClass = 'ezra-dialog extension-dialog';
    options.close = () => { $dialog.dialog('destroy'); dialog.remove(); };
    $dialog.dialog(options);
    uiHelper.fixDialogCloseIconOnCordova('extension-dialog');

    const render = () => {
      list.textContent = '';
      for (const error of this.errors) {
        const message = document.createElement('p');
        message.className = 'warning-text';
        message.textContent = error;
        list.appendChild(message);
      }
      for (const entry of this.entries.values()) {
        const row = document.createElement('div');
        row.style.margin = '0.75em 0';
        const label = document.createElement('label');
        const input = document.createElement('input');
        input.type = 'checkbox';
        input.checked = !!entry.active;
        label.appendChild(input);
        const name = document.createElement('span');
        name.textContent = ` ${entry.manifest.nameKey ? i18n.t(entry.manifest.nameKey) : entry.manifest.name}`;
        label.appendChild(name);
        row.appendChild(label);
        const source = document.createElement('span');
        source.textContent = ` (${i18n.t(entry.bundled ? 'extensions.bundled' : 'extensions.user-data')})`;
        row.appendChild(source);
        if (entry.error) {
          const error = document.createElement('p');
          error.className = 'warning-text';
          error.textContent = entry.error;
          row.appendChild(error);
        }
        input.addEventListener('change', async () => {
          input.disabled = true;
          refresh.disabled = true;
          try {
            await this.setEnabled(entry.manifest.id, input.checked);
          } catch (error) {
            console.error('Failed to change extension state:', error);
          } finally {
            refresh.disabled = false;
            render();
          }
        });
        list.appendChild(row);
      }
    };
    refresh.addEventListener('click', async () => {
      refresh.disabled = true;
      try {
        await this.refresh();
      } catch (error) {
        console.error('Failed to refresh extensions:', error);
        this.errors.push(error.message);
      } finally {
        refresh.disabled = false;
        render();
      }
    });
    uiHelper.configureButtonStyles(dialog);
    render();
  }
}

module.exports = ExtensionController;
