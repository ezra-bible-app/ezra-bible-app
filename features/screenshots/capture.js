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

/* global browser, isStartupCompleted */

const fs = require('fs');
const shot = JSON.parse(process.env.EZRA_SCREENSHOT);

describe('Configured screenshot', function() {
  it(`captures ${shot.name} in ${shot.theme}`, async function() {
    await browser.electron.execute((electron, size) => {
      electron.BrowserWindow.getAllWindows()[0].setContentSize(size.width, size.height);
    }, shot.window);
    await browser.waitUntil(() => browser.execute(() =>
      typeof isStartupCompleted === 'function' && isStartupCompleted()
    ), { timeout: 80000, timeoutMsg: 'Application startup did not complete.' });

    await browser.execute(async options => {
      await ipcSettings.set('useSystemTheme', false);
      await ipcSettings.set('useNightMode', options.theme === 'dark');
      await ipcSettings.set('redLetters', options.redLetters);
      await ipcSettings.set('showTags', true);
      await ipcSettings.set('bookLoadingMode', 'open-chapters-all-books');
      await document.getElementById('useNightModeOption')._setCheckedAsync(options.theme === 'dark');
      await document.getElementById('redLetterOption')._setCheckedAsync(options.redLetters);
      await document.getElementById('showTagsOption').setOptionChecked();
      await theme_controller.useNightModeBasedOnOption();
      document.querySelectorAll('.ui-dialog-titlebar-close').forEach(button => {
        if (button.getClientRects().length) button.click();
      });
    }, shot);

    const loadChapter = async () => {
      const loaded = await browser.execute(options => app_controller.text_controller.loadBook(
        options.passage.book, options.passage.book, options.passage.book, true, options.passage.chapter
      ), shot);
      if (!loaded) throw new Error(`Could not load ${shot.passage.book} ${shot.passage.chapter}.`);
      await browser.waitUntil(() => browser.execute(options => {
        const tab = app_controller.tab_controller.getTab();
        const element = document.getElementById(tab.elementId);
        return tab.getBibleTranslationId() === options.translation &&
          tab.getBook() === options.passage.book && tab.getChapter() === options.passage.chapter &&
          !app_controller.text_controller.isTextUpdateInProgress() && element &&
          Array.from(element.querySelectorAll('.verse-box a.nav[name]')).some(anchor =>
            anchor.getAttribute('name').includes(` ${options.passage.book} ${options.passage.chapter}:`));
      }, shot), { timeout: 30000, timeoutMsg: 'Requested chapter did not finish loading.' });
    };

    await loadChapter();
    await browser.execute(async options => {
      const created = new Map();
      for (const tag of options.tags) {
        const result = await ipcDb.createNewTag(tag);
        if (!result || !result.success || !result.dbObject || !result.dbObject.id) {
          throw new Error(`Could not create tag ${tag}`);
        }
        created.set(tag, result.dbObject.id);
      }

      const tab = document.getElementById(app_controller.tab_controller.getTab().elementId);
      const boxes = Array.from(tab.querySelectorAll('.verse-box'));
      for (const assignment of options.assignments) {
        const suffix = ` ${options.passage.book} ${options.passage.chapter}:${assignment.verse}`;
        const box = boxes.find(candidate => Array.from(candidate.querySelectorAll('a.nav[name]'))
          .some(anchor => anchor.getAttribute('name').endsWith(suffix)));
        if (!box) throw new Error(`Verse not found: ${suffix}`);
        const absolute = Number(box.getAttribute('abs-verse-nr'));
        const reference = box.getAttribute('verse-reference-id');
        if (!Number.isInteger(absolute) || absolute <= 0 || !/^(eng|heb)-/.test(reference || '')) {
          throw new Error(`Invalid rendered verse identity: ${suffix}`);
        }
        const verse = {
          _bibleBookShortTitle: options.passage.book,
          _bibleBookId: options.passage.book.toLowerCase(),
          _absoluteVerseNr: absolute,
          _chapter: options.passage.chapter,
          _verseNr: assignment.verse,
          _isBookNoteVerse: false
        };
        const result = await ipcDb._ipcRenderer.call('db_updateTagsOnVerses', created.get(assignment.tag),
                                                     [verse], reference.startsWith('eng-') ? 'ENGLISH' : 'HEBREW', 'add');
        if (!result || !result.success) throw new Error(`Could not assign tag ${assignment.tag}`);
      }
    }, shot);

    await loadChapter();
    await browser.execute(async options => {
      app_controller.optionsMenu.showOrHideVerseTagsBasedOnOption();
      app_controller.optionsMenu.renderRedLettersBasedOnOption();
      const button = document.getElementById('tag-panel-button');
      if (button.classList.contains('active') !== options.tagPanel) button.click();
      if (options.tagPanel) {
        const panel = require('./app/frontend/components/tool_panel/tool_panels.js').getInstance('tag-panel');
        await panel.updateTagsView(undefined, true);
      }
    }, shot);

    await browser.waitUntil(() => browser.execute(options => {
      const tab = document.getElementById(app_controller.tab_controller.getTab().elementId);
      const boxes = Array.from(tab.querySelectorAll('.verse-box'));
      return options.assignments.every(assignment => {
        const suffix = ` ${options.passage.book} ${options.passage.chapter}:${assignment.verse}`;
        const box = boxes.find(candidate => Array.from(candidate.querySelectorAll('a.nav[name]'))
          .some(anchor => anchor.getAttribute('name').endsWith(suffix)));
        return box && Array.from(box.querySelectorAll('.tag-box .tag'))
          .some(tag => tag.textContent.trim() === assignment.tag);
      });
    }, shot), { timeout: 30000, timeoutMsg: 'Assigned tags did not appear.' });

    await browser.execute(async options => {
      const verseList = require('./app/frontend/controllers/verse_list_controller.js').getCurrentVerseList();
      const findVerse = verse => {
        const suffix = ` ${options.passage.book} ${options.passage.chapter}:${verse}`;
        const box = Array.from(verseList[0].querySelectorAll('.verse-box')).find(candidate =>
          Array.from(candidate.querySelectorAll('a.nav[name]'))
            .some(anchor => anchor.getAttribute('name').endsWith(suffix)));
        if (!box) throw new Error(`Verse not found: ${suffix}`);
        return box;
      };
      const text = findVerse(options.selectedVerse).querySelector('.verse-text-container');
      if (!text) throw new Error('Selected verse text was not found.');
      await app_controller.verse_selection.setVerseAsSelection(text);
      if (!app_controller.verse_selection.versesSelected()) {
        throw new Error('The requested verse was not selected.');
      }
      findVerse(options.topVerse).scrollIntoView({ block: 'start' });
      if (document.body.classList.contains('darkmode--activated') !== (options.theme === 'dark')) {
        throw new Error('Requested theme was not applied.');
      }
      const redLetters = verseList[0].classList.contains('verse-list-with-red-letters');
      const checked = document.getElementById('redLetterOption').isChecked;
      if (redLetters !== options.redLetters || checked !== options.redLetters) {
        throw new Error(`Requested red-letter setting was not applied (option=${checked}, list=${redLetters}).`);
      }
    }, shot);

    if (shot.tagPanel) {
      await browser.waitUntil(() => browser.execute(options => {
        const button = document.getElementById('tag-panel-button');
        const labels = Array.from(document.querySelectorAll('#tags-content-global .checkbox-tag .cb-label'))
          .map(label => label.textContent.trim());
        return button.classList.contains('active') && options.tags.every(tag => labels.includes(tag));
      }, shot), { timeout: 30000, timeoutMsg: 'Tag panel did not finish loading.' });
    }

    await browser.pause(500);
    await browser.saveScreenshot(shot.output);
    const image = fs.readFileSync(shot.output);
    if (image.length < 24 || !image.subarray(0, 8).equals(Buffer.from([137, 80, 78, 71, 13, 10, 26, 10])) ||
        image.readUInt32BE(16) !== shot.window.width || image.readUInt32BE(20) !== shot.window.height) {
      throw new Error(`Screenshot does not have the requested ${shot.window.width}x${shot.window.height} dimensions.`);
    }
  });
});
