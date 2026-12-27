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

Then('dictionary context search ranks relevant references and words', async function () {
  const result = await appHelper.getWebClient().execute(async () => {
    const { findMatchingEntries } = require('./app/backend/ipc/dictionary_context_search.js');
    const DictionaryPanel = require('./app/frontend/components/tool_panel/dictionary_panel.js');
    const entries = {
      LOVE: '<ref osisRef="John.3.15-John.3.18">John 3:15-18</ref>',
      LIFE: '<scripRef>Joh 3:16,17</scripRef>',
      SHINES: '<ref osisRef="John.3">John 3</ref>',
      PEACE: '<ref osisRef="Matt.5">Matthew 5</ref>',
      LIGHT: 'The light shines brightly.',
      FLIGHT: 'Flight through the night.',
      UNRELATED: '<scripRef>Joh 3:16</scripRef> compassion mercy kindness'
    };
    const nsi = {
      getDictModuleKeys: () => Object.keys(entries),
      getRawModuleEntry: (module, key) => entries[key],
      getReferencesFromReferenceRange: reference => reference === 'Joh 3:16,17'
        ? ['John.3.16', 'John.3.17'] : ['John.3.16']
    };
    const selection = document.createElement('div');
    selection.innerHTML = '<div class="verse-box" verse-bible-book-short="John">' +
      '<span class="verse-reference-content">3:16</span>' +
      '<div class="verse-text"><span class="sword-section-title">Heading</span>' +
      '<span>Love shines</span><sup class="strongs">G1</sup><span class="sword-note">Footnote</span></div></div>';
    const panel = Object.create(DictionaryPanel.prototype);
    const selected = $(selection).find('.verse-box');
    return {
      scrollbar: getComputedStyle(document.getElementById('dictionary-panel-context-entries'), '::-webkit-scrollbar').width,
      standardScrollbar: getComputedStyle(document.getElementById('dictionary-panel-keys'), '::-webkit-scrollbar').width,
      references: panel.getSelectedVerseReferences(selected),
      text: panel.getSelectedVerseText(selected),
      cited: await findMatchingEntries(nsi, 'test', 'love shines', 20, ['John.3.16']),
      chapter: await findMatchingEntries(nsi, 'test', '', 20, ['Matt.5.9']),
      noSubstring: await findMatchingEntries(nsi, 'test', 'light', 20, []),
      stopWords: await findMatchingEntries(nsi, 'test', 'will shall not', 20, []),
      bodyFallback: await findMatchingEntries(nsi, 'test', 'compassion mercy kindness', 20, [])
    };
  });

  expect(result.scrollbar).to.equal(result.standardScrollbar);
  expect(result.scrollbar).to.not.equal('auto');
  expect(result.references).to.deep.equal(['John.3.16']);
  expect(result.text).to.equal('Love shines');
  expect(result.cited.slice(0, 4)).to.include.members(['LOVE', 'LIFE', 'SHINES', 'UNRELATED']);
  expect(result.cited[0]).to.equal('LOVE');
  expect(result.cited.indexOf('SHINES')).to.be.lessThan(result.cited.indexOf('LIFE'));
  expect(result.chapter).to.deep.equal(['PEACE']);
  expect(result.noSubstring).to.deep.equal(['LIGHT']);
  expect(result.stopWords).to.deep.equal([]);
  expect(result.bodyFallback).to.deep.equal(['UNRELATED']);
});

