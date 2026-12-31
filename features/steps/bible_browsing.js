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

const { After, Given, When, Then } = require('@wdio/cucumber-framework');
const { assert } = require("chai");
const fs = require('fs');
const path = require('path');
const appHelper = require('../helpers/app_helper.js');
const nsiHelper = require("../helpers/nsi_helper.js");
const uiHelper = require("../helpers/ui_helper.js");

Given('a second test translation is available', async function() {
  this.translationKeyboardState = await browser.execute(async () => ({
    primary: app_controller.tab_controller.getTab().getBibleTranslationId(),
    second: app_controller.tab_controller.getTab().getSecondBibleTranslationId(),
    savedPrimary: await ipcSettings.get('bibleTranslation'),
    savedSecond: await ipcSettings.get('secondBibleTranslation')
  }));
  const swordDir = path.join(await appHelper.getUserDataDir(), '.sword');
  const source = path.join(swordDir, 'mods.d', 'kjv.conf');
  const testTranslationConfig = path.join(swordDir, 'mods.d', 'ezrakeyboardtest.conf');
  const config = fs.readFileSync(source, 'utf8')
    .replace('[KJV]', '[EzraKeyboardTest]')
    .replace(/^Description=.*$/m, 'Description=ZZZ Keyboard Test Bible');
  fs.writeFileSync(testTranslationConfig, config, { flag: 'wx' });
  this.testTranslationConfig = testTranslationConfig;
  await browser.execute(async () => {
    ipcNsi.resetNsi();
    await app_controller.tab_controller.refreshBibleTranslations();
  });
  const translation = await nsiHelper.getLocalModule('EzraKeyboardTest');
  assert.isNotNull(translation, 'The test translation was not loaded');
});

After({ tags: '@translation-keyboard', timeout: 60000 }, async function() {
  if (!this.testTranslationConfig) {
    return;
  }
  await browser.execute(async (state) => {
    const tab = app_controller.tab_controller.getTab();
    const eventController = require('./app/frontend/controllers/event_controller.js');
    if (tab.getBibleTranslationId() !== state.primary) {
      await eventController.publishAsync('on-translation1-changed', { from: tab.getBibleTranslationId(), to: state.primary });
    }
    if (state.second == null && tab.getSecondBibleTranslationId() != null) {
      app_controller.translation_controller.toggleParallelBible();
    } else if (state.second != null && tab.getSecondBibleTranslationId() !== state.second) {
      await eventController.publishAsync('on-translation2-changed', { from: tab.getSecondBibleTranslationId(), to: state.second });
    }
    await ipcSettings.set('bibleTranslation', state.savedPrimary);
    await ipcSettings.set('secondBibleTranslation', state.savedSecond);
  }, this.translationKeyboardState);
  fs.unlinkSync(this.testTranslationConfig);
  await browser.execute(async () => {
    ipcNsi.resetNsi();
    await app_controller.tab_controller.refreshBibleTranslations();
  });
});

async function chooseTestTranslation(secondBible) {
  const block = secondBible ? '.bible-select-block.second-bible' : '.bible-select-block:not(.second-bible)';
  const button = await browser.$(`#verse-list-tabs-1 ${block} .ui-selectmenu`);
  await button.click();
  const menuId = await button.getAttribute('aria-owns');
  const option = await browser.$(`#${menuId}`).$('.//a[text()="ZZZ Keyboard Test Bible"]');
  await option.click();
  await browser.waitUntil(() => browser.execute(isSecondBible => {
    const tab = app_controller.tab_controller.getTab();
    const translation = isSecondBible ? tab.getSecondBibleTranslationId() : tab.getBibleTranslationId();
    return translation === 'EzraKeyboardTest' &&
      !app_controller.text_controller.isTextUpdateInProgress();
  }, secondBible), { timeout: 20000, timeoutMsg: 'The test translation did not finish loading' });
  await uiHelper.waitUntilGlobalLoaderIsHidden();
}

When('I choose the test translation', async function() {
  await chooseTestTranslation(false);
});

When('I choose the test parallel translation', async function() {
  await chooseTestTranslation(true);
});

