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

const { Given, When, Then } = require('@wdio/cucumber-framework');
const { assert } = require('chai');
const appHelper = require('../helpers/app_helper.js');

async function setupDictionaries(greekInstalled) {
  const client = appHelper.getWebClient();
  await client.execute(async greekAlreadyInstalled => {
    const installed = new Set(greekAlreadyInstalled ? ['StrongsGreek'] : []);
    const downloads = [];
    const original = {};
    const overrides = {
      strongsAvailable: async () => installed.has('StrongsGreek') && installed.has('StrongsHebrew'),
      greekStrongsAvailable: async () => installed.has('StrongsGreek'),
      hebrewStrongsAvailable: async () => installed.has('StrongsHebrew'),
      getLocalModuleChecked: async code => installed.has(code)
        ? { name: code, repository: 'CrossWire', type: 'Lexicons / Dictionaries', category: '' } : null,
      repositoryConfigExisting: async () => true,
      getRepoNames: async () => ['CrossWire'],
      ensureCustomRepositoryModuleMetadataIsCurrent: async () => {},
      getRepoModule: async () => ({ type: 'Lexicons / Dictionaries', category: '', locked: false }),
      installModule: async (repository, code, progress) => {
        downloads.push(code);
        progress({ totalPercent: 50 });
        await new Promise(resolve => setTimeout(resolve, 1000));
        installed.add(code);
        return 0;
      }
    };
    for (const [name, implementation] of Object.entries(overrides)) {
      original[name] = ipcNsi[name];
      ipcNsi[name] = implementation;
    }
    const getSetting = ipcSettings.get;
    ipcSettings.get = (key, ...args) => key === 'lastSwordRepoUpdate'
      ? Promise.resolve('2026-01-01') : getSetting.call(ipcSettings, key, ...args);
    window.quickInstallTest = { installed, downloads, original, getSetting };
    const panel = require('./app/frontend/components/tool_panel/tool_panels.js').getInstance('word-study-panel');
    await panel.wordStudyEventHandler.runAvailabilityCheck();
    panel.clear();
    await document.getElementById('panel-buttons')._updatePanels('word-study-panel', false);
  }, greekInstalled);
  await client.$('.install-strongs-button').waitForDisplayed();
  const placement = await client.execute(() => {
    const button = document.querySelector('.install-strongs-button');
    const status = document.querySelector('#word-study-panel-help .dict-not-installed');
    const statusRect = status.getBoundingClientRect();
    const buttonRect = button.getBoundingClientRect();
    const style = window.getComputedStyle(button);
    return {
      sameLine: statusRect.top < buttonRect.bottom && buttonRect.top < statusRect.bottom,
      toRight: buttonRect.left >= statusRect.right,
      verticalPadding: parseFloat(style.paddingTop),
      horizontalPadding: parseFloat(style.paddingLeft)
    };
  });
  assert.isTrue(placement.sameLine, 'The install button should be on the status line');
  assert.isTrue(placement.toRight, 'The install button should be to the right of the status');
  assert.isAbove(placement.verticalPadding, 0, 'The install button should have vertical padding');
  assert.isAbove(placement.horizontalPadding, 0, 'The install button should have horizontal padding');
}

Given('the Word Study dictionaries are missing and downloads are simulated', async function() {
  await setupDictionaries(false);
});

Given('the Greek Word Study dictionary is installed and downloads are simulated', async function() {
  await setupDictionaries(true);
});

