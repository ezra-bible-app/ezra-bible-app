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
    const buttons = document.querySelector('.quick-install-buttons').getBoundingClientRect();
    const install = document.querySelector('.quick-install-confirm').getBoundingClientRect();
    const cancel = document.querySelector('.quick-install-cancel').getBoundingClientRect();
    return {
      rightGap: buttons.right - cancel.right,
      sameLine: install.top < cancel.bottom && cancel.top < install.bottom,
      order: install.right <= cancel.left
    };
  });
  assert.isBelow(Math.abs(confirmationLayout.rightGap), 2, 'Confirmation buttons should be right-aligned');
  assert.isTrue(confirmationLayout.sameLine, 'Confirmation buttons should share a line');
  assert.isTrue(confirmationLayout.order, 'Install should appear to the left of Cancel');
  await client.$('.quick-install-confirm').click();
  assert.equal(await client.$('.quick-install-modules').getText(), expectedModules);
  const spacing = await client.execute(() => {
    const progress = document.querySelector('.quick-install-progress').getBoundingClientRect();
    const cancel = document.querySelector('.quick-install-cancel').getBoundingClientRect();
    const dialog = document.querySelector('.quick-module-install-dialog').getBoundingClientRect();
    const buttons = document.querySelector('.quick-install-buttons').getBoundingClientRect();
    return {
      above: cancel.top - progress.bottom,
      below: dialog.bottom - cancel.bottom,
      rightGap: buttons.right - cancel.right
    };
  });
  assert.isAtLeast(spacing.above, 10, 'There should be space between progress and Cancel');
  assert.isAtLeast(spacing.below, 10, 'There should be space between Cancel and the dialog bottom');
  assert.isBelow(Math.abs(spacing.rightGap), 2, 'Cancel should be right-aligned during installation');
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
