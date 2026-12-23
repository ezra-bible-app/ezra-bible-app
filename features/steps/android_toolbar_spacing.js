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
const fs = require('fs');
const path = require('path');

Given('the toolbar layout cases cover mobile window insets and display modes', function() {
  const componentSource = fs.readFileSync(path.join(__dirname, '../../app/frontend/components/tool_panel/panel_buttons.js'), 'utf8');
  const templateMatch = componentSource.match(/const template = html`([\s\S]*?)`;/);
  assert.isNotNull(templateMatch, 'Panel buttons template must be available');

  this.toolbarLayoutTemplate = templateMatch[1];
  this.toolbarLayoutCases = [
    { width: 390, height: 800, classes: 'Android', marker: true, padding: 1 },
    { width: 390, height: 800, classes: 'Android fullscreen', marker: true, padding: 1, equalGaps: true },
    { width: 390, height: 800, classes: 'Android fullscreen', marker: true, padding: 1, equalGaps: true, safeBottom: 0 },
    { width: 450, height: 800, classes: 'Android fullscreen', marker: true, padding: 1, equalGaps: true },
    { width: 451, height: 800, classes: 'Android fullscreen', marker: true, padding: 0.7, equalGaps: true },
    { width: 600, height: 800, classes: 'Android fullscreen', marker: true, padding: 0.7, equalGaps: true },
    { width: 601, height: 800, classes: 'Android fullscreen', marker: true, padding: 0.5, equalGaps: true },
    { width: 390, height: 800, classes: 'Android keyboard-shown', marker: true, padding: 0.5 },
    { width: 390, height: 800, classes: 'Android fullscreen keyboard-shown', marker: true, padding: 0.5 },
    { width: 300, height: 400, classes: 'Android', marker: true, padding: 1 },
    { width: 300, height: 400, classes: 'Android fullscreen', marker: true, padding: 1, equalGaps: true },
    { width: 300, height: 400, classes: 'Android keyboard-shown', marker: true, padding: 0.5 },
    { width: 800, height: 390, classes: 'Android', marker: true, padding: 1 },
    { width: 800, height: 390, classes: 'Android fullscreen', marker: true, padding: 0.5 },
    { width: 800, height: 390, classes: 'Android keyboard-shown', marker: true, padding: 0.5 },
    { width: 700, height: 1100, classes: 'Android', marker: true, padding: 1 },
    { width: 700, height: 1100, classes: 'Android fullscreen', marker: true, padding: 0.5, equalGaps: true },
    { width: 390, height: 800, classes: 'Android', marker: false, padding: 5 },
    { width: 390, height: 800, classes: 'Android fullscreen', marker: false, padding: 4 },
    { width: 390, height: 800, classes: 'iOS fullscreen', marker: false, padding: 4 },
    { width: 390, height: 800, classes: 'Cordova IOS', marker: false, padding: 1, ios: true },
    { width: 390, height: 800, classes: 'Cordova IOS fullscreen', marker: false, padding: 4, ios: true },
    { width: 800, height: 390, classes: 'Cordova IOS', marker: false, padding: 0, ios: true }
  ];
});

When('the toolbar is rendered for each layout case', async function() {
  this.toolbarLayoutResults = await browser.execute(async (testCases, panelTemplate) => {
    const styles = ['css/main.css', 'css/tool_panel.css', 'css/mobile.css']
      .map(path => `<link rel="stylesheet" href="${new URL(path, document.baseURI).href}">`)
      .join('');
    const results = [];

    for (const testCase of testCases) {
      const frame = document.createElement('iframe');
      const safeBottom = testCase.safeBottom ?? 12;
      frame.style.cssText = `position: fixed; left: 0; top: 0; width: ${testCase.width}px; height: ${testCase.height}px; border: 0`;
      frame.srcdoc = `<!doctype html><html class="${testCase.marker ? 'android-window-insets' : ''}"
        style="--safe-area-inset-top: 24px; --safe-area-inset-bottom: ${safeBottom}px">
        <head>${styles}</head>
        <body class="${testCase.classes}">
          <div id="main-content" style="display:block"><div id="app-container"><main class="content"></main><panel-buttons><button>Toolbar</button></panel-buttons></div></div>
        </body></html>`;
      const loaded = new Promise(resolve => frame.addEventListener('load', resolve, { once: true }));
      document.body.appendChild(frame);
      try {
        await loaded;
        const doc = frame.contentDocument;
        const container = doc.getElementById('app-container');
        const panel = doc.querySelector('panel-buttons');
        panel.attachShadow({ mode: 'open' }).innerHTML = panelTemplate;
        const stylesheet = panel.shadowRoot.querySelector('link');
        if (!stylesheet.sheet) {
          await new Promise((resolve, reject) => {
            stylesheet.onload = resolve;
            stylesheet.onerror = reject;
          });
        }
        const computed = frame.contentWindow.getComputedStyle(container);
        results.push({
          padding: parseFloat(computed.paddingBottom) / parseFloat(computed.fontSize),
          bodyPosition: frame.contentWindow.getComputedStyle(doc.body).position,
          top: container.getBoundingClientRect().top,
          bottomGap: testCase.height - container.getBoundingClientRect().bottom,
          topGap: panel.querySelector('button').getBoundingClientRect().top - doc.querySelector('main').getBoundingClientRect().bottom,
          toolbarGap: container.getBoundingClientRect().bottom - panel.querySelector('button').getBoundingClientRect().bottom
        });
      } finally {
        frame.remove();
      }
    }
    return results;
  }, this.toolbarLayoutCases, this.toolbarLayoutTemplate);
});

Then('toolbar spacing matches the window insets and display mode', function() {
  this.toolbarLayoutCases.forEach((testCase, index) => {
    assert.closeTo(this.toolbarLayoutResults[index].padding, testCase.padding, 0.01, JSON.stringify(testCase));
    if (testCase.marker) {
      assert.closeTo(this.toolbarLayoutResults[index].bottomGap, testCase.safeBottom ?? 12, 0.1, JSON.stringify(testCase));
      if (testCase.equalGaps) {
        assert.closeTo(this.toolbarLayoutResults[index].toolbarGap, this.toolbarLayoutResults[index].topGap, 1, JSON.stringify(testCase));
      }
    }
    if (testCase.ios) {
      assert.strictEqual(this.toolbarLayoutResults[index].bodyPosition, 'fixed', JSON.stringify(testCase));
      assert.closeTo(this.toolbarLayoutResults[index].top, 24, 0.1, JSON.stringify(testCase));
      assert.closeTo(this.toolbarLayoutResults[index].bottomGap, testCase.safeBottom ?? 12, 0.1, JSON.stringify(testCase));
    }
  });
});
