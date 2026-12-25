/* This file is part of Ezra Bible App.

   Ezra Bible App is free software: you can redistribute it and/or modify
   it under the terms of the GNU General Public License as published by
   the Free Software Foundation, either version 2 of the License, or
   (at your option) any later version. */

const { After, Then } = require('@wdio/cucumber-framework');
const { expect } = require('chai');
const appHelper = require('../helpers/app_helper.js');

Then('the BibleSync interface matches the bundled feature configuration', async function () {
  const result = await appHelper.getWebClient().execute(() => ({
    configured: window.featureFlags.ezraBibleSync,
    root: document.documentElement.classList.contains('feature-ezraBibleSync'),
    option: getComputedStyle(document.getElementById('bibleSyncEnabledOption')).display !== 'none',
    setup: getComputedStyle(document.getElementById('setup-bible-sync-button').parentElement).display !== 'none',
    enabled: require('./app/frontend/controllers/bible_sync_controller.js').isEnabled()
  }));
  expect(result.root).to.equal(result.configured);
  expect(result.option).to.equal(result.configured);
  expect(result.setup).to.equal(result.configured);
  expect(result.enabled).to.equal(false);
});

Then('feature configuration loads from the application root', async function () {
  const result = await appHelper.getWebClient().execute(() => {
    const scripts = Array.from(document.querySelectorAll('script[src]'));
    return {
      rootScript: scripts.some(script => script.getAttribute('src') === 'feature_flags.js'),
      oldScript: scripts.some(script => script.getAttribute('src') === 'lib/feature_flags.js'),
      loaded: typeof window.featureFlags === 'object'
    };
  });
  expect(result).to.deep.equal({ rootScript: true, oldScript: false, loaded: true });
});

Then('changing the BibleSync feature class stops sessions and preserves settings', async function () {
  const result = await appHelper.getWebClient().execute(async () => {
    const controller = require('./app/frontend/controllers/bible_sync_controller.js');
    const root = document.documentElement;
    const feature = 'feature-ezraBibleSync';
    const originalFeature = root.classList.contains(feature);
    const originalIpc = window.ipcBibleSync;
    const originalSet = ipcSettings.set;
    let stops = 0;
    let configureCalls = 0;
    let releaseStart;
    let blockStart = false;
    const saved = [];
    const settle = () => new Promise(resolve => setTimeout(resolve, 20));
    try {
      window.ipcBibleSync = {
        configure: async () => {
          configureCalls++;
          if (blockStart) await new Promise(resolve => { releaseStart = resolve; });
        },
        stop: async () => { stops++; },
        getSpeakers: async () => []
      };
      ipcSettings.set = async (key, value) => saved.push({ key, value });
      root.classList.add(feature);
      await settle();
      await controller.showDialog();
      const originalUser = $('#bible-sync-user').val();
      $('#bible-sync-user').val('Feature flag test').trigger('change');
      await settle();
      await controller.setEnabled(true);
      const active = controller.isEnabled();
      root.classList.remove(feature);
      await settle();
      const disabled = {
        enabled: controller.isEnabled(),
        dialogOpen: $('#bible-sync-box').dialog('isOpen'),
        option: getComputedStyle(document.getElementById('bibleSyncEnabledOption')).display,
        setup: getComputedStyle(document.getElementById('setup-bible-sync-button').parentElement).display,
        stops
      };
      await controller.setEnabled(true);
      await controller.showDialog();
      const blocked = { enabled: controller.isEnabled(), dialogOpen: $('#bible-sync-box').dialog('isOpen'), configureCalls };
      root.classList.add(feature);
      await settle();
      await controller.showDialog();
      const restored = {
        enabled: controller.isEnabled(),
        user: $('#bible-sync-user').val(),
        option: getComputedStyle(document.getElementById('bibleSyncEnabledOption')).display
      };
      blockStart = true;
      const starting = controller.setEnabled(true);
      await settle();
      root.classList.remove(feature);
      await settle();
      releaseStart();
      await starting;
      const interrupted = { enabled: controller.isEnabled(), stops };
      root.classList.add(feature);
      await settle();
      await controller.showDialog();
      $('#bible-sync-user').val(originalUser).trigger('change');
      await settle();
      $('#bible-sync-box').dialog('close');
      return { active, disabled, blocked, restored, interrupted, savedKeys: saved.map(item => item.key) };
    } finally {
      root.classList.toggle(feature, originalFeature);
      await settle();
      window.ipcBibleSync = originalIpc;
      ipcSettings.set = originalSet;
    }
  });
  expect(result.active).to.equal(true);
  expect(result.disabled).to.deep.equal({ enabled: false, dialogOpen: false, option: 'none', setup: 'none', stops: 1 });
  expect(result.blocked).to.deep.equal({ enabled: false, dialogOpen: false, configureCalls: 1 });
  expect(result.restored.enabled).to.equal(false);
  expect(result.restored.user).to.equal('Feature flag test');
  expect(result.restored.option).not.to.equal('none');
  expect(result.interrupted).to.deep.equal({ enabled: false, stops: 2 });
  expect(result.savedKeys).to.deep.equal(['bibleSync', 'bibleSync']);
});