Then('dictionary context search uses only matching-language Bible text', async function () {
  const result = await appHelper.getWebClient().execute(async () => {
    const DictionaryPanel = require('./app/frontend/components/tool_panel/dictionary_panel.js');
    const panel = Object.create(DictionaryPanel.prototype);
    const selection = document.createElement('div');
    selection.innerHTML = '<div class="verse-box" verse-bible-book-short="John">' +
      '<span class="verse-reference-content">3:16</span>' +
      '<div class="verse-text first-bible-text">Primary verse text</div>' +
      '<div class="verse-text second-bible-text">English displayed</div></div>';
    const selected = $(selection).find('.verse-box');
    const references = panel.getSelectedVerseReferences(selected);
    const bibles = [
      { name: 'German', language: 'de' },
      { name: 'Missing', language: 'en' },
      { name: 'English1', language: 'EN' },
      { name: 'English2', language: 'en' },
      { name: 'English3', language: 'en' }
    ];
    const calls = [];
    const nsi = {
      getAllLocalModules: type => type === 'DICT'
        ? [{ name: 'EnglishDict', language: 'en' }, { name: 'GermanDict', language: 'de' },
           { name: 'FrenchDict', language: 'fr' }]
        : bibles,
      mapVerseReference: (reference, source, target) => {
        calls.push(target);
        return reference;
      },
      getReferenceText: module => module === 'Missing'
        ? { bibleBookShortTitle: 'Rev', chapter: 22, verseNr: 21, content: 'Wrong verse' }
        : { bibleBookShortTitle: 'John', chapter: 3, verseNr: 16,
            content: `<span>${module} love</span><span class="sword-note">ignore note</span>` }
    };
    const tab = {
      getBibleTranslationId: () => 'German',
      getSecondBibleTranslationId: () => 'English3'
    };
    const unsupported = await panel.getContextSearchText(selected, references, 'GermanDict', tab, nsi);
    const englishTab = {
      getBibleTranslationId: () => 'English1',
      getSecondBibleTranslationId: () => 'German'
    };
    const sameLanguage = await panel.getContextSearchText(selected, references, 'EnglishDict', englishTab, nsi);
    const alternate = await panel.getContextSearchText(selected, references, 'EnglishDict', tab, nsi);
    const alternateCalls = [...calls];
    calls.length = 0;
    const absent = await panel.getContextSearchText(selected, references, 'FrenchDict', tab, nsi);
    const noEnglishBibles = {
      ...nsi,
      getAllLocalModules: type => type === 'BIBLE' ? [bibles[0]] : nsi.getAllLocalModules(type)
    };
    const unavailable = await panel.getContextSearchText(selected, references, 'EnglishDict', tab, noEnglishBibles);
    return { unsupported, sameLanguage, alternate, alternateCalls, absent, unavailable, absentCalls: calls };
  });

  expect(result.unsupported).to.equal('');
  expect(result.sameLanguage).to.equal('Primary verse text');
  expect(result.alternate).to.equal('English3 love English1 love');
  expect(result.alternateCalls).to.deep.equal(['English3', 'Missing', 'English1']);
  expect(result.absent).to.equal('');
  expect(result.unavailable).to.equal('');
  expect(result.absentCalls).to.deep.equal([]);
});

Then('related entries are available only for English dictionaries', async function () {
  const result = await appHelper.getWebClient().execute(async () => {
    const DictionaryPanel = require('./app/frontend/components/tool_panel/dictionary_panel.js');
    const panel = Object.create(DictionaryPanel.prototype);
    panel._contextRefreshSequence = 0;
    panel._dictionaryModules = [
      { name: 'english', language: ' EN ' },
      { name: 'german', language: 'de' },
      { name: 'unknown', language: '' }
    ];
    const originalMobile = platformHelper.isMobile;
    const originalCordova = platformHelper.isCordova;
    const context = document.getElementById('dictionary-panel-context');
    const panelElement = panel.getPanel();
    const selection = document.createElement('div');
    selection.innerHTML = '<div class="verse-box" verse-bible-book-short="John">' +
      '<span class="verse-reference-content">3:16</span></div>';
    let searches = 0;
    let resolveSearch;
    panel.getContextSearchText = () => {
      searches++;
      return new Promise(resolve => { resolveSearch = resolve; });
    };
    try {
      platformHelper.isMobile = () => false;
      platformHelper.isCordova = () => false;
      panel._currentDict = 'english';
      const pending = panel.refreshContextEntries($(selection).find('.verse-box'));
      const englishVisible = panelElement.classList.contains('dictionary-context-visible');
      panel._currentDict = 'german';
      await panel.refreshContextEntries($(selection).find('.verse-box'));
      resolveSearch('');
      await pending;
      const germanHidden = context.classList.contains('hidden') &&
        !panelElement.classList.contains('dictionary-context-visible');
      panel._currentDict = 'unknown';
      await panel.refreshContextEntries($(selection).find('.verse-box'));
      const unknownHidden = context.classList.contains('hidden');
      panel._currentDict = 'english';
      const again = panel.refreshContextEntries($(selection).find('.verse-box'));
      const englishVisibleAgain = panelElement.classList.contains('dictionary-context-visible');
      resolveSearch('');
      await again;
      return { searches, englishVisible, germanHidden, unknownHidden, englishVisibleAgain };
    } finally {
      platformHelper.isMobile = originalMobile;
      platformHelper.isCordova = originalCordova;
      panel.clearContextEntries();
    }
  });

  expect(result).to.deep.equal({
    searches: 2, englishVisible: true, germanHidden: true, unknownHidden: true, englishVisibleAgain: true
  });
});

