/* This file is part of Ezra Bible App.

   Copyright (C) 2026 Ezra Bible App Development Team <contact@ezrabibleapp.net>

   Ezra Bible App is free software: you can redistribute it and/or modify
   it under the terms of the GNU General Public License as published by
   the Free Software Foundation, either version 2 of the License, or
   (at your option) any later version. */

const { Then } = require('@wdio/cucumber-framework');
const { expect } = require('chai');
const appHelper = require('../helpers/app_helper.js');

Then('devotional modules and calendar navigation work independently of dictionaries', async function () {
  const result = await appHelper.getWebClient().execute(async () => {
    const registry = require('./app/frontend/components/tool_panel/tool_panels.js');
    const catalog = require('./app/frontend/components/module_assistant/module_catalog.js');
    const swordModuleHelper = require('./app/frontend/helpers/sword_module_helper.js');
    const panel = registry.getInstance('devotional-panel');
    const original = {
      local: ipcNsi.getAllLocalModules,
      entry: ipcNsi.getRawModuleEntry,
      get: ipcSettings.get,
      reference: panel.referenceBox.handleReferenceClick,
      resolve: swordModuleHelper.getReferencesFromOsisRef,
      renderReferences: panel.referenceBox.renderReferenceVerses,
      xrefs: app_controller.verse_list_popup.currentXrefs,
      date: panel.date,
      following: panel.followToday
    };
    const modules = [
      { name: 'FeatureOnly', description: 'Feature-only devotional marker', hasDailyDevotion: true },
      { name: 'CategoryDev', description: 'Category devotional', category: 'Daily Devotional' },
      { name: 'Dictionary', description: 'Dictionary' }
    ];
    let clickedReference;
    let referenceBible;

    try {
      ipcNsi.getAllLocalModules = async () => modules;
      ipcNsi.getRawModuleEntry = async (module, key) =>
        key === '02.29' ? '<reference osisRef="John.3.16"><span>John 3:16</span></reference>' : undefined;
      ipcSettings.get = async () => 'CategoryDev';
      panel.referenceBox.handleReferenceClick = async event => { clickedReference = event.target.tagName; };
      const devotionals = await catalog.getInstalledModules('DEVOTIONAL');
      const dictionaries = await catalog.getInstalledModules('DICT');
      await panel.refresh();
      panel.date = new Date(2024, 1, 29, 12);
      await panel.render();
      panel.content.querySelector('span').click();
      await new Promise(resolve => setTimeout(resolve, 0));
      panel.referenceBox.handleReferenceClick = original.reference;
      swordModuleHelper.getReferencesFromOsisRef = async bible => {
        referenceBible = bible;
        return ['John 3:16'];
      };
      panel.referenceBox.renderReferenceVerses = async () => {};
      panel.content.querySelector('span').click();
      await new Promise(resolve => setTimeout(resolve, 0));
      const activeBible = app_controller.tab_controller.getTab().getBibleTranslationId();
      const leapEntry = panel.content.textContent;
      panel.changeDay(1);
      await new Promise(resolve => setTimeout(resolve, 0));
      const marchDate = panel.dateInput.value;
      const missing = panel.status.textContent;
      panel.date = new Date(2024, 11, 31, 12);
      panel.changeDay(1);
      await new Promise(resolve => setTimeout(resolve, 0));
      const nextYear = panel.dateInput.value;
      panel.followToday = false;
      panel.checkToday();
      const browsedDate = panel.dateInput.value;
      panel.followToday = true;
      panel.checkToday();
      const followsToday = panel.date.toDateString() === new Date().toDateString();

      return {
        devotionals: devotionals.map(module => module.name).sort(),
        dictionaries: dictionaries.map(module => module.name),
        leapEntry, clickedReference, referenceBible, activeBible, marchDate, missing, nextYear, browsedDate, followsToday
      };
    } finally {
      ipcNsi.getAllLocalModules = original.local;
      ipcNsi.getRawModuleEntry = original.entry;
      ipcSettings.get = original.get;
      panel.referenceBox.handleReferenceClick = original.reference;
      panel.referenceBox.renderReferenceVerses = original.renderReferences;
      swordModuleHelper.getReferencesFromOsisRef = original.resolve;
      app_controller.verse_list_popup.currentXrefs = original.xrefs;
      panel.date = original.date;
      panel.followToday = original.following;
      if (panel.active) await panel.refresh();
    }
  });

  expect(result.devotionals).to.deep.equal(['CategoryDev']);
  expect(result.dictionaries).to.deep.equal(['FeatureOnly', 'Dictionary']);
  expect(result.leapEntry).to.equal('John 3:16');
  expect(result.clickedReference).to.equal('REFERENCE');
  expect(result.referenceBible).to.equal(result.activeBible);
  expect(result.marchDate).to.equal('2024-03-01');
  expect(result.missing).not.to.be.empty;
  expect(result.nextYear).to.equal('2025-01-01');
  expect(result.browsedDate).to.equal('2025-01-01');
  expect(result.followsToday).to.equal(true);
});

Then('devotional title markup is formatted as bold paragraphs', async function () {
  const result = await appHelper.getWebClient().execute(async () => {
    const registry = require('./app/frontend/components/tool_panel/tool_panels.js');
    const panel = registry.getInstance('devotional-panel');
    const original = {
      local: ipcNsi.getAllLocalModules,
      entry: ipcNsi.getRawModuleEntry,
      get: ipcSettings.get,
      reference: panel.referenceBox.handleReferenceClick
    };
    const windowTitle = document.title;
    let clickedReference;

    try {
      ipcNsi.getAllLocalModules = async () => [{ name: 'Reading', description: 'Reading', category: 'Daily Devotional' }];
      ipcNsi.getRawModuleEntry = async () => '<title type="main">Morning &amp; <hi>Evening</hi></title>' +
        '<p>Reading text</p><TITLE>Another heading</TITLE>' +
        '<title><reference osisRef="John.3.16">John 3:16</reference></title>';
      ipcSettings.get = async () => 'Reading';
      panel.referenceBox.handleReferenceClick = async event => { clickedReference = event.target.tagName; };
      await panel.refresh();
      const paragraphs = [...panel.content.querySelectorAll('p > strong')];
      panel.content.querySelector('reference').click();
      await new Promise(resolve => setTimeout(resolve, 0));
      const titleResult = {
        titles: paragraphs.map(paragraph => paragraph.textContent),
        nested: paragraphs[0].querySelector('hi').textContent,
        remainingTitle: !!panel.content.querySelector('title, devotional-title'),
        reading: [...panel.content.querySelectorAll('p')].some(paragraph => paragraph.textContent === 'Reading text'),
        clickedReference,
        unchangedWindowTitle: document.title === windowTitle
      };
      ipcNsi.getRawModuleEntry = async () => '<p>Plain reading</p>';
      await panel.render();
      titleResult.plainReading = panel.content.textContent;

      return titleResult;
    } finally {
      ipcNsi.getAllLocalModules = original.local;
      ipcNsi.getRawModuleEntry = original.entry;
      ipcSettings.get = original.get;
      panel.referenceBox.handleReferenceClick = original.reference;
      if (panel.active) await panel.refresh();
    }
  });

  expect(result.titles).to.deep.equal(['Morning & Evening', 'Another heading', 'John 3:16']);
  expect(result.nested).to.equal('Evening');
  expect(result.remainingTitle).to.equal(false);
  expect(result.reading).to.equal(true);
  expect(result.clickedReference).to.equal('REFERENCE');
  expect(result.unchangedWindowTitle).to.equal(true);
  expect(result.plainReading).to.equal('Plain reading');
});

