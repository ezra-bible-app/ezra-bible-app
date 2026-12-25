/* This file is part of Ezra Bible App.

   Ezra Bible App is free software: you can redistribute it and/or modify
   it under the terms of the GNU General Public License as published by
   the Free Software Foundation, either version 2 of the License, or
   (at your option) any later version. */

const { Then } = require('@wdio/cucumber-framework');
const { expect } = require('chai');
const appHelper = require('../helpers/app_helper.js');

Then('the tagging interface matches the bundled feature configuration', async function () {
  const result = await appHelper.getWebClient().execute(() => {
    const registry = require('./app/frontend/components/tool_panel/tool_panels.js');
    const visible = selector => getComputedStyle(document.querySelector(selector)).display !== 'none';
    return {
      configured: window.ezraFeatureFlags.ezraTaggingSystem,
      root: document.documentElement.classList.contains('feature-ezraTaggingSystem'),
      panel: registry.isEnabled('tag-panel'),
      statistics: registry.isEnabled('tag-statistics-panel'),
      tagOption: visible('#showTagsOption'),
      tagTypeface: visible('.typeface-row.tagging-option'),
      notes: visible('#showNotesOption'),
      noteTypeface: visible('#user-content-font-family-select-button')
    };
  });
  expect(result.root).to.equal(result.configured);
  expect(result.panel).to.equal(result.configured);
  expect(result.statistics).to.equal(result.configured);
  expect(result.tagOption).to.equal(result.configured);
  expect(result.tagTypeface).to.equal(result.configured);
  expect(result.notes).to.equal(true);
  expect(result.noteTypeface).to.equal(true);
});

Then('disabling tagging keeps the tagged verses visible without tagging labels', { timeout: 30000 }, async function () {
  const browser = appHelper.getWebClient();
  await browser.execute(async () => {
    const tag = document.querySelector('.tag[tag-id]');
    await app_controller.openTaggedVerses(tag.getAttribute('tag-id'), tag.textContent);
  });
  await browser.waitUntil(async () => await browser.execute(() => {
    const header = document.querySelector('.verse-list-header h2.tagging-enabled-label');
    return Boolean(header && document.querySelector('.verse-list .verse-box'));
  }), { timeout: 15000, timeoutMsg: 'Tagged verses did not load' });
  const result = await browser.execute(async () => {
    const root = document.documentElement;
    const registry = require('./app/frontend/components/tool_panel/tool_panels.js');
    try {
      root.classList.remove('feature-ezraTaggingSystem');
      await new Promise(resolve => setTimeout(resolve, 0));
      await registry.transition;
      const verse = document.querySelector('.verse-list .verse-box');
      const header = document.querySelector('.verse-list-header h2.tagging-enabled-label');
      return {
        type: app_controller.tab_controller.getTab().getTextType(),
        verseVisible: getComputedStyle(verse).display !== 'none',
        headerHidden: getComputedStyle(header).display === 'none',
        titleHidden: getComputedStyle(document.querySelector('.ui-tabs-selected .tagging-enabled-label')).display === 'none'
      };
    } finally {
      root.classList.add('feature-ezraTaggingSystem');
      await new Promise(resolve => setTimeout(resolve, 0));
      await registry.transition;
      await document.getElementById('panel-buttons')._updatePanels('tag-panel', false);
    }
  });
  expect(result.type).to.equal('tagged_verses');
  expect(result.verseVisible).to.equal(true);
  expect(result.headerHidden).to.equal(true);
  expect(result.titleHidden).to.equal(true);
});

Then('disabling tagging closes the open tag selection menu', async function () {
  const browser = appHelper.getWebClient();
  try {
    const result = await browser.execute(async () => {
      const registry = require('./app/frontend/components/tool_panel/tool_panels.js');
      document.documentElement.classList.remove('feature-ezraTaggingSystem');
      await new Promise(resolve => setTimeout(resolve, 0));
      await registry.transition;
      return {
        hidden: getComputedStyle(document.getElementById('tag-selection-menu')).display === 'none',
        fullscreen: document.getElementById('app-container').classList.contains('fullscreen-menu')
      };
    });
    expect(result.hidden).to.equal(true);
    expect(result.fullscreen).to.equal(false);
    await browser.waitUntil(async () => await browser.execute(() => !app_controller.tag_selection_menu.tag_menu_is_opened),
                            { timeout: 10000, timeoutMsg: 'Tag selection menu did not close' });
  } finally {
    await browser.execute(async () => {
      const registry = require('./app/frontend/components/tool_panel/tool_panels.js');
      document.documentElement.classList.add('feature-ezraTaggingSystem');
      await new Promise(resolve => setTimeout(resolve, 0));
      await registry.transition;
      await document.getElementById('panel-buttons')._updatePanels('tag-panel', false);
      if (!app_controller.tag_selection_menu.tag_menu_is_opened) {
        await app_controller.tag_selection_menu.handleTagMenuClick({ stopPropagation() {} });
      }
    });
  }
});

Then('invalid feature configuration is rejected', async function () {
  const result = await appHelper.getWebClient().execute(() => {
    const original = window.ezraFeatureFlags;
    const loading = document.getElementById('startup-loading-indicator');
    const previousHtml = loading.innerHTML;
    const previousError = console.error;
    try {
      console.error = () => {};
      return [
        undefined,
        {},
        { tagging: true },
        { ezraTaggingSystem: 'false' },
        { ezraTaggingSystem: true, extra: 1 },
        { ezraTaggingSystem: true, 'invalid flag': true }
      ].map(flags => {
        window.ezraFeatureFlags = flags;
        try {
          window.startup.initFeatureFlags();
          return false;
        } catch (error) {
          return error.message.includes('Invalid or missing feature configuration');
        }
      });
    } finally {
      window.ezraFeatureFlags = original;
      loading.innerHTML = previousHtml;
      console.error = previousError;
    }
  });
  expect(result).to.deep.equal([true, true, true, true, true, true]);
});

