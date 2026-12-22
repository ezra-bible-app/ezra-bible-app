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

const { Then } = require('@wdio/cucumber-framework');
const { expect } = require('chai');
const appHelper = require('../helpers/app_helper.js');

Then('the existing tool panel buttons and panels are registered in order', async function () {
  const result = await appHelper.getWebClient().execute(() => ({
    buttons: Array.from(document.querySelectorAll('#panel-buttons > button'), button => button.getAttribute('rel')),
    panels: Array.from(document.querySelectorAll('#tool-panel > section'), panel => panel.id)
  }));
  const expected = [
    'tag-panel', 'tag-statistics-panel', 'notes-panel', 'commentary-panel',
    'word-study-panel', 'dictionary-panel', 'compare-panel'
  ];
  expect(result.buttons).to.deep.equal(expected);
  expect(result.panels).to.deep.equal(expected);
});

Then('panel definitions are registered from their initialized components', async function () {
  const result = await appHelper.getWebClient().execute(() => {
    const registry = require('./app/frontend/components/tool_panel/tool_panels.js');
    const components = [
      [require('./app/frontend/components/tool_panel/tag_assignment_panel/tag_assignment_panel.js'), registry.getInstance('tag-panel')],
      [require('./app/frontend/components/tool_panel/tag_statistics.js'), registry.getInstance('tag-statistics-panel')],
      [require('./app/frontend/components/tool_panel/note_files_panel.js'), registry.getInstance('notes-panel')],
      [require('./app/frontend/components/tool_panel/commentary_panel.js'), registry.getInstance('commentary-panel')],
      [require('./app/frontend/components/tool_panel/word_study_panel/word_study_panel.js'), registry.getInstance('word-study-panel')._wordStudyPanel],
      [require('./app/frontend/components/tool_panel/dictionary_panel.js'), registry.getInstance('dictionary-panel')],
      [require('./app/frontend/components/tool_panel/translation_comparison.js'), registry.getInstance('compare-panel')]
    ];
    return components.map(([Component, instance], index) => ({
      id: Component.panelDefinition.id,
      registered: registry.panels[index] === Component.panelDefinition,
      initialized: instance instanceof Component
    }));
  });
  for (const component of result) {
    expect(component.registered, component.id).to.equal(true);
    expect(component.initialized, component.id).to.equal(true);
  }
});

Then('a programmatically registered panel can be rendered and initialized', async function () {
  const result = await appHelper.getWebClient().execute(async () => {
    const Registry = require('./app/frontend/components/tool_panel/tool_panel_registry.js');
    const registry = new Registry();
    const buttons = document.createElement('div');
    const panels = document.createElement('div');
    const controller = { initialized: false };
    registry.register({
      id: 'example-panel', title: 'general.loading', event: 'on-example-panel-switched',
      icon: 'fa fa-book', markup: '<section id="example-panel"><span>Example</span></section>',
      initialize(app) { app.initialized = true; return app; }
    });
    registry.render(buttons, panels);
    await registry.initialize(controller);
    return {
      button: buttons.querySelector('button').getAttribute('rel'),
      panel: panels.firstElementChild.id,
      initialized: controller.initialized && registry.getInstance('example-panel') === controller
    };
  });
  expect(result).to.deep.equal({ button: 'example-panel', panel: 'example-panel', initialized: true });
});

Then('the panel registry rejects invalid registrations and retries failed initialization', async function () {
  const result = await appHelper.getWebClient().execute(async () => {
    const Registry = require('./app/frontend/components/tool_panel/tool_panel_registry.js');
    const registry = new Registry();
    let attempts = 0;
    const panel = {
      id: 'example-panel', title: 'general.loading', event: 'on-example-panel-switched',
      icon: 'fa fa-book', markup: '<section id="example-panel"></section>',
      initialize() { if (++attempts === 1) throw new Error('Initialization failed'); return {}; }
    };
    registry.register(panel);
    let duplicateError;
    let invalidError;
    let initializationError;
    try { registry.register(panel); } catch (error) { duplicateError = error.message; }
    try { registry.register({ id: 'invalid' }); } catch (error) { invalidError = error.message; }
    registry.render(document.createElement('div'), document.createElement('div'));
    try { await registry.initialize({}); } catch (error) { initializationError = error.message; }
    await registry.initialize({});
    return { duplicateError, invalidError, initializationError, attempts };
  });
  expect(result.duplicateError).to.include('already registered');
  expect(result.invalidError).to.equal('Invalid tool panel definition');
  expect(result.initializationError).to.equal('Initialization failed');
  expect(result.attempts).to.equal(2);
});