Then('the devotional copy button copies the reading and handles unavailable content and errors', async function () {
  const result = await appHelper.getWebClient().execute(async () => {
    const registry = require('./app/frontend/components/tool_panel/tool_panels.js');
    const panel = registry.getInstance('devotional-panel');
    const platform = window.electronPlatform;
    const CordovaPlatform = require('./app/frontend/platform/cordova_platform.js');
    const original = {
      local: ipcNsi.getAllLocalModules, entry: ipcNsi.getRawModuleEntry,
      get: ipcSettings.get, copy: platform.copyToClipboard,
      success: uiHelper.showSuccessMessage, error: window.iziToast.error,
      isCordova: platformHelper.isCordova, isElectron: platformHelper.isElectron,
      isAndroid: platformHelper.isAndroid, cordova: window.cordova,
      cordovaPlatform: window.cordovaPlatform
    };
    const copied = [];
    const success = [];
    const errors = [];
    let resolveReading;

    try {
      ipcNsi.getAllLocalModules = async () => [{ name: 'Reading', description: 'Reading & Reflection', category: 'Daily Devotional' }];
      ipcSettings.get = async () => 'Reading';
      ipcNsi.getRawModuleEntry = async () => '<title>Heading</title><p>Reading text</p>';
      platform.copyToClipboard = async (text, html) => { copied.push({ text, html }); };
      uiHelper.showSuccessMessage = message => success.push(message);
      window.iziToast.error = options => errors.push(options.message);
      await panel.refresh();
      const button = panel.copyButton;
      const enabled = !button.disabled;
      const classes = ['fg-button', 'ui-corner-all', 'ui-state-default', 'copy-devotional-button']
        .every(name => button.classList.contains(name));
      const label = button.getAttribute('aria-label');
      button.click();
      await new Promise(resolve => setTimeout(resolve, 0));
      const firstCopy = copied[0];
      const date = document.getElementById('devotional-date-label').textContent;
      ipcNsi.getRawModuleEntry = () => new Promise(resolve => { resolveReading = resolve; });
      const pending = panel.render();
      const loadingDisabled = button.disabled;
      await panel.copyReading();
      resolveReading('');
      await pending;
      const missingDisabled = button.disabled;
      ipcNsi.getRawModuleEntry = async () => '<p>New reading</p>';
      await panel.render();
      platform.copyToClipboard = async () => { throw new Error('Clipboard test failure'); };
      await panel.copyReading();
      let cordovaText;
      window.cordova = { plugins: { clipboard: { copy: (text, resolve) => { cordovaText = text; resolve(); } } } };
      window.cordovaPlatform = new CordovaPlatform();
      platformHelper.isCordova = () => true;
      platformHelper.isElectron = () => false;
      platformHelper.isAndroid = () => true;
      await panel.copyReading();
      window.cordova.plugins.clipboard.copy = (text, resolve, reject) => reject(new Error('Cordova clipboard test failure'));
      await panel.copyReading();
      platformHelper.isCordova = original.isCordova;
      platformHelper.isElectron = original.isElectron;
      platformHelper.isAndroid = original.isAndroid;
      ipcNsi.getAllLocalModules = async () => [];
      await panel.refresh();
      const noModulesDisabled = button.disabled;

      return {
        enabled, classes, label, firstCopy, date, loadingDisabled, missingDisabled, noModulesDisabled,
        copyCount: copied.length, cordovaText, success, errors
      };
    } finally {
      ipcNsi.getAllLocalModules = original.local;
      ipcNsi.getRawModuleEntry = original.entry;
      ipcSettings.get = original.get;
      platform.copyToClipboard = original.copy;
      uiHelper.showSuccessMessage = original.success;
      window.iziToast.error = original.error;
      platformHelper.isCordova = original.isCordova;
      platformHelper.isElectron = original.isElectron;
      platformHelper.isAndroid = original.isAndroid;
      window.cordova = original.cordova;
      window.cordovaPlatform = original.cordovaPlatform;
      if (panel.active) await panel.refresh();
    }
  });

  expect(result.enabled).to.equal(true);
  expect(result.classes).to.equal(true);
  expect(result.label).not.to.be.empty;
  expect(result.firstCopy.text).to.contain('Reading & Reflection - ' + result.date);
  expect(result.firstCopy.text).to.contain('Heading');
  expect(result.firstCopy.text).to.contain('Reading text');
  expect(result.firstCopy.html).to.contain('Reading &amp; Reflection');
  expect(result.firstCopy.html).to.contain('<strong>Heading</strong>');
  expect(result.loadingDisabled).to.equal(true);
  expect(result.missingDisabled).to.equal(true);
  expect(result.noModulesDisabled).to.equal(true);
  expect(result.copyCount).to.equal(1);
  expect(result.cordovaText).to.contain('New reading');
  expect(result.success).to.have.lengthOf(2);
  expect(result.errors).to.have.lengthOf(2);
});