Then('legacy tag and note preferences migrate independently', async function () {
  const result = await appHelper.getWebClient().execute(async () => {
    const original = window.ipcSettings;
    const values = {
      adjustTagsNotesTextSize: false,
      adjustTagsTextSize: true,
      showUserDataIndicators: true,
      userContentTextFontFamily: 'serif',
      userContentTextSystemFont: 'Example'
    };
    window.ipcSettings = {
      has: async key => Object.prototype.hasOwnProperty.call(values, key),
      get: async key => values[key],
      set: async (key, value) => { values[key] = value; }
    };
    try {
      await window.startup.migrateTagNotePreferences();
      await window.startup.migrateTagNotePreferences();
      return values;
    } finally {
      window.ipcSettings = original;
    }
  });
  expect(result.adjustTagsTextSize).to.equal(true);
  expect(result.adjustNotesTextSize).to.equal(false);
  expect(result.showTagIndicators).to.equal(true);
  expect(result.showNoteIndicators).to.equal(true);
  expect(result.tagTextFontFamily).to.equal('serif');
  expect(result.noteTextFontFamily).to.equal('serif');
  expect(result.tagTextSystemFont).to.equal('Example');
  expect(result.noteTextSystemFont).to.equal('Example');
  expect(result.adjustTagsNotesTextSize).to.equal(false);
});

Then('tag and note text resizing works independently', async function () {
  const results = await appHelper.getWebClient().execute(() => {
    const settings = app_controller.textSizeSettings;
    const previous = [settings._textSizeValue, settings._shouldTagsResize, settings._shouldNotesResize];
    const parent = document.createElement('div');
    parent.style.fontSize = '10px';
    parent.innerHTML = '<div class="verse-list-content"><div class="verse-text"></div><div class="tag-box"></div><div class="verse-notes"></div></div>';
    document.body.appendChild(parent);
    try {
      settings._textSizeValue = 15;
      return [[false, false], [true, false], [false, true], [true, true]].map(([tags, notes]) => {
        settings._shouldTagsResize = tags;
        settings._shouldNotesResize = notes;
        settings.updateStyle();
        return ['.verse-text', '.tag-box', '.verse-notes'].map(selector =>
          getComputedStyle(parent.querySelector(selector)).fontSize);
      });

    } finally {
      [settings._textSizeValue, settings._shouldTagsResize, settings._shouldNotesResize] = previous;
      settings.updateStyle();
      parent.remove();
    }
  });
  expect(results).to.deep.equal([
    ['15px', '10px', '10px'],
    ['15px', '15px', '10px'],
    ['15px', '10px', '15px'],
    ['15px', '15px', '15px']
  ]);
});

Then('tag and note typefaces can be saved independently', async function () {
  const result = await appHelper.getWebClient().execute(async () => {
    const typeface = require('./app/frontend/components/type_face_settings.js');
    const noteSelect = document.getElementById('user-content-font-family-select');
    const tagSelect = document.getElementById('tag-font-family-select');
    const fixture = document.createElement('div');
    fixture.innerHTML = '<div class="verse-notes"><div class="CodeMirror-lines"></div></div><div class="tag"></div><div class="verse-notes tag-notes"><div class="CodeMirror-lines"></div></div>';
    document.body.appendChild(fixture);
    try {
      const results = [];
      for (const [noteFont, tagFont] of [['serif', 'sans-serif'], ['sans-serif', 'serif']]) {
        typeface.showTypeFaceSettingsDialog();
        noteSelect.value = noteFont;
        tagSelect.value = tagFont;
        const buttons = Array.from(document.querySelectorAll('.config-typeface-dialog .ui-dialog-buttonpane button'));
        const closed = new Promise(resolve => $('#config-typeface-box').one('dialogclose', resolve));
        const save = buttons.find(button => button.textContent.trim() === i18n.t('general.save'));
        if (!save) throw new Error(`Save button not found for ${noteFont}/${tagFont}: ${buttons.map(button => button.outerHTML).join(', ')}`);
        save.click();
        await closed;
        results.push({
          note: getComputedStyle(fixture.querySelector('.verse-notes:not(.tag-notes)')).fontFamily,
          noteEditor: getComputedStyle(fixture.querySelector('.verse-notes:not(.tag-notes) .CodeMirror-lines')).fontFamily,
          tag: getComputedStyle(fixture.querySelector('.tag')).fontFamily,
          tagEditor: getComputedStyle(fixture.querySelector('.tag-notes .CodeMirror-lines')).fontFamily
        });
      }
      return results;
    } finally {
      fixture.remove();
    }
  });
  expect(result[0].note).to.equal('serif');
  expect(result[0].noteEditor).to.equal('serif');
  expect(result[0].tag).not.to.equal('serif');
  expect(result[0].tagEditor).not.to.equal('serif');
  expect(result[1].note).not.to.equal('serif');
  expect(result[1].noteEditor).not.to.equal('serif');
  expect(result[1].tag).to.equal('serif');
  expect(result[1].tagEditor).to.equal('serif');
});
