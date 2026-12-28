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

async function setOption(id, enabled) {
  await browser.execute(async (optionId, state) => {
    const option = document.getElementById(optionId);
    const checkbox = option.querySelector('input');
    if (checkbox.checked !== state) {
      await new Promise(resolve => {
        option.addEventListener('optionChanged', resolve, { once: true });
        checkbox.click();
      });
    }
  }, id, enabled);
  await browser.waitUntil(() => browser.execute((optionId, state) => {
    return document.getElementById(optionId).isChecked === state;
  }, id, enabled), { timeout: 10000 });
}

Before('@inline-book-menu', async function() {
  this.inlineMenuState = await browser.execute(() => ({
    enabled: app_controller.optionsMenu._bookMenuInEmptyTabsOption.isChecked,
    navigation: app_controller.optionsMenu._bookChapterNavOption.isChecked,
    selectChapter: app_controller.optionsMenu._selectChapterBeforeLoadingOption.isChecked,
    tabs: app_controller.tab_controller.getAllTabs().map(tab => tab.elementId),
    selectedTab: app_controller.tab_controller.getTab().elementId
  }));
});

After({ tags: '@inline-book-menu', timeout: 60000 }, async function() {
  if (!this.inlineMenuState) {
    return;
  }
  if (this.mockRecentPassages) {
    await browser.execute(() => {
      ipcSettings.get = window.originalRecentPassagesGet;
      delete window.originalRecentPassagesGet;
    });
  }
  await browser.waitUntil(() => browser.execute(() => app_controller.tab_controller.tabOperationsEnabled), { timeout: 50000 });
  await setOption('showBookMenuInEmptyTabsOption', this.inlineMenuState.enabled);
  await setOption('showBookChapterNavigationOption', this.inlineMenuState.navigation);
  await setOption('selectChapterBeforeLoadingOption', this.inlineMenuState.selectChapter);
  await browser.execute((originalTabs, selectedTab) => {
    const controller = app_controller.tab_controller;
    app_controller.hideAllMenus();
    for (let index = controller.getTabCount() - 1; index >= 0; index--) {
      if (!originalTabs.includes(controller.getTab(index).elementId)) {
        controller.removeTabByIndex(index);
      }
    }
    const index = controller.getAllTabs().findIndex(tab => tab.elementId === selectedTab);
    if (index >= 0) {
      controller.tabs.tabs('select', index);
    }
  }, this.inlineMenuState.tabs, this.inlineMenuState.selectedTab);
});

Given('the empty tab book menu is {state}', async function(enabled) {
  await setOption('showBookMenuInEmptyTabsOption', enabled);
});

Given('chapter selection before loading is {state}', async function(enabled) {
  await setOption('selectChapterBeforeLoadingOption', enabled);
});

Given('book and chapter navigation is {state}', async function(enabled) {
  await setOption('showBookChapterNavigationOption', enabled);
});

Given('recent passages are available', async function() {
  this.mockRecentPassages = true;
  await browser.execute(() => {
    window.originalRecentPassagesGet = ipcSettings.get;
    ipcSettings.get = function(key, ...args) {
      if (key === 'recentPassages') {
        return Promise.resolve(['Eph 1', 'Gen 1', 'Exod 1']);
      }
      return window.originalRecentPassagesGet.call(this, key, ...args);
    };
  });
});

Given('I open a new empty tab', { timeout: 60000 }, async function() {
  await browser.waitUntil(() => browser.execute(() => app_controller.tab_controller.tabOperationsEnabled), { timeout: 50000 });
  this.previousInlineTabId = this.inlineTabId;
  this.inlineTabId = await browser.execute(async () => {
    const tab = await app_controller.tab_controller.addTab();
    return tab.elementId;
  });
  await browser.waitUntil(() => browser.execute(id => app_controller.tab_controller.getTab().elementId === id, this.inlineTabId));
});

When('I return to the previous empty tab', async function() {
  await browser.execute(id => {
    const controller = app_controller.tab_controller;
    const index = controller.getAllTabs().findIndex(tab => tab.elementId === id);
    controller.tabs.tabs('select', index);
  }, this.previousInlineTabId);
  this.inlineTabId = this.previousInlineTabId;
});