Then('the devotional reading uses the same configured font as the dictionary', async function () {
  const result = await appHelper.getWebClient().execute(async () => {
    const typeface = require('./app/frontend/components/type_face_settings.js');
    const fontSelect = document.getElementById('font-family-select');
    const systemSelect = document.getElementById('system-font-select');
    const content = document.getElementById('devotional-content');
    const dictionary = document.getElementById('dictionary-panel-content');
    const original = {
      font: fontSelect.value, system: systemSelect.value, set: ipcSettings.set,
      styles: [
        'text-font', 'sample-text-font', 'user-content-text-font', 'user-content-sample-text-font',
        'tag-text-font', 'tag-sample-text-font'
      ].map(id => {
        const sheet = document.getElementById(id).sheet;
        return { sheet, rules: [...sheet.cssRules].map(rule => rule.cssText) };
      })
    };
    const customOption = document.createElement('option');
    customOption.value = 'Courier New';
    customOption.textContent = 'Courier New';
    systemSelect.append(customOption);

    try {
      ipcSettings.set = async () => {};
      const results = [];

      for (const font of ['serif', 'custom', 'sans-serif']) {
        typeface.showTypeFaceSettingsDialog();
        fontSelect.value = font;
        systemSelect.value = 'Courier New';
        const closed = new Promise(resolve => $('#config-typeface-box').one('dialogclose', resolve));
        const save = [...document.querySelectorAll('.config-typeface-dialog .ui-dialog-buttonpane button')]
          .find(button => button.textContent.trim() === i18n.t('general.save'));
        if (!save) throw new Error('Typeface save button not found');
        save.click();
        await closed;
        results.push({ devotional: getComputedStyle(content).fontFamily, dictionary: getComputedStyle(dictionary).fontFamily });
      }

      return results;
    } finally {
      ipcSettings.set = original.set;
      fontSelect.value = original.font;
      systemSelect.value = original.system;
      customOption.remove();

      original.styles.forEach(({ sheet, rules }) => {
        while (sheet.cssRules.length) sheet.deleteRule(0);
        rules.forEach(rule => sheet.insertRule(rule, sheet.cssRules.length));
      });
    }
  });

  result.forEach(font => expect(font.devotional).to.equal(font.dictionary));

  expect(result[0].devotional).to.equal('serif');
  expect(result[1].devotional).to.include('Courier New');
  expect(result[2].devotional).not.to.equal('serif');
});

Then('the devotional module selector and information button work like the dictionary controls', async function () {
  const result = await appHelper.getWebClient().execute(async () => {
    const registry = require('./app/frontend/components/tool_panel/tool_panels.js');
    const panel = registry.getInstance('devotional-panel');
    const buttons = document.getElementById('panel-buttons');
    const original = {
      local: ipcNsi.getAllLocalModules,
      entry: ipcNsi.getRawModuleEntry,
      get: ipcSettings.get,
      set: ipcSettings.set,
      info: app_controller.info_popup.showAppInfo,
      mobile: platformHelper.isMobile,
      panel: buttons.activePanel,
      enabled: document.documentElement.classList.contains('feature-ezraDailyDevotional')
    };
    let modules = [
      { name: 'First', description: 'First devotional', category: 'Daily Devotional' },
      { name: 'Second', description: 'Second devotional', category: 'Daily Devotional' }
    ];
    let saved = 'First';
    let infoModule;

    try {
      ipcNsi.getAllLocalModules = async () => modules;
      ipcNsi.getRawModuleEntry = async module => `<p>${module}</p>`;
      ipcSettings.get = async () => saved;
      ipcSettings.set = async (key, value) => { saved = value; };
      app_controller.info_popup.showAppInfo = module => { infoModule = module; };
      platformHelper.isMobile = () => false;
      document.documentElement.classList.add('feature-ezraDailyDevotional');
      await new Promise(resolve => setTimeout(resolve, 0));
      await registry.transition;
      await buttons._updatePanels('devotional-panel', false);
      await new Promise(resolve => setTimeout(resolve, 0));
      await panel.refresh();
      const widget = document.getElementById('devotional-module-button');
      const menu = document.getElementById('devotional-module-menu');
      const row = document.querySelector('.devotional-module-controls');
      const previousWidth = row.style.width;

      const layouts = [200, 400, 600].map(width => {
        row.style.width = `${width}px`;
        $(panel.select).selectmenu('open');
        const rowBox = row.getBoundingClientRect();
        const buttonBox = widget.getBoundingClientRect();
        const infoBox = document.getElementById('devotional-info').getBoundingClientRect();
        const menuBox = menu.getBoundingClientRect();
        $(panel.select).selectmenu('close');
        return {
          width: buttonBox.width,
          remainingSpace: rowBox.right - infoBox.right,
          sameRow: Math.abs(buttonBox.top - infoBox.top),
          menuWidth: menuBox.width,
          menuAlignment: Math.abs(buttonBox.left - menuBox.left)
        };
      });


      row.style.width = previousWidth;
      const desktopItems = [...menu.querySelectorAll('li')].map(item => item.textContent.trim());
      const info = document.getElementById('devotional-info');
      const dictionaryInfo = document.getElementById('dictionary-panel-info-button');
      const styles = element => {
        const style = getComputedStyle(element);
        return {
          padding: style.padding, border: style.border, boxSizing: style.boxSizing,
          fontSize: style.fontSize, fontFamily: style.fontFamily, lineHeight: style.lineHeight,
          color: style.color, backgroundColor: style.backgroundColor
        };
      };
      const infoStyles = [styles(info), styles(dictionaryInfo)];
      menu.querySelectorAll('li')[1].dispatchEvent(new MouseEvent('mouseup', { bubbles: true }));
      await new Promise(resolve => setTimeout(resolve, 50));
      info.click();
      const selected = panel.select.value;
      const reading = panel.content.textContent;
      const selectedLabel = widget.textContent.trim();
      modules = [];
      await panel.refresh();
      const hiddenWhenEmpty = document.getElementById('devotional-controls').classList.contains('hidden');
      modules = [{ name: 'Third', description: 'Third devotional', category: 'Daily Devotional' }];
      $(panel.select).selectmenu('destroy');
      platformHelper.isMobile = () => true;
      await panel.refresh();
      const mobileWidget = document.getElementById('devotional-module-button');
      const mobileMenu = document.getElementById('devotional-module-menu');
      return {
        layouts, desktopItems, infoStyles, selected, saved, reading, selectedLabel, infoModule, hiddenWhenEmpty,
        restored: !document.getElementById('devotional-controls').classList.contains('hidden'),
        mobileItems: [...mobileMenu.querySelectorAll('li')].map(item => item.textContent.trim()),
        mobileLabel: mobileWidget.textContent.trim(),
        accessibleName: mobileWidget.getAttribute('aria-label'),
        expectedName: `${i18n.t('devotional-panel.module')}: Third`,
        visibleLabel: !!document.querySelector('label[for="devotional-module"]')
      };
    } finally {
      if ($(panel.select).data('selectmenu')) $(panel.select).selectmenu('destroy');
      ipcNsi.getAllLocalModules = original.local;
      ipcNsi.getRawModuleEntry = original.entry;
      ipcSettings.get = original.get;
      ipcSettings.set = original.set;
      app_controller.info_popup.showAppInfo = original.info;
      platformHelper.isMobile = original.mobile;
      if (panel.active) await panel.refresh();

      if (original.panel && original.panel !== 'devotional-panel') {
        await buttons._updatePanels(original.panel, false);
      }

      document.documentElement.classList.toggle('feature-ezraDailyDevotional', original.enabled);
      await new Promise(resolve => setTimeout(resolve, 0));
      await registry.transition;
    }
  });

  expect(result.layouts[1].width).to.be.greaterThan(300);
  expect(result.layouts[2].width).to.be.greaterThan(result.layouts[1].width);
  result.layouts.forEach(layout => {
    expect(layout.remainingSpace).to.be.closeTo(0, 1);
    expect(layout.sameRow).to.be.lessThan(5);
    expect(layout.menuWidth).to.be.closeTo(layout.width, 2);
    expect(layout.menuAlignment).to.be.lessThan(3);
  });

  expect(result.desktopItems).to.deep.equal(['First devotional', 'Second devotional']);
  expect(result.infoStyles[0]).to.deep.equal(result.infoStyles[1]);
  expect(result.selected).to.equal('Second');
  expect(result.saved).to.equal('Second');
  expect(result.selectedLabel).to.equal('Second devotional');
  expect(result.reading).to.equal('Second');
  expect(result.infoModule).to.equal('Second');
  expect(result.hiddenWhenEmpty).to.equal(true);
  expect(result.restored).to.equal(true);
  expect(result.mobileItems).to.deep.equal(['Third']);
  expect(result.mobileLabel).to.equal('Third');
  expect(result.accessibleName).to.equal(result.expectedName);
  expect(result.visibleLabel).to.equal(false);
});

