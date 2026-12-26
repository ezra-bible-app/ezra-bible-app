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
      { name: 'FeatureDev', description: 'Feature devotional', hasDailyDevotion: true },
      { name: 'CategoryDev', description: 'Category devotional', category: 'Daily Devotional' },
      { name: 'Dictionary', description: 'Dictionary' }
    ];
    let clickedReference;
    let referenceBible;
    try {
      ipcNsi.getAllLocalModules = async () => modules;
      ipcNsi.getRawModuleEntry = async (module, key) =>
        key === '02.29' ? '<reference osisRef="John.3.16"><span>John 3:16</span></reference>' : undefined;
      ipcSettings.get = async () => 'FeatureDev';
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

  expect(result.devotionals).to.deep.equal(['CategoryDev', 'FeatureDev']);
  expect(result.dictionaries).to.deep.equal(['Dictionary']);
  expect(result.leapEntry).to.equal('John 3:16');
  expect(result.clickedReference).to.equal('REFERENCE');
  expect(result.referenceBible).to.equal(result.activeBible);
  expect(result.marchDate).to.equal('2024-03-01');
  expect(result.missing).not.to.be.empty;
  expect(result.nextYear).to.equal('2025-01-01');
  expect(result.browsedDate).to.equal('2025-01-01');
  expect(result.followsToday).to.equal(true);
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
        { name: 'Reading', description: 'Reading', hasDailyDevotion: true },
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
    const panel = require('./app/frontend/components/tool_panel/tool_panels.js').getInstance('devotional-panel');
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
  expect(result.status).to.equal('Removal failed. See the application log for details.');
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
      ipcNsi.getAllLocalModules = async () => [{ name: 'Reading', description: 'Reading', hasDailyDevotion: true }];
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
        measurements.push({
          width: window.innerWidth, height: window.innerHeight,
          inset: content.left - section.left,
          contentHeight: content.height, overflow: content.bottom - section.bottom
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