Then('panel instances are available only after successful initialization', async function () {
  const result = await appHelper.getWebClient().execute(async () => {
    const Registry = require('./app/frontend/components/tool_panel/tool_panel_registry.js');
    const registry = new Registry();
    const definition = id => ({
      id, title: 'general.loading', event: id, icon: 'fa',
      markup: `<section id="${id}"></section>`, initialize: () => ({ id })
    });
    const errors = {};
    const capture = (name, operation) => {
      try { operation(); } catch (error) { errors[name] = error.message; }
    };
    const captureAsync = async (name, operation) => {
      try { await operation(); } catch (error) { errors[name] = error.message; }
    };
    capture('unknown', () => registry.getInstance('unknown'));
    const missing = definition('missing');
    delete missing.initialize;
    capture('missing', () => registry.register(missing));
    const sync = definition('sync');
    const asyncPanel = definition('async');
    const retry = definition('retry');
    let resolveAsync;
    const asyncInstance = {};
    asyncPanel.initialize = () => new Promise(resolve => { resolveAsync = resolve; });
    let attempts = 0;
    retry.initialize = () => ++attempts === 1 ? null : { attempts };
    registry.register(sync);
    registry.register(asyncPanel);
    registry.register(retry);
    capture('before', () => registry.getInstance('sync'));
    registry.render(document.createElement('div'), document.createElement('div'));
    await registry.initializePanel('sync', {});
    const syncInstance = registry.getInstance('sync');
    const pending = registry.initializePanel('async', {});
    capture('pending', () => registry.getInstance('async'));
    await captureAsync('concurrent', () => registry.initializePanel('async', {}));
    resolveAsync(asyncInstance);
    await pending;
    await captureAsync('invalid', () => registry.initializePanel('retry', {}));
    capture('failed', () => registry.getInstance('retry'));
    await registry.initialize({});
    await captureAsync('duplicate', () => registry.initializePanel('sync', {}));
    return {
      errors, sync: syncInstance.id,
      asyncIdentity: registry.getInstance('async') === asyncInstance,
      retry: registry.getInstance('retry').attempts
    };
  });
  expect(result.errors.unknown).to.include('Unknown tool panel');
  expect(result.errors.missing).to.equal('Invalid tool panel definition');
  expect(result.errors.before).to.include('has not been initialized');
  expect(result.errors.pending).to.include('has not been initialized');
  expect(result.errors.concurrent).to.include('cannot be initialized');
  expect(result.errors.invalid).to.include('must return an object');
  expect(result.errors.failed).to.include('has not been initialized');
  expect(result.errors.duplicate).to.include('cannot be initialized');
  expect(result.sync).to.equal('sync');
  expect(result.asyncIdentity).to.equal(true);
  expect(result.retry).to.equal(2);
});