When('I install the missing Word Study dictionaries', async function() {
  const client = appHelper.getWebClient();
  await client.$('.install-strongs-button').click();
  await client.$('.quick-module-install-dialog').waitForDisplayed();
  const expectedModules = await client.execute(() => window.quickInstallTest.installed.has('StrongsGreek')
    ? 'Modules to install: StrongsHebrew (CrossWire)'
    : 'Modules to install: StrongsGreek (CrossWire), StrongsHebrew (CrossWire)');
  assert.equal(await client.$('.quick-install-modules').getText(), expectedModules);
  assert.isTrue(await client.$('.quick-install-warning').isDisplayed());
  assert.isFalse(await client.$('.quick-install-progress').isDisplayed());
  assert.deepEqual(await client.execute(() => window.quickInstallTest.downloads), []);
  const confirmationLayout = await client.execute(() => {
    const buttons = document.querySelector('.quick-install-buttons .ui-dialog-buttonset').getBoundingClientRect();
    const install = document.querySelector('.quick-install-confirm').getBoundingClientRect();
    const cancel = document.querySelector('.quick-install-cancel').getBoundingClientRect();
    return {
      rightGap: buttons.right - cancel.right,
      sameLine: install.top < cancel.bottom && cancel.top < install.bottom,
      order: install.right <= cancel.left
    };
  });
  assert.isBelow(Math.abs(confirmationLayout.rightGap), 6, 'Confirmation buttons should be right-aligned');
  assert.isTrue(confirmationLayout.sameLine, 'Confirmation buttons should share a line');
  assert.isTrue(confirmationLayout.order, 'Install should appear to the left of Cancel');
  await client.$('.quick-install-confirm').click();
  assert.equal(await client.$('.quick-install-modules').getText(), expectedModules);
  const spacing = await client.execute(() => {
    const progress = document.querySelector('.quick-install-progress').getBoundingClientRect();
    const cancel = document.querySelector('.quick-install-cancel').getBoundingClientRect();
    const dialog = document.querySelector('.quick-module-install-dialog').getBoundingClientRect();
    const buttons = document.querySelector('.quick-install-buttons .ui-dialog-buttonset').getBoundingClientRect();
    return {
      above: cancel.top - progress.bottom,
      below: dialog.bottom - cancel.bottom,
      rightGap: buttons.right - cancel.right
    };
  });
  assert.isAtLeast(spacing.above, 10, 'There should be space between progress and Cancel');
  assert.isAtLeast(spacing.below, 10, 'There should be space between Cancel and the dialog bottom');
  assert.isBelow(Math.abs(spacing.rightGap), 6, 'Cancel should be right-aligned during installation');
  await client.waitUntil(async () => {
    const progress = await client.$('.quick-install-progress').getAttribute('aria-valuenow');
    return Number(progress) > 0;
  }, { timeout: 5000, timeoutMsg: 'Overall installation progress did not advance.' });
  await client.waitUntil(async () => {
    return client.execute(() => window.quickInstallTest.installed.size === 2);
  }, { timeout: 10000 });
  await client.waitUntil(async () => {
    const close = await client.$('.quick-module-install-dialog .ui-dialog-titlebar-close');
    return await close.isDisplayed();
  }, { timeout: 5000 });
  assert.isFalse(await client.$('.quick-install-cancel').isExisting());
});

async function verifyDictionaries(expectedDownloads) {
  const client = appHelper.getWebClient();
  const result = await client.execute(() => {
    const panel = require('./app/frontend/components/tool_panel/tool_panels.js').getInstance('word-study-panel');
    return {
      installed: [...window.quickInstallTest.installed],
      downloads: window.quickInstallTest.downloads,
      available: panel.wordStudyEventHandler.strongsAvailable,
      buttonPresent: !!document.querySelector('.install-strongs-button'),
      rows: [...document.querySelectorAll('.quick-install-results > div')].map(row => row.textContent)
    };
  });
  assert.deepEqual(result.installed, ['StrongsGreek', 'StrongsHebrew']);
  assert.deepEqual(result.downloads, expectedDownloads);
  assert.isTrue(result.available);
  assert.isFalse(result.buttonPresent);
  assert.equal(result.rows.length, 0);
  await client.$('.quick-module-install-dialog .ui-dialog-titlebar-close').click();
  await client.$('.quick-module-install-dialog').waitForExist({ reverse: true });
  await client.execute(async () => {
    for (const [name, implementation] of Object.entries(window.quickInstallTest.original)) {
      ipcNsi[name] = implementation;
    }
    ipcSettings.get = window.quickInstallTest.getSetting;
    delete window.quickInstallTest;
    const panel = require('./app/frontend/components/tool_panel/tool_panels.js').getInstance('word-study-panel');
    await panel.wordStudyEventHandler.runAvailabilityCheck();
  });
}