Then('the panel strip follows visible buttons in landscape and portrait', async function () {
  const browser = appHelper.getWebClient();
  const originalWindow = await browser.electron.execute(electron => {
    const window = electron.BrowserWindow.getFocusedWindow();
    return { bounds: window.getBounds(), maximized: window.isMaximized() };
  });

  try {
    for (const [width, height] of [[1200, 800], [700, 900]]) {
      await browser.electron.execute((electron, w, h) => {
        const window = electron.BrowserWindow.getFocusedWindow();
        if (window.isMaximized()) window.unmaximize();
        window.setSize(w, h);
      }, width, height);
      await browser.waitUntil(() => browser.execute(portrait =>
        window.matchMedia('(max-aspect-ratio: 13/10)').matches === portrait, width < height));

      const result = await browser.execute(async () => {
        const registry = require('./app/frontend/components/tool_panel/tool_panels.js');
        const root = document.documentElement;
        const buttons = document.getElementById('panel-buttons');
        const compare = buttons.querySelector('[rel="compare-panel"]');
        const notes = buttons.querySelector('[rel="notes-panel"]');
        const features = [...new Set(registry.panels.map(panel => panel.featureClass).filter(Boolean))];
        const originalFeatures = features.filter(feature => root.classList.contains(feature));
        const disabledPanels = new Set(registry.disabledPanels);
        const originalSettings = registry.settings;
        const originalActive = buttons.activePanel;
        const compareDisabled = compare.disabled;
        const notesHidden = notes.classList.contains('hidden');
        const settle = async () => {
          await new Promise(resolve => setTimeout(resolve, 0));
          await registry.transition;
          await new Promise(resolve => setTimeout(resolve, 0));
        };
        const measure = () => {
          const container = document.getElementById('app-container');
          const style = getComputedStyle(container);
          const rect = buttons.getBoundingClientRect();
          return {
            display: getComputedStyle(buttons).display,
            width: rect.width,
            height: rect.height,
            column: parseFloat(style.gridTemplateColumns),
            lastRow: parseFloat(style.gridTemplateRows.split(' ').pop()),
            contentLeft: document.querySelector('#app-container > main').getBoundingClientRect().left -
              container.getBoundingClientRect().left,
            paddingLeft: parseFloat(style.paddingLeft)
          };
        };
        try {
          const initial = measure();
          const initiallyVisible = Array.from(buttons.querySelectorAll('button')).filter(button =>
            !button.classList.contains('hidden') && !button.classList.contains('registry-disabled') &&
            !button.classList.contains('feature-disabled')).length;
          registry.settings = { set: async () => {} };
          await registry.setEnabled('compare-panel', true);
          await registry.setEnabled('notes-panel', true);
          features.forEach(feature => root.classList.remove(feature));
          await settle();
          const empty = measure();
          root.classList.add('feature-ezraCompareTranslationPanel');
          await settle();
          const visible = measure();
          root.classList.remove('feature-ezraCompareTranslationPanel');
          await settle();
          const featureDisabled = measure();
          root.classList.add('feature-ezraCompareTranslationPanel');
          await settle();
          buttons.disable('compare-panel');
          await settle();
          const contextualDisabled = measure();
          buttons.enable('compare-panel');
          await registry.setEnabled('compare-panel', false);
          await settle();
          const registryDisabled = measure();
          notes.classList.add('hidden');
          root.classList.add('feature-ezraNoteFiles');
          await settle();
          const notesHiddenMeasure = measure();
          notes.classList.remove('hidden');
          await settle();
          const notesVisible = measure();
          notes.classList.add('hidden');
          await settle();
          return { initial, initiallyVisible, empty, visible, featureDisabled, contextualDisabled, registryDisabled,
                   notesHiddenMeasure, notesVisible, hiddenAgain: measure() };
        } finally {
          notes.classList.toggle('hidden', notesHidden);
          if (compareDisabled) buttons.disable('compare-panel');
          else buttons.enable('compare-panel');
          await registry.setEnabled('compare-panel', !disabledPanels.has('compare-panel'));
          await registry.setEnabled('notes-panel', !disabledPanels.has('notes-panel'));
          registry.settings = originalSettings;
          features.forEach(feature => root.classList.toggle(feature, originalFeatures.includes(feature)));
          await settle();
          if (originalActive && registry.isEnabled(originalActive)) await buttons._updatePanels(originalActive, false);
        }
      });

      expect(result.initial.display === 'none').to.equal(result.initiallyVisible === 0);
      for (const state of ['empty', 'featureDisabled', 'registryDisabled', 'notesHiddenMeasure', 'hiddenAgain']) {
        expect(result[state].display, state).to.equal('none');
        expect(result[state].width, state).to.equal(0);
        expect(result[state].height, state).to.equal(0);
        if (width > height) {
          expect(result[state].column, state).to.equal(0);
          expect(result[state].contentLeft, state).to.be.closeTo(result[state].paddingLeft, 0.1);
        } else {
          expect(result[state].lastRow, state).to.equal(0);
        }
      }
      for (const state of ['visible', 'contextualDisabled', 'notesVisible']) {
        expect(result[state].display, state).not.to.equal('none');
        expect(result[state].width, state).to.be.greaterThan(0);
        expect(result[state].height, state).to.be.greaterThan(0);
        expect(width > height ? result[state].column : result[state].lastRow, state).to.be.greaterThan(0);
      }
    }
  } finally {
    await browser.electron.execute((electron, original) => {
      const window = electron.BrowserWindow.getFocusedWindow();
      window.setBounds(original.bounds);
      if (original.maximized) window.maximize();
    }, originalWindow);
  }
});

Then('the tagging interface matches the bundled feature configuration', async function () {
  const result = await appHelper.getWebClient().execute(() => {
    const registry = require('./app/frontend/components/tool_panel/tool_panels.js');
    const visible = selector => getComputedStyle(document.querySelector(selector)).display !== 'none';
    return {
      configured: window.featureFlags.ezraTaggingSystem,
      root: document.documentElement.classList.contains('feature-ezraTaggingSystem'),
      panel: registry.isEnabled('tag-panel'),
      statistics: registry.isEnabled('tag-statistics-panel'),
      tagOption: visible('#showTagsOption'),
      tagTypeface: visible('.typeface-row.tagging-option'),
      notes: visible('#showNotesOption'),
      noteTypeface: visible('#user-content-font-family-select-button')
    };
  });
  expect(result.root).to.equal(result.configured);
  expect(result.panel).to.equal(result.configured);
  expect(result.statistics).to.equal(result.configured);
  expect(result.tagOption).to.equal(result.configured);
  expect(result.tagTypeface).to.equal(result.configured);
  expect(result.notes).to.equal(true);
  expect(result.noteTypeface).to.equal(true);
});