Then('word study links invoke their panel actions', async function () {
  const result = await appHelper.getWebClient().execute(async () => {
    const panel = require('./app/frontend/components/tool_panel/tool_panels.js').getInstance('word-study-panel')._wordStudyPanel;
    const saved = {
      update: panel.updateWithKey, rewind: panel.rewindStack, reference: panel.openStrongsReference,
      stack: panel.wordStudyPanelStack, first: panel.currentFirstStrongsEntry, current: panel.currentStrongsEntry,
      getEntry: ipcNsi.getStrongsEntry, getJsStrongs: panel.getJsStrongs
    };
    const calls = [];
    const container = document.createElement('div');
    panel.wordStudyPanel[0].appendChild(container);
    try {
      panel.updateWithKey = key => calls.push(['update', key]);
      panel.rewindStack = count => calls.push(['rewind', count]);
      panel.openStrongsReference = key => calls.push(['reference', key]);
      panel.wordStudyPanelStack = ['H1', 'H2'];
      panel.currentFirstStrongsEntry = { rawKey: 'H1' };
      panel.currentStrongsEntry = { rawKey: 'H2' };
      panel.getJsStrongs = () => ({ H3: { lemma: 'test' } });
      ipcNsi.getStrongsEntry = async () => ({ transcription: 'test', phoneticTranscription: 'test' });
      container.innerHTML = panel.getAlternativeStrongsLink('H4') + panel.getBreadcrumbs() +
        '<table>' + await panel.getStrongsReferenceTableRow({ key: 'H3' }) + '</table>';
      for (const action of ['update', 'rewind', 'reference']) {
        container.querySelector(`[data-word-study-action="${action}"]`).click();
      }
      return calls;
    } finally {
      container.remove();
      panel.updateWithKey = saved.update;
      panel.rewindStack = saved.rewind;
      panel.openStrongsReference = saved.reference;
      panel.wordStudyPanelStack = saved.stack;
      panel.currentFirstStrongsEntry = saved.first;
      panel.currentStrongsEntry = saved.current;
      ipcNsi.getStrongsEntry = saved.getEntry;
      panel.getJsStrongs = saved.getJsStrongs;
    }
  });
  expect(result).to.deep.equal([['update', 'H4'], ['rewind', 1], ['reference', 'H3']]);
});

Then('panel buttons show hover, active, suppressed hover and disabled styles', async function () {
  const client = appHelper.getWebClient();
  const button = await client.$('#panel-buttons button[rel="compare-panel"]');
  await (await client.$('#verse-list-tabs')).moveTo();
  const normal = await client.execute(() => {
    const style = getComputedStyle(document.querySelector('#panel-buttons button[rel="compare-panel"]'));
    return { color: style.color, background: style.backgroundColor, border: style.borderColor };
  });
  await button.moveTo();
  const states = await client.execute(() => {
    const element = document.querySelector('#panel-buttons button[rel="compare-panel"]');
    const readStyle = () => {
      const style = getComputedStyle(element);
      return { color: style.color, background: style.backgroundColor, border: style.borderColor };
    };
    try {
      const hovered = readStyle();
      const matchesHover = element.matches(':hover');
      element.classList.add('no-hover');
      const suppressed = readStyle();
      element.classList.remove('no-hover');
      element.disabled = true;
      const disabled = readStyle();
      const disabledOpacity = getComputedStyle(element).opacity;
      element.disabled = false;
      element.classList.add('registry-disabled');
      const registryHidden = getComputedStyle(element).display === 'none';
      element.classList.remove('registry-disabled');
      element.classList.add('hidden');
      const featureHidden = getComputedStyle(element).display === 'none';
      return { hovered, matchesHover, suppressed, disabled, disabledOpacity, registryHidden, featureHidden };
    } finally {
      element.disabled = false;
      element.classList.remove('hidden', 'no-hover', 'registry-disabled');
    }
  });
  await (await client.$('#verse-list-tabs')).moveTo();
  const active = await client.execute(() => {
    const element = document.querySelector('#panel-buttons button[rel="compare-panel"]');
    element.classList.add('active');
    try {
      const style = getComputedStyle(element);
      return {
        color: style.color, background: style.backgroundColor, border: style.borderColor,
        matchesHover: element.matches(':hover')
      };
    } finally {
      element.classList.remove('active');
    }
  });
  expect(states.matchesHover).to.equal(true);
  expect(states.hovered.color).to.equal('rgb(255, 255, 255)');
  expect(states.hovered.background).to.not.equal(normal.background);
  expect(states.hovered.border).to.not.equal(normal.border);
  expect(active.matchesHover).to.equal(false);
  delete active.matchesHover;
  expect(active).to.deep.equal(states.hovered);
  expect(states.suppressed).to.deep.equal(normal);
  expect(states.disabled.color).to.not.equal(states.hovered.color);
  expect(states.disabled.background).to.equal('rgba(0, 0, 0, 0)');
  expect(states.disabledOpacity).to.equal('0.8');
  expect(states.registryHidden).to.equal(true);
  expect(states.featureHidden).to.equal(true);
});