async function pressSelectorArrow(direction, secondBible) {
  const block = secondBible ? '.bible-select-block.second-bible' : '.bible-select-block:not(.second-bible)';
  const button = await browser.$(`#verse-list-tabs-1 ${block} .ui-selectmenu`);
  const isFocused = await browser.execute(element => document.activeElement === element, button);
  assert.isTrue(isFocused, 'The translation selector should retain focus');
  await browser.keys(direction === 'right' ? 'ArrowRight' : 'ArrowLeft');
}

When('I press the {word} arrow with the translation selector focused', async function(direction) {
  await pressSelectorArrow(direction, false);
});

When('I press the {word} arrow with the parallel translation selector focused', async function(direction) {
  await pressSelectorArrow(direction, true);
});

async function waitForKeyboardChapter(chapter, primary, second) {
  await browser.waitUntil(() => browser.execute((expectedChapter, expectedPrimary, expectedSecond) => {
    const tab = app_controller.tab_controller.getTab();
    const verseListController = require('./app/frontend/controllers/verse_list_controller.js');
    return tab.getBibleTranslationId() === expectedPrimary &&
      tab.getSecondBibleTranslationId() === expectedSecond &&
      tab.getChapter() === expectedChapter &&
      verseListController.getCurrentChapter() === expectedChapter &&
      !app_controller.text_controller.isTextUpdateInProgress();
  }, chapter, primary, second), { timeout: 10000, timeoutMsg: `Chapter ${chapter} did not open with the expected translations` });
  await browser.pause(200);
  const translations = await browser.execute(() => {
    const tab = app_controller.tab_controller.getTab();
    return [tab.getBibleTranslationId(), tab.getSecondBibleTranslationId(), tab.getChapter()];
  });
  assert.deepEqual(translations, [primary, second, chapter]);
}

Then('Ephesians chapter {int} is open in the test translation', async function(chapter) {
  await waitForKeyboardChapter(chapter, 'EzraKeyboardTest', null);
});

Then('Ephesians chapter {int} is open in the KJV', async function(chapter) {
  await waitForKeyboardChapter(chapter, 'KJV', null);
});

Then('Ephesians chapter {int} is open with the test parallel translation', async function(chapter) {
  await waitForKeyboardChapter(chapter, 'KJV', 'EzraKeyboardTest');
});

When('I choose the previous translation using the open menu', async function() {
  await browser.keys('Space');
  await browser.keys('ArrowLeft');
  const focused = await browser.execute(() => ({
    text: document.activeElement.textContent.trim(),
    chapter: app_controller.tab_controller.getTab().getChapter(),
    translation: app_controller.tab_controller.getTab().getBibleTranslationId()
  }));
  assert.include(focused.text, 'King James Version', 'Left should move focus within the open menu');
  assert.strictEqual(focused.chapter, 2);
  assert.strictEqual(focused.translation, 'EzraKeyboardTest');
  await browser.keys('Enter');
  await browser.waitUntil(() => browser.execute(() =>
    app_controller.tab_controller.getTab().getBibleTranslationId() === 'KJV' &&
      !app_controller.text_controller.isTextUpdateInProgress()
  ), { timeout: 20000 });
  await uiHelper.waitUntilGlobalLoaderIsHidden();
});

When('I enable the parallel translation', async function() {
  await browser.$('#verse-list-tabs-1 .parallel-bible-button').click();
  await browser.waitUntil(() => browser.execute(() =>
    app_controller.tab_controller.getTab().getSecondBibleTranslationId() != null &&
      !app_controller.text_controller.isTextUpdateInProgress()
  ), { timeout: 20000 });
  await uiHelper.waitUntilGlobalLoaderIsHidden();
});

When('I refresh the translation selectors twice', async function() {
  await browser.execute(async () => {
    await app_controller.tab_controller.refreshBibleTranslations();
    await app_controller.tab_controller.refreshBibleTranslations();
  });
});