Then('the word study interface matches the bundled feature configuration', async function () {
  const result = await appHelper.getWebClient().execute(() => {
    const registry = require('./app/frontend/components/tool_panel/tool_panels.js');
    const button = document.querySelector('#panel-buttons [rel="word-study-panel"]');
    return {
      configured: window.featureFlags.ezraWordStudy,
      root: document.documentElement.classList.contains('feature-ezraWordStudy'),
      panel: registry.isEnabled('word-study-panel'),
      button: getComputedStyle(button).display !== 'none',
      inlineOption: getComputedStyle(document.getElementById('showStrongsInlineOption')).display !== 'none'
    };
  });
  expect(result.root).to.equal(result.configured);
  expect(result.panel).to.equal(result.configured);
  expect(result.button).to.equal(result.configured);
  expect(result.inlineOption).to.equal(true);
});

Then('the note files interface matches the bundled feature configuration', async function () {
  const result = await appHelper.getWebClient().execute(() => {
    const registry = require('./app/frontend/components/tool_panel/tool_panels.js');
    const button = document.getElementById('note-files-panel-button');
    return {
      configured: window.featureFlags.ezraNoteFiles,
      root: document.documentElement.classList.contains('feature-ezraNoteFiles'),
      enabled: registry.isEnabled('notes-panel'),
      featureDisabled: button.classList.contains('feature-disabled'),
      notesVisible: getComputedStyle(document.getElementById('showNotesOption')).display !== 'none'
    };
  });
  expect(result.root).to.equal(result.configured);
  expect(result.enabled).to.equal(result.configured);
  expect(result.featureDisabled).to.equal(!result.configured);
  expect(result.notesVisible).to.equal(true);
});

Then('the dictionary panel matches the bundled feature configuration', async function () {
  const result = await appHelper.getWebClient().execute(() => {
    const registry = require('./app/frontend/components/tool_panel/tool_panels.js');
    const button = document.querySelector('#panel-buttons [rel="dictionary-panel"]');
    return {
      configured: window.featureFlags.ezraDictionaryPanel,
      root: document.documentElement.classList.contains('feature-ezraDictionaryPanel'),
      enabled: registry.isEnabled('dictionary-panel'),
      buttonVisible: getComputedStyle(button).display !== 'none'
    };
  });
  expect(result.root).to.equal(result.configured);
  expect(result.enabled).to.equal(result.configured);
  expect(result.buttonVisible).to.equal(result.configured);
});

Then('the compare translations panel matches the bundled feature configuration', async function () {
  const result = await appHelper.getWebClient().execute(() => {
    const registry = require('./app/frontend/components/tool_panel/tool_panels.js');
    const button = document.querySelector('#panel-buttons [rel="compare-panel"]');
    return {
      configured: window.featureFlags.ezraCompareTranslationPanel,
      root: document.documentElement.classList.contains('feature-ezraCompareTranslationPanel'),
      enabled: registry.isEnabled('compare-panel'),
      buttonVisible: getComputedStyle(button).display !== 'none'
    };
  });
  expect(result.root).to.equal(result.configured);
  expect(result.enabled).to.equal(result.configured);
  expect(result.buttonVisible).to.equal(result.configured);
});

Then('changing the compare translations feature class preserves panel settings', async function () {
  const result = await appHelper.getWebClient().execute(async () => {
    const registry = require('./app/frontend/components/tool_panel/tool_panels.js');
    const root = document.documentElement;
    const buttons = document.getElementById('panel-buttons');
    const panel = registry.getInstance('compare-panel');
    const previousClass = root.classList.contains('feature-ezraCompareTranslationPanel');
    const previousActive = buttons.activePanel;
    const previousSettings = Array.from(registry.disabledPanels);
    const previousRegistrySettings = registry.settings;
    const previousNotify = registry.notifyDisabled;
    const settle = async () => {
      await new Promise(resolve => setTimeout(resolve, 0));
      await registry.transition;
    };
    let notifications = 0;
    try {
      root.classList.add('feature-ezraCompareTranslationPanel');
      await settle();
      await buttons._updatePanels('compare-panel', false);
      registry.notifyDisabled = () => { notifications++; };
      root.classList.remove('feature-ezraCompareTranslationPanel');
      await settle();
      await buttons._updatePanels('compare-panel', false);
      const disabled = {
        enabled: registry.isEnabled('compare-panel'),
        active: buttons.activePanel,
        buttonHidden: getComputedStyle(buttons.querySelector('[rel="compare-panel"]')).display === 'none',
        panelHidden: getComputedStyle(document.getElementById('compare-panel')).display === 'none',
        sameInstance: registry.getInstance('compare-panel') === panel,
        unchangedSettings: JSON.stringify(previousSettings) === JSON.stringify(Array.from(registry.disabledPanels)),
        notifications
      };
      root.classList.add('feature-ezraCompareTranslationPanel');
      await settle();
      const restored = registry.isEnabled('compare-panel');
      registry.settings = { set: async () => {} };
      await registry.setEnabled('compare-panel', false);
      root.classList.remove('feature-ezraCompareTranslationPanel');
      await settle();
      root.classList.add('feature-ezraCompareTranslationPanel');
      await settle();
      return { disabled, restored, persistentlyDisabled: !registry.isEnabled('compare-panel') };
    } finally {
      if (registry.settings !== previousRegistrySettings) {
        await registry.setEnabled('compare-panel', !previousSettings.includes('compare-panel'));
      }
      registry.settings = previousRegistrySettings;
      registry.notifyDisabled = previousNotify;
      root.classList.toggle('feature-ezraCompareTranslationPanel', previousClass);
      await settle();
      if (previousActive && registry.isEnabled(previousActive)) await buttons._updatePanels(previousActive, false);
    }
  });
  expect(result.disabled.enabled).to.equal(false);
  expect(result.disabled.active).not.to.equal('compare-panel');
  expect(result.disabled.buttonHidden).to.equal(true);
  expect(result.disabled.panelHidden).to.equal(true);
  expect(result.disabled.sameInstance).to.equal(true);
  expect(result.disabled.unchangedSettings).to.equal(true);
  expect(result.disabled.notifications).to.equal(1);
  expect(result.restored).to.equal(true);
  expect(result.persistentlyDisabled).to.equal(true);
});