Then('disabling panels preserves controllers and chooses an available panel', async function () {
  const result = await appHelper.getWebClient().execute(async () => {
    const registry = require('./app/frontend/components/tool_panel/tool_panels.js');
    const buttons = document.getElementById('panel-buttons');
    const oldSettings = registry.settings;
    const originalActive = buttons.activePanel;
    const ids = registry.panels.map(panel => panel.id);
    const refs = ids.map(id => registry.getInstance(id));
    registry.settings = { set: async () => {} };
    try {
      await buttons._updatePanels('tag-panel', false);
      await registry.setEnabled('tag-panel', false);
      const fallback = buttons.activePanel;
      const hidden = getComputedStyle(buttons.querySelector('[rel="tag-panel"]')).display === 'none';
      for (const panel of registry.panels) await registry.setEnabled(panel.id, false);
      const closed = buttons.activePanel === '' && document.getElementById('tool-panel').classList.contains('hidden');
      const retained = refs.every((ref, index) => ref === registry.getInstance(ids[index]));
      return { fallback, hidden, closed, retained };
    } finally {
      for (const panel of registry.panels) await registry.setEnabled(panel.id, true);
      registry.settings = oldSettings;
      if (originalActive) await buttons._updatePanels(originalActive, false);
    }
  });
  expect(result.fallback).to.not.equal('tag-panel');
  expect(result.fallback).to.not.equal('');
  expect(result.hidden).to.equal(true);
  expect(result.closed).to.equal(true);
  expect(result.retained).to.equal(true);
});

Then('registry settings preserve unknown panels and serialize changes', async function () {
  const result = await appHelper.getWebClient().execute(async () => {
    const Registry = require('./app/frontend/components/tool_panel/tool_panel_registry.js');
    let stored = ['future-panel'];
    const writes = [];
    const settings = {
      get: async () => stored,
      set: async (key, value) => {
        await new Promise(resolve => setTimeout(resolve, 5));
        stored = value.slice();
        writes.push(stored.slice());
      }
    };
    const registry = new Registry(settings);
    registry.register({ id: 'example-panel', title: 'general.loading', event: 'example', icon: 'fa',
                        markup: '<section id="example-panel"></section>', initialize: () => ({}) });
    await registry.loadConfiguration();
    const buttons = document.createElement('div');
    buttons.setPanelEnabled = async () => {};
    registry.render(buttons, document.createElement('div'));
    await Promise.all([registry.setEnabled('example-panel', false), registry.setEnabled('example-panel', true)]);
    await registry.setEnabled('example-panel', false);
    const restored = new Registry(settings);
    restored.register({ id: 'example-panel', title: 'general.loading', event: 'example', icon: 'fa',
                        markup: '<section id="example-panel"></section>', initialize: () => ({}) });
    await restored.loadConfiguration();
    return { writes, restored: restored.isEnabled('example-panel'), unknown: restored.disabledPanels.has('future-panel') };
  });
  expect(result.writes).to.deep.equal([['future-panel', 'example-panel'], ['future-panel'], ['future-panel', 'example-panel']]);
  expect(result.restored).to.equal(false);
  expect(result.unknown).to.equal(true);
});

Then('registry availability persists through the settings backend', async function () {
  const result = await appHelper.getWebClient().execute(async () => {
    const Registry = require('./app/frontend/components/tool_panel/tool_panel_registry.js');
    const ipc = ipcSettings._ipcRenderer;
    const key = 'disabledToolPanels';
    const hadValue = await ipc.call('settings_has', 'config', key);
    const oldValue = await ipc.call('settings_get', 'config', key, []);
    const settings = {
      get: (name, fallback) => ipc.call('settings_get', 'config', name, fallback),
      set: (name, value) => ipc.call('settings_set', 'config', name, value)
    };
    const definition = { id: 'example-panel', title: 'general.loading', event: 'example', icon: 'fa',
                         markup: '<section id="example-panel"></section>', initialize: () => ({}) };
    try {
      await settings.set(key, ['unknown-panel']);
      const registry = new Registry(settings);
      registry.register(definition);
      await registry.loadConfiguration();
      const buttons = document.createElement('div');
      buttons.setPanelEnabled = async () => {};
      registry.render(buttons, document.createElement('div'));
      await registry.setEnabled('example-panel', false);
      const restarted = new Registry(settings);
      restarted.register(definition);
      await restarted.loadConfiguration();
      return { enabled: restarted.isEnabled('example-panel'), ids: Array.from(restarted.disabledPanels) };
    } finally {
      if (hadValue) await settings.set(key, oldValue);
      else await ipc.call('settings_delete', 'config', key);
    }
  });
  expect(result).to.deep.equal({ enabled: false, ids: ['unknown-panel', 'example-panel'] });
});