Then('dictionary context search is disabled on mobile', async function () {
  const result = await appHelper.getWebClient().execute(async () => {
    const DictionaryPanel = require('./app/frontend/components/tool_panel/dictionary_panel.js');
    const panel = Object.create(DictionaryPanel.prototype);
    panel._currentDict = 'test';
    panel._dictionaryModules = [{ name: 'test', language: 'en' }];
    panel._contextRefreshSequence = 0;
    let searches = 0;
    panel.getContextSearchText = async () => {
      searches++;
      return '';
    };
    const originalMobile = platformHelper.isMobile;
    const originalCordova = platformHelper.isCordova;
    const panelElement = panel.getPanel();
    const wrapper = document.getElementById('dictionary-panel-wrapper');
    const context = document.getElementById('dictionary-panel-context');
    const originalDisabled = panelElement.classList.contains('dictionary-context-disabled');
    const selection = document.createElement('div');
    selection.innerHTML = '<div class="verse-box" verse-bible-book-short="John">' +
      '<span class="verse-reference-content">3:16</span></div>';
    const selected = $(selection).find('.verse-box');
    const frame = document.createElement('iframe');
    document.body.appendChild(frame);
    try {
      const sheet = Array.from(document.styleSheets).find(item => item.href && item.href.endsWith('/css/dictionary_panel.css'));
      const frameDocument = frame.contentDocument;
      const style = frameDocument.createElement('style');
      style.textContent = Array.from(sheet.cssRules).map(rule => rule.cssText).join('\n');
      frameDocument.head.appendChild(style);
      frameDocument.body.innerHTML = '<div id="dictionary-panel" class="dictionary-context-disabled" ' +
        'style="height:600px;font-size:16px"><div id="dictionary-panel-wrapper"></div>' +
        '<div id="dictionary-panel-keys"></div><div id="dictionary-panel-content"></div></div>';
      const framePanel = frameDocument.getElementById('dictionary-panel');
      const frameKeys = frameDocument.getElementById('dictionary-panel-keys');
      const frameContent = frameDocument.getElementById('dictionary-panel-content');
      const layouts = [];
      for (const [width, height] of [[400, 700], [700, 400]]) {
        frame.style.width = `${width}px`;
        frame.style.height = `${height}px`;
        for (const isCordova of [false, true]) {
          frameDocument.body.classList.toggle('Cordova', isCordova);
          framePanel.classList.remove('dict-entry-shown');
          const keysHeight = parseFloat(frame.contentWindow.getComputedStyle(frameKeys).height);
          framePanel.classList.add('dict-entry-shown');
          const contentHeight = parseFloat(frame.contentWindow.getComputedStyle(frameContent).height);
          layouts.push({ width, isCordova, keysHeight, contentHeight });
        }
      }

      platformHelper.isMobile = () => true;
      platformHelper.isCordova = () => false;
      panel.updateContextAvailability();
      await panel.refreshContextEntries(selected);
      const mobile = {
        disabled: panelElement.classList.contains('dictionary-context-disabled'),
        hidden: context.classList.contains('hidden'),
        height: getComputedStyle(wrapper).height,
        fontSize: getComputedStyle(wrapper).fontSize,
        searches
      };

      platformHelper.isMobile = () => false;
      platformHelper.isCordova = () => true;
      panel.updateContextAvailability();
      await panel.refreshContextEntries(selected);
      const cordova = { disabled: panelElement.classList.contains('dictionary-context-disabled'), searches };

      platformHelper.isCordova = () => false;
      panel.updateContextAvailability();
      await panel.refreshContextEntries(selected);
      return { layouts, mobile, cordova, desktop: {
        disabled: panelElement.classList.contains('dictionary-context-disabled'),
        height: getComputedStyle(wrapper).height,
        searches
      } };
    } finally {
      platformHelper.isMobile = originalMobile;
      platformHelper.isCordova = originalCordova;
      panelElement.classList.toggle('dictionary-context-disabled', originalDisabled);
      panel.clearContextEntries();
      frame.remove();
    }
  });

  expect(result.mobile.disabled).to.equal(true);
  expect(result.mobile.hidden).to.equal(true);
  expect(result.mobile.searches).to.equal(0);
  expect(parseFloat(result.mobile.height)).to.be.closeTo(2 * parseFloat(result.mobile.fontSize), 0.1);
  expect(result.cordova).to.deep.equal({ disabled: true, searches: 0 });
  expect(result.desktop.disabled).to.equal(false);
  expect(parseFloat(result.desktop.height)).to.be.closeTo(8.5 * parseFloat(result.mobile.fontSize), 0.1);
  expect(result.desktop.searches).to.equal(1);
  expect(result.layouts[0].keysHeight).to.be.closeTo(600 - 4.6 * 16, 0.1);
  expect(result.layouts[0].contentHeight).to.be.closeTo(600 - 5.5 * 16, 0.1);
  expect(result.layouts[1].keysHeight).to.be.closeTo(600 - 5.6 * 16, 0.1);
  expect(result.layouts[1].contentHeight).to.be.closeTo(600 - 6.7 * 16, 0.1);
  expect(result.layouts[2].keysHeight).to.be.closeTo(600 - 6.8 * 16, 0.1);
  expect(result.layouts[3].keysHeight).to.be.closeTo(600 - 6.7 * 16, 0.1);
  expect(result.layouts[3].contentHeight).to.be.closeTo(600 * 0.8 - 2.4 * 16, 0.1);
});

