/* This file is part of Ezra Bible App.

   Copyright (C) 2026 Ezra Bible App Development Team <contact@ezrabibleapp.net>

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

// Run with: node --test features/helpers/quick_module_install_checks.js
const { test } = require('node:test');
const assert = require('node:assert/strict');
const fs = require('node:fs');
const path = require('node:path');
const Module = require('node:module');
const { EventEmitter } = require('node:events');
const { JSDOM } = require('jsdom');

const root = path.resolve(__dirname, '../..');
const dom = new JSDOM('<!doctype html><html><body></body></html>', {
  url: 'http://localhost/',
  runScripts: 'outside-only',
  pretendToBeVisual: true
});
dom.window.eval(fs.readFileSync(path.join(root, 'lib/jquery/jquery.js'), 'utf8'));
dom.window.eval(fs.readFileSync(path.join(root, 'lib/jquery-ui/jquery-ui.js'), 'utf8'));
global.window = dom.window;
global.document = dom.window.document;
global.$ = dom.window.$;
global.uiHelper = {
  configureButtonStyles() {},
  getDialogOptions() { return {}; },
  getDialogButtons(cancelLabel, cancelButton, actionLabel, actionButton) {
    return { [cancelLabel]: cancelButton, [actionLabel]: actionButton };
  },
  fixDialogCloseIconOnCordova() {}
};
const translations = require('../../locales/en/translation.json');
global.i18n = {
  t(key, values = {}) {
    let text = key.split('.').reduce((value, part) => value && value[part], translations) || key;
    for (const [name, value] of Object.entries(values)) {
      text = text.replace(`{{${name}}}`, value);
    }
    return text;
  }
};

let operation = false;
let events = [];
const assistant = {
  isInstallCompleted: () => !operation,
  isRepositoryUpdateInProgress: () => false,
  setInstallInProgress: () => { operation = true; },
  setInstallDone: () => { operation = false; }
};
const eventController = { publishAsync: async (name, code) => { events.push([name, code]); } };
const helper = {
  isDevotional: module => module.category === 'Daily Devotional',
  isBibleModule: module => module.type === 'Biblical Texts',
  isDictionaryModule: module => module.type === 'Lexicons / Dictionaries',
  isCommentaryModule: module => module.type === 'Commentaries',
  resetModuleCache() {}
};
const originalLoad = Module._load;
Module._load = function(request, parent, ...args) {
  if (parent && parent.filename.endsWith('/quick_module_install_controller.js')) {
    if (request === './event_controller.js') return eventController;
    if (request === '../components/module_assistant/assistant_controller.js') return assistant;
    if (request === '../components/module_assistant/module_catalog.js') return { clear() {} };
    if (request === './module_update_controller.js') return { isUpdateInProgress: () => false };
    if (request === '../helpers/sword_module_helper.js') return helper;
  }
  return originalLoad.call(this, request, parent, ...args);
};
const { installModules: installWithConfirmation } = require('../../app/frontend/controllers/quick_module_install_controller.js');
Module._load = originalLoad;

function installModules(modules) {
  const result = installWithConfirmation(modules);
  const confirm = document.querySelector('.quick-install-confirm');
  if (confirm) confirm.click();
  return result;
}

const dictionary = { type: 'Lexicons / Dictionaries', category: '', locked: false };
function setup(overrides = {}) {
  events = [];
  operation = false;
  const installed = new Map();
  global.ipcSettings = { get: async () => '2026-01-01', set: async () => {} };
  global.ipcNsi = {
    isModuleOperationInProgress: () => false,
    repositoryConfigExisting: async () => true,
    getRepoNames: async () => ['CrossWire', 'Xiphos'],
    updateRepositoryConfig: async () => ({ CrossWire: true, Xiphos: true }),
    ensureCustomRepositoryModuleMetadataIsCurrent: async () => {},
    getRepoModule: async () => dictionary,
    getLocalModuleChecked: async code => installed.get(code) || null,
    installModule: async (repository, code, progress) => {
      progress({ totalPercent: 50 });
      installed.set(code, { ...dictionary, repository });
      return 0;
    },
    cancelInstallation: async () => {},
    ...overrides
  };
  window.confirm = () => true;
  return installed;
}

async function waitFor(predicate) {
  for (let count = 0; count < 100; count++) {
    if (predicate()) return;
    await new Promise(resolve => setTimeout(resolve, 5));
  }
  throw new Error('Timed out waiting for quick-install dialog');
}

async function closeWhenFinished(promise) {
  await waitFor(() => {
    const close = document.querySelector('.quick-module-install-dialog .ui-dialog-titlebar-close');
    return close && close.style.display !== 'none';
  });
  assert.equal(document.querySelector('.quick-install-cancel'), null);
  document.querySelector('.quick-module-install-dialog .ui-dialog-titlebar-close').click();
  const result = await promise;
  assert.equal(document.querySelector('.quick-module-install-dialog'), null);
  return result;
}

test('requires confirmation before accessing repositories or installing modules', async () => {
  let checks = 0;
  setup({
    getLocalModuleChecked: async () => { checks++; return null; }
  });
  const promise = installWithConfirmation([{ repository: 'CrossWire', moduleCode: 'StrongsGreek' }]);
  const warning = document.querySelector('.quick-install-warning');
  assert.equal(warning.querySelectorAll('b').length, 2);
  assert.match(warning.textContent, /internet provider/);
  assert.equal(document.querySelector('.quick-install-progress').style.display, 'none');
  await new Promise(resolve => setTimeout(resolve, 10));
  assert.equal(checks, 0);
  document.querySelector('.quick-install-cancel').click();
  const result = await promise;
  assert.deepEqual(result.map(item => item.status), ['cancelled']);
  assert.equal(checks, 0);
  assert.equal(operation, false);
  assert.equal(document.querySelector('.quick-module-install-dialog'), null);
});

test('lists requested modules and their repositories before and after confirmation', async () => {
  setup();
  const promise = installWithConfirmation([
    { repository: 'CrossWire', moduleCode: 'StrongsGreek' },
    { repository: 'Xiphos', moduleCode: '<Vines>' }
  ]);
  const list = document.querySelector('.quick-install-modules');
  assert.equal(list.textContent, 'Modules to install: StrongsGreek (CrossWire), <Vines> (Xiphos)');
  assert.equal(list.children.length, 0);
  assert.equal(list.nextElementSibling.className, 'quick-install-warning');
  document.querySelector('.quick-install-confirm').click();
  assert.equal(list.textContent, 'Modules to install: StrongsGreek (CrossWire), <Vines> (Xiphos)');
  await closeWhenFinished(promise);
});

test('closing the confirmation with X cancels without starting installation', async () => {
  let checks = 0;
  setup({ getLocalModuleChecked: async () => { checks++; return null; } });
  const promise = installWithConfirmation([{ repository: 'CrossWire', moduleCode: 'StrongsGreek' }]);
  document.querySelector('.quick-module-install-dialog .ui-dialog-titlebar-close').click();
  const result = await promise;
  assert.equal(result[0].status, 'cancelled');
  assert.equal(checks, 0);
  assert.equal(operation, false);
});

test('places Install and Cancel in the dialog button pane', async () => {
  setup();
  const promise = installWithConfirmation([{ repository: 'CrossWire', moduleCode: 'StrongsGreek' }]);
  const install = document.querySelector('.quick-install-confirm');
  const cancel = document.querySelector('.quick-install-cancel');
  const buttonPane = document.querySelector('.quick-module-install-dialog .ui-dialog-buttonpane');

  assert.ok(buttonPane);
  assert.equal(install.parentElement.closest('.ui-dialog-buttonpane'), buttonPane);
  assert.equal(cancel.parentElement.closest('.ui-dialog-buttonpane'), buttonPane);
  install.click();
  assert.equal(document.querySelector('.quick-install-confirm'), null);
  assert.equal(document.querySelector('.quick-install-cancel').parentElement.closest('.ui-dialog-buttonpane'), buttonPane);
  await closeWhenFinished(promise);
});

test('uses the localized label for the dialog close control', async () => {
  setup();
  const translate = global.i18n.t;
  global.i18n.t = (key, values) => key === 'quick-module-install.close' ? 'Localized close' : translate(key, values);
  let promise;
  try {
    promise = installWithConfirmation([{ repository: 'CrossWire', moduleCode: 'StrongsGreek' }]);
  } finally {
    global.i18n.t = translate;
  }
  const close = document.querySelector('.quick-module-install-dialog .ui-dialog-titlebar-close');
  assert.equal(close.textContent, 'Localized close');
  close.click();
  await promise;
});

test('closes successful installations four seconds after finishing', async () => {
  setup();
  const promise = installModules([{ repository: 'CrossWire', moduleCode: 'StrongsGreek' }]);
  await waitFor(() => document.querySelector('.quick-install-message').textContent === 'Module installation finished.');
  const started = Date.now();
  const notice = document.querySelector('.quick-install-auto-close');
  const dots = document.querySelector('.quick-install-auto-close-dots');
  assert.equal(notice.hidden, false);
  assert.equal(notice.textContent, 'This dialog will close automatically ');
  await new Promise(resolve => setTimeout(resolve, 1200));
  assert.equal(dots.textContent, '.');
  await new Promise(resolve => setTimeout(resolve, 1000));
  assert.equal(dots.textContent, '..');
  assert.equal(notice.textContent, 'This dialog will close automatically ..');
  await new Promise(resolve => setTimeout(resolve, 1000));
  assert.equal(dots.textContent, '...');
  assert.ok(document.querySelector('.quick-module-install-dialog'));
  const result = await promise;
  assert(Date.now() - started >= 3800);
  assert.equal(result[0].status, 'installed');
  assert.equal(operation, false);
  assert.equal(document.querySelector('.quick-module-install-dialog'), null);
});

test('manual close clears the automatic close timer', async () => {
  setup();
  const originalSetTimeout = global.setTimeout;
  const originalClearTimeout = global.clearTimeout;
  const originalSetInterval = global.setInterval;
  const originalClearInterval = global.clearInterval;
  let timer;
  let cleared = false;
  let dotsTimer;
  let dotsCleared = false;
  global.setTimeout = (callback, delay, ...args) => {
    const handle = originalSetTimeout(callback, delay, ...args);
    if (delay === 4000) timer = handle;
    return handle;
  };
  global.clearTimeout = handle => {
    if (handle === timer && timer) cleared = true;
    return originalClearTimeout(handle);
  };
  global.setInterval = (callback, delay, ...args) => {
    const handle = originalSetInterval(callback, delay, ...args);
    if (delay === 1000) dotsTimer = handle;
    return handle;
  };
  global.clearInterval = handle => {
    if (handle === dotsTimer && dotsTimer) dotsCleared = true;
    return originalClearInterval(handle);
  };
  try {
    await closeWhenFinished(installModules([{ repository: 'CrossWire', moduleCode: 'StrongsGreek' }]));
    assert.ok(timer);
    assert.equal(cleared, true);
    assert.ok(dotsTimer);
    assert.equal(dotsCleared, true);
  } finally {
    global.setTimeout = originalSetTimeout;
    global.clearTimeout = originalClearTimeout;
    global.setInterval = originalSetInterval;
    global.clearInterval = originalClearInterval;
  }
});

test('failed installations remain open', async () => {
  setup({ installModule: async () => -1 });
  const promise = installModules([{ repository: 'CrossWire', moduleCode: 'StrongsGreek' }]);
  await waitFor(() => document.querySelector('.quick-install-results > div'));
  assert.equal(document.querySelector('.quick-install-auto-close').hidden, true);
  await new Promise(resolve => setTimeout(resolve, 4100));
  assert.ok(document.querySelector('.quick-module-install-dialog'));
  const result = await closeWhenFinished(promise);
  assert.equal(result[0].status, 'failed');
});

test('confirming more than once starts only one installation', async () => {
  let downloads = 0;
  setup({
    installModule: async () => {
      downloads++;
      return 1;
    }
  });
  const promise = installWithConfirmation([{ repository: 'CrossWire', moduleCode: 'StrongsGreek' }]);
  const confirm = document.querySelector('.quick-install-confirm');
  confirm.click();
  confirm.click();
  await closeWhenFinished(promise);
  assert.equal(downloads, 1);
});

test('installs mixed modules, reports failures and reaches weighted total progress', async () => {
  const installed = setup();
  const progressValues = [];
  const originalProgressbar = $.fn.progressbar;
  $.fn.progressbar = function(...args) {
    if (args[0] === 'value' && typeof args[1] === 'number') progressValues.push(args[1]);
    return originalProgressbar.apply(this, args);
  };
  ipcNsi.installModule = async (repo, code, progress) => {
    progress({ totalPercent: 50 });
    if (code === 'Broken') return -1;
    installed.set(code, { ...dictionary, repository: repo });
    return 0;
  };
  try {
    const promise = installModules([
      { repository: 'CrossWire', moduleCode: 'First' },
      { repository: 'CrossWire', moduleCode: 'Broken' },
      { repository: 'Xiphos', moduleCode: 'Last' }
    ]);
    await waitFor(() => progressValues.includes(100));
    const rows = [...document.querySelectorAll('.quick-install-results > div')];
    assert.equal(rows.length, 1);
    assert.match(rows[0].textContent, /Broken \(CrossWire\): Failed/);
    assert.equal(document.querySelectorAll('.quick-install-results li').length, 0);
    assert.equal(window.getComputedStyle(document.querySelector('.quick-install-results')).paddingTop, '0.75em');
    const result = await closeWhenFinished(promise);
    assert.deepEqual(result.map(item => item.status), ['installed', 'failed', 'installed']);
    assert.deepEqual(events, [['on-dictionary-added', 'First'], ['on-dictionary-added', 'Last']]);
    assert(progressValues.includes(16));
    assert(progressValues.includes(50));
    assert.equal(progressValues.at(-1), 100);
    assert.equal(operation, false);
  } finally {
    $.fn.progressbar = originalProgressbar;
  }
});

test('initializes repositories and reports a failed repository without stopping other modules', async () => {
  const installed = setup({
    repositoryConfigExisting: async () => false,
    updateRepositoryConfig: async () => ({ CrossWire: true, Xiphos: false })
  });
  const result = await closeWhenFinished(installModules([
    { repository: 'Xiphos', moduleCode: 'Vines' },
    { repository: 'CrossWire', moduleCode: 'StrongsGreek' }
  ]));
  assert.deepEqual(result.map(item => item.status), ['failed', 'installed']);
  assert(installed.has('StrongsGreek'));
});

test('shows repository checking, repository updating, and module installation separately', async () => {
  let finishCheck;
  let finishUpdate;
  let finishDownload;
  const installed = setup({
    repositoryConfigExisting: async () => new Promise(resolve => { finishCheck = resolve; }),
    updateRepositoryConfig: async () => new Promise(resolve => { finishUpdate = resolve; }),
    installModule: async () => new Promise(resolve => { finishDownload = resolve; })
  });
  const promise = installModules([{ repository: 'CrossWire', moduleCode: 'StrongsGreek' }]);
  await waitFor(() => !!finishCheck);
  assert.equal(document.querySelector('.quick-install-message').textContent, 'Checking SWORD repository data...');
  finishCheck(false);
  await waitFor(() => !!finishUpdate);
  assert.equal(document.querySelector('.quick-install-message').textContent, 'Updating SWORD repository data...');
  finishUpdate({ CrossWire: true });
  await waitFor(() => !!finishDownload);
  assert.equal(document.querySelector('.quick-install-message').textContent, 'Installing StrongsGreek...');
  installed.set('StrongsGreek', { ...dictionary, repository: 'CrossWire' });
  finishDownload(0);
  await waitFor(() => document.querySelector('.quick-install-message').textContent === 'Module installation finished.');
  assert.equal(document.querySelectorAll('.quick-install-results > div').length, 0);
  const result = await closeWhenFinished(promise);
  assert.equal(result[0].status, 'installed');
});

test('cancellation stops the active download and leaves later modules unattempted', async () => {
  setup();
  let finishDownload;
  let starts = 0;
  let cancellations = 0;
  ipcNsi.installModule = async () => {
    starts++;
    return new Promise(resolve => { finishDownload = resolve; });
  };
  ipcNsi.cancelInstallation = async () => {
    cancellations++;
    finishDownload(-1);
  };
  const promise = installModules([
    { repository: 'CrossWire', moduleCode: 'StrongsGreek' },
    { repository: 'CrossWire', moduleCode: 'StrongsHebrew' }
  ]);
  await waitFor(() => starts === 1);
  assert.equal(document.querySelector('.quick-module-install-dialog .ui-dialog-titlebar-close').style.display, 'none');
  document.querySelector('.quick-install-cancel').click();
  const result = await closeWhenFinished(promise);
  assert.equal(cancellations, 1);
  assert.equal(starts, 1);
  assert.deepEqual(result.map(item => item.status), ['cancelled', 'cancelled']);
  assert.deepEqual(events, []);
});

test('cancellation waits for repository preparation and starts no downloads', async () => {
  let finishUpdate;
  let starts = 0;
  setup({
    repositoryConfigExisting: async () => false,
    updateRepositoryConfig: async () => new Promise(resolve => { finishUpdate = resolve; }),
    installModule: async () => { starts++; return 0; }
  });
  const promise = installModules([{ repository: 'CrossWire', moduleCode: 'StrongsGreek' }]);
  await waitFor(() => !!finishUpdate);
  document.querySelector('.quick-install-cancel').click();
  finishUpdate({ CrossWire: true });
  const result = await closeWhenFinished(promise);
  assert.equal(starts, 0);
  assert.equal(result[0].status, 'cancelled');
});

test('reports cancellation without pointing to absent results when the download completes', async () => {
  let finishDownload;
  const installed = setup({
    installModule: async () => new Promise(resolve => { finishDownload = resolve; })
  });
  const promise = installModules([{ repository: 'CrossWire', moduleCode: 'StrongsGreek' }]);
  await waitFor(() => !!finishDownload);
  document.querySelector('.quick-install-cancel').click();
  installed.set('StrongsGreek', { ...dictionary, repository: 'CrossWire' });
  finishDownload(0);
  await waitFor(() => document.querySelector('.quick-install-message').textContent === 'Module installation cancelled.');
  assert.equal(document.querySelectorAll('.quick-install-results > div').length, 0);
  const result = await closeWhenFinished(promise);
  assert.equal(result[0].status, 'installed');
});

test('a lost installation response is reported and no further downloads start', async () => {
  let starts = 0;
  let cancellations = 0;
  setup({
    installModule: async () => { starts++; return null; },
    cancelInstallation: async () => { cancellations++; }
  });
  const result = await closeWhenFinished(installModules([
    { repository: 'CrossWire', moduleCode: 'First' },
    { repository: 'CrossWire', moduleCode: 'Second' }
  ]));
  assert.deepEqual(result.map(item => item.status), ['failed', 'cancelled']);
  assert.match(result[0].reason, /Restart the app/);
  assert.equal(starts, 1);
  assert.equal(cancellations, 1);
});

test('preserves already installed modules and rejects unsafe replacements', async () => {
  const installed = setup();
  installed.set('Same', { ...dictionary, repository: 'CrossWire' });
  installed.set('Different', { ...dictionary, repository: 'Other' });
  installed.set('Unknown', { ...dictionary, repository: '' });
  let confirmations = 0;
  window.confirm = () => { confirmations++; return true; };
  ipcNsi.repositoryConfigExisting = async () => { throw new Error('No network needed'); };
  const result = await closeWhenFinished(installModules([
    { repository: 'CrossWire', moduleCode: 'Same' },
    { repository: 'CrossWire', moduleCode: 'Different' },
    { repository: 'CrossWire', moduleCode: 'Unknown' }
  ]));
  assert.deepEqual(result.map(item => item.status), ['skipped', 'failed', 'failed']);
  assert.equal(confirmations, 2);
  assert.equal(installed.get('Different').repository, 'Other');
});

test('rejects duplicate names and reports locked modules', async () => {
  setup({ getRepoModule: async () => ({ ...dictionary, locked: true }) });
  await assert.rejects(installModules([
    { repository: 'CrossWire', moduleCode: 'Same' },
    { repository: 'Xiphos', moduleCode: 'Same' }
  ]), /Duplicate module/);
  const result = await closeWhenFinished(installModules([{ repository: 'CrossWire', moduleCode: 'Locked' }]));
  assert.equal(result[0].status, 'failed');
  assert.match(result[0].reason, /locked/i);
});

test('handles an empty list and rejects a concurrent module operation', async () => {
  setup();
  const result = await closeWhenFinished(installModules([]));
  assert.deepEqual(result, []);
  ipcNsi.isModuleOperationInProgress = () => true;
  await assert.rejects(installModules([{ repository: 'CrossWire', moduleCode: 'KJV' }]), /in progress/);
});

test('progress listeners are reused and overlapping callbacks are rejected', async () => {
  const emitter = new EventEmitter();
  let finish;
  emitter.invoke = () => new Promise(resolve => { finish = resolve; });
  class Platform {
    isElectron() { return true; }
    isCordova() { return false; }
  }
  Module._load = function(request, parent, ...args) {
    if (parent && parent.filename.endsWith('/ipc_renderer.js')) {
      if (request === '../../lib/platform_helper.js') return Platform;
      if (request === 'electron') return { ipcRenderer: emitter };
    }
    return originalLoad.call(this, request, parent, ...args);
  };
  let renderer;
  try {
    const IpcRenderer = require('../../app/frontend/ipc/ipc_renderer.js');
    renderer = new IpcRenderer();
  } finally {
    Module._load = originalLoad;
  }
  const seen = [];
  const first = renderer.callWithProgressCallback('install', 'progress', value => seen.push(value), 100);
  await assert.rejects(renderer.callWithProgressCallback('install', 'progress', () => {}, 100), /already in use/);
  emitter.emit('progress', {}, 1);
  finish(0);
  await first;
  emitter.emit('progress', {}, 2);
  const second = renderer.callWithProgressCallback('install', 'progress', value => seen.push(value), 100);
  emitter.emit('progress', {}, 3);
  finish(0);
  await second;
  assert.deepEqual(seen, [1, 3]);
  assert.equal(emitter.listenerCount('progress'), 1);
});
