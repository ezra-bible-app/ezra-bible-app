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

const { Given, When, Then } = require('@wdio/cucumber-framework');
const { assert } = require("chai");
const appHelper = require('../helpers/app_helper.js');
const uiHelper = require("../helpers/ui_helper.js");
const nsiHelper = require('../helpers/nsi_helper.js');

Given('I enter the term {string}', async function (searchTerm) {
  var moduleSearchMenu = await appHelper.getWebClient().$('#module-search-menu');
  var moduleSearchInput = await moduleSearchMenu.$('#module-search-input').shadow$('#input');

  await moduleSearchInput.setValue(searchTerm);
});

Given('I select the search scope {string}', async function (scope) {
  const select = await appHelper.getWebClient().$('#module-search-menu #search-scope');
  await select.selectByAttribute('value', scope);
});

Given('I select the search results display mode {string}', async function (mode) {
  const select = await appHelper.getWebClient().$('#module-search-menu #search-results-display-mode');
  await select.selectByAttribute('value', mode);
});

When('I perform the search', {timeout: 50 * 1000}, async function () {
  const client = appHelper.getWebClient();
  var moduleSearchMenu = await client.$('#module-search-menu');
  var startSearchButton = await moduleSearchMenu.$('#start-module-search-button');

  await startSearchButton.click();
  await client.waitUntil(async () => {
    return client.execute(() => app_controller.module_search_controller.isSearchInProgress);
  }, {
    timeout: 10000,
    interval: 25,
    timeoutMsg: 'The module search did not start.'
  });

  await client.waitUntil(async () => {
    return client.execute(() => {
      const tab = app_controller.tab_controller.getTab();
      return !app_controller.module_search_controller.isSearchInProgress &&
        Array.isArray(tab && tab.getSearchResults());
    });
  }, {
    timeout: 50000,
    interval: 25,
    timeoutMsg: 'The module search did not finish before timing out.'
  });
});

Then('there are {int} search results', {timeout: 10 * 1000}, async function (searchResultCount) {
  const actualResultCount = await appHelper.getWebClient().execute(() => {
    const tab = app_controller.tab_controller.getTab();
    const results = tab && tab.getSearchResults();
    return Array.isArray(results) ? results.length : 0;
  });
  assert(actualResultCount == searchResultCount, `The number of search results (${actualResultCount}) does not match the expectation (${searchResultCount})`);
});

Then('all search results are from the book {bible_book}', async function (bookName) {
  const resultBooks = await appHelper.getWebClient().execute(() => {
    const tab = app_controller.tab_controller.getTab();
    const results = tab && tab.getSearchResults();
    return Array.isArray(results) ? [...new Set(results.map(result => result.bibleBookShortTitle))] : [];
  });
  const expectedBook = await nsiHelper.getBookShortTitle(bookName);
  assert.deepEqual(resultBooks, [expectedBook], `Search results include books other than ${bookName}: ${resultBooks.join(', ')}`);
});

Then('copying the search results with references first preserves their order', {timeout: 30 * 1000}, async function () {
  const client = appHelper.getWebClient();
  await client.waitUntil(async () => client.execute(() => {
    const verseListController = require('./app/frontend/controllers/verse_list_controller.js');
    return verseListController.getCurrentVerseListFrame()[0].querySelectorAll('.verse-box').length === 3;
  }), { timeout: 20000, timeoutMsg: 'The search result verses were not displayed.' });

  const clipboard = await client.execute(async () => {
    const option = app_controller.optionsMenu._copyVerseReferenceBeforeTextOption;
    const previousValue = await option.isCheckedAsync();
    try {
      await option._setCheckedAsync(true);
      app_controller.selectAllVerses();
      await app_controller.verse_selection.copySelectedVerseTextToClipboard();
      const electronClipboard = require('electron').clipboard;
      return { text: electronClipboard.readText(), html: electronClipboard.readHTML() };
    } finally {
      await option._setCheckedAsync(previousValue);
    }
  });

  for (const [format, value] of Object.entries(clipboard)) {
    const text = format === 'html' ? value.replace(/<[^>]*>/g, ' ') : value;
    assert.match(text.replace(/\s+/g, ' '),
                 /Acts 17:29\s+Forasmuch then as we are the offspring of God,.*Romans 1:20\s+For the invisible things of him.*Colossians 2:9\s+For in him dwelleth all the fulness/,
                 `${format} clipboard contents are not in reference and verse order: ${value}`);
  }
});