Then('the commentary panel matches the bundled feature configuration', async function () {
  const result = await appHelper.getWebClient().execute(() => {
    const registry = require('./app/frontend/components/tool_panel/tool_panels.js');
    const button = document.querySelector('#panel-buttons [rel="commentary-panel"]');
    return {
      configured: window.featureFlags.ezraCommentaryPanel,
      root: document.documentElement.classList.contains('feature-ezraCommentaryPanel'),
      enabled: registry.isEnabled('commentary-panel'),
      buttonVisible: getComputedStyle(button).display !== 'none'
    };
  });
  expect(result.root).to.equal(result.configured);
  expect(result.enabled).to.equal(result.configured);
  expect(result.buttonVisible).to.equal(result.configured);
});

Then('changing the commentary panel feature class closes its settings and blocks commentary links', async function () {
  const result = await appHelper.getWebClient().execute(async () => {
    const registry = require('./app/frontend/components/tool_panel/tool_panels.js');
    const helper = require('./app/frontend/helpers/sword_url_helper.js');
    const root = document.documentElement;
    const buttons = document.getElementById('panel-buttons');
    const panel = registry.getInstance('commentary-panel');
    const previousClass = root.classList.contains('feature-ezraCommentaryPanel');
    const previousActive = buttons.activePanel;
    const previousSettings = Array.from(registry.disabledPanels);
    const oldNotify = registry.notifyDisabled;
    const oldModule = ipcNsi.getLocalModule;
    const oldAllModules = ipcNsi.getAllLocalModules;
    const oldOpen = panel.openModuleEntry;
    let notifications = 0;
    let opened = 0;
    const settle = async () => {
      await new Promise(resolve => setTimeout(resolve, 0));
      await registry.transition;
    };
    try {
      root.classList.add('feature-ezraCommentaryPanel');
      await settle();
      await buttons._updatePanels('commentary-panel', false);
      $('#commentary-settings-dialog').dialog('open');
      registry.notifyDisabled = () => { notifications++; };
      ipcNsi.getLocalModule = async () => ({ name: 'Test', type: 'Commentaries' });
      panel.openModuleEntry = async () => { opened++; };
      root.classList.remove('feature-ezraCommentaryPanel');
      await settle();
      await helper.handleSwordUrl('sword://Test/entry');
      const disabled = {
        enabled: registry.isEnabled('commentary-panel'),
        active: buttons.activePanel,
        buttonHidden: getComputedStyle(buttons.querySelector('[rel="commentary-panel"]')).display === 'none',
        panelHidden: getComputedStyle(document.getElementById('commentary-panel')).display === 'none',
        dialogClosed: !$('#commentary-settings-dialog').dialog('isOpen'),
        sameInstance: registry.getInstance('commentary-panel') === panel,
        unchangedSettings: JSON.stringify(previousSettings) === JSON.stringify(Array.from(registry.disabledPanels)),
        notifications, opened
      };
      root.classList.add('feature-ezraCommentaryPanel');
      await settle();
      let resolveModules;
      ipcNsi.getAllLocalModules = () => new Promise(resolve => { resolveModules = resolve; });
      const pendingDialog = panel.showCommentarySettingsDialog();
      root.classList.remove('feature-ezraCommentaryPanel');
      await settle();
      resolveModules([]);
      await pendingDialog;
      const pendingDialogClosed = !$('#commentary-settings-dialog').dialog('isOpen');
      root.classList.add('feature-ezraCommentaryPanel');
      await settle();
      return { disabled, pendingDialogClosed, restored: registry.isEnabled('commentary-panel') };
    } finally {
      $('#commentary-settings-dialog').dialog('close');
      registry.notifyDisabled = oldNotify;
      ipcNsi.getLocalModule = oldModule;
      ipcNsi.getAllLocalModules = oldAllModules;
      panel.openModuleEntry = oldOpen;
      root.classList.toggle('feature-ezraCommentaryPanel', previousClass);
      await settle();
      if (previousActive && registry.isEnabled(previousActive)) await buttons._updatePanels(previousActive, false);
    }
  });
  expect(result.disabled.enabled).to.equal(false);
  expect(result.disabled.active).not.to.equal('commentary-panel');
  expect(result.disabled.buttonHidden).to.equal(true);
  expect(result.disabled.panelHidden).to.equal(true);
  expect(result.disabled.dialogClosed).to.equal(true);
  expect(result.disabled.sameInstance).to.equal(true);
  expect(result.disabled.unchangedSettings).to.equal(true);
  expect(result.disabled.notifications).to.equal(1);
  expect(result.disabled.opened).to.equal(0);
  expect(result.pendingDialogClosed).to.equal(true);
  expect(result.restored).to.equal(true);
});