Then('the arrow keys still move the caret in a text input', async function() {
  await browser.execute(() => {
    const input = document.createElement('input');
    input.id = 'translation-keyboard-test-input';
    input.value = 'abc';
    document.body.appendChild(input);
    input.focus();
    input.setSelectionRange(1, 1);
  });
  await browser.keys('ArrowRight');
  const state = await browser.execute(() => {
    const input = document.getElementById('translation-keyboard-test-input');
    const result = { caret: input.selectionStart, chapter: app_controller.tab_controller.getTab().getChapter() };
    input.remove();
    return result;
  });
  assert.strictEqual(state.caret, 2);
  assert.strictEqual(state.chapter, 2);
});

Then('the arrow keys work correctly in another tab', { timeout: 60000 }, async function() {
  const original = await browser.execute(() => {
    const tab = app_controller.tab_controller.getTab();
    return {
      id: tab.elementId,
      book: tab.getBook(),
      title: tab.getBookTitle(),
      reference: tab.getReferenceBookTitle()
    };
  });
  const newTabId = await browser.execute(async () => {
    const tab = await app_controller.tab_controller.addTab();
    return tab.elementId;
  });

  try {
    await browser.waitUntil(() => browser.execute(id =>
      app_controller.tab_controller.getTab().elementId === id &&
        app_controller.tab_controller.tabOperationsEnabled
    , newTabId), { timeout: 50000 });
    const button = await browser.$(`#${newTabId} .bible-select-block:not(.second-bible) .ui-selectmenu`);
    await browser.execute(element => element.focus(), button);
    const before = await browser.execute(() => app_controller.tab_controller.getTab().getBibleTranslationId());
    await browser.keys('ArrowLeft');
    await browser.pause(200);
    const after = await browser.execute(() => {
      const tab = app_controller.tab_controller.getTab();
      return { translation: tab.getBibleTranslationId(), book: tab.getBook() };
    });
    assert.strictEqual(after.translation, before);
    assert.isNull(after.book);

    await browser.execute(async (book, title, reference) => {
      await app_controller.text_controller.loadBook(book, title, reference, false, 2);
    }, original.book, original.title, original.reference);
    await browser.execute(element => element.focus(), button);
    const second = await browser.execute(() => app_controller.tab_controller.getTab().getSecondBibleTranslationId());
    await browser.keys('ArrowRight');
    await waitForKeyboardChapter(3, before, second);
  } finally {
    await browser.execute((addedId, selectedId) => {
      const controller = app_controller.tab_controller;
      const addedIndex = controller.getAllTabs().findIndex(tab => tab.elementId === addedId);
      if (addedIndex >= 0) {
        controller.removeTabByIndex(addedIndex);
      }
      const selectedIndex = controller.getAllTabs().findIndex(tab => tab.elementId === selectedId);
      if (selectedIndex >= 0) {
        controller.tabs.tabs('select', selectedIndex);
      }
    }, newTabId, original.id);
    await browser.waitUntil(() => browser.execute(id =>
      app_controller.tab_controller.getTab().elementId === id &&
        app_controller.tab_controller.tabOperationsEnabled
    , original.id), { timeout: 50000 });
  }
  await waitForKeyboardChapter(2, 'KJV', 'EzraKeyboardTest');
});

When('I focus the primary translation selector', async function() {
  const button = await browser.$('#verse-list-tabs-1 .bible-select-block:not(.second-bible) .ui-selectmenu');
  await browser.execute(element => element.focus(), button);
});

When('I focus the parallel translation selector', async function() {
  const button = await browser.$('#verse-list-tabs-1 .bible-select-block.second-bible .ui-selectmenu');
  await browser.execute(element => element.focus(), button);
});

Then('the complete Ephesians book and translations remain unchanged', async function() {
  await browser.pause(200);
  const state = await browser.execute(() => {
    const tab = app_controller.tab_controller.getTab();
    return {
      primary: tab.getBibleTranslationId(),
      second: tab.getSecondBibleTranslationId(),
      count: document.querySelectorAll('#verse-list-tabs-1 .verse-box').length
    };
  });
  assert.deepEqual(state, { primary: 'KJV', second: 'EzraKeyboardTest', count: 155 });
});