Then('both dictionaries are installed and Word Study help is updated', async function() {
  await verifyDictionaries(['StrongsGreek', 'StrongsHebrew']);
});

Then('only the Hebrew dictionary is downloaded and Word Study help is updated', async function() {
  await verifyDictionaries(['StrongsHebrew']);
});

Given('the Vine\'s dictionary is missing and its download is simulated', async function() {
  const client = appHelper.getWebClient();
  await client.execute(async () => {
    const panel = require('./app/frontend/components/tool_panel/tool_panels.js').getInstance('word-study-panel');
    const original = {};
    let installed = false;
    let indexExists = false;
    const downloads = [];
    const overrides = {
      strongsAvailable: async () => true,
      getAllLocalModuleIds: async type => type === 'DICT' && installed ? ['Vines'] : [],
      getLocalModuleChecked: async code => code === 'Vines' && installed
        ? { name: code, repository: 'Xiphos', type: 'Lexicons / Dictionaries', category: '' } : null,
      repositoryConfigExisting: async () => true,
      getRepoNames: async () => ['Xiphos'],
      ensureCustomRepositoryModuleMetadataIsCurrent: async () => {},
      getRepoModule: async () => ({ type: 'Lexicons / Dictionaries', category: '', locked: false }),
      installModule: async (repository, code, progress) => {
        downloads.push([repository, code]);
        progress({ totalPercent: 50 });
        await new Promise(resolve => setTimeout(resolve, 300));
        installed = true;
        return 0;
      }
    };
    for (const [name, implementation] of Object.entries(overrides)) {
      original[name] = ipcNsi[name];
      ipcNsi[name] = implementation;
    }
    const getSetting = ipcSettings.get;
    const vinesIndexExists = ipcGeneral.vinesIndexExists;
    const buildVinesIndex = ipcGeneral.buildVinesIndex;
    const getVinesKeysForStrongs = ipcGeneral.getVinesKeysForStrongs;
    ipcSettings.get = (key, ...args) => key === 'lastSwordRepoUpdate'
      ? Promise.resolve('2026-01-01') : getSetting.call(ipcSettings, key, ...args);
    ipcGeneral.vinesIndexExists = async () => indexExists;
    ipcGeneral.buildVinesIndex = async progress => {
      window.vinesInstallTest.indexStarts++;
      window.vinesInstallTest.indexStartedAt = Date.now();
      window.vinesInstallTest.dialogOpenWhenIndexStarted = !!document.querySelector('.quick-module-install-dialog');
      progress({ totalPercent: 50 });
      await new Promise(resolve => setTimeout(resolve, 600));
      if (window.vinesInstallTest.failIndex) return 1;
      indexExists = true;
      progress({ totalPercent: 100 });
      return 0;
    };
    ipcGeneral.getVinesKeysForStrongs = async () => window.vinesInstallTest.noMatch ? null : ['LOVE'];
    window.vinesInstallTest = {
      original, getSetting, vinesIndexExists, buildVinesIndex, getVinesKeysForStrongs, downloads,
      indexStarts: 0, failIndex: false, noMatch: false, dialogOpenWhenIndexStarted: null,
      dialogClosedAt: null, indexStartedAt: null
    };
    window.vinesInstallTest.dialogObserver = new MutationObserver(records => {
      for (const record of records) {
        for (const node of record.removedNodes) {
          if (node.classList && node.classList.contains('quick-module-install-dialog')) {
            window.vinesInstallTest.dialogClosedAt = Date.now();
          }
        }
      }
    });
    window.vinesInstallTest.dialogObserver.observe(document.body, { childList: true, subtree: true });
    await panel.wordStudyEventHandler.runAvailabilityCheck();
    await document.getElementById('panel-buttons')._updatePanels('word-study-panel', false);
    panel.currentStrongsEntry = { key: 'G26' };
    if (await panel._vinesHelper.getVinesContent({ key: 'H26' }) !== '') {
      throw new Error('Vine\'s should not appear for Hebrew entries');
    }
    panel.wordStudyPanelHelp.hide();
    panel.wordStudyPanelContent.html(await panel._vinesHelper.getVinesContent(panel.currentStrongsEntry));
    uiHelper.configureButtonStyles(panel.wordStudyPanelContent[0]);
    panel._vinesHelper.attachVinesEventHandlers();
  });
  await client.$('#install-vines-button').waitForDisplayed();
  const marginInEm = await client.execute(() => {
    const style = window.getComputedStyle(document.querySelector('#install-vines-button'));
    return parseFloat(style.marginBottom) / parseFloat(style.fontSize);
  });
  assert.closeTo(marginInEm, 0.5, 0.01, 'The Vine\'s install button should have a bottom margin');
});

