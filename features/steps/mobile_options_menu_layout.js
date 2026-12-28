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

const { Given, When, Then } = require('@wdio/cucumber-framework');
const { assert } = require('chai');

Given('the options menu layout cases cover mobile viewports and safe areas', function() {
  this.optionsMenuLayoutCases = [
    { width: 390, height: 800, classes: 'Android', top: 24, bottom: 12, left: 0, right: 0 },
    { width: 390, height: 800, classes: 'Android fullscreen', top: 24, bottom: 0, left: 0, right: 0 },
    { width: 800, height: 390, classes: 'Android', top: 0, bottom: 12, left: 30, right: 20 },
    { width: 390, height: 800, classes: 'Cordova IOS', top: 24, bottom: 34, left: 0, right: 0 },
    { width: 800, height: 390, classes: 'Cordova IOS', top: 0, bottom: 20, left: 30, right: 20 }
  ];
});

When('the options menu is opened and scrolled in each layout case', async function() {
  this.optionsMenuLayoutResults = await browser.execute(async testCases => {
    const styles = ['css/main.css', 'css/tool_panel.css', 'css/mobile.css']
      .map(path => `<link rel="stylesheet" href="${new URL(path, document.baseURI).href}">`)
      .join('');
    const results = [];

    for (const testCase of testCases) {
      const frame = document.createElement('iframe');
      frame.style.cssText = `position: fixed; left: 0; top: 0; width: ${testCase.width}px; height: ${testCase.height}px; border: 0`;
      frame.srcdoc = `<!doctype html><html style="--safe-area-inset-top: ${testCase.top}px;
        --safe-area-inset-bottom: ${testCase.bottom}px; --safe-area-inset-left: ${testCase.left}px;
        --safe-area-inset-right: ${testCase.right}px"><head>${styles}</head>
        <body class="${testCase.classes}"><div id="app-container">
          <main class="content"><div id="display-options-menu" class="visible"
            style="display: block; top: 100px; left: 100px"><div style="height: 2000px">Settings</div></div></main>
          <panel-buttons style="position: fixed; bottom: ${testCase.bottom}px; left: ${testCase.left}px;
            width: 100%; height: 40px; background: red"></panel-buttons>
        </div></body></html>`;
      const loaded = new Promise(resolve => frame.addEventListener('load', resolve, { once: true }));
      document.body.appendChild(frame);
      try {
        await loaded;
        const doc = frame.contentDocument;
        const menu = doc.getElementById('display-options-menu');
        const rect = menu.getBoundingClientRect();
        const style = getComputedStyle(menu);
        const hit = doc.elementFromPoint(testCase.width / 2, testCase.height - testCase.bottom - 1);
        menu.scrollTop = menu.scrollHeight;
        const scrollable = menu.scrollTop > 0 &&
          Math.abs(menu.scrollTop + menu.clientHeight - menu.scrollHeight) < 1;
        menu.style.display = 'none';
        menu.classList.remove('visible');
        const toolbarRestored = doc.elementFromPoint(testCase.width / 2, testCase.height - testCase.bottom - 1).tagName === 'PANEL-BUTTONS';
        results.push({ top: rect.top, bottom: rect.bottom, left: rect.left, right: rect.right,
          fontSize: parseFloat(style.fontSize), paddingBottom: parseFloat(style.paddingBottom),
          coversToolbar: menu.contains(hit), scrollable, toolbarRestored });
      } finally {
        frame.remove();
      }
    }
    return results;
  }, this.optionsMenuLayoutCases);
});

Then('the options menu fills the available screen with extra bottom padding', function() {
  this.optionsMenuLayoutCases.forEach((testCase, index) => {
    const result = this.optionsMenuLayoutResults[index];
    const message = JSON.stringify(testCase);
    assert.closeTo(result.top, testCase.top, 0.1, message);
    assert.closeTo(result.bottom, testCase.height - testCase.bottom, 0.1, message);
    assert.closeTo(result.left, testCase.left, 0.1, message);
    assert.closeTo(result.right, testCase.width - testCase.right, 0.1, message);
    assert.closeTo(result.paddingBottom / result.fontSize, 2, 0.1, message);
    assert.isTrue(result.coversToolbar, message);
    assert.isTrue(result.scrollable, message);
    assert.isTrue(result.toolbarRestored, message);
  });
});
