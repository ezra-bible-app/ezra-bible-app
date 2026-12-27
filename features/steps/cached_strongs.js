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
    const handler = require('./app/frontend/components/tool_panel/tool_panels.js').getInstance('word-study-panel').wordStudyEventHandler;
    const verseList = require('./app/frontend/controllers/verse_list_controller.js').getCurrentVerseList()[0];
    const word = verseList.querySelector('w.strongsInitDone');
    if (!word) {
      throw new Error('The restored tab has no initialized Strong\'s word');
    }

    const previousAvailability = handler.strongsAvailable;
    const previousShowWordInfo = handler.showWordInfo;
    const selected = word.closest('.verse-text-container');
    const wasSelected = selected.classList.contains('ui-selected');
    let ids = null;
    try {
      handler.strongsAvailable = true;
      handler.showWordInfo = async keys => { ids = keys; };
      handler._currentWordElement = null;
      selected.classList.add('ui-selected');
      word.dispatchEvent(new MouseEvent('mousemove', { bubbles: true }));
      await Promise.resolve();
      return {
        cached: app_controller.tab_controller.getTab().cachedText != null,
        panelOpen: handler._isDictionaryOpen,
        highlighted: word.classList.contains('strongs-hl'),
        ids
      };
    } finally {
      handler.strongsAvailable = previousAvailability;
      handler.showWordInfo = previousShowWordInfo;
      selected.classList.toggle('ui-selected', wasSelected);
      word.classList.remove('strongs-hl');
      handler._currentWordElement = null;
    }
  });
  assert.isTrue(result.cached, 'The tab must have been loaded from cache');
  assert.isTrue(result.panelOpen, 'The word study handler must see the panel as open');
  assert.isTrue(result.highlighted, 'The hovered Strong\'s word should be highlighted');
  assert.isNotEmpty(result.ids, 'The hovered Strong\'s word should be looked up');
}

Then('the cached tab supports Strong\'s mouseover in the restored word study panel', async function() {
  await assertStrongsMouseover();
});

Then('clicking a Strong\'s word pauses mouseover until the pointer leaves its verse text', async function() {
  const result = await browser.execute(async () => {
    const handler = require('./app/frontend/components/tool_panel/tool_panels.js').getInstance('word-study-panel').wordStudyEventHandler;
    const verseList = require('./app/frontend/controllers/verse_list_controller.js').getCurrentVerseList()[0];
    const verse = Array.from(verseList.querySelectorAll('.verse-text')).find(element =>
      Array.from(element.querySelectorAll('w')).filter(word => handler.getStrongsIdsFromWordElement(word).length > 0).length >= 2
    );

    if (!verse) {
      throw new Error('No verse with at least two Strong\'s words was found');
    }

    const words = Array.from(verse.querySelectorAll('w')).filter(word => handler.getStrongsIdsFromWordElement(word).length > 0);
    const selected = verse.closest('.verse-text-container');
    const wasSelected = selected.classList.contains('ui-selected');
    const previousAvailability = handler.strongsAvailable;
    const previousShowWordInfo = handler.showWordInfo;
    const previousWordElement = handler._currentWordElement;
    let lookups = [];
    const bounds = verse.getBoundingClientRect();
    const move = word => word.dispatchEvent(new MouseEvent('mousemove', {
      bubbles: true, clientX: bounds.left + 1, clientY: bounds.top + 1
    }));
    const click = element => element.dispatchEvent(new MouseEvent('mousedown', { bubbles: true, button: 0 }));
    const stopMouseDown = event => event.stopPropagation();

    try {
      verse.addEventListener('mousedown', stopMouseDown);
      handler.strongsAvailable = true;
      handler.showWordInfo = async (keys, showBox, morphEntries, word) => { lookups.push(word.textContent); };
      handler._currentWordElement = null;
      selected.classList.add('ui-selected');

      click(verse);
      move(words[0]);
      await Promise.resolve();
      const afterPlainTextClick = lookups.length;

      click(words[0]);
      click(words[0]);
      move(words[1]);
      await Promise.resolve();
      const whileInside = lookups.length;

      document.dispatchEvent(new MouseEvent('mousemove', { clientX: bounds.right + 1, clientY: bounds.bottom + 1 }));
      move(words[1]);
      await Promise.resolve();
      return { afterPlainTextClick, whileInside, afterLeaving: lookups.length };
    } finally {
      handler._hoverLockedVerseText = null;
      verse.removeEventListener('mousedown', stopMouseDown);
      handler.strongsAvailable = previousAvailability;
      handler.showWordInfo = previousShowWordInfo;
      selected.classList.toggle('ui-selected', wasSelected);
      words.forEach(word => word.classList.remove('strongs-hl'));
      handler._currentWordElement = previousWordElement;
    }
  });

  assert.strictEqual(result.afterPlainTextClick, 1, 'Clicking plain verse text must not pause Strong\'s mouseover');
  assert.strictEqual(result.whileInside, 1, 'Repeated clicks must keep mouseover paused within the verse');
  assert.strictEqual(result.afterLeaving, 2, 'Mouseover must resume after leaving the verse text');
});

