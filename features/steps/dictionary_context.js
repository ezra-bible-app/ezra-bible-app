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
      '<div class="verse-text first-bible-text">German text</div>' +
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
    const sameLanguage = await panel.getContextSearchText(selected, references, 'GermanDict', tab, nsi);
    const alternate = await panel.getContextSearchText(selected, references, 'EnglishDict', tab, nsi);
    const alternateCalls = [...calls];
    calls.length = 0;
    const absent = await panel.getContextSearchText(selected, references, 'FrenchDict', tab, nsi);
    return { sameLanguage, alternate, alternateCalls, absent, absentCalls: calls };
  });

  expect(result.sameLanguage).to.equal('German text');
  expect(result.alternate).to.equal('English3 love English1 love');
  expect(result.alternateCalls).to.deep.equal(['English3', 'Missing', 'English1']);
  expect(result.absent).to.equal('');
  expect(result.absentCalls).to.deep.equal([]);
});