Then('changing the dictionary panel feature class preserves settings and blocks dictionary links', async function () {
  const result = await appHelper.getWebClient().execute(async () => {
    const registry = require('./app/frontend/components/tool_panel/tool_panels.js');
    const helper = require('./app/frontend/helpers/sword_url_helper.js');
    const root = document.documentElement;
    const buttons = document.getElementById('panel-buttons');
    const panel = registry.getInstance('dictionary-panel');
    const previousClass = root.classList.contains('feature-ezraDictionaryPanel');
    const previousActive = buttons.activePanel;
    const previousSettings = Array.from(registry.disabledPanels);
    const oldNotify = registry.notifyDisabled;
    const oldModule = ipcNsi.getLocalModule;
    const oldOpen = panel.openModuleEntry;
    let notifications = 0;
    let opened = 0;
    const settle = async () => {
      await new Promise(resolve => setTimeout(resolve, 0));
      await registry.transition;
    };
    try {
      root.classList.add('feature-ezraDictionaryPanel');
      await settle();
      await buttons._updatePanels('dictionary-panel', false);
      registry.notifyDisabled = () => { notifications++; };
      ipcNsi.getLocalModule = async () => ({ name: 'Test', type: 'DICTIONARY' });
      panel.openModuleEntry = async () => { opened++; };
      root.classList.remove('feature-ezraDictionaryPanel');
      await settle();
      await helper.handleSwordUrl('sword://Test/entry');
      const disabled = {
        enabled: registry.isEnabled('dictionary-panel'),
        active: buttons.activePanel,
        buttonHidden: getComputedStyle(buttons.querySelector('[rel="dictionary-panel"]')).display === 'none',
        panelHidden: getComputedStyle(document.getElementById('dictionary-panel')).display === 'none',
        sameInstance: registry.getInstance('dictionary-panel') === panel,
        unchangedSettings: JSON.stringify(previousSettings) === JSON.stringify(Array.from(registry.disabledPanels)),
        notifications, opened
      };
      root.classList.add('feature-ezraDictionaryPanel');
      await settle();
      return { disabled, restored: registry.isEnabled('dictionary-panel') };
    } finally {
      registry.notifyDisabled = oldNotify;
      ipcNsi.getLocalModule = oldModule;
      panel.openModuleEntry = oldOpen;
      root.classList.toggle('feature-ezraDictionaryPanel', previousClass);
      await settle();
      if (previousActive && registry.isEnabled(previousActive)) await buttons._updatePanels(previousActive, false);
    }
  });
  expect(result.disabled.enabled).to.equal(false);
  expect(result.disabled.active).not.to.equal('dictionary-panel');
  expect(result.disabled.buttonHidden).to.equal(true);
  expect(result.disabled.panelHidden).to.equal(true);
  expect(result.disabled.sameInstance).to.equal(true);
  expect(result.disabled.unchangedSettings).to.equal(true);
  expect(result.disabled.notifications).to.equal(1);
  expect(result.disabled.opened).to.equal(0);
  expect(result.restored).to.equal(true);
});

Then('changing the note files feature class preserves settings and closes open dialogs', async function () {
  const result = await appHelper.getWebClient().execute(async () => {
    const registry = require('./app/frontend/components/tool_panel/tool_panels.js');
    const root = document.documentElement;
    const buttons = document.getElementById('panel-buttons');
    const button = document.getElementById('note-files-panel-button');
    const panel = registry.getInstance('notes-panel');
    const previousClass = root.classList.contains('feature-ezraNoteFiles');
    const previousHidden = button.classList.contains('hidden');
    const previousActive = buttons.activePanel;
    const previousActiveNoteFile = panel._activeNoteFileId;
    const previousSettings = Array.from(registry.disabledPanels);
    const settle = async () => {
      await new Promise(resolve => setTimeout(resolve, 0));
      await registry.transition;
    };
    try {
      root.classList.add('feature-ezraNoteFiles');
      button.classList.remove('hidden');
      await settle();
      await buttons._updatePanels('notes-panel', false);
      const dialog = panel.showAddNoteFileDialog();
      root.classList.remove('feature-ezraNoteFiles');
      await settle();
      await dialog;
      const disabled = {
        enabled: registry.isEnabled('notes-panel'),
        active: buttons.activePanel,
        buttonHidden: getComputedStyle(button).display === 'none',
        panelHidden: getComputedStyle(document.getElementById('notes-panel')).display === 'none',
        dialogClosed: !document.getElementById('add-note-file-dialog'),
        notesVisible: getComputedStyle(document.getElementById('showNotesOption')).display !== 'none',
        sameInstance: registry.getInstance('notes-panel') === panel,
        sameNoteFile: panel._activeNoteFileId === previousActiveNoteFile,
        unchangedSettings: JSON.stringify(previousSettings) === JSON.stringify(Array.from(registry.disabledPanels))
      };
      const otherDialogsClosed = [];
      for (const [open, id] of [
        [() => panel.showEditNoteFileDialog(1, 'Example'), 'edit-note-file-dialog'],
        [() => panel.showDeleteNoteFileConfirmationDialog(1, 'Example'), 'delete-note-file-confirmation-dialog']
      ]) {
        root.classList.add('feature-ezraNoteFiles');
        await settle();
        const pending = open();
        root.classList.remove('feature-ezraNoteFiles');
        await settle();
        await pending;
        otherDialogsClosed.push(!document.getElementById(id));
      }
      root.classList.add('feature-ezraNoteFiles');
      await settle();
      return { disabled, otherDialogsClosed, restored: registry.isEnabled('notes-panel') };
    } finally {
      button.classList.toggle('hidden', previousHidden);
      root.classList.toggle('feature-ezraNoteFiles', previousClass);
      await settle();
      if (previousActive && registry.isEnabled(previousActive)) await buttons._updatePanels(previousActive, false);
    }
  });
  expect(result.disabled.enabled).to.equal(false);
  expect(result.disabled.active).not.to.equal('notes-panel');
  expect(result.disabled.buttonHidden).to.equal(true);
  expect(result.disabled.panelHidden).to.equal(true);
  expect(result.disabled.dialogClosed).to.equal(true);
  expect(result.disabled.notesVisible).to.equal(true);
  expect(result.disabled.sameInstance).to.equal(true);
  expect(result.disabled.sameNoteFile).to.equal(true);
  expect(result.disabled.unchangedSettings).to.equal(true);
  expect(result.otherDialogsClosed).to.deep.equal([true, true]);
  expect(result.restored).to.equal(true);
});

