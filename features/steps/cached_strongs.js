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

/* global browser */

const { Before, After, Given, When, Then } = require('@wdio/cucumber-framework');
const { assert } = require('chai');

Before('@cached-strongs', async function() {
  await browser.execute(async () => {
    const i18nController = require('./app/frontend/controllers/i18n_controller.js');
    if (i18nController.getLocale() !== 'en') {
      await i18nController.changeLocale('en', false);
    }
  });
});

Given('the word study panel and tab are saved for startup', async function() {
  this.originalPanel = await browser.execute(() => document.getElementById('panel-buttons').activePanel);
  const cached = await browser.execute(async () => {
    const buttons = document.getElementById('panel-buttons');
    await buttons._ready;
    await buttons._updatePanels('word-study-panel', false);
    await app_controller.tab_controller.saveTabConfiguration();
    const cache = require('./app/frontend/controllers/cache_controller.js');
    await cache.saveLastUsedVersion();
    await cache.saveLastLocale();
    const tabs = await ipcSettings._ipcRenderer.call('settings_get', 'html-cache', 'tabConfiguration', []);
    const index = app_controller.tab_controller.getSelectedTabIndex();
    if (!tabs[index]) {
      throw new Error(`Missing saved tab at index ${index}: ${JSON.stringify(tabs)}`);
    }
    return tabs[index].cachedText.includes('strongsInitDone');
  });
  assert.isTrue(cached, 'The saved tab must contain initialized Strong\'s markup');
});

Given('the word study panel is closed before startup', async function() {
  await browser.execute(async () => {
    await document.getElementById('panel-buttons')._updatePanels('word-study-panel');
  });
});

When('the application is reloaded', async function() {
  // Test mode normally returns defaults for settings reads, so enable only the
  // persisted values needed to exercise the real startup restoration path.
  const script = await browser.sendCommandAndGetResult('Page.addScriptToEvaluateOnNewDocument', {
    source: `(() => {
      let settings;
      Object.defineProperty(window, 'ipcSettings', {
        configurable: true,
        get: () => settings,
        set: value => {
          settings = value;
          if (value) {
            const originalGet = value.get;
            value.restoreTestGet = () => { value.get = originalGet; };
            value.get = function(key, defaultValue = false, configName = 'config') {
              if (configName === 'html-cache' ||
                  ['activeToolPanel', 'lastUsedVersion', 'lastCloudSyncResult'].includes(key)) {
                return this._ipcRenderer.call('settings_get', configName, key, defaultValue);
              }
              return originalGet.call(this, key, defaultValue, configName);
            };
          }
        }
      });
    })();`
  });
  try {
    await browser.refresh();
  } finally {
    await browser.sendCommand('Page.removeScriptToEvaluateOnNewDocument', { identifier: script.identifier });
  }
  await browser.waitUntil(() => browser.execute(() => {
    return window.app_controller && app_controller.tab_controller &&
      app_controller.tab_controller.loadingCompleted;
  }), { timeout: 60000, timeoutMsg: 'The application did not finish loading the cached tab' });
});

When('I open the word study panel after startup', async function() {
  await browser.execute(async () => {
    await document.getElementById('panel-buttons')._updatePanels('word-study-panel', false);
  });
});

After('@cached-strongs', async function() {
  await browser.execute(async originalPanel => {
    const buttons = document.getElementById('panel-buttons');
    if (originalPanel) {
      await buttons._updatePanels(originalPanel, false);
    } else if (buttons.activePanel) {
      await buttons._updatePanels(buttons.activePanel);
    }

    if (ipcSettings.restoreTestGet) {
      ipcSettings.restoreTestGet();
      delete ipcSettings.restoreTestGet;
      Object.defineProperty(window, 'ipcSettings', {
        configurable: true, enumerable: true, writable: true, value: ipcSettings
      });
    }
  }, this.originalPanel);
});

async function assertStrongsMouseover() {
  const result = await browser.execute(async () => {
    const controller = require('./app/frontend/components/tool_panel/tool_panels.js').getInstance('word-study-panel').wordStudyController;
    const verseList = require('./app/frontend/controllers/verse_list_controller.js').getCurrentVerseList()[0];
    const word = verseList.querySelector('w.strongsInitDone');
    if (!word) {
      throw new Error('The restored tab has no initialized Strong\'s word');
    }

    const previousAvailability = controller.strongsAvailable;
    const previousShowWordInfo = controller.showWordInfo;
    const selected = word.closest('.verse-text-container');
    const wasSelected = selected.classList.contains('ui-selected');
    let ids = null;
    try {
      controller.strongsAvailable = true;
      controller.showWordInfo = async keys => { ids = keys; };
      controller._currentWordElement = null;
      selected.classList.add('ui-selected');
      word.dispatchEvent(new MouseEvent('mousemove', { bubbles: true }));
      await Promise.resolve();
      return {
        cached: app_controller.tab_controller.getTab().cachedText != null,
        panelOpen: controller._isDictionaryOpen,
        highlighted: word.classList.contains('strongs-hl'),
        ids
      };
    } finally {
      controller.strongsAvailable = previousAvailability;
      controller.showWordInfo = previousShowWordInfo;
      selected.classList.toggle('ui-selected', wasSelected);
      word.classList.remove('strongs-hl');
      controller._currentWordElement = null;
    }
  });
  assert.isTrue(result.cached, 'The tab must have been loaded from cache');
  assert.isTrue(result.panelOpen, 'The word study controller must see the panel as open');
  assert.isTrue(result.highlighted, 'The hovered Strong\'s word should be highlighted');
  assert.isNotEmpty(result.ids, 'The hovered Strong\'s word should be looked up');
}

Then('the cached tab supports Strong\'s mouseover in the restored word study panel', async function() {
  await assertStrongsMouseover();
});

Then('the cached tab supports Strong\'s mouseover after reopening the word study panel', async function() {
  await browser.execute(async () => {
    const buttons = document.getElementById('panel-buttons');
    await buttons._updatePanels('word-study-panel');
    await buttons._updatePanels('word-study-panel');
  });
  await assertStrongsMouseover();
});