Then('the related entries heading follows the selected verses', async function () {
  const result = await appHelper.getWebClient().execute(async () => {
    const DictionaryPanel = require('./app/frontend/components/tool_panel/dictionary_panel.js');
    const sectionLabelHelper = require('./app/frontend/helpers/section_label_helper.js');
    const panel = Object.create(DictionaryPanel.prototype);
    panel._contextRefreshSequence = 0;
    panel._currentDict = panel.getSelectElement().value || 'test';
    panel._dictionaryModules = [{ name: panel._currentDict, language: 'en' }];
    const label = document.querySelector('.dictionary-panel-context-header [i18n]');
    const reference = document.getElementById('dictionary-panel-context-reference');
    const container = document.getElementById('dictionary-panel-context');
    const originalMobile = platformHelper.isMobile;
    const originalCordova = platformHelper.isCordova;
    const originalAbsoluteNumbers = sectionLabelHelper.verseReferenceListToAbsoluteVerseNrList;
    const originalDisplayText = sectionLabelHelper.getVerseDisplayText;
    const originalChapterCount = ipcNsi.getChapterVerseCount;
    const originalSeparator = window.reference_separator;
    const selection = document.createElement('div');
    selection.innerHTML = '<div class="verse-box" verse-bible-book-short="John">' +
      '<span class="verse-reference-content">3:16</span></div>' +
      '<div class="verse-box" verse-bible-book-short="Ps">' +
      '<span class="verse-reference-content">23:1</span></div>' +
      '<div class="verse-box" verse-bible-book-short="John">' +
      '<span class="verse-reference-content">3:16</span></div>' +
      '<div class="verse-box" verse-bible-book-short="John"><span class="verse-reference-content">3:18</span></div>' +
      '<div class="verse-box" verse-bible-book-short="John"><span class="verse-reference-content">3:17</span></div>' +
      '<div class="verse-box" verse-bible-book-short="John"><span class="verse-reference-content">3:20</span></div>' +
      '<div class="verse-box" verse-bible-book-short="John"><span class="verse-reference-content">3:36</span></div>' +
      '<div class="verse-box" verse-bible-book-short="John"><span class="verse-reference-content">4:1</span></div>' +
      '<div class="verse-box" verse-bible-book-short="Ps"><span class="verse-reference-content">23:2</span></div>';
    sectionLabelHelper.verseReferenceListToAbsoluteVerseNrList = async list => list.map(reference => {
      const [chapter, verse] = reference.split(':').map(Number);
      let absolute = verse;
      for (let current = 1; current < chapter; current++) {
        absolute += current === 3 ? 36 : 100;
      }

      return absolute;
    });
    ipcNsi.getChapterVerseCount = async (translation, book, chapter) => {
      if (book === 'Ps' && chapter === 23) {
        return 2;
      }

      return chapter === 3 ? 36 : 100;
    };
    window.reference_separator = ':';
    const originalUpdateReference = panel.updateContextReference;
    let formatting;
    panel.updateContextReference = function (...args) {
      formatting = originalUpdateReference.apply(this, args);
      return formatting;
    };
    let finishFirst;
    let finishSecond;
    let count = 0;
    panel.getContextSearchText = () => new Promise(resolve => {
      if (count++ === 0) {
        finishFirst = resolve;
      } else {
        finishSecond = resolve;
      }
    });

    try {
      platformHelper.isMobile = () => false;
      platformHelper.isCordova = () => false;
      const first = panel.refreshContextEntries($(selection).find('.verse-box').slice(0, 1));
      await formatting;
      const single = reference.textContent;
      const second = panel.refreshContextEntries($(selection).find('.verse-box').slice(0, 3));
      await formatting;
      const multiple = reference.textContent;
      const tooltip = reference.title;
      $(label).localize();
      const heading = label.parentElement.textContent;
      finishFirst('');
      await first;
      const afterStale = reference.textContent;
      finishSecond('');
      await second;
      const afterCompletion = reference.textContent;
      const localizedLabel = label.getAttribute('i18n');

      const verses = $(selection).find('.verse-box');
      const format = async indices => {
        await panel.updateContextReference(indices.map(index => verses[index]), panel._contextRefreshSequence);
        return reference.textContent;
      };
      const ranges = await format([3, 0, 4, 2, 5, 1]);
      const crossChapter = await format([7, 6]);
      const wholeChapter = await format([8, 1]);
      window.reference_separator = ',';
      const localized = await format([0, 4]);
      window.reference_separator = ':';

      let finishFormatting;
      sectionLabelHelper.getVerseDisplayText = () => new Promise(resolve => { finishFormatting = resolve; });
      const delayed = panel.updateContextReference([verses[0]], panel._contextRefreshSequence);
      sectionLabelHelper.getVerseDisplayText = originalDisplayText;
      panel._contextRefreshSequence++;
      await format([3, 4]);
      finishFormatting('John 3:16');
      await delayed;
      const afterStaleFormatting = reference.textContent;

      sectionLabelHelper.getVerseDisplayText = () => new Promise(resolve => { finishFormatting = resolve; });
      const delayedBeforeClear = panel.updateContextReference([verses[0]], panel._contextRefreshSequence);
      await panel.refreshContextEntries([]);
      finishFormatting('John 3:16');
      await delayedBeforeClear;
      sectionLabelHelper.getVerseDisplayText = originalDisplayText;
      return {
        single, multiple, tooltip, heading, afterStale, afterCompletion, localizedLabel,
        ranges, crossChapter, wholeChapter, localized, afterStaleFormatting,
        cleared: reference.textContent, hidden: container.classList.contains('hidden')
      };
    } finally {
      platformHelper.isMobile = originalMobile;
      platformHelper.isCordova = originalCordova;
      sectionLabelHelper.verseReferenceListToAbsoluteVerseNrList = originalAbsoluteNumbers;
      sectionLabelHelper.getVerseDisplayText = originalDisplayText;
      ipcNsi.getChapterVerseCount = originalChapterCount;
      window.reference_separator = originalSeparator;
      panel.clearContextEntries();
    }
  });

  expect(result.single).to.equal(' - John 3:16');
  expect(result.multiple).to.equal(' - John 3:16; Ps 23:1');
  expect(result.heading).to.equal('Related entries - John 3:16; Ps 23:1');
  expect(result.tooltip).to.equal('John 3:16; Ps 23:1');
  expect(result.afterStale).to.equal(result.multiple);
  expect(result.afterCompletion).to.equal(result.multiple);
  expect(result.ranges).to.equal(' - John 3:16-18; 3:20; Ps 23:1');
  expect(result.crossChapter).to.equal(' - John 3:36 - 4:1');
  expect(result.wholeChapter).to.equal(' - Ps Chap. 23');
  expect(result.localized).to.equal(' - John 3,16-17');
  expect(result.afterStaleFormatting).to.equal(' - John 3:17-18');
  expect(result.localizedLabel).to.equal('dictionary-panel.context-header');
  expect(result.cleared).to.equal('');
  expect(result.hidden).to.equal(true);
});