When('I install the Vine\'s dictionary from Word Study', async function() {
  const client = appHelper.getWebClient();
  await client.$('#install-vines-button').click();
  await client.$('.quick-install-warning').waitForDisplayed();
  assert.equal(await client.$('.quick-install-modules').getText(), 'Modules to install: Vines (Xiphos)');
  await client.$('.quick-install-cancel').click();
  await client.$('.quick-module-install-dialog').waitForExist({ reverse: true });
  await client.waitUntil(async () => await client.$('#install-vines-button').isEnabled());
  assert.deepEqual(await client.execute(() => window.vinesInstallTest.downloads), []);
  assert.equal(await client.execute(() => window.vinesInstallTest.indexStarts), 0);
  await client.$('#install-vines-button').click();
  await client.$('.quick-install-confirm').click();
  await client.waitUntil(
    async () => await client.$('.quick-module-install-dialog .ui-dialog-titlebar-close').isDisplayed(),
    { timeout: 10000 }
  );
  assert.include(await client.$('.quick-install-auto-close').getText(), 'This dialog will close automatically');
  await client.waitUntil(
    async () => (await client.$('.quick-install-auto-close-dots').getText()).length >= 1,
    { timeout: 2500 }
  );
  assert.match(await client.$('.quick-install-auto-close').getText(), /automatically \./);
  assert.equal(await client.execute(() => window.vinesInstallTest.indexStarts), 0);
  await client.$('.quick-module-install-dialog').waitForExist({ reverse: true, timeout: 7000 });
});

async function restoreVinesTest(client) {
  await client.execute(async () => {
    for (const [name, implementation] of Object.entries(window.vinesInstallTest.original)) {
      ipcNsi[name] = implementation;
    }
    ipcSettings.get = window.vinesInstallTest.getSetting;
    ipcGeneral.vinesIndexExists = window.vinesInstallTest.vinesIndexExists;
    ipcGeneral.buildVinesIndex = window.vinesInstallTest.buildVinesIndex;
    ipcGeneral.getVinesKeysForStrongs = window.vinesInstallTest.getVinesKeysForStrongs;
    window.vinesInstallTest.dialogObserver.disconnect();
    delete window.vinesInstallTest;
    const panel = require('./app/frontend/components/tool_panel/tool_panels.js').getInstance('word-study-panel');
    await panel.wordStudyEventHandler.runAvailabilityCheck();
    panel.clear();
  });
}