Then('failed panel settings are reported without changing availability', async function () {
  const result = await appHelper.getWebClient().execute(async () => {
    const registry = require('./app/frontend/components/tool_panel/tool_panels.js');
    const oldSettings = registry.settings;
    registry.settings = { set: async () => { throw new Error('storage failed'); } };
    try {
      let error;
      try { await registry.setEnabled('dictionary-panel', false); } catch (failure) { error = failure.message; }
      return { message: error, enabled: registry.isEnabled('dictionary-panel'),
               hidden: document.querySelector('[rel="dictionary-panel"]').classList.contains('registry-disabled') };
    } finally {
      registry.settings = oldSettings;
    }
  });
  expect(result).to.deep.equal({ message: 'storage failed', enabled: true, hidden: false });
});

Then('panel selection failures roll back configuration changes', async function () {
  const result = await appHelper.getWebClient().execute(async () => {
    const registry = require('./app/frontend/components/tool_panel/tool_panels.js');
    const buttons = document.getElementById('panel-buttons');
    const oldSettings = registry.settings;
    const oldMethod = buttons.setPanelEnabled;
    const writes = [];
    let attempts = 0;
    registry.settings = { set: async (key, value) => writes.push(value.slice()) };
    buttons.setPanelEnabled = async () => {
      if (++attempts === 1) throw new Error('selection failed');
    };
    try {
      let message;
      try { await registry.setEnabled('dictionary-panel', false); } catch (error) { message = error.message; }
      return { message, writes, enabled: registry.isEnabled('dictionary-panel'), attempts };
    } finally {
      registry.settings = oldSettings;
      buttons.setPanelEnabled = oldMethod;
    }
  });
  expect(result).to.deep.equal({
    message: 'selection failed', writes: [['dictionary-panel'], []], enabled: true, attempts: 2
  });
});

Then('disabled panel links show a notification without opening the panel', async function () {
  const result = await appHelper.getWebClient().execute(async () => {
    const registry = require('./app/frontend/components/tool_panel/tool_panels.js');
    const helper = require('./app/frontend/helpers/sword_url_helper.js');
    const oldSettings = registry.settings;
    const oldNotify = registry.notifyDisabled;
    const oldModule = ipcNsi.getLocalModule;
    const dictionary = registry.getInstance('dictionary-panel');
    const oldOpen = dictionary.openModuleEntry;
    let notifications = 0;
    let opened = 0;
    registry.settings = { set: async () => {} };
    registry.notifyDisabled = () => { notifications++; };
    ipcNsi.getLocalModule = async () => ({ name: 'Test', type: 'DICTIONARY' });
    dictionary.openModuleEntry = async () => { opened++; };
    try {
      await registry.setEnabled('dictionary-panel', false);
      await helper.handleSwordUrl('sword://Test/entry');
      await document.getElementById('panel-buttons')._updatePanels('dictionary-panel', false);
      return { notifications, opened, enabled: registry.isEnabled('dictionary-panel') };
    } finally {
      await registry.setEnabled('dictionary-panel', true);
      registry.settings = oldSettings;
      registry.notifyDisabled = oldNotify;
      ipcNsi.getLocalModule = oldModule;
      dictionary.openModuleEntry = oldOpen;
    }
  });
  expect(result).to.deep.equal({ notifications: 2, opened: 0, enabled: false });
});