Then('devotional date buttons use application button styling and navigate dates', async function () {
  const result = await appHelper.getWebClient().execute(async () => {
    const toolPanels = require('./app/frontend/components/tool_panel/tool_panels.js');
    const panel = toolPanels.getInstance('devotional-panel');
    const previous = { entry: ipcNsi.getRawModuleEntry, date: panel.date, following: panel.followToday };

    try {
      ipcNsi.getRawModuleEntry = async () => '<p>Reading</p>';
      const buttons = ['devotional-previous', 'devotional-next', 'devotional-today']
        .map(id => document.getElementById(id));
      const configured = buttons.map(button =>
        ['fg-button', 'ui-corner-all', 'ui-state-default', 'events-configured'].every(name => button.classList.contains(name))
      );
      buttons[0].dispatchEvent(new MouseEvent('mouseover', { bubbles: true }));
      const hover = buttons[0].classList.contains('ui-state-hover');
      buttons[0].dispatchEvent(new MouseEvent('mouseout', { bubbles: true }));
      buttons[0].dispatchEvent(new MouseEvent('mousedown', { bubbles: true }));
      const active = buttons[0].classList.contains('ui-state-active');
      buttons[0].dispatchEvent(new MouseEvent('mouseup', { bubbles: true }));
      panel.date = new Date(2024, 1, 29, 12);
      buttons[0].click();
      const previousDate = panel.date.toDateString();
      buttons[1].click();
      const nextDate = panel.date.toDateString();
      buttons[2].click();
      const today = panel.date.toDateString() === new Date().toDateString();
      await new Promise(resolve => setTimeout(resolve, 0));

      return {
        configured, hover, active, previousDate, nextDate, today,
        expectedPrevious: new Date(2024, 1, 28, 12).toDateString(),
        expectedNext: new Date(2024, 1, 29, 12).toDateString(),
        previousLabel: buttons[0].getAttribute('aria-label'),
        nextLabel: buttons[1].getAttribute('aria-label'),
        todayLabel: buttons[2].textContent
      };
    } finally {
      ipcNsi.getRawModuleEntry = previous.entry;
      panel.date = previous.date;
      panel.followToday = previous.following;
      if (panel.active) await panel.refresh();
    }
  });

  expect(result.configured).to.deep.equal([true, true, true]);
  expect(result.hover).to.equal(true);
  expect(result.active).to.equal(true);
  expect(result.previousDate).to.equal(result.expectedPrevious);
  expect(result.nextDate).to.equal(result.expectedNext);
  expect(result.today).to.equal(true);
  expect(result.previousLabel).not.to.be.empty;
  expect(result.nextLabel).not.to.be.empty;
  expect(result.todayLabel).not.to.be.empty;
});