Given('I open the {first_tab_menu} menu/dialog', {timeout: 15 * 1000}, async function (buttonSelector) {
  const client = appHelper.getWebClient();
  const verseListTabs = await client.$('#verse-list-tabs-1');
  const matchingButtons = await verseListTabs.$$(buttonSelector);
  let menuButton;

  for (const candidate of matchingButtons) {
    if (await candidate.isDisplayed()) {
      const classList = (await candidate.getAttribute('class')).split(' ');
      if (classList.includes('ui-state-default') && !classList.includes('ui-state-disabled')) {
        menuButton = candidate;
        break;
      }
    }
  }

  if (!menuButton && matchingButtons.length === 1) {
    menuButton = matchingButtons[0];
  }

  if (!menuButton) {
    throw new Error(`No visible enabled menu button found for ${buttonSelector}.`);
  }

  await uiHelper.waitUntilGlobalLoaderIsHidden();
  await client.execute(() => app_controller.hideAllMenus());

  if (buttonSelector === '.book-select-button') {
    const bookMenu = await client.$('#book-selection-menu');

    // Retry the click, since on slow CI runners it can get lost or toggle the menu closed again.
    for (let attempt = 1; attempt <= 3; attempt++) {
      if (await bookMenu.isDisplayed()) {
        return;
      }

      await menuButton.click();

      try {
        await bookMenu.waitForDisplayed({ timeout: 5000 });
        return;
      } catch (e) {
        if (attempt == 3) {
          throw e;
        }
        await client.execute(() => app_controller.hideAllMenus());
      }
    }
  }

  await menuButton.click();

  await client.waitUntil(async () => uiHelper.buttonIsActive(menuButton), {
    timeout: 5000,
    timeoutMsg: `The menu button ${buttonSelector} did not become active after clicking.`
  });
});

Given('I set the book loading option to {string}', async function (bookLoadingMode) {
  await uiHelper.setBookLoadingOption(bookLoadingMode);
});

Then('I close the {first_tab_menu} menu/dialog', {timeout: 60 * 1000}, async function (buttonSelector) {
  const client = appHelper.getWebClient();
  const verseListTabs = await client.$('#verse-list-tabs-1');
  const matchingButtons = await verseListTabs.$$(buttonSelector);

  for (const menuButton of matchingButtons) {
    if (await menuButton.isDisplayed() && await uiHelper.buttonIsActive(menuButton)) {
      await menuButton.click();
      await client.waitUntil(async () => !(await uiHelper.buttonIsActive(menuButton)), {
        timeout: 5000,
        timeoutMsg: `The menu button ${buttonSelector} did not close after clicking.`
      });
      break;
    }
  }
});

When('I select the book {bible_book}', {timeout: 20 * 1000}, async function (bookName) {
  var bookLink = await appHelper.getWebClient().$(`a[book-name="${bookName}"]`);
  await bookLink.click();
  await uiHelper.waitUntilGlobalLoaderIsHidden();
});

Then('the tab title is {string}', async function (string) {
  const client = appHelper.getWebClient();
  const verseListTabs = await client.$('#verse-list-tabs');
  const uiTabsNav = await verseListTabs.$('.ui-tabs-nav');
  const selectedTabIndex = await client.execute(() => app_controller.tab_controller.getSelectedTabIndex());
  const tabLinks = await uiTabsNav.$$('li a');
  const activeTabTitle = await tabLinks[selectedTabIndex].getText();

  assert(activeTabTitle == string, `The tab title "${activeTabTitle}" does not match the expectation "${string}"!`);
});