Then('changing the word study feature class updates availability and cancels pending word information', async function () {
  const result = await appHelper.getWebClient().execute(async () => {
    const registry = require('./app/frontend/components/tool_panel/tool_panels.js');
    const root = document.documentElement;
    const buttons = document.getElementById('panel-buttons');
    const controller = registry.getInstance('word-study-panel');
    const panel = controller._wordStudyPanel;
    const previousClass = root.classList.contains('feature-ezraWordStudy');
    const previousGetEntry = controller.getStrongsEntryWithRawKey;
    const previousGetStrongs = controller.getJsStrongs;
    const previousUpdate = panel.update;
    const previousWord = controller._currentWordElement;
    const previousSettings = Array.from(registry.disabledPanels);
    const settle = async () => {
      await new Promise(resolve => setTimeout(resolve, 0));
      await registry.transition;
    };
    let resolveEntry;
    let updates = 0;
    try {
      root.classList.add('feature-ezraWordStudy');
      await settle();
      await buttons._updatePanels('word-study-panel', false);
      controller.getJsStrongs = () => ({ H1: { lemma: 'test' } });
      controller.getStrongsEntryWithRawKey = () => new Promise(resolve => { resolveEntry = resolve; });
      panel.update = () => { updates++; };
      controller._currentWordElement = $('<w class="strongs-hl">word</w>');
      controller.strongsBox.show();
      const pending = controller.showWordInfo(['H1']);
      root.classList.remove('feature-ezraWordStudy');
      await settle();
      resolveEntry({ key: 'H1', rawKey: 'H1', transcription: 'test' });
      await pending;
      const disabled = {
        enabled: registry.isEnabled('word-study-panel'),
        active: buttons.activePanel,
        buttonHidden: getComputedStyle(buttons.querySelector('[rel="word-study-panel"]')).display === 'none',
        panelHidden: getComputedStyle(document.getElementById('word-study-panel')).display === 'none',
        popupHidden: getComputedStyle(document.getElementById('strongs-box')).display === 'none',
        inlineOptionVisible: getComputedStyle(document.getElementById('showStrongsInlineOption')).display !== 'none',
        sameInstance: registry.getInstance('word-study-panel') === controller,
        unchangedSettings: JSON.stringify(previousSettings) === JSON.stringify(Array.from(registry.disabledPanels)),
        updates
      };
      root.classList.add('feature-ezraWordStudy');
      await settle();
      return { disabled, restored: registry.isEnabled('word-study-panel') };
    } finally {
      controller.getStrongsEntryWithRawKey = previousGetEntry;
      controller.getJsStrongs = previousGetStrongs;
      panel.update = previousUpdate;
      controller._currentWordElement = previousWord;
      controller.strongsBox.hide();
      root.classList.toggle('feature-ezraWordStudy', previousClass);
      await settle();
    }
  });
  expect(result.disabled.enabled).to.equal(false);
  expect(result.disabled.active).not.to.equal('word-study-panel');
  expect(result.disabled.buttonHidden).to.equal(true);
  expect(result.disabled.panelHidden).to.equal(true);
  expect(result.disabled.popupHidden).to.equal(true);
  expect(result.disabled.inlineOptionVisible).to.equal(true);
  expect(result.disabled.sameInstance).to.equal(true);
  expect(result.disabled.unchangedSettings).to.equal(true);
  expect(result.disabled.updates).to.equal(0);
  expect(result.restored).to.equal(true);
});

Then('the tagged verse tab retains the normal tab layout', { timeout: 30000 }, async function () {
  const browser = appHelper.getWebClient();
  this.originalTaggedViewTabId = await browser.execute(() => app_controller.tab_controller.getTab().elementId);
  this.addedTaggedViewTabId = await browser.execute(async () => {
    const tab = await app_controller.tab_controller.addTab();
    return tab.elementId;
  });
  await browser.execute(async () => {
    const tag = document.querySelector('.tag[tag-id]');
    await app_controller.openTaggedVerses(tag.getAttribute('tag-id'), tag.textContent);
  });
  await browser.waitUntil(async () => await browser.execute(() => {
    const header = document.querySelector('.verse-list-header h2.tagging-enabled-label');
    return Boolean(header && document.querySelector('.verse-list .verse-box'));
  }), { timeout: 15000, timeoutMsg: 'Tagged verses did not load' });
  const result = await browser.execute(async () => {
    const root = document.documentElement;
    const original = root.classList.contains('feature-ezraTaggingSystem');
    const tab = document.querySelector('#verse-list-tabs .ui-tabs-nav > li.ui-tabs-selected');
    const link = tab.querySelector('a');
    const enabledTitle = link.querySelector('.tagging-enabled-label');
    const disabledTitle = link.querySelector('.tagging-disabled-label');
    const measure = (enabled) => {
      root.classList.toggle('feature-ezraTaggingSystem', enabled);
      const reference = tab.cloneNode(true);
      const referenceLink = reference.querySelector('a');
      const title = enabled ? enabledTitle.innerHTML : disabledTitle.innerHTML;
      const suffix = Array.from(link.childNodes).filter(node => node.nodeType === Node.TEXT_NODE)
        .map(node => node.textContent).join('');
      referenceLink.innerHTML = title + suffix;
      reference.style.position = 'absolute';
      reference.style.visibility = 'hidden';
      tab.parentElement.appendChild(reference);
      try {
        const actualRect = tab.getBoundingClientRect();
        const referenceRect = reference.getBoundingClientRect();
        const referenceClose = reference.querySelector('.close-tab-button');
        referenceClose.style.removeProperty('display');
        const close = getComputedStyle(referenceClose);
        const label = getComputedStyle(enabled ? enabledTitle : disabledTitle);
        return {
          widthDifference: actualRect.width - referenceRect.width,
          heightDifference: actualRect.height - referenceRect.height,
          labelDisplay: label.display,
          labelPadding: [label.paddingTop, label.paddingRight, label.paddingBottom, label.paddingLeft],
          closeDisplay: close.display,
          closePaddingTop: parseFloat(close.paddingTop),
          closePaddingRight: parseFloat(close.paddingRight)
        };
      } finally {
        reference.remove();
      }
    };
    try {
      return { enabled: measure(true), disabled: measure(false) };
    } finally {
      root.classList.toggle('feature-ezraTaggingSystem', original);
      await new Promise(resolve => setTimeout(resolve, 0));
    }
  });
  for (const state of [result.enabled, result.disabled]) {
    expect(state.widthDifference).to.be.closeTo(0, 0.1);
    expect(state.heightDifference).to.be.closeTo(0, 0.1);
    expect(state.labelDisplay).to.equal('inline');
    expect(state.labelPadding).to.deep.equal(['0px', '0px', '0px', '0px']);
    expect(state.closeDisplay).to.equal('inline-block');
    expect(state.closePaddingTop).to.be.greaterThan(0);
    expect(state.closePaddingRight).to.be.greaterThan(0);
  }
});