Then('the navigation pane is {state} in that tab', async function(visible) {
  const state = await browser.execute(id => {
    const tab = document.getElementById(id);
    return {
      display: getComputedStyle(tab.querySelector('.navigation-pane')).display,
      noChapterNav: tab.querySelector('.verse-list-frame').classList.contains('no-chapter-nav')
    };
  }, this.inlineTabId);
  assert.equal(state.display !== 'none', visible);
  assert.equal(state.noChapterNav, !visible);
});

Then('the inline book menu is hidden', async function() {
  await browser.waitUntil(() => browser.execute(id => {
    const menu = document.getElementById(id).querySelector('.inline-book-menu');
    return menu.style.display === 'none';
  }, this.inlineTabId));
});

Then('the inline book menu and help text are visible', async function() {
  await browser.waitUntil(() => browser.execute(id => {
    const tab = document.getElementById(id);
    const menu = tab.querySelector('.inline-book-menu');
    return $(menu).is(':visible') && $(menu.querySelector('.book-Gen a')).is(':visible') &&
      $(tab.querySelector('.help-text')).is(':visible');
  }, this.inlineTabId), { timeout: 20000 });
});

Then('the inline book links have transparent borders', async function() {
  const borders = await browser.execute(id => {
    const links = document.getElementById(id).querySelectorAll('.inline-book-menu .book-list-column a');
    return Array.from(links)
      .filter(link => !link.matches(':hover, :focus'))
      .map(link => getComputedStyle(link).borderTopColor);
  }, this.inlineTabId);
  assert.isNotEmpty(borders);
  assert.isTrue(borders.every(color => color === 'rgba(0, 0, 0, 0)'));
});

Then('available inline book links use a pointer cursor', async function() {
  const cursors = await browser.execute(id => {
    const links = document.getElementById(id).querySelectorAll('.inline-book-menu .book-list-column li.book-available a');
    return Array.from(links, link => getComputedStyle(link).cursor);
  }, this.inlineTabId);
  assert.isNotEmpty(cursors);
  assert.isTrue(cursors.every(cursor => cursor === 'pointer'));
});

Then('the inline testament divider is horizontal between the book lists', async function() {
  const layout = await browser.execute(id => {
    const menu = document.getElementById(id).querySelector('.inline-book-menu');
    const oldTestament = menu.querySelector('.ot-books').getBoundingClientRect();
    const newTestament = menu.querySelector('.nt-books');
    const newTestamentRect = newTestament.getBoundingClientRect();
    const style = getComputedStyle(newTestament);
    return {
      oldBottom: oldTestament.bottom,
      newTop: newTestamentRect.top,
      borderTop: style.borderTopWidth,
      borderTopStyle: style.borderTopStyle,
      borderLeftStyle: style.borderLeftStyle
    };
  }, this.inlineTabId);
  assert.isAtMost(layout.oldBottom, layout.newTop);
  assert.isAbove(parseFloat(layout.borderTop), 0);
  assert.strictEqual(layout.borderTopStyle, 'solid');
  assert.strictEqual(layout.borderLeftStyle, 'none');
});

When('I select {bible_book} from the inline book menu', async function(book) {
  await browser.execute((id, bookName) => {
    const link = document.getElementById(id).querySelector(`.inline-book-menu a[book-name="${bookName}"]`);
    link.click();
  }, this.inlineTabId, book);
});

Then('recent passages are displayed horizontally in the tab', async function() {
  await browser.waitUntil(() => browser.execute(id => {
    const menu = document.getElementById(id).querySelector('.inline-book-menu');
    const section = menu.querySelector('.recently-opened-passages');
    const entries = section && section.querySelectorAll('li');
    if (!section || !$(section).is(':visible') || entries.length < 2) {
      return false;
    }
    const first = entries[0].getBoundingClientRect();
    const second = entries[1].getBoundingClientRect();
    const sectionRect = section.getBoundingClientRect();
    const books = menu.querySelector('.ot-books').getBoundingClientRect();
    return second.left >= first.right && Math.abs(first.top - second.top) < 1 &&
      sectionRect.bottom <= books.top && sectionRect.width > sectionRect.height;
  }, this.inlineTabId), { timeout: 20000 });
});

When('I select a recent passage from the inline book menu', async function() {
  await browser.execute(id => {
    document.getElementById(id).querySelector('.inline-book-menu .recent-passage[passage="Gen 1"]').click();
  }, this.inlineTabId);
});