Then('the related entries section releases space when no verse is selected', async function () {
  const result = await appHelper.getWebClient().execute(async () => {
    const DictionaryPanel = require('./app/frontend/components/tool_panel/dictionary_panel.js');
    const panel = Object.create(DictionaryPanel.prototype);
    panel._contextRefreshSequence = 0;
    panel._currentDict = 'test';
    panel._dictionaryModules = [{ name: 'test', language: 'en' }];
    const originalMobile = platformHelper.isMobile;
    const originalCordova = platformHelper.isCordova;
    const panelElement = panel.getPanel();
    const context = document.getElementById('dictionary-panel-context');
    const wrapper = document.getElementById('dictionary-panel-wrapper');
    const originalDisabled = panelElement.classList.contains('dictionary-context-disabled');
    const selection = document.createElement('div');
    selection.innerHTML = '<div class="verse-box" verse-bible-book-short="John">' +
      '<span class="verse-reference-content">3:16</span></div>';
    let finishSearch;
    panel.getContextSearchText = () => new Promise(resolve => {
      finishSearch = resolve;
    });
    const frame = document.createElement('iframe');
    document.body.appendChild(frame);

    try {
      const sheet = Array.from(document.styleSheets).find(item => item.href && item.href.endsWith('/css/dictionary_panel.css'));
      const frameDocument = frame.contentDocument;
      const style = frameDocument.createElement('style');
      style.textContent = Array.from(sheet.cssRules).map(rule => rule.cssText).join('\n');
      frameDocument.head.appendChild(style);
      frameDocument.body.innerHTML = '<div id="dictionary-panel" style="height:600px;font-size:16px">' +
        '<div id="dictionary-panel-wrapper"></div><div id="dictionary-panel-keys"></div>' +
        '<div id="dictionary-panel-content"></div></div>';
      const framePanel = frameDocument.getElementById('dictionary-panel');
      const keys = frameDocument.getElementById('dictionary-panel-keys');
      const content = frameDocument.getElementById('dictionary-panel-content');
      const layouts = [];
      for (const [width, height] of [[1200, 700], [700, 900]]) {
        frame.style.width = `${width}px`;
        frame.style.height = `${height}px`;
        const layout = { width };
        for (const visible of [false, true]) {
          framePanel.classList.toggle('dictionary-context-visible', visible);
          framePanel.classList.remove('dict-entry-shown', 'with-reference-box');
          const suffix = visible ? 'Visible' : 'Hidden';
          layout[`keys${suffix}`] = parseFloat(frame.contentWindow.getComputedStyle(keys).height);
          framePanel.classList.add('dict-entry-shown');
          layout[`entry${suffix}`] = parseFloat(frame.contentWindow.getComputedStyle(width === 700 ? content : keys).height);
          framePanel.classList.add('with-reference-box');
          layout[`reference${suffix}`] = parseFloat(frame.contentWindow.getComputedStyle(keys).height);
        }
        layouts.push(layout);
      }

      platformHelper.isMobile = () => false;
      platformHelper.isCordova = () => false;
      await panel.refreshContextEntries([]);
      const hiddenHeight = parseFloat(getComputedStyle(wrapper).height);
      const pending = panel.refreshContextEntries($(selection).find('.verse-box'));
      const visibleHeight = parseFloat(getComputedStyle(wrapper).height);
      const visible = panelElement.classList.contains('dictionary-context-visible') && !context.classList.contains('hidden');
      await panel.refreshContextEntries([]);
      finishSearch('');
      await pending;
      const restored = !panelElement.classList.contains('dictionary-context-visible');
      const hidden = context.classList.contains('hidden');
      const restoredHeight = parseFloat(getComputedStyle(wrapper).height);
      const pendingResize = panel.refreshContextEntries($(selection).find('.verse-box'));
      platformHelper.isMobile = () => true;
      panel.updateContextAvailability();
      finishSearch('');
      await pendingResize;
      return {
        layouts, hiddenHeight, visibleHeight, visible, hidden, restoredHeight, restored,
        hiddenAfterResize: context.classList.contains('hidden'),
        compactAfterResize: !panelElement.classList.contains('dictionary-context-visible')
      };
    } finally {
      platformHelper.isMobile = originalMobile;
      platformHelper.isCordova = originalCordova;
      panelElement.classList.toggle('dictionary-context-disabled', originalDisabled);
      panel.clearContextEntries();
      frame.remove();
    }
  });

  expect(result.visible).to.equal(true);
  expect(result.visibleHeight).to.be.greaterThan(result.hiddenHeight);
  expect(result.hidden).to.equal(true);
  expect(result.restored).to.equal(true);
  expect(result.restoredHeight).to.equal(result.hiddenHeight);
  expect(result.hiddenAfterResize).to.equal(true);
  expect(result.compactAfterResize).to.equal(true);
  expect(result.layouts[0].keysHidden).to.be.closeTo(600 - 6.8 * 16, 0.1);
  expect(result.layouts[0].keysVisible).to.be.closeTo(600 - 13.3 * 16, 0.1);
  expect(result.layouts[0].entryHidden).to.be.closeTo(300 - 2.8 * 16, 0.1);
  expect(result.layouts[0].entryVisible).to.be.closeTo(300 - 6.8 * 16, 0.1);
  expect(result.layouts[0].referenceHidden).to.be.closeTo(210 - 2.8 * 16, 0.1);
  expect(result.layouts[0].referenceVisible).to.be.closeTo(210 - 6.8 * 16, 0.1);
  expect(result.layouts[1].keysHidden).to.be.closeTo(600 - 4.6 * 16, 0.1);
  expect(result.layouts[1].keysVisible).to.be.closeTo(600 - 11.1 * 16, 0.1);
  expect(result.layouts[1].entryHidden).to.be.closeTo(600 - 5.5 * 16, 0.1);
  expect(result.layouts[1].entryVisible).to.be.closeTo(600 - 12 * 16, 0.1);
});