Then('arrow keys navigate devotional dates without changing the selected module', async function () {
  const result = await appHelper.getWebClient().execute(async () => {
    const registry = require('./app/frontend/components/tool_panel/tool_panels.js');
    const panel = registry.getInstance('devotional-panel');
    const buttons = document.getElementById('panel-buttons');
    const previous = {
      local: ipcNsi.getAllLocalModules, entry: ipcNsi.getRawModuleEntry,
      get: ipcSettings.get, set: ipcSettings.set,
      panel: buttons.activePanel, date: panel.date, following: panel.followToday,
      enabled: document.documentElement.classList.contains('feature-ezraDailyDevotional')
    };
    let modules = [
      { name: 'First', description: 'First devotional', category: 'Daily Devotional' },
      { name: 'Second', description: 'Second devotional', category: 'Daily Devotional' }
    ];
    let saved = 'First';
    const press = (element, key, options = {}) => {
      element.focus();
      const event = new KeyboardEvent('keydown', {
        key, keyCode: key === 'ArrowLeft' ? 37 : 39, bubbles: true, cancelable: true, ...options
      });
      element.dispatchEvent(event);
      return event.defaultPrevented;
    };

    try {
      ipcNsi.getAllLocalModules = async () => modules;
      ipcNsi.getRawModuleEntry = async (module, key) => `<p>${module} ${key}</p>`;
      ipcSettings.get = async () => saved;
      ipcSettings.set = async (key, value) => { saved = value; };
      document.documentElement.classList.add('feature-ezraDailyDevotional');
      await new Promise(resolve => setTimeout(resolve, 0));
      await registry.transition;
      await buttons._updatePanels('devotional-panel', false);
      await panel.refresh();
      const selectMenu = $(panel.select).data('selectmenu');
      const widget = document.getElementById('devotional-module-button');
      $(panel.select).selectmenu('value', 'Second');
      await new Promise(resolve => setTimeout(resolve, 0));
      panel.date = new Date(2024, 2, 1, 12);
      const selectorPrevented = press(widget, 'ArrowLeft');
      await new Promise(resolve => setTimeout(resolve, 0));
      const afterSelector = { date: panel.dateInput.value, module: panel.select.value, reading: panel.content.textContent };
      const panelPrevented = press(panel.panel, 'ArrowRight');
      await new Promise(resolve => setTimeout(resolve, 0));
      const afterPanel = { date: panel.dateInput.value, module: panel.select.value, reading: panel.content.textContent };
      const savedAfterNavigation = saved;
      const inputPrevented = press(panel.dateInput, 'ArrowLeft');
      const modifierPrevented = press(panel.panel, 'ArrowLeft', { altKey: true });
      const unchangedDate = panel.dateInput.value;
      $(panel.select).selectmenu('open');
      const menuOpen = selectMenu.isOpen;
      const openPrevented = press(widget, 'ArrowLeft');
      const openDate = panel.dateInput.value;
      $(panel.select).selectmenu('close');
      await new Promise(resolve => setTimeout(resolve, 0));
      modules = [];
      await panel.refresh();
      const emptyDate = panel.date.toDateString();
      press(panel.panel, 'ArrowRight');
      return {
        selectorPrevented, panelPrevented, afterSelector, afterPanel, savedAfterNavigation, inputPrevented,
        modifierPrevented, unchangedDate, menuOpen, openPrevented, openDate,
        emptyDate, afterEmpty: panel.date.toDateString()
      };
    } finally {
      ipcNsi.getAllLocalModules = previous.local;
      ipcNsi.getRawModuleEntry = previous.entry;
      ipcSettings.get = previous.get;
      ipcSettings.set = previous.set;
      panel.date = previous.date;
      panel.followToday = previous.following;
      if (panel.active) await panel.refresh();

      if (previous.panel && previous.panel !== 'devotional-panel') {
        await buttons._updatePanels(previous.panel, false);
      }

      document.documentElement.classList.toggle('feature-ezraDailyDevotional', previous.enabled);
      await new Promise(resolve => setTimeout(resolve, 0));
      await registry.transition;
    }
  });

  expect(result.selectorPrevented).to.equal(true);
  expect(result.panelPrevented).to.equal(true);
  expect(result.afterSelector).to.deep.equal({ date: '2024-02-29', module: 'Second', reading: 'Second 02.29' });
  expect(result.afterPanel).to.deep.equal({ date: '2024-03-01', module: 'Second', reading: 'Second 03.01' });
  expect(result.savedAfterNavigation).to.equal('Second');
  expect(result.inputPrevented).to.equal(false);
  expect(result.modifierPrevented).to.equal(false);
  expect(result.unchangedDate).to.equal('2024-03-01');
  expect(result.menuOpen).to.equal(true);
  expect(result.openDate).to.equal('2024-03-01');
  expect(result.afterEmpty).to.equal(result.emptyDate);
});

Then('the devotional feature controls its panel and assistant without interrupting an installation', async function () {
  const result = await appHelper.getWebClient().execute(async () => {
    const registry = require('./app/frontend/components/tool_panel/tool_panels.js');
    const controller = require('./app/frontend/components/module_assistant/assistant_controller.js');
    const root = document.documentElement;
    const previousClass = root.classList.contains('feature-ezraDailyDevotional');
    const originalLocal = ipcNsi.getAllLocalModules;
    const assistant = document.querySelector('module-assistant');
    const dialog = $('#module-settings-assistant');
    const settle = async () => {
      await new Promise(resolve => setTimeout(resolve, 0));
      await registry.transition;
    };

    try {
      ipcNsi.getAllLocalModules = async () => [
        { name: 'Reading', description: 'Reading', category: 'Daily Devotional' },
        { name: 'Dictionary', description: 'Dictionary' }
      ];
      root.classList.remove('feature-ezraDailyDevotional');
      await settle();
      const initiallyHidden = !registry.isEnabled('devotional-panel');
      root.classList.add('feature-ezraDailyDevotional');
      await settle();
      const enabled = registry.isEnabled('devotional-panel');
      await assistant.openAssistant('DEVOTIONAL');
      const filtered = controller.get('installedModules').map(module => module.name);
      const other = controller.get('otherDictionaryModules').map(module => module.name);
      controller.setInstallInProgress();
      root.classList.remove('feature-ezraDailyDevotional');
      await settle();
      const remainsOpen = dialog.dialog('isOpen');
      controller.setInstallDone();
      await settle();
      return { initiallyHidden, enabled, filtered, other, remainsOpen, closed: !dialog.dialog('isOpen') };
    } finally {
      if (dialog.hasClass('ui-dialog-content') && dialog.dialog('isOpen')) dialog.dialog('close');

      ipcNsi.getAllLocalModules = originalLocal;
      controller.setInstallDone();
      root.classList.toggle('feature-ezraDailyDevotional', previousClass);
      await settle();
    }
  });

  expect(result.initiallyHidden).to.equal(true);
  expect(result.enabled).to.equal(true);
  expect(result.filtered).to.deep.equal(['Reading']);
  expect(result.other).to.deep.equal(['Dictionary']);
  expect(result.remainsOpen).to.equal(true);
  expect(result.closed).to.equal(true);
});

Then('devotional chapter references expand using the active translation', async function () {
  const result = await appHelper.getWebClient().execute(async () => {
    const toolPanels = require('./app/frontend/components/tool_panel/tool_panels.js');
    const panel = toolPanels.getInstance('devotional-panel');
    const popup = app_controller.verse_list_popup;
    const original = {
      init: popup.initCurrentCommentaryDictXrefs,
      open: popup.openVerseListPopup,
      verses: popup.currentXrefs,
      count: ipcNsi.getChapterVerseCount
    };
    let query;
    let opened;

    try {
      popup.initCurrentCommentaryDictXrefs = async () => { popup.currentXrefs = ['Gen.1', 'John.3.16']; };
      popup.openVerseListPopup = async () => { opened = [...popup.currentXrefs]; };
      ipcNsi.getChapterVerseCount = async (...args) => { query = args; return 3; };
      await panel.referenceBox.handleReferenceClick({ preventDefault() {}, stopPropagation() {} }, false, true);

      return { query, opened, activeBible: app_controller.tab_controller.getTab().getBibleTranslationId() };
    } finally {
      popup.initCurrentCommentaryDictXrefs = original.init;
      popup.openVerseListPopup = original.open;
      popup.currentXrefs = original.verses;
      ipcNsi.getChapterVerseCount = original.count;
    }
  });

  expect(result.query).to.deep.equal([result.activeBible, 'Gen', 1]);
  expect(result.opened).to.deep.equal(['Gen.1.1', 'Gen.1.2', 'Gen.1.3', 'John.3.16']);
});