Then('inline chapter selection is visible', async function() {
  await browser.waitUntil(() => browser.execute(id => {
    const tab = document.getElementById(id);
    return $(tab.querySelector('.inline-book-menu.select-chapter .inline-book-chapters a')).is(':visible');
  }, this.inlineTabId));
});

Then('regular chapter selection is visible', async function() {
  await browser.waitUntil(() => browser.execute(() => {
    return $('#book-selection-menu.select-chapter #chapter-list-chapters a').is(':visible');
  }));
});

Then('{word} chapter links retain their styles across themes and screen sizes', async function(context) {
  assert.include(['inline', 'regular'], context);
  const originalWindow = await browser.electron.execute(electron => {
    const window = electron.BrowserWindow.getFocusedWindow();
    return { bounds: window.getBounds(), maximized: window.isMaximized() };
  });
  const originalTheme = await browser.execute(() => document.body.classList.contains('darkmode--activated'));

  try {
    for (const width of [1200, 700]) {
      await browser.electron.execute((electron, windowWidth) => {
        const window = electron.BrowserWindow.getFocusedWindow();
        if (window.isMaximized()) {
          window.unmaximize();
        }
        window.setSize(windowWidth, 900);
      }, width);
      await browser.waitUntil(() => browser.execute(expected => (window.innerWidth <= 850) === (expected <= 850), width));
      for (const dark of [false, true]) {
        const styles = await browser.execute((id, menuContext, isDark) => {
          document.body.classList.toggle('darkmode--activated', isDark);
          const menu = menuContext === 'inline'
            ? document.getElementById(id).querySelector('.inline-book-chapters')
            : document.getElementById('book-selection-menu-chapter-list');
          const list = menu.querySelector('.chapter-list-chapters');
          const link = list.querySelector('a');
          link.blur();
          const rect = link.getBoundingClientRect();
          const normal = getComputedStyle(link);
          const result = {
            viewport: window.innerWidth,
            listDisplay: getComputedStyle(list).display,
            borderColor: normal.borderTopColor,
            cursor: normal.cursor,
            width: rect.width,
            height: rect.height,
            background: normal.backgroundColor
          };
          link.focus();
          const focused = getComputedStyle(link);
          const focusedRect = link.getBoundingClientRect();
          result.focusBackground = focused.backgroundColor;
          result.focusBorderStyle = focused.borderTopStyle;
          result.focusWidth = focusedRect.width;
          result.focusHeight = focusedRect.height;
          link.blur();
          return result;
        }, this.inlineTabId, context, dark);
        assert.strictEqual(styles.viewport <= 850, width <= 850);
        assert.strictEqual(styles.listDisplay, 'flex');
        assert.strictEqual(styles.cursor, 'pointer');
        assert.notStrictEqual(styles.background, styles.focusBackground);
        if (context === 'inline') {
          assert.strictEqual(styles.borderColor, 'rgba(0, 0, 0, 0)');
          assert.strictEqual(styles.focusBorderStyle, 'solid');
          assert.strictEqual(styles.width, styles.focusWidth);
          assert.strictEqual(styles.height, styles.focusHeight);
        } else {
          if (!dark) {
            assert.strictEqual(styles.borderColor, 'rgb(255, 255, 255)');
          }
        }
      }
    }
    const selector = context === 'inline'
      ? `#${this.inlineTabId} .inline-book-chapters .chapter-list-chapters a:last-child`
      : '#book-selection-menu-chapter-list .chapter-list-chapters a:last-child';
    const beforeHover = await browser.execute(linkSelector => {
      const link = document.querySelector(linkSelector);
      const rect = link.getBoundingClientRect();
      return { width: rect.width, height: rect.height };
    }, selector);
    await (await browser.$(selector)).moveTo();
    const hovered = await browser.execute(linkSelector => {
      const link = document.querySelector(linkSelector);
      const rect = link.getBoundingClientRect();
      return {
        matches: link.matches(':hover'),
        width: rect.width,
        height: rect.height,
        borderStyle: getComputedStyle(link).borderTopStyle,
        cursor: getComputedStyle(link).cursor
      };
    }, selector);
    assert.isTrue(hovered.matches);
    assert.strictEqual(hovered.cursor, 'pointer');
    if (context === 'inline') {
      assert.strictEqual(hovered.borderStyle, 'solid');
      assert.strictEqual(hovered.width, beforeHover.width);
      assert.strictEqual(hovered.height, beforeHover.height);
    }
  } finally {
    await browser.execute(dark => document.body.classList.toggle('darkmode--activated', dark), originalTheme);
    await browser.electron.execute((electron, original) => {
      const window = electron.BrowserWindow.getFocusedWindow();
      window.setBounds(original.bounds);
      if (original.maximized) {
        window.maximize();
      }
    }, originalWindow);
  }
});