Then('the Vine\'s index is generated automatically without reopening Word Study', async function() {
  const client = appHelper.getWebClient();
  await client.$('#vines-index-progress-bar').waitForDisplayed();
  assert.isFalse(await client.$('#install-vines-button').isExisting());
  assert.deepEqual(await client.execute(() => window.vinesInstallTest.downloads), [['Xiphos', 'Vines']]);
  await client.$('#vines-box a[href="sword://Vines/LOVE"]').waitForDisplayed();
  assert.equal(await client.execute(() => window.vinesInstallTest.indexStarts), 1);
  assert.isFalse(await client.execute(() => window.vinesInstallTest.dialogOpenWhenIndexStarted));
  const delayAfterDialogClose = await client.execute(
    () => window.vinesInstallTest.indexStartedAt - window.vinesInstallTest.dialogClosedAt
  );
  assert.isAtLeast(delayAfterDialogClose, 950, 'Vine\'s index generation should wait one second after installation');
  await restoreVinesTest(client);
});

Given('the Vine\'s index has no matching entry', async function() {
  await appHelper.getWebClient().execute(() => { window.vinesInstallTest.noMatch = true; });
});

Then('the Vine\'s section explains that no entry matches', async function() {
  const client = appHelper.getWebClient();
  await client.waitUntil(async () => await client.execute(() => ipcGeneral.vinesIndexExists()));
  await client.waitUntil(async () => (await client.$('#vines-box .dictionary-content').getText())
    .includes('No corresponding entry was found'));
  assert.include(await client.$('#vines-box .word-study-title').getText(), 'Vine\'s Expository Dictionary');
  assert.equal((await client.$$('#vines-box a')).length, 0);
  const existingIndexResult = await client.execute(async () => {
    const panel = require('./app/frontend/components/tool_panel/tool_panels.js').getInstance('word-study-panel');
    const noMatchHtml = await panel._vinesHelper.getVinesContent({ key: 'G123' });
    const noMatchFromEmptyArray = ipcGeneral.getVinesKeysForStrongs;
    ipcGeneral.getVinesKeysForStrongs = async () => [];
    try {
      return [noMatchHtml, await panel._vinesHelper.getVinesContent({ key: 'G123' })];
    } finally {
      ipcGeneral.getVinesKeysForStrongs = noMatchFromEmptyArray;
    }
  });
  assert.isTrue(existingIndexResult.every(html => html.includes('No corresponding entry was found')));
  await restoreVinesTest(client);
});

When('I install Vine\'s and leave the Word Study entry before the dialog closes', async function() {
  const client = appHelper.getWebClient();
  await client.$('#install-vines-button').click();
  await client.$('.quick-install-confirm').click();
  await client.waitUntil(
    async () => await client.$('.quick-module-install-dialog .ui-dialog-titlebar-close').isDisplayed(),
    { timeout: 10000 }
  );
  await client.execute(() => {
    const panel = require('./app/frontend/components/tool_panel/tool_panels.js').getInstance('word-study-panel');
    panel.clear();
  });
  await client.$('.quick-module-install-dialog .ui-dialog-titlebar-close').click();
});

Then('the Vine\'s index is generated in the background', async function() {
  const client = appHelper.getWebClient();
  await client.waitUntil(async () => await client.execute(() => window.vinesInstallTest.indexStarts) === 1);
  await client.waitUntil(async () => await client.execute(() => ipcGeneral.vinesIndexExists()));
  assert.isFalse(await client.execute(() => window.vinesInstallTest.dialogOpenWhenIndexStarted));
  await restoreVinesTest(client);
});

Given('automatic Vine\'s index generation will fail', async function() {
  await appHelper.getWebClient().execute(() => { window.vinesInstallTest.failIndex = true; });
});

Then('the Vine\'s index generation can be retried', async function() {
  const client = appHelper.getWebClient();
  await client.$('#generate-vines-index-button').waitForDisplayed();
  assert.equal(await client.execute(() => window.vinesInstallTest.indexStarts), 1);
  await client.execute(() => { window.vinesInstallTest.failIndex = false; });
  await client.$('#generate-vines-index-button').click();
  await client.$('#vines-box a[href="sword://Vines/LOVE"]').waitForDisplayed();
  assert.equal(await client.execute(() => window.vinesInstallTest.indexStarts), 2);
  await restoreVinesTest(client);
});