Then('a physical Strong\'s word click pauses mouseover until the pointer leaves its verse text', async function() {
  await browser.execute(() => {
    const handler = require('./app/frontend/components/tool_panel/tool_panels.js').getInstance('word-study-panel').wordStudyEventHandler;
    const verseList = require('./app/frontend/controllers/verse_list_controller.js').getCurrentVerseList()[0];
    let words;

    for (const verse of verseList.querySelectorAll('.verse-text')) {
      const candidates = Array.from(verse.querySelectorAll('w')).filter(word =>
        handler.getStrongsIdsFromWordElement(word).length > 0 && word.getBoundingClientRect().width > 0
      );
      words = candidates.find((word, index) => {
        const next = candidates[index + 1];
        return next && Math.abs(word.getBoundingClientRect().top - next.getBoundingClientRect().top) < 2;
      });

      if (words) {
        const index = candidates.indexOf(words);
        words = [words, candidates[index + 1]];
        break;
      }
    }

    if (!Array.isArray(words)) {
      throw new Error('No adjacent visible Strong\'s words were found');
    }

    const selected = words[0].closest('.verse-text-container');
    window.strongsHoverTest = {
      handler, words, selected,
      wasSelected: selected.classList.contains('ui-selected'),
      availability: handler.strongsAvailable,
      showWordInfo: handler.showWordInfo,
      currentWord: handler._currentWordElement,
      lookups: []
    };
    words[0].setAttribute('data-hover-test', 'first');
    words[1].setAttribute('data-hover-test', 'second');
    selected.classList.add('ui-selected');
    handler.strongsAvailable = true;
    handler._currentWordElement = null;
    handler.showWordInfo = async (keys, showBox, morphEntries, word) => {
      window.strongsHoverTest.lookups.push(word.textContent);
    };
  });

  try {
    const first = await browser.$('[data-hover-test="first"]');
    const second = await browser.$('[data-hover-test="second"]');
    await first.scrollIntoView();
    await first.moveTo();
    await first.click();
    const before = await browser.execute(() => window.strongsHoverTest.lookups.length);
    await second.moveTo();
    const inside = await browser.execute(() => window.strongsHoverTest.lookups.length);
    assert.isAtLeast(before, 1, 'The first word should be looked up on hover');
    assert.strictEqual(inside, before, 'A physical click must pause lookups within the verse');

    await (await browser.$('#verse-list-tabs')).moveTo();
    await second.moveTo();
    const after = await browser.execute(() => window.strongsHoverTest.lookups.length);
    assert.strictEqual(after, before + 1, 'Mouseover must resume after physically leaving the verse');
  } finally {
    await browser.execute(() => {
      const test = window.strongsHoverTest;
      test.handler._hoverLockedVerseText = null;
      test.handler.strongsAvailable = test.availability;
      test.handler.showWordInfo = test.showWordInfo;
      test.handler._currentWordElement = test.currentWord;
      test.selected.classList.toggle('ui-selected', test.wasSelected);
      test.words.forEach(word => {
        word.removeAttribute('data-hover-test');
        word.classList.remove('strongs-hl');
      });
      delete window.strongsHoverTest;
    });
  }
});