Then('the related entries scrollbar aligns with the dictionary list', async function () {
  const result = await appHelper.getWebClient().execute(() => {
    const frame = document.createElement('iframe');
    document.body.appendChild(frame);
    try {
      const sheet = Array.from(document.styleSheets).find(item => item.href && item.href.endsWith('/css/dictionary_panel.css'));
      const frameDocument = frame.contentDocument;
      const style = frameDocument.createElement('style');
      style.textContent = Array.from(sheet.cssRules).map(rule => rule.cssText).join('\n');
      frameDocument.head.appendChild(style);
      frameDocument.body.innerHTML = '<div id="dictionary-panel" class="dictionary-context-visible" ' +
        'style="height:600px;width:320px;font-size:16px">' +
        '<div id="dictionary-panel-wrapper" style="border:1px solid">' +
        '<div id="dictionary-panel-context" class="dictionary-panel-context"><div id="dictionary-panel-context-entries" ' +
        'class="dictionary-panel-context-entries"><div style="height:200px"></div></div></div></div>' +
        '<div id="dictionary-panel-keys" style="border:1px solid"></div></div>';
      const entries = frameDocument.getElementById('dictionary-panel-context-entries');
      const keys = frameDocument.getElementById('dictionary-panel-keys');
      const context = frameDocument.getElementById('dictionary-panel-context');
      return [[1200, 700], [700, 900]].map(([width, height]) => {
        frame.style.width = `${width}px`;
        frame.style.height = `${height}px`;
        const keyStyle = frame.contentWindow.getComputedStyle(keys);
        return {
          width,
          entriesRight: entries.getBoundingClientRect().right,
          keysRight: keys.getBoundingClientRect().right - parseFloat(keyStyle.borderRightWidth),
          paddingLeft: parseFloat(frame.contentWindow.getComputedStyle(context).paddingLeft),
          overflows: entries.scrollHeight > entries.clientHeight
        };
      });

    } finally {
      frame.remove();
    }
  });

  for (const layout of result) {
    expect(layout.overflows, `viewport ${layout.width}`).to.equal(true);
    expect(layout.paddingLeft, `viewport ${layout.width}`).to.equal(8);
    expect(layout.entriesRight, `viewport ${layout.width}`).to.be.closeTo(layout.keysRight, 0.1);
  }
});