Then('startup ignores unavailable saved panel selections', async function () {
  const result = await appHelper.getWebClient().execute(async () => {
    const PanelButtons = require('./app/frontend/components/tool_panel/panel_buttons.js');
    const events = require('./app/frontend/controllers/event_controller.js');
    const oldGet = ipcSettings.get;
    const oldSet = ipcSettings.set;
    const oldSubscribe = events.subscribe;
    const root = document.getElementById('tool-panel');
    const wasHidden = root.classList.contains('hidden');
    let allDisabled = false;
    let savedPanel = 'tag-panel';
    let mobile = false;
    const buttons = [
      { getAttribute: name => ({ rel: 'tag-panel', event: 'tag', default: 'true' })[name],
        hasAttribute: () => true, classList: { contains: name => name === 'registry-disabled' },
        addEventListener() {}, disabled: false },
      { getAttribute: name => ({ rel: 'compare-panel', event: 'compare', default: 'false' })[name],
        hasAttribute: () => true, classList: { contains: name => allDisabled && name === 'registry-disabled' },
        addEventListener() {}, disabled: false }
    ];
    const saved = [];
    try {
      ipcSettings.get = async () => savedPanel;
      ipcSettings.set = async (key, value) => saved.push(value);
      events.subscribe = () => ({ remove() {} });
      const connect = async () => {
        const state = {
          _activePanel: null, panelEvents: {}, _platformHelper: { isMobile: () => mobile },
          shadowRoot: { querySelector: () => ({ assignedElements: () => buttons }) },
          querySelectorAll: () => buttons,
          querySelector: selector => buttons.find(button => selector.includes(button.getAttribute('rel'))),
          _togglePanel: async () => {}
        };
        for (const method of ['_initButton', '_getButtonForPanel', '_firstAvailable', '_isAvailable']) {
          state[method] = PanelButtons.prototype[method];
        }
        await PanelButtons.prototype._connect.call(state);
        return state._activePanel;
      };
      const disabled = await connect();
      savedPanel = 'removed-panel';
      const stale = await connect();
      allDisabled = true;
      const none = await connect();
      allDisabled = false;
      savedPanel = 'compare-panel';
      mobile = true;
      const mobileActive = await connect();
      return { disabled, stale, none, mobileActive, saved };
    } finally {
      root.classList.toggle('hidden', wasHidden);
      ipcSettings.get = oldGet;
      ipcSettings.set = oldSet;
      events.subscribe = oldSubscribe;
    }
  });
  expect(result).to.deep.equal({
    disabled: 'compare-panel', stale: 'compare-panel', none: '', mobileActive: '',
    saved: ['compare-panel', 'compare-panel', '']
  });
});

Then('contextual availability respects disabled panels', async function () {
  const result = await appHelper.getWebClient().execute(async () => {
    const registry = require('./app/frontend/components/tool_panel/tool_panels.js');
    const buttons = document.getElementById('panel-buttons');
    const oldSettings = registry.settings;
    const originalActive = buttons.activePanel;
    const noteButton = document.getElementById('note-files-panel-button');
    const hiddenBefore = noteButton.classList.contains('hidden');
    registry.settings = { set: async () => {} };
    try {
      for (const panel of registry.panels) {
        if (panel.id !== 'tag-statistics-panel') await registry.setEnabled(panel.id, false);
      }
      buttons.enable('tag-statistics-panel');
      await buttons._updatePanels('tag-statistics-panel', false);
      document.body.classList.add('tool-panel-fullscreen');
      buttons.disable('tag-statistics-panel');
      await new Promise(resolve => setTimeout(resolve, 150));
      const closed = buttons.activePanel === '' && document.getElementById('tool-panel').classList.contains('hidden');
      await registry.setEnabled('notes-panel', true);
      return { closed, exitedFullscreen: !document.body.classList.contains('tool-panel-fullscreen'),
               hiddenUnchanged: noteButton.classList.contains('hidden') === hiddenBefore };
    } finally {
      document.body.classList.remove('tool-panel-fullscreen');
      buttons.enable('tag-statistics-panel');
      for (const panel of registry.panels) await registry.setEnabled(panel.id, true);
      registry.settings = oldSettings;
      if (originalActive) await buttons._updatePanels(originalActive, false);
    }
  });
  expect(result).to.deep.equal({ closed: true, exitedFullscreen: true, hiddenUnchanged: true });
});