Then('the cached tab supports Strong\'s mouseover after reopening the word study panel', async function() {
  await browser.execute(async () => {
    const buttons = document.getElementById('panel-buttons');
    await buttons._updatePanels('word-study-panel');
    await buttons._updatePanels('word-study-panel');
  });
  await assertStrongsMouseover();
});

Then('selecting another verse enables Strong\'s mouseover without leaving it', async function() {
  await browser.execute(() => {
    const handler = require('./app/frontend/components/tool_panel/tool_panels.js').getInstance('word-study-panel').wordStudyEventHandler;
    const verseList = require('./app/frontend/controllers/verse_list_controller.js').getCurrentVerseList()[0];
    const verses = Array.from(verseList.querySelectorAll('.verse-text')).map(verse => {
      const candidates = Array.from(verse.querySelectorAll('w')).filter(word =>
        handler.getStrongsIdsFromWordElement(word).length > 0 && word.getBoundingClientRect().width > 0
      );
      const index = candidates.findIndex((word, i) => candidates[i + 1] &&
        Math.abs(word.getBoundingClientRect().top - candidates[i + 1].getBoundingClientRect().top) < 2
      );
      return index < 0 ? null : [candidates[index], candidates[index + 1]];
    }).filter(words => words != null);

    if (verses.length < 2) {
      throw new Error('Two verses with adjacent Strong\'s words are required');
    }

    const words = [verses[0][0], verses[0][1], verses[1][0], verses[1][1]];
    const selected = words[0].closest('.verse-text-container');
    const next = words[2].closest('.verse-text-container');
    window.strongsVerseTest = {
      handler, words, selected, next,
      wasSelected: selected.classList.contains('ui-selected'),
      nextWasSelected: next.classList.contains('ui-selected'),
      availability: handler.strongsAvailable,
      showWordInfo: handler.showWordInfo,
      currentWord: handler._currentWordElement,
      lookups: []
    };
    words.forEach((word, index) => word.setAttribute('data-verse-hover-test', index));
    selected.classList.add('ui-selected');
    next.classList.remove('ui-selected');
    handler.strongsAvailable = true;
    handler._currentWordElement = null;
    handler.showWordInfo = async (keys, showBox, morphEntries, word) => {
      window.strongsVerseTest.lookups.push(word.getAttribute('data-verse-hover-test'));
    };
  });

  try {
    const first = await browser.$('[data-verse-hover-test="0"]');
    const secondVerseFirst = await browser.$('[data-verse-hover-test="2"]');
    const secondVerseNext = await browser.$('[data-verse-hover-test="3"]');
    await first.scrollIntoView();
    await first.moveTo();
    await first.click();
    await secondVerseFirst.moveTo();
    await secondVerseFirst.click();
    await secondVerseNext.moveTo();
    const result = await browser.execute(() => ({
      selected: window.strongsVerseTest.next.classList.contains('ui-selected'),
      lookups: window.strongsVerseTest.lookups
    }));
    assert.isTrue(result.selected, 'The second verse must be selected by the click');
    assert.include(result.lookups, '3', 'The second verse must allow hover without leaving it');
  } finally {
    await browser.execute(() => {
      const test = window.strongsVerseTest;
      test.handler._hoverLockedVerseText = null;
      test.handler.strongsAvailable = test.availability;
      test.handler.showWordInfo = test.showWordInfo;
      test.handler._currentWordElement = test.currentWord;
      test.selected.classList.toggle('ui-selected', test.wasSelected);
      test.next.classList.toggle('ui-selected', test.nextWasSelected);
      test.words.forEach(word => {
        word.removeAttribute('data-verse-hover-test');
        word.classList.remove('strongs-hl');
      });
      delete window.strongsVerseTest;
    });
  }
});