Then('the book of Ephesians is opened in the current tab', { timeout: 30000 }, async function () {
  var verseListTabs = await appHelper.getWebClient().$('#verse-list-tabs-1');

  await appHelper.getWebClient().waitUntil(async () => {
    const verseBoxes = await verseListTabs.$$('.verse-box');
    return verseBoxes.length === 155;
  }, { timeout: 20000, timeoutMsg: 'The book of Ephesians did not finish loading 155 verses' });
  var verseBoxes = await verseListTabs.$$('.verse-box');
  assert(verseBoxes.length == 155, `The number of verses does not match the expectation for Ephesians (155): ${verseBoxes.length}`);

  var firstVerseBox = verseBoxes[0];
  var firstVerseText = await firstVerseBox.$('.first-bible-text');
  var firstVerseTextContent = await firstVerseText.getText();
  firstVerseTextContent = firstVerseTextContent.trim();

  var lastVerseBox = verseBoxes[verseBoxes.length - 1];
  var lastVerseText = await lastVerseBox.$('.first-bible-text');
  var lastVerseTextContent = await lastVerseText.getText();
  lastVerseTextContent = lastVerseTextContent.replace("\n", " ");
  lastVerseTextContent = lastVerseTextContent.trim();

  var ephesiansOneOne = "Paul, an apostle of Jesus Christ by the will of God, to the saints which are at Ephesus, and to the faithful in Christ Jesus:";
  var ephesiansSixTwentyFour = "Grace be with all them that love our Lord Jesus Christ in sincerity. Amen. Written from Rome unto the Ephesians by Tychicus.";

  assert(firstVerseTextContent == ephesiansOneOne, `The first verse does not match the expected content! Actual: "${firstVerseTextContent}" / Expected: "${ephesiansOneOne}"`);
  assert(lastVerseTextContent == ephesiansSixTwentyFour, `The last verse does not match the expected content! Actual: "${lastVerseTextContent}" / Expected: "${ephesiansSixTwentyFour}"`);
});

Then('{bible_book} chapter {int} is opened in the current tab', async function (bible_book, chapter) {
  const bookShortTitle = await nsiHelper.getBookShortTitle(bible_book);
  const expectedBookChapterVerseCount = await nsiHelper.getBookChapterVerseCount("KJV", bookShortTitle, chapter);

  var verseListTabs = await appHelper.getWebClient().$('#verse-list-tabs-1');
  var verseBoxes = await verseListTabs.$$('.verse-box');
  assert(verseBoxes.length == expectedBookChapterVerseCount,
    `The number of verses does not match the expectation for Ephesians chapter ${chapter} (${expectedBookChapterVerseCount}): ${verseBoxes.length}`);

  const expectedLastVerseContent = await nsiHelper.getChapterLastVerseContent("KJV", bookShortTitle, chapter);
  const actualLastVerseElement = await verseBoxes[verseBoxes.length - 1].$('.first-bible-text');
  const actualLastVerseContent = await actualLastVerseElement.getText();

  assert(actualLastVerseContent == expectedLastVerseContent,
    `The content of the last verse of ${bible_book} chapter ${chapter} does NOT match:\n\n` + 
    `ACTUAL: ${actualLastVerseContent} EXPECTED: ${expectedLastVerseContent}`);
});

When('I click on chapter {int}', async function (chapter) {
  var verseListTabs = await appHelper.getWebClient().$('#verse-list-tabs-1');
  var navigationPane = await verseListTabs.$('.navigation-pane');
  var allChapterLinks = await navigationPane.$$('.chapter-link');
  var selectedChapterLink = allChapterLinks[chapter - 1];

  await selectedChapterLink.click();
  await uiHelper.waitUntilGlobalLoaderIsHidden();
});

Given('I remember a scroll position within the current chapter', async function() {
  const result = await browser.execute(() => {
    const frame = document.querySelector('#verse-list-tabs-1 .verse-list-frame');
    const boxes = frame.querySelectorAll('.verse-box');
    const anchor = boxes[boxes.length - 1].querySelector('a.nav').name;
    uiHelper.scrollToAnchor(frame, anchor);
    return { anchor, scrollTop: frame.scrollTop };
  });
  assert.isAbove(result.scrollTop, 0, 'The chapter must be scrollable for this test');
  this.savedChapterScrollPosition = result.anchor;
});

When('the old chapter scroll position is persisted', async function() {
  await browser.execute(anchor => {
    app_controller.tab_controller.getTab().setLocation(anchor);
  }, this.savedChapterScrollPosition);
});