After({ tags: '@tagged-view-layout', timeout: 60000 }, async function () {
  if (!this.originalTaggedViewTabId) return;
  const browser = appHelper.getWebClient();
  await browser.waitUntil(
    () => browser.execute(() => app_controller.tab_controller.tabOperationsEnabled),
    { timeout: 50000 }
  );
  await browser.execute((originalId, addedId) => {
    const controller = app_controller.tab_controller;
    const originalIndex = controller.getAllTabs().findIndex(tab => tab.elementId === originalId);
    if (originalIndex < 0) throw new Error('The original tab was removed during the tagged view test');
    const addedIndex = controller.getAllTabs().findIndex(tab => tab.elementId === addedId);
    if (addedIndex >= 0) controller.removeTabByIndex(addedIndex);
    const restoredIndex = controller.getAllTabs().findIndex(tab => tab.elementId === originalId);
    controller.tabs.tabs('select', restoredIndex);
  }, this.originalTaggedViewTabId, this.addedTaggedViewTabId);
  await browser.waitUntil(
    () => browser.execute(id => {
      const controller = app_controller.tab_controller;
      return controller.getTab().elementId === id && controller.tabOperationsEnabled;
    }, this.originalTaggedViewTabId),
    { timeout: 50000 }
  );
});

Then('disabling tagging keeps the tagged verses visible without tagging labels', { timeout: 30000 }, async function () {
  const browser = appHelper.getWebClient();
  const result = await browser.execute(async () => {
    const root = document.documentElement;
    const registry = require('./app/frontend/components/tool_panel/tool_panels.js');
    try {
      root.classList.remove('feature-ezraTaggingSystem');
      await new Promise(resolve => setTimeout(resolve, 0));
      await registry.transition;
      const verse = document.querySelector('.verse-list .verse-box');
      const header = document.querySelector('.verse-list-header h2.tagging-enabled-label');
      return {
        type: app_controller.tab_controller.getTab().getTextType(),
        verseVisible: getComputedStyle(verse).display !== 'none',
        headerHidden: getComputedStyle(header).display === 'none',
        titleHidden: getComputedStyle(document.querySelector('.ui-tabs-selected .tagging-enabled-label')).display === 'none'
      };
    } finally {
      root.classList.add('feature-ezraTaggingSystem');
      await new Promise(resolve => setTimeout(resolve, 0));
      await registry.transition;
      await document.getElementById('panel-buttons')._updatePanels('tag-panel', false);
    }
  });
  expect(result.type).to.equal('tagged_verses');
  expect(result.verseVisible).to.equal(true);
  expect(result.headerHidden).to.equal(true);
  expect(result.titleHidden).to.equal(true);
});

Then('disabling tagging closes the open tag selection menu', async function () {
  const browser = appHelper.getWebClient();
  try {
    const result = await browser.execute(async () => {
      const registry = require('./app/frontend/components/tool_panel/tool_panels.js');
      document.documentElement.classList.remove('feature-ezraTaggingSystem');
      await new Promise(resolve => setTimeout(resolve, 0));
      await registry.transition;
      return {
        hidden: getComputedStyle(document.getElementById('tag-selection-menu')).display === 'none',
        fullscreen: document.getElementById('app-container').classList.contains('fullscreen-menu')
      };
    });
    expect(result.hidden).to.equal(true);
    expect(result.fullscreen).to.equal(false);
    await browser.waitUntil(async () => await browser.execute(() => !app_controller.tag_selection_menu.tag_menu_is_opened),
                            { timeout: 10000, timeoutMsg: 'Tag selection menu did not close' });
  } finally {
    await browser.execute(async () => {
      const registry = require('./app/frontend/components/tool_panel/tool_panels.js');
      document.documentElement.classList.add('feature-ezraTaggingSystem');
      await new Promise(resolve => setTimeout(resolve, 0));
      await registry.transition;
      await document.getElementById('panel-buttons')._updatePanels('tag-panel', false);
      if (!app_controller.tag_selection_menu.tag_menu_is_opened) {
        await app_controller.tag_selection_menu.handleTagMenuClick({ stopPropagation() {} });
      }
    });
  }
});