Then('a full-chapter devotional link opens the chapter in a new tab', async function () {
  const result = await appHelper.getWebClient().execute(async () => {
    const toolPanels = require('./app/frontend/components/tool_panel/tool_panels.js');
    const panel = toolPanels.getInstance('devotional-panel');
    const tabController = app_controller.tab_controller;
    const originalOption = app_controller.optionsMenu._verseListNewTabOption;
    const originalTab = tabController.getTab();
    const originalTabIndex = tabController.getSelectedTabIndex();
    const originalTabCount = tabController.getAllTabs().length;
    const moduleContainer = document.createElement('div');
    const references = [
      { osisRef: 'Zechariah.12', book: 'Zec', chapter: 12 },
      { osisRef: 'Revelation.14', book: 'Rev', chapter: 14 }
    ];

    try {
      app_controller.optionsMenu._verseListNewTabOption = { isChecked: true };
      moduleContainer.classList.add('sword-module');
      moduleContainer.setAttribute('module', 'BibleCompanion');
      moduleContainer.setAttribute('module-context', 'BibleCompanion – today');
      document.body.append(moduleContainer);

      const openedBooks = [];
      for (const referenceData of references) {
        const reference = document.createElement('reference');
        reference.setAttribute('osisref', referenceData.osisRef);
        reference.textContent = referenceData.osisRef;
        moduleContainer.append(reference);
        await panel.openReference(reference);

        const openedTab = tabController.getTab();
        openedBooks.push({
          translation: openedTab.getBibleTranslationId(),
          textType: openedTab.getTextType(),
          book: openedTab.getBook(),
          chapter: openedTab.getChapter(),
          hasVerses: document.querySelectorAll(`#${openedTab.elementId} .verse-box`).length > 0
        });
      }

      return {
        originalTabCount,
        tabCount: tabController.getAllTabs().length,
        openedBooks
      };
    } finally {
      app_controller.optionsMenu._verseListNewTabOption = originalOption;
      moduleContainer.remove();

      while (tabController.getAllTabs().length > originalTabCount) {
        tabController.selectTab(originalTabIndex, false);
        await tabController.waitForTabShow(originalTab);
        tabController.removeTabByIndex(tabController.getAllTabs().length - 1);
      }

      if (tabController.getTab() !== originalTab) {
        tabController.selectTab(originalTabIndex, false);
        await tabController.waitForTabShow(originalTab);
      }
    }
  });

  expect(result.tabCount).to.equal(result.originalTabCount + 2);
  expect(result.openedBooks.map(({ textType, book, chapter, hasVerses }) => [textType, book, chapter, hasVerses])).to.deep.equal([
    ['book', 'Zech', 12, true],
    ['book', 'Rev', 14, true]
  ]);
  expect(result.openedBooks[0].translation).not.to.be.empty;
  expect(result.openedBooks[1].translation).to.equal(result.openedBooks[0].translation);
});

Then('a multi-chapter devotional link opens its first chapter in a new tab', async function () {
  const result = await appHelper.getWebClient().execute(async () => {
    const toolPanels = require('./app/frontend/components/tool_panel/tool_panels.js');
    const panel = toolPanels.getInstance('devotional-panel');
    const popup = app_controller.verse_list_popup;
    const original = {
      option: app_controller.optionsMenu._verseListNewTabOption,
      init: popup.initCurrentCommentaryDictXrefs,
      referenceClick: panel.referenceBox.handleReferenceClick,
      openChapter: panel.openChapterInNewTab,
      xrefs: popup.currentXrefs
    };
    let openedChapter;
    let referenceClickCount = 0;

    try {
      app_controller.optionsMenu._verseListNewTabOption = { isChecked: true };
      popup.initCurrentCommentaryDictXrefs = async () => {
        popup.currentXrefs = ['Gen.1.31', 'Gen.2.1', 'Gen.2.2', 'Gen.3.1'];
      };
      panel.referenceBox.handleReferenceClick = async () => { referenceClickCount++; };
      panel.openChapterInNewTab = async (bookCode, chapter) => { openedChapter = [bookCode, chapter]; };

      await panel.openReference(document.createElement('reference'));

      return { openedChapter, referenceClickCount };
    } finally {
      app_controller.optionsMenu._verseListNewTabOption = original.option;
      popup.initCurrentCommentaryDictXrefs = original.init;
      panel.referenceBox.handleReferenceClick = original.referenceClick;
      panel.openChapterInNewTab = original.openChapter;
      popup.currentXrefs = original.xrefs;
    }
  });

  expect(result.openedChapter).to.deep.equal(['Gen', 1]);
  expect(result.referenceClickCount).to.equal(0);
});

Then('a failed devotional removal is not reported as successful', async function () {
  const result = await appHelper.getWebClient().execute(async () => {
    const eventController = require('./app/frontend/controllers/event_controller.js');
    const originalLocal = ipcNsi.getLocalModule;
    const originalUninstall = ipcNsi.uninstallModule;
    const step = document.createElement('step-remove');
    let notified = false;
    const subscription = eventController.subscribe('on-devotional-removed', () => { notified = true; });
    document.body.appendChild(step);

    try {
      ipcNsi.getLocalModule = async () => ({ description: 'Reading' });
      ipcNsi.uninstallModule = async () => -1;
      await step._uninstallModule('Reading');

      return { status: step.querySelector('.removal-status').textContent, notified };
    } finally {
      subscription.remove();
      ipcNsi.getLocalModule = originalLocal;
      ipcNsi.uninstallModule = originalUninstall;
      step.remove();
    }
  });

  expect(result.status).to.equal('Removal failed.');
  expect(result.notified).to.equal(false);
});

