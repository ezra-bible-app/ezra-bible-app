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
        await new Promise(resolve => setTimeout(resolve, 300));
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
  await client.waitUntil(async () => {
    const progress = await client.$('.quick-install-progress').getAttribute('aria-valuenow');
    return Number(progress) > 0;
  }, { timeout: 5000, timeoutMsg: 'Overall installation progress did not advance.' });
  await client.waitUntil(async () => {
    return client.execute(() => window.quickInstallTest.installed.size === 2);
  }, { timeout: 10000 });
  await client.waitUntil(async () => {
    const button = await client.$('.quick-install-cancel');
    return await button.getText() === 'Close';
  }, { timeout: 5000 });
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
      rows: [...document.querySelectorAll('.quick-install-results li')].map(row => row.textContent)
    };
  });
  assert.deepEqual(result.installed, ['StrongsGreek', 'StrongsHebrew']);
  assert.deepEqual(result.downloads, expectedDownloads);
  assert.isTrue(result.available);
  assert.isFalse(result.buttonPresent);
  assert.equal(result.rows.length, expectedDownloads.length);
  assert(result.rows.every(row => row.includes('Installed')));
  await client.$('.quick-install-cancel').click();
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