Then('invalid feature configuration is rejected', async function () {
  const result = await appHelper.getWebClient().execute(() => {
    const original = window.featureFlags;
    const loading = document.getElementById('startup-loading-indicator');
    const previousHtml = loading.innerHTML;
    const previousError = console.error;
    try {
      console.error = () => {};
      const valid = {
        ezraTaggingSystem: true,
        ezraWordStudy: true,
        ezraNoteFiles: true,
        ezraDictionaryPanel: true,
        ezraCommentaryPanel: true,
        ezraCompareTranslationPanel: true,
        ezraBibleSync: true
      };
      return [
        undefined,
        {},
        { tagging: true },
        ...Object.keys(valid).flatMap(name => {
          const missing = { ...valid };
          delete missing[name];
          return [missing, { ...valid, [name]: 'false' }];
        }),
        { ...valid, extra: 1 },
        { ...valid, 'invalid flag': true }
      ].map(flags => {
        window.featureFlags = flags;
        try {
          window.startup.initFeatureFlags();
          return false;
        } catch (error) {
          return error.message === 'Invalid or missing feature configuration: feature_flags.js';
        }
      });
    } finally {
      window.featureFlags = original;
      loading.innerHTML = previousHtml;
      console.error = previousError;
    }
  });
  expect(result).to.deep.equal(Array(19).fill(true));
});

Then('legacy tag and note preferences migrate independently', async function () {
  const result = await appHelper.getWebClient().execute(async () => {
    const original = window.ipcSettings;
    const values = {
      adjustTagsNotesTextSize: false,
      adjustTagsTextSize: true,
      showUserDataIndicators: true,
      userContentTextFontFamily: 'serif',
      userContentTextSystemFont: 'Example'
    };
    window.ipcSettings = {
      has: async key => Object.prototype.hasOwnProperty.call(values, key),
      get: async key => values[key],
      set: async (key, value) => { values[key] = value; }
    };
    try {
      await window.startup.migrateTagNotePreferences();
      await window.startup.migrateTagNotePreferences();
      return values;
    } finally {
      window.ipcSettings = original;
    }
  });
  expect(result.adjustTagsTextSize).to.equal(true);
  expect(result.adjustNotesTextSize).to.equal(false);
  expect(result.showTagIndicators).to.equal(true);
  expect(result.showNoteIndicators).to.equal(true);
  expect(result.tagTextFontFamily).to.equal('serif');
  expect(result.noteTextFontFamily).to.equal('serif');
  expect(result.tagTextSystemFont).to.equal('Example');
  expect(result.noteTextSystemFont).to.equal('Example');
  expect(result.adjustTagsNotesTextSize).to.equal(false);
});

Then('tag and note text resizing works independently', async function () {
  const results = await appHelper.getWebClient().execute(() => {
    const settings = app_controller.textSizeSettings;
    const previous = [settings._textSizeValue, settings._shouldTagsResize, settings._shouldNotesResize];
    const parent = document.createElement('div');
    parent.style.fontSize = '10px';
    parent.innerHTML = '<div class="verse-list-content"><div class="verse-text"></div><div class="tag-box"></div><div class="verse-notes"></div></div>';
    document.body.appendChild(parent);
    try {
      settings._textSizeValue = 15;
      return [[false, false], [true, false], [false, true], [true, true]].map(([tags, notes]) => {
        settings._shouldTagsResize = tags;
        settings._shouldNotesResize = notes;
        settings.updateStyle();
        return ['.verse-text', '.tag-box', '.verse-notes'].map(selector =>
          getComputedStyle(parent.querySelector(selector)).fontSize);
      });

    } finally {
      [settings._textSizeValue, settings._shouldTagsResize, settings._shouldNotesResize] = previous;
      settings.updateStyle();
      parent.remove();
    }
  });
  expect(results).to.deep.equal([
    ['15px', '10px', '10px'],
    ['15px', '15px', '10px'],
    ['15px', '10px', '15px'],
    ['15px', '15px', '15px']
  ]);
});

Then('tag and note typefaces can be saved independently', async function () {
  const result = await appHelper.getWebClient().execute(async () => {
    const typeface = require('./app/frontend/components/type_face_settings.js');
    const noteSelect = document.getElementById('user-content-font-family-select');
    const tagSelect = document.getElementById('tag-font-family-select');
    const fixture = document.createElement('div');
    fixture.innerHTML = '<div class="verse-notes"><div class="CodeMirror-lines"></div></div><div class="tag"></div><div class="verse-notes tag-notes"><div class="CodeMirror-lines"></div></div>';
    document.body.appendChild(fixture);
    try {
      const results = [];
      for (const [noteFont, tagFont] of [['serif', 'sans-serif'], ['sans-serif', 'serif']]) {
        typeface.showTypeFaceSettingsDialog();
        noteSelect.value = noteFont;
        tagSelect.value = tagFont;
        const buttons = Array.from(document.querySelectorAll('.config-typeface-dialog .ui-dialog-buttonpane button'));
        const closed = new Promise(resolve => $('#config-typeface-box').one('dialogclose', resolve));
        const save = buttons.find(button => button.textContent.trim() === i18n.t('general.save'));
        if (!save) throw new Error(`Save button not found for ${noteFont}/${tagFont}: ${buttons.map(button => button.outerHTML).join(', ')}`);
        save.click();
        await closed;
        results.push({
          note: getComputedStyle(fixture.querySelector('.verse-notes:not(.tag-notes)')).fontFamily,
          noteEditor: getComputedStyle(fixture.querySelector('.verse-notes:not(.tag-notes) .CodeMirror-lines')).fontFamily,
          tag: getComputedStyle(fixture.querySelector('.tag')).fontFamily,
          tagEditor: getComputedStyle(fixture.querySelector('.tag-notes .CodeMirror-lines')).fontFamily
        });
      }
      return results;
    } finally {
      fixture.remove();
    }
  });
  expect(result[0].note).to.equal('serif');
  expect(result[0].noteEditor).to.equal('serif');
  expect(result[0].tag).not.to.equal('serif');
  expect(result[0].tagEditor).not.to.equal('serif');
  expect(result[1].note).not.to.equal('serif');
  expect(result[1].noteEditor).not.to.equal('serif');
  expect(result[1].tag).to.equal('serif');
  expect(result[1].tagEditor).to.equal('serif');
});