Then('dictionary details fit when related entries are visible', async function () {
  const result = await appHelper.getWebClient().execute(() => {
    const frame = document.createElement('iframe');
    document.body.appendChild(frame);
    try {
      const sheet = Array.from(document.styleSheets).find(item => item.href && item.href.endsWith('/css/dictionary_panel.css'));
      const frameDocument = frame.contentDocument;
      const style = frameDocument.createElement('style');
      style.textContent = Array.from(sheet.cssRules).map(rule => rule.cssText).join('\n');
      frameDocument.head.appendChild(style);
      frameDocument.body.innerHTML = '<div id="dictionary-panel" class="dict-entry-shown" ' +
        'style="height:600px;width:320px;font-size:16px">' +
        '<div style="height:1.5em"></div><div id="dictionary-panel-wrapper"></div>' +
        '<div id="dictionary-panel-keys"></div><div id="dictionary-panel-content"></div>' +
        '<div id="dictionary-panel-reference-box"></div></div>';
      const panel = frameDocument.getElementById('dictionary-panel');
      const content = frameDocument.getElementById('dictionary-panel-content');
      const reference = frameDocument.getElementById('dictionary-panel-reference-box');
      const layouts = [];
      for (const [width, height] of [[1200, 700], [700, 900]]) {
        frame.style.width = `${width}px`;
        frame.style.height = `${height}px`;
        for (const withReference of [false, true]) {
          panel.classList.toggle('with-reference-box', withReference);
          reference.style.display = withReference ? 'block' : 'none';
          panel.classList.remove('dictionary-context-visible');
          const hiddenBottom = (withReference ? reference : content).getBoundingClientRect().bottom;
          panel.classList.add('dictionary-context-visible');
          const visibleBottom = (withReference ? reference : content).getBoundingClientRect().bottom;
          layouts.push({ width, withReference, hiddenBottom, visibleBottom, panelBottom: panel.getBoundingClientRect().bottom });
        }
      }
      return layouts;
    } finally {
      frame.remove();
    }
  });

  for (const layout of result) {
    expect(layout.visibleBottom, `${layout.width}px, reference box: ${layout.withReference}`)
      .to.be.at.most(layout.hiddenBottom + 0.2);
    expect(layout.visibleBottom, `${layout.width}px, reference box: ${layout.withReference}`)
      .to.be.at.most(layout.panelBottom + 0.2);
  }
});