Then('the devotional reading remains visible in desktop and portrait layouts', async function () {
  const result = await appHelper.getWebClient().execute(async () => {
    const registry = require('./app/frontend/components/tool_panel/tool_panels.js');
    const panel = registry.getInstance('devotional-panel');
    const buttons = document.getElementById('panel-buttons');
    const previous = {
      width: window.outerWidth, height: window.outerHeight, panel: buttons.activePanel,
      enabled: document.documentElement.classList.contains('feature-ezraDailyDevotional'),
      local: ipcNsi.getAllLocalModules, entry: ipcNsi.getRawModuleEntry,
      get: ipcSettings.get
    };

    try {
      ipcNsi.getAllLocalModules = async () => [{ name: 'Reading', description: 'Reading', category: 'Daily Devotional' }];
      ipcNsi.getRawModuleEntry = async () => '<p>Reading</p>';
      ipcSettings.get = async () => 'Reading';
      document.documentElement.classList.add('feature-ezraDailyDevotional');
      await new Promise(resolve => setTimeout(resolve, 0));
      await registry.transition;
      await buttons._updatePanels('devotional-panel', false);
      await panel.refresh();
      const measurements = [];

      for (const [width, height] of [[1280, 800], [390, 800]]) {
        window.resizeTo(width, height);
        await new Promise(resolve => setTimeout(resolve, 300));
        const section = panel.panel.getBoundingClientRect();
        const content = panel.content.getBoundingClientRect();
        const main = document.getElementById('devotional-panel-main');
        const mainBox = main.getBoundingClientRect();
        const mainStyle = getComputedStyle(main);
        const contentStyle = getComputedStyle(panel.content);
        const reading = panel.content.querySelector('p').getBoundingClientRect();
        const row = document.querySelector('.devotional-module-controls').getBoundingClientRect();
        const controls = document.getElementById('devotional-controls').getBoundingClientRect();
        const dateControls = document.querySelector('.devotional-date-controls').getBoundingClientRect();
        const header = panel.panel.querySelector('.ui-accordion-header').getBoundingClientRect();
        const dateLabel = document.getElementById('devotional-date-label').getBoundingClientRect();
        const copyButton = document.getElementById('devotional-copy').getBoundingClientRect();
        const todayButton = document.getElementById('devotional-today').getBoundingClientRect();
        const previousButton = document.getElementById('devotional-previous').getBoundingClientRect();
        const dateInput = document.getElementById('devotional-date').getBoundingClientRect();
        const fontSize = parseFloat(getComputedStyle(document.getElementById('devotional-controls')).fontSize);
        const selector = document.getElementById('devotional-module-button').getBoundingClientRect();
        const info = document.getElementById('devotional-info').getBoundingClientRect();

        measurements.push({
          width: window.innerWidth, height: window.innerHeight,
          inset: content.left - section.left,
          contentHeight: content.height, overflow: content.bottom - section.bottom,
          selectorWidth: selector.width, rowWidth: row.width,
          infoInset: row.right - info.right, verticalOffset: Math.abs(selector.top - info.top),
          topGap: (row.top - controls.top) / fontSize,
          moduleGap: (dateControls.top - row.bottom) / fontSize,
          labelInHeader: dateLabel.top >= header.top && dateLabel.bottom <= header.bottom,
          dateSeparator: getComputedStyle(document.getElementById('devotional-date-label'), '::before').content,
          copyAfterToday: copyButton.top > todayButton.top || copyButton.left >= todayButton.right,
          copyInControls: copyButton.right <= dateControls.right + 1 && copyButton.bottom <= dateControls.bottom + 1,
          buttonWidth: previousButton.width, buttonHeight: previousButton.height,
          dateHeight: dateInput.height,
          copyWidth: copyButton.width, copyHeight: copyButton.height,
          leftPadding: parseFloat(mainStyle.paddingLeft) / parseFloat(mainStyle.fontSize),
          rightPadding: parseFloat(mainStyle.paddingRight) / parseFloat(mainStyle.fontSize),
          borderWidth: contentStyle.borderTopWidth, borderStyle: contentStyle.borderTopStyle,
          borderColor: contentStyle.borderTopColor, mainBorderColor: mainStyle.borderTopColor,
          bottomLeftRadius: mainStyle.borderBottomLeftRadius,
          bottomRightRadius: mainStyle.borderBottomRightRadius,
          leftEdge: content.left - mainBox.left - parseFloat(mainStyle.borderLeftWidth),
          rightEdge: mainBox.right - content.right - parseFloat(mainStyle.borderRightWidth),
          readingInset: (reading.left - content.left) / parseFloat(contentStyle.fontSize),
          topReadingPadding: parseFloat(contentStyle.paddingTop) / parseFloat(contentStyle.fontSize),
          rightReadingPadding: parseFloat(contentStyle.paddingRight) / parseFloat(contentStyle.fontSize)
        });
      }

      return measurements;
    } finally {
      window.resizeTo(previous.width, previous.height);
      ipcNsi.getAllLocalModules = previous.local;
      ipcNsi.getRawModuleEntry = previous.entry;
      ipcSettings.get = previous.get;
      if (previous.panel && previous.panel !== 'devotional-panel') {
        await buttons._updatePanels(previous.panel, false);
      }

      document.documentElement.classList.toggle('feature-ezraDailyDevotional', previous.enabled);
      await new Promise(resolve => setTimeout(resolve, 0));
      await registry.transition;
    }
  });

  expect(result[0].width).to.be.greaterThan(result[0].height);
  expect(result[1].width).to.be.lessThan(result[1].height);
  result.forEach(layout => {
    expect(layout.inset).to.be.lessThan(30);
    expect(layout.contentHeight).to.be.greaterThan(15);
    expect(layout.overflow).to.be.at.most(2);
    expect(layout.selectorWidth).to.be.greaterThan(layout.rowWidth * 0.6);
    expect(layout.infoInset).to.be.closeTo(0, 1);
    expect(layout.verticalOffset).to.be.lessThan(5);
    expect(layout.topGap).to.be.closeTo(0.5, 0.02);
    expect(layout.moduleGap).to.be.closeTo(1, 0.02);
    expect(layout.labelInHeader).to.equal(true);
    expect(layout.dateSeparator).to.contain('—');
    expect(layout.copyAfterToday).to.equal(true);
    expect(layout.copyInControls).to.equal(true);
    expect(layout.buttonWidth).to.be.at.least(44);
    expect(layout.buttonHeight).to.equal(28);
    expect(layout.dateHeight).to.equal(layout.buttonHeight);
    expect(layout.copyWidth).to.be.at.least(44);
    expect(layout.copyHeight).to.equal(28);
    expect(layout.leftPadding).to.be.closeTo(1, 0.02);
    expect(layout.rightPadding).to.be.closeTo(1, 0.02);
    expect(layout.borderWidth).to.equal('1px');
    expect(layout.borderStyle).to.equal('solid');
    expect(layout.borderColor).to.equal(layout.mainBorderColor);
    expect(layout.bottomLeftRadius).to.equal('6px');
    expect(layout.bottomRightRadius).to.equal('6px');
    expect(layout.leftEdge).to.be.closeTo(0, 1);
    expect(layout.rightEdge).to.be.closeTo(0, 1);
    expect(layout.readingInset).to.be.closeTo(1, 0.02);
    expect(layout.topReadingPadding).to.be.closeTo(0.5, 0.02);
    expect(layout.rightReadingPadding).to.be.closeTo(1, 0.02);
  });
});