Then('the current chapter starts at the top', async function() {
  await browser.waitUntil(() => browser.execute(() => !app_controller.text_controller.isTextUpdateInProgress()), {
    timeout: 20000,
    timeoutMsg: 'The chapter did not finish loading'
  });
  await browser.pause(300);
  const result = await browser.execute(() => {
    const controller = app_controller.tab_controller;
    const frame = document.querySelector('#verse-list-tabs-1 .verse-list-frame');
    const beforeRestore = frame.scrollTop;
    controller.restoreScrollPosition();
    return { beforeRestore, afterRestore: frame.scrollTop, location: controller.getTab().getLocation() };
  });
  assert.strictEqual(result.beforeRestore, 0, 'Chapter navigation should scroll to the top');
  assert.notStrictEqual(result.location, this.savedChapterScrollPosition, 'The old position should no longer be saved');
  assert.strictEqual(result.afterRestore, 0, 'Restoring the tab should not return to the old position');
});

When('I select chapter {int} from the regular chapter menu', async function(chapter) {
  const links = await browser.$$('#chapter-list-chapters a');
  await links[chapter - 1].click();
  await browser.waitUntil(() => browser.execute(expectedChapter =>
    app_controller.tab_controller.getTab().getChapter() === expectedChapter &&
    !app_controller.text_controller.isTextUpdateInProgress(), chapter
  ), { timeout: 20000, timeoutMsg: 'The selected chapter did not finish loading' });
});

Then('the fully loaded book is positioned at chapter {int}', async function(chapter) {
  await browser.pause(300);
  const result = await browser.execute(chapterNumber => {
    const controller = app_controller.tab_controller;
    const frame = document.querySelector('#verse-list-tabs-1 .verse-list-frame');
    const tabId = app_controller.navigation_pane.getCachedVerseListTabId();
    const anchor = frame.querySelector(`[name="${CSS.escape(tabId + ' ' + chapterNumber)}"]`);
    const beforeRestore = anchor.getBoundingClientRect().top - frame.getBoundingClientRect().top;
    controller.restoreScrollPosition();
    return {
      beforeRestore,
      afterRestore: anchor.getBoundingClientRect().top - frame.getBoundingClientRect().top,
      location: controller.getTab().getLocation()
    };
  }, chapter);
  assert.closeTo(result.beforeRestore, 0, 2, 'The selected chapter should start at the top');
  assert.notStrictEqual(result.location, this.savedChapterScrollPosition, 'The old position should no longer be saved');
  assert.closeTo(result.afterRestore, 0, 200, 'Restoring the tab should remain near the selected chapter');
});

Then('a multi-passage scripref resolves every passage in the current translation', async function() {
  const results = await browser.execute(async () => {
    const swordModuleHelper = require('./app/frontend/helpers/sword_module_helper.js');
    const cases = [
      ' Mr 2:5 Jer 31:34 Mr 2:7 Isa 43:25 Ps 32:1,2 Mic 7:18 Eph 4:32',
      ' 2Co 4:18 Heb 13:14 10:34 Lu 12:32 1Pe 1:6 Job 3:17 2Co 5:4'
    ];
    const results = [];

    for (const reference of cases) {
      results.push(await swordModuleHelper.getReferencesFromScripRef(reference, 'Gen', 1));
    }

    return results;
  });

  assert.deepEqual(results[0], [
    'Mark.2.5',
    'Jer.31.34',
    'Mark.2.7',
    'Isa.43.25',
    'Ps.32.1',
    'Ps.32.2',
    'Mic.7.18',
    'Eph.4.32'
  ]);
  assert.deepEqual(results[1], [
    '2Co.4.18',
    'Heb.13.14',
    'Heb.10.34',
    'Luke.12.32',
    '1Pe.1.6',
    'Job.3.17',
    '2Co.5.4'
  ]);
});