Then('the inline chapter links keep their size when highlighted', async function() {
  const result = await browser.execute(id => {
    const links = document.getElementById(id).querySelectorAll('.inline-book-chapters .chapter-list-chapters a');
    const plain = links[links.length - 1];
    const highlighted = links[0];
    highlighted.classList.add('current-chapter');
    const box = element => {
      const rect = element.getBoundingClientRect();
      return [rect.width, rect.height];
    };
    const before = box(plain);
    plain.classList.add('current-chapter');
    const after = box(plain);
    plain.classList.remove('current-chapter');
    highlighted.classList.remove('current-chapter');
    return { before, after, highlightedBox: box(highlighted) };
  }, this.inlineTabId);
  assert.deepEqual(result.before, result.after);
});

When('I return to the inline book list', async function() {
  await browser.execute(id => document.getElementById(id).querySelector('.inline-book-chapters .chapter-menu-back-button').click(), this.inlineTabId);
});

When('I select chapter {int} from the inline book menu', async function(chapter) {
  await browser.waitUntil(() => browser.execute(id => {
    return document.getElementById(id).querySelector('.inline-book-menu.select-chapter .inline-book-chapters a') != null;
  }, this.inlineTabId));
  await browser.execute((id, chapterNumber) => {
    document.getElementById(id).querySelectorAll('.inline-book-chapters a')[chapterNumber - 1].click();
  }, this.inlineTabId, chapter);
});

async function verifyBookLoaded(tabId, bookCode, chapter) {
  await browser.waitUntil(() => browser.execute((id, expectedBook, expectedChapter) => {
    const tab = app_controller.tab_controller.getTab();
    const element = document.getElementById(id);
    return tab.elementId === id && tab.getBook() === expectedBook &&
      (expectedChapter == null || tab.getChapter() === expectedChapter) &&
      element.querySelectorAll('.verse-box').length > 0 &&
      element.querySelector('.inline-book-menu').style.display === 'none';
  }, tabId, bookCode, chapter), { timeout: 50000 });
}

Then('Genesis is loaded in that tab and the inline book menu is hidden', { timeout: 60000 }, async function() {
  await verifyBookLoaded(this.inlineTabId, 'Gen', null);
});

Then('Genesis chapter {int} is loaded in that tab and the inline book menu is hidden', { timeout: 60000 }, async function(chapter) {
  await verifyBookLoaded(this.inlineTabId, 'Gen', chapter);
});

When('I open the regular book menu in the current tab', async function() {
  assert.strictEqual(await browser.execute(() => app_controller.tab_controller.getTab().elementId), this.inlineTabId);
  await browser.execute(() => app_controller.book_selection_menu.handleBookMenuClick());
});

Then('the regular book menu is visible', async function() {
  await browser.waitUntil(() => browser.execute(() => app_controller.book_selection_menu.book_menu_is_opened &&
    $(document.getElementById('book-selection-menu')).is(':visible')));
});

Then('the regular book links retain their menu borders', async function() {
  const border = await browser.execute(() => {
    const link = document.querySelector('#book-selection-menu .book-Gen a');
    return getComputedStyle(link).borderTopColor;
  });
  assert.strictEqual(border, 'rgb(255, 255, 255)');
});

Then('the regular testament divider is vertical', async function() {
  const styles = await browser.execute(() => {
    const style = getComputedStyle(document.querySelector('#book-selection-menu .ot-nt-divider'));
    return { top: style.borderTopStyle, left: style.borderLeftStyle };
  });
  assert.strictEqual(styles.top, 'none');
  assert.strictEqual(styles.left, 'solid');
});

When('I select {bible_book} from the regular book menu', async function(book) {
  await browser.execute(bookName => {
    document.querySelector(`#book-selection-menu a[book-name="${bookName}"]`).click();
  }, book);
});

Then('Ephesians is loaded in that tab and the inline book menu is hidden', { timeout: 60000 }, async function() {
  await verifyBookLoaded(this.inlineTabId, 'Eph', null);
});