Then('long devotional readings can be scrolled in desktop and portrait layouts', async function () {
  const result = await appHelper.getWebClient().execute(async () => {
    const registry = require('./app/frontend/components/tool_panel/tool_panels.js');
    const panel = registry.getInstance('devotional-panel');
    const buttons = document.getElementById('panel-buttons');
    const previous = {
      width: window.outerWidth, height: window.outerHeight, panel: buttons.activePanel,
      enabled: document.documentElement.classList.contains('feature-ezraDailyDevotional'),
      local: ipcNsi.getAllLocalModules, entry: ipcNsi.getRawModuleEntry,
      get: ipcSettings.get
    };

    try {
      ipcNsi.getAllLocalModules = async () => [{ name: 'Reading', description: 'Reading', category: 'Daily Devotional' }];
      ipcNsi.getRawModuleEntry = async () => '<p>Long devotional reading.</p>'.repeat(100) + '<p id="reading-end">End of reading</p>';
      ipcSettings.get = async () => 'Reading';
      document.documentElement.classList.add('feature-ezraDailyDevotional');
      await new Promise(resolve => setTimeout(resolve, 0));
      await registry.transition;
      await buttons._updatePanels('devotional-panel', false);
      await panel.refresh();
      const measurements = [];

      for (const [width, height] of [[1280, 800], [390, 800]]) {
        window.resizeTo(width, height);
        await new Promise(resolve => setTimeout(resolve, 300));
        const content = panel.content;
        const controls = document.getElementById('devotional-controls');
        const controlsTop = controls.getBoundingClientRect().top;
        const contentBox = content.getBoundingClientRect();
        content.scrollTop = content.scrollHeight;
        const end = content.querySelector('#reading-end').getBoundingClientRect();

        measurements.push({
          overflowY: getComputedStyle(content).overflowY,
          clientHeight: content.clientHeight, scrollHeight: content.scrollHeight,
          scrollTop: content.scrollTop,
          endVisible: end.bottom <= contentBox.bottom + 1,
          controlsMovement: Math.abs(controls.getBoundingClientRect().top - controlsTop),
          panelOverflow: contentBox.bottom - panel.panel.getBoundingClientRect().bottom
        });

        if (width === 1280) {
          panel.referenceBox.showReferenceBox();
          content.scrollTop = content.scrollHeight;
          const referenceContent = content.getBoundingClientRect();
          const referenceEnd = content.querySelector('#reading-end').getBoundingClientRect();
          const mainStyle = getComputedStyle(document.getElementById('devotional-panel-main'));
          const referenceStyle = getComputedStyle(document.getElementById('devotional-reference-box'));

          measurements.push({
            overflowY: getComputedStyle(content).overflowY,
            clientHeight: content.clientHeight, scrollHeight: content.scrollHeight,
            scrollTop: content.scrollTop,
            endVisible: referenceEnd.bottom <= referenceContent.bottom + 1,
            controlsMovement: Math.abs(controls.getBoundingClientRect().top - controlsTop),
            panelOverflow: referenceContent.bottom - panel.panel.getBoundingClientRect().bottom,
            mainRadius: [mainStyle.borderBottomLeftRadius, mainStyle.borderBottomRightRadius],
            referenceRadius: [referenceStyle.borderBottomLeftRadius, referenceStyle.borderBottomRightRadius]
          });

          panel.referenceBox.hideReferenceBox();
        }
      }

      return measurements;
    } finally {
      panel.referenceBox.hideReferenceBox();
      window.resizeTo(previous.width, previous.height);
      ipcNsi.getAllLocalModules = previous.local;
      ipcNsi.getRawModuleEntry = previous.entry;
      ipcSettings.get = previous.get;
      if (previous.panel && previous.panel !== 'devotional-panel') {
        await buttons._updatePanels(previous.panel, false);
      }

      document.documentElement.classList.toggle('feature-ezraDailyDevotional', previous.enabled);
      await new Promise(resolve => setTimeout(resolve, 0));
      await registry.transition;
    }
  });
  result.forEach(layout => {
    expect(layout.overflowY).to.be.oneOf(['auto', 'scroll']);
    expect(layout.clientHeight).to.be.greaterThan(15);
    expect(layout.scrollHeight).to.be.greaterThan(layout.clientHeight);
    expect(layout.scrollTop).to.be.greaterThan(0);
    expect(layout.endVisible).to.equal(true);
    expect(layout.controlsMovement).to.be.lessThan(1);
    expect(layout.panelOverflow).to.be.at.most(2);

    if (layout.mainRadius) {
      expect(layout.mainRadius).to.deep.equal(['0px', '0px']);
      layout.referenceRadius.forEach(radius => expect(parseFloat(radius)).to.be.greaterThan(0));
    }
  });
});

Then('the devotional configuration button matches the other module configuration buttons', async function () {
  const results = await appHelper.getWebClient().execute(async () => {
    const root = document.documentElement;
    const optionsMenu = app_controller.optionsMenu;
    const previouslyEnabled = root.classList.contains('feature-ezraDailyDevotional');
    const previousWidth = window.outerWidth;
    const previousHeight = window.outerHeight;
    const wasOpen = optionsMenu.menuIsOpened;

    try {
      root.classList.add('feature-ezraDailyDevotional');
      if (!wasOpen) await optionsMenu.handleMenuClick({ stopPropagation() {} });

      const measurements = [];

      for (const [width, height] of [[1280, 800], [390, 800]]) {
        window.resizeTo(width, height);
        await new Promise(resolve => setTimeout(resolve, 300));
        const devotional = document.getElementById('show-devotional-settings-button');
        const commentary = document.getElementById('show-commentary-settings-button');
        const commentaryLabel = commentary.textContent;

        try {
          commentary.textContent = devotional.textContent;

          measurements.push([devotional, commentary].map(button => {
            const style = getComputedStyle(button);
            return {
              display: style.display,
              width: button.getBoundingClientRect().width,
              height: button.getBoundingClientRect().height,
              parentWidth: button.parentElement.getBoundingClientRect().width,
              padding: style.padding,
              fontSize: style.fontSize,
              fontFamily: style.fontFamily,
              border: style.border,
              boxSizing: style.boxSizing
            };
          }));
        } finally {
          commentary.textContent = commentaryLabel;
        }
      }

      return measurements;
    } finally {
      if (!wasOpen) optionsMenu.hideDisplayMenu();
      root.classList.toggle('feature-ezraDailyDevotional', previouslyEnabled);
      window.resizeTo(previousWidth, previousHeight);
    }
  });

  results.forEach(([devotional, commentary]) => {
    expect(devotional.display).to.equal('block');
    expect(devotional.width).to.be.greaterThan(0);
    expect(devotional.width).to.be.closeTo(devotional.parentWidth, 1);
    expect(devotional).to.deep.equal(commentary);
  });
});