Given('I select the verse {string}', async function (selectedVerse) {
  var splittedSelectedVerse = selectedVerse.split(' ');
  var book = splittedSelectedVerse[0];
  var verseReferenceString = splittedSelectedVerse[1];
  this.selectedBookId = nsiHelper.getBookShortTitle(book);
  var verseReferenceHelper = await nsiHelper.getVerseReferenceHelper();
  var absoluteVerseNumber = await verseReferenceHelper.referenceStringToAbsoluteVerseNr('KJV', this.selectedBookId, verseReferenceString);

  var verseListTabs = await appHelper.getWebClient().$('#verse-list-tabs-1');
  this.selectedVerseBox = await verseListTabs.$('.verse-nr-' + absoluteVerseNumber);
  this.selectedVerseText = await this.selectedVerseBox.$('.first-bible-text');

  await this.selectedVerseText.click();
  await appHelper.sleep();
});

Then('commentary reference {string} opens {word} chapter {int} verse {int} in a new tab', async function(reference, book, chapter, verse) {
  const result = await browser.execute(async reference => {
    const feature = require('./features/helpers/renderer_panel_feature_helper.js')
      .createPanelFeatureTest('commentary-panel', 'feature-ezraCommentaryPanel');
    const panel = feature.panel;
    const original = {
      modules: ipcNsi.getAllLocalModules,
      module: ipcNsi.getLocalModule,
      map: ipcNsi.mapVerseReference,
      hasBook: ipcNsi.moduleHasBook,
      text: ipcNsi.getReferenceText,
      settings: ipcSettings.get,
      reference: panel._referenceBoxHelper.handleReferenceClick
    };
    const commentary = { name: 'Scofield', description: 'Scofield', type: 'Commentaries' };
    const tabController = app_controller.tab_controller;
    const originalTab = tabController.getTab();
    const initialTabCount = tabController.getAllTabs().length;
    let ordinaryReferences = 0;
    const mappings = [];
    try {
      ipcNsi.getAllLocalModules = async type =>
        type === 'COMMENTARY' ? [commentary] : original.modules.call(ipcNsi, type);
      ipcNsi.getLocalModule = async name =>
        name === 'Scofield' ? commentary : original.module.call(ipcNsi, name);
      ipcNsi.mapVerseReference = async (reference, source, target, allowRange) => {
        mappings.push([reference, source, target]);
        return original.map.call(ipcNsi, reference,
                                 source === 'Scofield' ? 'KJV' : source,
                                 target === 'Scofield' ? 'KJV' : target, allowRange);
      };
      ipcNsi.moduleHasBook = async (name, bookCode) =>
        name === 'Scofield' ? false : original.hasBook.call(ipcNsi, name, bookCode);
      ipcNsi.getReferenceText = async (name, reference) => {
        if (name === 'Scofield') {
          const entry = await original.text.call(ipcNsi, 'KJV', reference);
          entry.content = 'Scofield content for the selected verse';
          return entry;
        }
        return original.text.call(ipcNsi, name, reference);
      };
      ipcSettings.get = async (key, fallback) =>
        key === 'shownCommentaries' ? null : original.settings.call(ipcSettings, key, fallback);
      panel._referenceBoxHelper.handleReferenceClick = () => { ordinaryReferences++; };
      await feature.setFeatureEnabled(true, true);

      const sourceVerse = require('./app/frontend/controllers/verse_list_controller.js')
        .getCurrentVerseList()[0].querySelector('.verse-box .verse-text-container');
      await app_controller.verse_selection.setVerseAsSelection(sourceVerse);
      const sourceReference = app_controller.verse_selection.getFirstSelectedVerseBox()
        .querySelector('.verse-reference-content').textContent.trim();

      const invalidRejected = [];
      for (const invalidReference of ['Heb 99:4', 'Zzz 1:4']) {
        try {
          await panel.navigateToCommentaryReference('Scofield', invalidReference);
          invalidRejected.push(false);
        } catch (error) {
          invalidRejected.push(error.message.includes('Invalid commentary reference'));
        }
      }

      panel.getBoxContent().innerHTML = `<div class="commentary" module-context="Scofield">
        <reference class="sword-scripref" osisref="Scofield:${reference}"><b>${reference}</b></reference>
        <reference osisref="Bible:John 1:1">John 1:1</reference></div>`;
      panel.attachContentEventListeners();
      panel.getBoxContent().querySelector('[osisref^="Bible:"]').click();
      panel.getBoxContent().querySelector('reference b').click();

      const deadline = Date.now() + 15000;
      while (Date.now() < deadline &&
        !panel.getBoxContent().textContent.includes('Scofield content for the selected verse')) {
        await new Promise(resolve => setTimeout(resolve, 50));
      }

      const selected = app_controller.verse_selection.getFirstSelectedVerseBox();
      const tab = app_controller.tab_controller.getTab();
      const result = {
        book: tab.getBook(),
        chapter: tab.getChapter(),
        reference: selected && selected.querySelector('.verse-reference-content').textContent.trim(),
        context: document.getElementById('commentary-panel-verse-context').textContent,
        content: panel.getBoxContent().textContent,
        newTab: tab !== originalTab,
        addedTabs: tabController.getAllTabs().length - initialTabCount,
        originalBook: originalTab.getBook(),
        originalChapter: originalTab.getChapter(),
        sourceReference,
        mappings,
        ordinaryReferences,
        invalidRejected
      };
      tabController.selectTab(tabController.getAllTabs().indexOf(originalTab), false);
      await tabController.waitForTabShow(originalTab);
      const originalSelection = app_controller.verse_selection.getFirstSelectedVerseBox();
      result.originalSelection = originalSelection &&
        originalSelection.querySelector('.verse-reference-content').textContent.trim();
      return result;
    } finally {
      while (tabController.getAllTabs().length > initialTabCount) {
        tabController.removeTabByIndex(tabController.getAllTabs().length - 1);
      }
      ipcNsi.getAllLocalModules = original.modules;
      ipcNsi.getLocalModule = original.module;
      ipcNsi.mapVerseReference = original.map;
      ipcNsi.moduleHasBook = original.hasBook;
      ipcNsi.getReferenceText = original.text;
      ipcSettings.get = original.settings;
      panel._referenceBoxHelper.handleReferenceClick = original.reference;
      await feature.restore();
    }
  }, reference);
  assert.strictEqual(result.book, book);
  assert.strictEqual(result.chapter, chapter);
  assert.include(result.reference, `${chapter}:${verse}`);
  assert.include(result.context, `${chapter}:${verse}`);
  assert.include(result.content, 'Scofield content for the selected verse');
  assert.isTrue(result.newTab);
  assert.strictEqual(result.addedTabs, 1);
  assert.strictEqual(result.originalBook, 'Eph');
  assert.strictEqual(result.originalChapter, 1);
  assert.strictEqual(result.originalSelection, result.sourceReference);
  assert.deepInclude(result.mappings, [`${book}.${chapter}.${verse}`, 'Scofield', 'KJV']);
  assert.strictEqual(result.ordinaryReferences, 1);
  assert.deepEqual(result.invalidRejected, [true, true]);
});
Given('I open John chapter 3 and select verse 16 during startup', async function() {
  await browser.execute(async () => {
    const originalGet = ipcSettings.get.bind(ipcSettings);
    const originalDelete = ipcSettings.delete.bind(ipcSettings);
    let selectedVerse = 'John.3.16';

    ipcSettings.get = async (key, defaultValue, configName) => {
      if (key === 'ezraScreenshotSelectedVerse') {
        return selectedVerse ?? defaultValue;
      }
      return originalGet(key, defaultValue, configName);
    };
    ipcSettings.delete = async (key, configName) => {
      if (key === 'ezraScreenshotSelectedVerse') {
        selectedVerse = null;
        return;
      }
      return originalDelete(key, configName);
    };

    await app_controller.text_controller.loadBook('John', 'John', 'John', true, 3, true);
  });
});

Then('verse 16 in John chapter 3 is selected', async function() {
  const result = await browser.execute(() => {
    return Array.from(document.querySelectorAll('.verse-text-container.ui-selected'))
      .map(element => element.closest('.verse-box')?.querySelector('a.nav')?.name);
  });
  assert.include(result.join('|'), 'John 3:16');
});
