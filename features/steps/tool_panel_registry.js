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

Then('changing the tagging feature class updates availability without changing panel settings', async function () {
  const result = await appHelper.getWebClient().execute(async () => {
    const registry = require('./app/frontend/components/tool_panel/tool_panels.js');
    const root = document.documentElement;
    const buttons = document.getElementById('panel-buttons');
    const previousClass = root.classList.contains('feature-ezraTaggingSystem');
    const before = Array.from(registry.disabledPanels);
    const instance = registry.getInstance('tag-panel');
    const settle = async () => {
      await new Promise(resolve => setTimeout(resolve, 0));
      await registry.transition;
    };
    try {
      root.classList.add('feature-ezraTaggingSystem');
      await settle();
      await buttons._updatePanels('tag-panel', false);
      root.classList.remove('feature-ezraTaggingSystem');
      await settle();
      const disabled = {
        tagPanel: registry.isEnabled('tag-panel'),
        statistics: registry.isEnabled('tag-statistics-panel'),
        active: buttons.activePanel,
        tagButtonHidden: getComputedStyle(buttons.querySelector('[rel="tag-panel"]')).display === 'none',
        tagOptionHidden: getComputedStyle(document.getElementById('showTagsOption')).display === 'none',
        noteOptionVisible: getComputedStyle(document.getElementById('showNotesOption')).display !== 'none',
        noteIndicatorVisible: getComputedStyle(document.getElementById('showNoteIndicatorOption')).display !== 'none',
        unchangedSettings: JSON.stringify(before) === JSON.stringify(Array.from(registry.disabledPanels)),
        sameInstance: registry.getInstance('tag-panel') === instance
      };
      root.classList.add('feature-ezraTaggingSystem');
      await settle();
      return {
        disabled,
        restored: registry.isEnabled('tag-panel') && registry.isEnabled('tag-statistics-panel'),
        tagOptionVisible: getComputedStyle(document.getElementById('showTagsOption')).display !== 'none'
      };
    } finally {
      root.classList.toggle('feature-ezraTaggingSystem', previousClass);
      await settle();
    }
  });
  expect(result.disabled.tagPanel).to.equal(false);
  expect(result.disabled.statistics).to.equal(false);
  expect(result.disabled.active).not.to.be.oneOf(['tag-panel', 'tag-statistics-panel']);
  expect(result.disabled.tagButtonHidden).to.equal(true);
  expect(result.disabled.tagOptionHidden).to.equal(true);
  expect(result.disabled.noteOptionVisible).to.equal(true);
  expect(result.disabled.noteIndicatorVisible).to.equal(true);
  expect(result.disabled.unchangedSettings).to.equal(true);
  expect(result.disabled.sameInstance).to.equal(true);
  expect(result.restored).to.equal(true);
  expect(result.tagOptionVisible).to.equal(true);
});

Then('feature changes preserve a persistently disabled panel', async function () {
  const result = await appHelper.getWebClient().execute(async () => {
    const registry = require('./app/frontend/components/tool_panel/tool_panels.js');
    const root = document.documentElement;
    const previousClass = root.classList.contains('feature-ezraTaggingSystem');
    const wasDisabled = registry.disabledPanels.has('tag-statistics-panel');
    const settle = async () => {
      await new Promise(resolve => setTimeout(resolve, 0));
      await registry.transition;
    };
    try {
      root.classList.add('feature-ezraTaggingSystem');
      await settle();
      await registry.setEnabled('tag-statistics-panel', false);
      root.classList.remove('feature-ezraTaggingSystem');
      await settle();
      root.classList.add('feature-ezraTaggingSystem');
      await settle();
      return {
        enabled: registry.isEnabled('tag-statistics-panel'),
        persisted: registry.disabledPanels.has('tag-statistics-panel'),
        hidden: getComputedStyle(document.querySelector('[rel="tag-statistics-panel"]')).display === 'none'
      };
    } finally {
      await registry.setEnabled('tag-statistics-panel', !wasDisabled);
      root.classList.toggle('feature-ezraTaggingSystem', previousClass);
      await settle();
    }
  });
  expect(result.enabled).to.equal(false);
  expect(result.persisted).to.equal(true);
  expect(result.hidden).to.equal(true);
});

Then('the existing tool panel buttons and panels are registered in order', async function () {
  const result = await appHelper.getWebClient().execute(() => ({
    buttons: Array.from(document.querySelectorAll('#panel-buttons > button'), button => button.getAttribute('rel')),
    panels: Array.from(document.querySelectorAll('#tool-panel > section'), panel => panel.id)
  }));
  const expected = [
    'tag-panel', 'tag-statistics-panel', 'notes-panel', 'commentary-panel',
    'word-study-panel', 'dictionary-panel', 'devotional-panel', 'compare-panel'
  ];
  expect(result.buttons).to.deep.equal(expected);
  expect(result.panels).to.deep.equal(expected);
});

Then('existing panel stylesheets are loaded in the correct cascade position', async function () {
  const result = await appHelper.getWebClient().execute(() => {
    const registry = require('./app/frontend/components/tool_panel/tool_panels.js');
    const anchor = document.getElementById('tool-panel-styles-anchor');
    const links = Array.from(document.head.querySelectorAll('link[rel="stylesheet"]'));
    const paths = ['css/note_files_panel.css', 'css/commentary_panel.css', 'css/dictionary_panel.css'];
    const styles = paths.map(path => {
      const matches = links.filter(link => link.getAttribute('href') === path);
      return {
        count: matches.length,
        media: matches[0] && matches[0].media,
        loaded: Boolean(matches[0] && matches[0].sheet),
        beforeAnchor: Boolean(matches[0] && (matches[0].compareDocumentPosition(anchor) & Node.DOCUMENT_POSITION_FOLLOWING))
      };
    });
    const position = path => links.findIndex(link => link.getAttribute('href') === path);
    return {
      styles,
      ordered: position(paths[0]) < position(paths[1]) && position(paths[1]) < position(paths[2]),
      beforeOverrides: position(paths[2]) < position('css/verse_notes.css') &&
        position(paths[2]) < position('css/mobile.css'),
      definitions: registry.panels.filter(panel => panel.stylesheet).map(panel => panel.stylesheet)
    };
  });
  expect(result.styles).to.deep.equal([
    { count: 1, media: 'all', loaded: true, beforeAnchor: true },
    { count: 1, media: 'screen', loaded: true, beforeAnchor: true },
    { count: 1, media: 'screen', loaded: true, beforeAnchor: true }
  ]);
  expect(result.ordered).to.equal(true);
  expect(result.beforeOverrides).to.equal(true);
  expect(result.definitions).to.deep.equal([
    'css/note_files_panel.css', 'css/commentary_panel.css', 'css/dictionary_panel.css', 'css/devotional_panel.css'
  ]);
});

Then('panel stylesheet loading validates definitions and handles shared and missing files', async function () {
  const result = await appHelper.getWebClient().execute(async () => {
    const Registry = require('./app/frontend/components/tool_panel/tool_panel_registry.js');
    const registry = new Registry({ get: async () => ['disabled'], set: async () => {} });
    const definition = (id, stylesheet, stylesheetMedia) => ({
      id, title: 'general.loading', event: id, icon: 'fa',
      markup: `<section id="${id}"></section>`, stylesheet, stylesheetMedia,
      init: () => ({ id })
    });
    const invalid = [
      definition('empty', '  '),
      definition('wrong-type', 42),
      definition('no-path', undefined, 'screen'),
      definition('bad-media', 'css/tool_panel.css', '')
    ].map(panel => {
      try { registry.register(panel); return null; } catch (error) { return error.message; }
    });
    registry.register(definition('disabled', 'css/tool_panel.css'));
    registry.register(definition('shared', './css/tool_panel.css'));
    registry.register(definition('other-media', 'css/tool_panel.css', 'all'));
    registry.register(definition('missing', 'css/no-such-tool-panel-stylesheet.css'));
    registry.register(definition('missing-shared', './css/no-such-tool-panel-stylesheet.css'));
    registry.register(definition('unstyled'));
    await registry.loadConfiguration();

    const anchor = document.createElement('meta');
    document.head.appendChild(anchor);
    const previousError = console.error;
    const errors = [];
    console.error = message => errors.push(message);
    let links = [];
    try {
      const loading = registry.loadStylesheets(anchor);
      const samePromise = loading === registry.loadStylesheets(anchor);
      links = Array.from(document.head.children).slice(-4, -1);
      let lateRegistrationError;
      try { registry.register(definition('late')); } catch (error) { lateRegistrationError = error.message; }
      await loading;
      const buttons = document.createElement('div');
      buttons.setPanelEnabled = async () => {};
      registry.render(buttons, document.createElement('div'));
      await registry.initialize({});
      const disabledHidden = buttons.querySelector('[rel="disabled"]').classList.contains('registry-disabled');
      await registry.setEnabled('disabled', true);
      await registry.setEnabled('disabled', false);
      return {
        invalid, samePromise, lateRegistrationError, errors,
        links: links.map(link => ({ path: link.getAttribute('href'), media: link.media })),
        loaded: links.slice(0, 2).every(link => Boolean(link.sheet)),
        disabledHidden,
        disabledInitialized: registry.getInstance('disabled').id === 'disabled',
        retained: links.every(link => link.parentNode === document.head),
        continuedAfterFailure: registry.getInstance('unstyled').id === 'unstyled'
      };
    } finally {
      console.error = previousError;
      links.forEach(link => link.remove());
      anchor.remove();
    }
  });
  expect(result.invalid).to.deep.equal(Array(4).fill('Invalid tool panel definition'));
  expect(result.samePromise).to.equal(true);
  expect(result.lateRegistrationError).to.include('before rendering or loading stylesheets');
  expect(result.links).to.deep.equal([
    { path: 'css/tool_panel.css', media: 'screen' },
    { path: 'css/tool_panel.css', media: 'all' },
    { path: 'css/no-such-tool-panel-stylesheet.css', media: 'screen' }
  ]);
  expect(result.loaded).to.equal(true);
  expect(result.errors).to.have.lengthOf(1);
  expect(result.errors[0]).to.include('css/no-such-tool-panel-stylesheet.css');
  expect(result.errors[0]).to.include('missing, missing-shared');
  expect(result.disabledHidden).to.equal(true);
  expect(result.disabledInitialized).to.equal(true);
  expect(result.retained).to.equal(true);
  expect(result.continuedAfterFailure).to.equal(true);
});

Then('panel styles match the original cascade in desktop and mobile layouts', async function () {
  const results = await appHelper.getWebClient().execute(async () => {
    const paths = [
      'css/main.css', 'css/tool_panel.css', 'css/navigation_pane.css',
      'css/note_files_panel.css', 'css/commentary_panel.css', 'css/dictionary_panel.css',
      'css/verse_notes.css', 'css/mobile.css'
    ];
    const sourceLinks = paths.map(path => document.head.querySelector(`link[href="${path}"]`));
    const results = [];
    for (const [width, height] of [[900, 550], [500, 900]]) {
      const frame = document.createElement('iframe');
      frame.style.cssText = `position: fixed; left: -2000px; width: ${width}px; height: ${height}px; border: 0`;
      document.body.appendChild(frame);
      try {
        const doc = frame.contentDocument;
        const loaded = sourceLinks.map(source => {
          const link = doc.createElement('link');
          link.rel = 'stylesheet';
          link.href = source.href;
          link.media = source.media;
          const promise = new Promise((resolve, reject) => {
            link.onload = resolve;
            link.onerror = () => reject(new Error(`Could not load ${source.href} in cascade test`));
          });
          doc.head.appendChild(link);
          return promise;
        });
        await Promise.all(loaded);
        doc.body.innerHTML = `
          <section id="notes-panel"><div id="notes-panel-menu"></div><div id="notes-panel-content">
            <table class="note-files-table"><tr><td>Note</td></tr></table></div></section>
          <section id="commentary-panel"><div id="commentary-panel-main-content" class="with-reference-box">
            <span class="commentary-name">Commentary</span><p class="warning-text">Warning</p>
            <div id="commentary-panel-content"><div class="sword-paragraph">Text</div></div></div>
            <div class="tool-panel-reference-box"></div></section>
          <section id="dictionary-panel" class="dict-entry-shown with-reference-box">
            <div id="dictionary-panel-wrapper"></div><div id="dictionary-panel-keys"></div>
            <div id="dictionary-panel-content"><a>Entry</a></div>
            <div id="dictionary-panel-reference-box" class="tool-panel-reference-box"></div></section>
        `;
        const snapshot = () => Array.from(doc.body.querySelectorAll('*'), element => {
          const style = frame.contentWindow.getComputedStyle(element);
          return Array.from(style, property => [property, style.getPropertyValue(property)]);
        });
        for (const classes of ['', 'Cordova darkmode--activated']) {
          doc.body.className = classes;
          const note = doc.head.querySelector('link[href$="css/note_files_panel.css"]');
          const commentary = doc.head.querySelector('link[href$="css/commentary_panel.css"]');
          const afterPanels = doc.head.querySelector('link[href$="css/verse_notes.css"]');
          doc.head.insertBefore(note, commentary);
          const current = snapshot();
          doc.head.insertBefore(note, afterPanels);
          const original = snapshot();
          results.push({
            width, height, classes,
            portrait: frame.contentWindow.matchMedia('(max-aspect-ratio: 13/10)').matches,
            equal: JSON.stringify(current) === JSON.stringify(original)
          });
        }
      } finally {
        frame.remove();
      }
    }
    return results;
  });
  expect(results).to.have.lengthOf(4);
  for (const result of results) {
    expect(result.portrait, `${result.width}x${result.height}`).to.equal(result.width < result.height);
    expect(result.equal, `${result.width}x${result.height} ${result.classes}`).to.equal(true);
  }
});

Then('panel definitions are registered from their initialized components', async function () {
  const result = await appHelper.getWebClient().execute(() => {
    const registry = require('./app/frontend/components/tool_panel/tool_panels.js');
    const components = [
      [require('./app/frontend/components/tool_panel/tag_assignment_panel/tag_assignment_panel.js'), registry.getInstance('tag-panel')],
      [require('./app/frontend/components/tool_panel/tag_statistics.js'), registry.getInstance('tag-statistics-panel')],
      [require('./app/frontend/components/tool_panel/note_files_panel.js'), registry.getInstance('notes-panel')],
      [require('./app/frontend/components/tool_panel/commentary_panel.js'), registry.getInstance('commentary-panel')],
      [require('./app/frontend/components/tool_panel/word_study_panel/word_study_panel.js'), registry.getInstance('word-study-panel')],
      [require('./app/frontend/components/tool_panel/dictionary_panel.js'), registry.getInstance('dictionary-panel')],
      [require('./app/frontend/components/tool_panel/devotional_panel.js'), registry.getInstance('devotional-panel')],
      [require('./app/frontend/components/tool_panel/translation_comparison.js'), registry.getInstance('compare-panel')]
    ];
    const WordStudyEventHandler = require('./app/frontend/components/tool_panel/word_study_panel/word_study_event_handler.js');
    return components.map(([Component, instance], index) => ({
      id: Component.panelDefinition.id,
      registered: registry.panels[index] === Component.panelDefinition,
      initialized: instance instanceof Component,
      handlerConnected: Component.panelDefinition.id !== 'word-study-panel' ||
        (instance.wordStudyEventHandler instanceof WordStudyEventHandler && instance.wordStudyEventHandler._wordStudyPanel === instance)
    }));
  });
  for (const component of result) {
    expect(component.registered, component.id).to.equal(true);
    expect(component.initialized, component.id).to.equal(true);
    expect(component.handlerConnected, component.id).to.equal(true);
  }
});

Then('a programmatically registered panel can be rendered and initialized', async function () {
  const result = await appHelper.getWebClient().execute(async () => {
    const Registry = require('./app/frontend/components/tool_panel/tool_panel_registry.js');
    const registry = new Registry();
    const buttons = document.createElement('div');
    const panels = document.createElement('div');
    const controller = { initialized: false };
    registry.register({
      id: 'example-panel', title: 'general.loading', event: 'on-example-panel-switched',
      icon: 'fa fa-book', markup: '<section id="example-panel"><span>Example</span></section>',
      init(app) { app.initialized = true; return app; }
    });
    registry.render(buttons, panels);
    await registry.initialize(controller);
    return {
      button: buttons.querySelector('button').getAttribute('rel'),
      panel: panels.firstElementChild.id,
      initialized: controller.initialized && registry.getInstance('example-panel') === controller
    };
  });
  expect(result).to.deep.equal({ button: 'example-panel', panel: 'example-panel', initialized: true });
});

Then('the panel registry rejects invalid registrations and retries failed initialization', async function () {
  const result = await appHelper.getWebClient().execute(async () => {
    const Registry = require('./app/frontend/components/tool_panel/tool_panel_registry.js');
    const registry = new Registry();
    let attempts = 0;
    const panel = {
      id: 'example-panel', title: 'general.loading', event: 'on-example-panel-switched',
      icon: 'fa fa-book', markup: '<section id="example-panel"></section>',
      init() { if (++attempts === 1) throw new Error('Initialization failed'); return {}; }
    };
    registry.register(panel);
    let duplicateError;
    let invalidError;
    let initializationError;
    const featureRegistry = new Registry();
    featureRegistry.register({ ...panel, featureClass: 'feature-ezraTaggingSystem' });
    const invalidFeatureErrors = ['feature-Tagging', 'feature-tagging system', 'tagging', 42].map(featureClass => {
      try { new Registry().register({ ...panel, featureClass }); return null; } catch (error) { return error.message; }
    });
    try { registry.register(panel); } catch (error) { duplicateError = error.message; }
    try { registry.register({ id: 'invalid' }); } catch (error) { invalidError = error.message; }
    registry.render(document.createElement('div'), document.createElement('div'));
    try { await registry.initialize({}); } catch (error) { initializationError = error.message; }
    await registry.initialize({});
    return { duplicateError, invalidError, initializationError, attempts, invalidFeatureErrors };
  });
  expect(result.duplicateError).to.include('already registered');
  expect(result.invalidError).to.equal('Invalid tool panel definition');
  expect(result.invalidFeatureErrors).to.deep.equal(Array(4).fill('Invalid tool panel definition'));
  expect(result.initializationError).to.equal('Initialization failed');
  expect(result.attempts).to.equal(2);
});

Then('panel instances are available only after successful initialization', async function () {
  const result = await appHelper.getWebClient().execute(async () => {
    const Registry = require('./app/frontend/components/tool_panel/tool_panel_registry.js');
    const registry = new Registry();
    const definition = id => ({
      id, title: 'general.loading', event: id, icon: 'fa',
      markup: `<section id="${id}"></section>`, init: () => ({ id })
    });
    const errors = {};
    const capture = (name, operation) => {
      try { operation(); } catch (error) { errors[name] = error.message; }
    };
    const captureAsync = async (name, operation) => {
      try { await operation(); } catch (error) { errors[name] = error.message; }
    };
    capture('unknown', () => registry.getInstance('unknown'));
    const missing = definition('missing');
    delete missing.init;
    capture('missing', () => registry.register(missing));
    const sync = definition('sync');
    const asyncPanel = definition('async');
    const retry = definition('retry');
    let resolveAsync;
    const asyncInstance = {};
    asyncPanel.init = () => new Promise(resolve => { resolveAsync = resolve; });
    let attempts = 0;
    retry.init = () => ++attempts === 1 ? null : { attempts };
    registry.register(sync);
    registry.register(asyncPanel);
    registry.register(retry);
    capture('before', () => registry.getInstance('sync'));
    registry.render(document.createElement('div'), document.createElement('div'));
    await registry.initializePanel('sync', {});
    const syncInstance = registry.getInstance('sync');
    const pending = registry.initializePanel('async', {});
    capture('pending', () => registry.getInstance('async'));
    await captureAsync('concurrent', () => registry.initializePanel('async', {}));
    resolveAsync(asyncInstance);
    await pending;
    await captureAsync('invalid', () => registry.initializePanel('retry', {}));
    capture('failed', () => registry.getInstance('retry'));
    await registry.initialize({});
    await captureAsync('duplicate', () => registry.initializePanel('sync', {}));
    return {
      errors, sync: syncInstance.id,
      asyncIdentity: registry.getInstance('async') === asyncInstance,
      retry: registry.getInstance('retry').attempts
    };
  });
  expect(result.errors.unknown).to.include('Unknown tool panel');
  expect(result.errors.missing).to.equal('Invalid tool panel definition');
  expect(result.errors.before).to.include('has not been initialized');
  expect(result.errors.pending).to.include('has not been initialized');
  expect(result.errors.concurrent).to.include('cannot be initialized');
  expect(result.errors.invalid).to.include('must return an object');
  expect(result.errors.failed).to.include('has not been initialized');
  expect(result.errors.duplicate).to.include('cannot be initialized');
  expect(result.sync).to.equal('sync');
  expect(result.asyncIdentity).to.equal(true);
  expect(result.retry).to.equal(2);
});

Then('word study links invoke their panel actions', async function () {
  const result = await appHelper.getWebClient().execute(async () => {
    const panel = require('./app/frontend/components/tool_panel/tool_panels.js').getInstance('word-study-panel');
    const saved = {
      update: panel.updateWithKey, rewind: panel.rewindStack, reference: panel.openStrongsReference,
      stack: panel.wordStudyPanelStack, first: panel.currentFirstStrongsEntry, current: panel.currentStrongsEntry,
      getEntry: ipcNsi.getStrongsEntry, getJsStrongs: panel.getJsStrongs
    };
    const calls = [];
    const container = document.createElement('div');
    panel.wordStudyPanel[0].appendChild(container);
    try {
      panel.updateWithKey = key => calls.push(['update', key]);
      panel.rewindStack = count => calls.push(['rewind', count]);
      panel.openStrongsReference = key => calls.push(['reference', key]);
      panel.wordStudyPanelStack = ['H1', 'H2'];
      panel.currentFirstStrongsEntry = { rawKey: 'H1' };
      panel.currentStrongsEntry = { rawKey: 'H2' };
      panel.getJsStrongs = () => ({ H3: { lemma: 'test' } });
      ipcNsi.getStrongsEntry = async () => ({ transcription: 'test', phoneticTranscription: 'test' });
      container.innerHTML = panel.getAlternativeStrongsLink('H4') + panel.getBreadcrumbs() +
        '<table>' + await panel.getStrongsReferenceTableRow({ key: 'H3' }) + '</table>';
      for (const action of ['update', 'rewind', 'reference']) {
        container.querySelector(`[data-word-study-action="${action}"]`).click();
      }
      return calls;
    } finally {
      container.remove();
      panel.updateWithKey = saved.update;
      panel.rewindStack = saved.rewind;
      panel.openStrongsReference = saved.reference;
      panel.wordStudyPanelStack = saved.stack;
      panel.currentFirstStrongsEntry = saved.first;
      panel.currentStrongsEntry = saved.current;
      ipcNsi.getStrongsEntry = saved.getEntry;
      panel.getJsStrongs = saved.getJsStrongs;
    }
  });
  expect(result).to.deep.equal([['update', 'H4'], ['rewind', 1], ['reference', 'H3']]);
});

Then('panel buttons show hover, active, suppressed hover and disabled styles', async function () {
  const client = appHelper.getWebClient();
  const button = await client.$('#panel-buttons button[rel="compare-panel"]');
  await (await client.$('#verse-list-tabs')).moveTo();
  const normal = await client.execute(() => {
    const style = getComputedStyle(document.querySelector('#panel-buttons button[rel="compare-panel"]'));
    return { color: style.color, background: style.backgroundColor, border: style.borderColor };
  });
  await button.moveTo();
  const states = await client.execute(() => {
    const element = document.querySelector('#panel-buttons button[rel="compare-panel"]');
    const readStyle = () => {
      const style = getComputedStyle(element);
      return { color: style.color, background: style.backgroundColor, border: style.borderColor };
    };
    try {
      const hovered = readStyle();
      const matchesHover = element.matches(':hover');
      element.classList.add('no-hover');
      const suppressed = readStyle();
      element.classList.remove('no-hover');
      element.disabled = true;
      const disabled = readStyle();
      const disabledOpacity = getComputedStyle(element).opacity;
      element.disabled = false;
      element.classList.add('registry-disabled');
      const registryHidden = getComputedStyle(element).display === 'none';
      element.classList.remove('registry-disabled');
      element.classList.add('hidden');
      const featureHidden = getComputedStyle(element).display === 'none';
      return { hovered, matchesHover, suppressed, disabled, disabledOpacity, registryHidden, featureHidden };
    } finally {
      element.disabled = false;
      element.classList.remove('hidden', 'no-hover', 'registry-disabled');
    }
  });
  await (await client.$('#verse-list-tabs')).moveTo();
  const active = await client.execute(() => {
    const element = document.querySelector('#panel-buttons button[rel="compare-panel"]');
    element.classList.add('active');
    try {
      const style = getComputedStyle(element);
      return {
        color: style.color, background: style.backgroundColor, border: style.borderColor,
        matchesHover: element.matches(':hover')
      };
    } finally {
      element.classList.remove('active');
    }
  });
  expect(states.matchesHover).to.equal(true);
  expect(states.hovered.color).to.equal('rgb(255, 255, 255)');
  expect(states.hovered.background).to.not.equal(normal.background);
  expect(states.hovered.border).to.not.equal(normal.border);
  expect(active.matchesHover).to.equal(false);
  delete active.matchesHover;
  expect(active).to.deep.equal(states.hovered);
  expect(states.suppressed).to.deep.equal(normal);
  expect(states.disabled.color).to.not.equal(states.hovered.color);
  expect(states.disabled.background).to.equal('rgba(0, 0, 0, 0)');
  expect(states.disabledOpacity).to.equal('0.8');
  expect(states.registryHidden).to.equal(true);
  expect(states.featureHidden).to.equal(true);
});

Then('disabling panels preserves controllers and chooses an available panel', async function () {
  const result = await appHelper.getWebClient().execute(async () => {
    const registry = require('./app/frontend/components/tool_panel/tool_panels.js');
    const buttons = document.getElementById('panel-buttons');
    const oldSettings = registry.settings;
    const originalActive = buttons.activePanel;
    const ids = registry.panels.map(panel => panel.id);
    const refs = ids.map(id => registry.getInstance(id));
    registry.settings = { set: async () => {} };
    try {
      await buttons._updatePanels('tag-panel', false);
      await registry.setEnabled('tag-panel', false);
      const fallback = buttons.activePanel;
      const hidden = getComputedStyle(buttons.querySelector('[rel="tag-panel"]')).display === 'none';
      for (const panel of registry.panels) await registry.setEnabled(panel.id, false);
      const closed = buttons.activePanel === '' && document.getElementById('tool-panel').classList.contains('hidden');
      const retained = refs.every((ref, index) => ref === registry.getInstance(ids[index]));
      return { fallback, hidden, closed, retained };
    } finally {
      for (const panel of registry.panels) await registry.setEnabled(panel.id, true);
      registry.settings = oldSettings;
      if (originalActive) await buttons._updatePanels(originalActive, false);
    }
  });
  expect(result.fallback).to.not.equal('tag-panel');
  expect(result.fallback).to.not.equal('');
  expect(result.hidden).to.equal(true);
  expect(result.closed).to.equal(true);
  expect(result.retained).to.equal(true);
});

Then('panel configuration uses defaults when no settings backend is available', async function () {
  const result = await appHelper.getWebClient().execute(async () => {
    const Registry = require('./app/frontend/components/tool_panel/tool_panel_registry.js');
    const Settings = require('./app/frontend/ipc/ipc_settings.js');
    const originalIsTest = platformHelper.isTest;
    const originalIsSupportedPlatform = platformHelper.isSupportedPlatform;
    try {
      platformHelper.isTest = () => false;
      platformHelper.isSupportedPlatform = () => false;
      const settings = new Settings();
      settings._ipcRenderer.call = async () => { throw new Error('Unexpected IPC request'); };
      const registry = new Registry(settings);
      await registry.loadConfiguration();
      const fallback = await settings.get('missing', null);

      platformHelper.isSupportedPlatform = () => true;
      settings._ipcRenderer.call = async () => undefined;
      let invalidError;
      try {
        await new Registry(settings).loadConfiguration();
      } catch (error) {
        invalidError = error.message;
      }
      return { loaded: registry.configurationLoaded, disabled: Array.from(registry.disabledPanels), fallback, invalidError };
    } finally {
      platformHelper.isTest = originalIsTest;
      platformHelper.isSupportedPlatform = originalIsSupportedPlatform;
    }
  });
  expect(result).to.deep.equal({
    loaded: true, disabled: [], fallback: null, invalidError: 'Invalid disabledToolPanels setting'
  });
});

Then('tag retrieval handles an unavailable database backend', async function () {
  const result = await appHelper.getWebClient().execute(async () => {
    const IpcDb = require('./app/frontend/ipc/ipc_db.js');
    const db = new IpcDb();
    const previousWarn = console.warn;
    const warnings = [];
    try {
      console.warn = message => warnings.push(message);
      db._platformHelper.isSupportedPlatform = () => false;
      db._ipcRenderer.callWithTimeout = async () => { throw new Error('Unexpected IPC request'); };
      const first = await db.getAllTags();
      const second = await db.getAllTags();

      db._platformHelper.isSupportedPlatform = () => true;
      db._ipcRenderer.callWithTimeout = async () => ['native-tag'];
      const native = await db.getAllTags();
      db._ipcRenderer.callWithTimeout = async () => { throw new Error('database failed'); };
      let nativeError;
      try {
        await db.getAllTags();
      } catch (error) {
        nativeError = error.message;
      }
      return { first, second, warnings, native, nativeError };
    } finally {
      console.warn = previousWarn;
    }
  });
  expect(result).to.deep.equal({
    first: [], second: [], warnings: ['Tags are unavailable without a database backend.'],
    native: ['native-tag'], nativeError: 'database failed'
  });
});

Then('local module retrieval handles an unavailable native backend', async function () {
  const result = await appHelper.getWebClient().execute(async () => {
    const IpcNsi = require('./app/frontend/ipc/ipc_nsi.js');
    const nsi = new IpcNsi();
    const previousWarn = console.warn;
    const warnings = [];
    try {
      console.warn = message => warnings.push(message);
      nsi._hasNativeBackend = false;
      nsi._ipcRenderer.call = async () => { throw new Error('Unexpected IPC request'); };
      nsi._ipcRenderer.callSync = () => { throw new Error('Unexpected IPC request'); };
      const modules = await nsi.getAllLocalModules('COMMENTARY');
      const synchronous = nsi.getAllLocalModulesSync();
      const ids = await nsi.getAllLocalModuleIds('DICT');

      nsi._hasNativeBackend = true;
      nsi._ipcRenderer.call = async (name, type) => [{ name, type }];
      nsi._ipcRenderer.callSync = (name, type) => [{ name, type }];
      const nativeModules = await nsi.getAllLocalModules('COMMENTARY');
      const nativeSynchronous = nsi.getAllLocalModulesSync('DICT');
      const nativeIds = await nsi.getAllLocalModuleIds('BIBLE');
      nsi._ipcRenderer.call = async () => { throw new Error('SWORD backend failed'); };
      let nativeError;
      try {
        await nsi.getAllLocalModules('COMMENTARY');
      } catch (error) {
        nativeError = error.message;
      }
      return { modules, synchronous, ids, warnings, nativeModules, nativeSynchronous, nativeIds, nativeError };
    } finally {
      console.warn = previousWarn;
    }
  });
  expect(result).to.deep.equal({
    modules: [], synchronous: [], ids: [],
    warnings: ['SWORD modules are unavailable without a native backend.'],
    nativeModules: [{ name: 'nsi_getAllLocalModules', type: 'COMMENTARY' }],
    nativeSynchronous: [{ name: 'nsi_getAllLocalModulesSync', type: 'DICT' }],
    nativeIds: [{ name: 'nsi_getAllLocalModuleIds', type: 'BIBLE' }],
    nativeError: 'SWORD backend failed'
  });
});

Then('registry settings preserve unknown panels and serialize changes', async function () {
  const result = await appHelper.getWebClient().execute(async () => {
    const Registry = require('./app/frontend/components/tool_panel/tool_panel_registry.js');
    let stored = ['future-panel'];
    const writes = [];
    const settings = {
      get: async () => stored,
      set: async (key, value) => {
        await new Promise(resolve => setTimeout(resolve, 5));
        stored = value.slice();
        writes.push(stored.slice());
      }
    };
    const registry = new Registry(settings);
    registry.register({ id: 'example-panel', title: 'general.loading', event: 'example', icon: 'fa',
                        markup: '<section id="example-panel"></section>', init: () => ({}) });
    await registry.loadConfiguration();
    const buttons = document.createElement('div');
    buttons.setPanelEnabled = async () => {};
    registry.render(buttons, document.createElement('div'));
    await Promise.all([registry.setEnabled('example-panel', false), registry.setEnabled('example-panel', true)]);
    await registry.setEnabled('example-panel', false);
    const restored = new Registry(settings);
    restored.register({ id: 'example-panel', title: 'general.loading', event: 'example', icon: 'fa',
                        markup: '<section id="example-panel"></section>', init: () => ({}) });
    await restored.loadConfiguration();
    return { writes, restored: restored.isEnabled('example-panel'), unknown: restored.disabledPanels.has('future-panel') };
  });
  expect(result.writes).to.deep.equal([['future-panel', 'example-panel'], ['future-panel'], ['future-panel', 'example-panel']]);
  expect(result.restored).to.equal(false);
  expect(result.unknown).to.equal(true);
});

Then('registry availability persists through the settings backend', async function () {
  const result = await appHelper.getWebClient().execute(async () => {
    const Registry = require('./app/frontend/components/tool_panel/tool_panel_registry.js');
    const ipc = ipcSettings._ipcRenderer;
    const key = 'disabledToolPanels';
    const hadValue = await ipc.call('settings_has', 'config', key);
    const oldValue = await ipc.call('settings_get', 'config', key, []);
    const settings = {
      get: (name, fallback) => ipc.call('settings_get', 'config', name, fallback),
      set: (name, value) => ipc.call('settings_set', 'config', name, value)
    };
    const definition = { id: 'example-panel', title: 'general.loading', event: 'example', icon: 'fa',
                         markup: '<section id="example-panel"></section>', init: () => ({}) };
    try {
      await settings.set(key, ['unknown-panel']);
      const registry = new Registry(settings);
      registry.register(definition);
      await registry.loadConfiguration();
      const buttons = document.createElement('div');
      buttons.setPanelEnabled = async () => {};
      registry.render(buttons, document.createElement('div'));
      await registry.setEnabled('example-panel', false);
      const restarted = new Registry(settings);
      restarted.register(definition);
      await restarted.loadConfiguration();
      return { enabled: restarted.isEnabled('example-panel'), ids: Array.from(restarted.disabledPanels) };
    } finally {
      if (hadValue) await settings.set(key, oldValue);
      else await ipc.call('settings_delete', 'config', key);
    }
  });
  expect(result).to.deep.equal({ enabled: false, ids: ['unknown-panel', 'example-panel'] });
});

Then('failed panel settings are reported without changing availability', async function () {
  const result = await appHelper.getWebClient().execute(async () => {
    const registry = require('./app/frontend/components/tool_panel/tool_panels.js');
    const oldSettings = registry.settings;
    registry.settings = { set: async () => { throw new Error('storage failed'); } };
    try {
      let error;
      try { await registry.setEnabled('dictionary-panel', false); } catch (failure) { error = failure.message; }
      return { message: error, enabled: registry.isEnabled('dictionary-panel'),
               hidden: document.querySelector('[rel="dictionary-panel"]').classList.contains('registry-disabled') };
    } finally {
      registry.settings = oldSettings;
    }
  });
  expect(result).to.deep.equal({ message: 'storage failed', enabled: true, hidden: false });
});

Then('panel selection failures roll back configuration changes', async function () {
  const result = await appHelper.getWebClient().execute(async () => {
    const registry = require('./app/frontend/components/tool_panel/tool_panels.js');
    const buttons = document.getElementById('panel-buttons');
    const oldSettings = registry.settings;
    const oldMethod = buttons.setPanelEnabled;
    const writes = [];
    let attempts = 0;
    registry.settings = { set: async (key, value) => writes.push(value.slice()) };
    buttons.setPanelEnabled = async () => {
      if (++attempts === 1) throw new Error('selection failed');
    };
    try {
      let message;
      try { await registry.setEnabled('dictionary-panel', false); } catch (error) { message = error.message; }
      return { message, writes, enabled: registry.isEnabled('dictionary-panel'), attempts };
    } finally {
      registry.settings = oldSettings;
      buttons.setPanelEnabled = oldMethod;
    }
  });
  expect(result).to.deep.equal({
    message: 'selection failed', writes: [['dictionary-panel'], []], enabled: true, attempts: 2
  });
});

Then('disabled panel links show a notification without opening the panel', async function () {
  const result = await appHelper.getWebClient().execute(async () => {
    const registry = require('./app/frontend/components/tool_panel/tool_panels.js');
    const helper = require('./app/frontend/helpers/sword_url_helper.js');
    const oldSettings = registry.settings;
    const oldNotify = registry.notifyDisabled;
    const oldModule = ipcNsi.getLocalModule;
    const dictionary = registry.getInstance('dictionary-panel');
    const oldOpen = dictionary.openModuleEntry;
    let notifications = 0;
    let opened = 0;
    registry.settings = { set: async () => {} };
    registry.notifyDisabled = () => { notifications++; };
    ipcNsi.getLocalModule = async () => ({ name: 'Test', type: 'DICTIONARY' });
    dictionary.openModuleEntry = async () => { opened++; };
    try {
      await registry.setEnabled('dictionary-panel', false);
      await helper.handleSwordUrl('sword://Test/entry');
      await document.getElementById('panel-buttons')._updatePanels('dictionary-panel', false);
      return { notifications, opened, enabled: registry.isEnabled('dictionary-panel') };
    } finally {
      await registry.setEnabled('dictionary-panel', true);
      registry.settings = oldSettings;
      registry.notifyDisabled = oldNotify;
      ipcNsi.getLocalModule = oldModule;
      dictionary.openModuleEntry = oldOpen;
    }
  });
  expect(result).to.deep.equal({ notifications: 2, opened: 0, enabled: false });
});

Then('startup ignores unavailable saved panel selections', async function () {
  const result = await appHelper.getWebClient().execute(async () => {
    const PanelButtons = require('./app/frontend/components/tool_panel/panel_buttons.js');
    const events = require('./app/frontend/controllers/event_controller.js');
    const oldGet = ipcSettings.get;
    const oldSet = ipcSettings.set;
    const oldSubscribe = events.subscribe;
    const root = document.getElementById('tool-panel');
    const wasHidden = root.classList.contains('hidden');
    let allDisabled = false;
    let savedPanel = 'tag-panel';
    let mobile = false;
    const buttons = [
      { getAttribute: name => ({ rel: 'tag-panel', event: 'tag', default: 'true' })[name],
        hasAttribute: () => true, classList: { contains: name => name === 'registry-disabled' },
        addEventListener() {}, disabled: false },
      { getAttribute: name => ({ rel: 'compare-panel', event: 'compare', default: 'false' })[name],
        hasAttribute: () => true, classList: { contains: name => allDisabled && name === 'registry-disabled' },
        addEventListener() {}, disabled: false }
    ];
    const saved = [];
    try {
      ipcSettings.get = async () => savedPanel;
      ipcSettings.set = async (key, value) => saved.push(value);
      events.subscribe = () => ({ remove() {} });
      const connect = async () => {
        const state = {
          _activePanel: null, panelEvents: {}, _platformHelper: { isMobile: () => mobile },
          shadowRoot: { querySelector: () => ({ assignedElements: () => buttons }) },
          querySelectorAll: () => buttons,
          querySelector: selector => buttons.find(button => selector.includes(button.getAttribute('rel'))),
          _togglePanel: async () => {}
        };
        for (const method of ['_initButton', '_getButtonForPanel', '_firstAvailable', '_isAvailable']) {
          state[method] = PanelButtons.prototype[method];
        }
        await PanelButtons.prototype._connect.call(state);
        return state._activePanel;
      };
      const disabled = await connect();
      savedPanel = 'removed-panel';
      const stale = await connect();
      allDisabled = true;
      const none = await connect();
      allDisabled = false;
      savedPanel = 'compare-panel';
      mobile = true;
      const mobileActive = await connect();
      return { disabled, stale, none, mobileActive, saved };
    } finally {
      root.classList.toggle('hidden', wasHidden);
      ipcSettings.get = oldGet;
      ipcSettings.set = oldSet;
      events.subscribe = oldSubscribe;
    }
  });
  expect(result).to.deep.equal({
    disabled: 'compare-panel', stale: 'compare-panel', none: '', mobileActive: '',
    saved: ['compare-panel', 'compare-panel', '']
  });
});

Then('contextual availability respects disabled panels', async function () {
  const result = await appHelper.getWebClient().execute(async () => {
    const registry = require('./app/frontend/components/tool_panel/tool_panels.js');
    const buttons = document.getElementById('panel-buttons');
    const oldSettings = registry.settings;
    const originalActive = buttons.activePanel;
    const noteButton = document.getElementById('note-files-panel-button');
    const hiddenBefore = noteButton.classList.contains('hidden');
    registry.settings = { set: async () => {} };
    try {
      for (const panel of registry.panels) {
        if (panel.id !== 'tag-statistics-panel') await registry.setEnabled(panel.id, false);
      }
      buttons.enable('tag-statistics-panel');
      await buttons._updatePanels('tag-statistics-panel', false);
      document.body.classList.add('tool-panel-fullscreen');
      buttons.disable('tag-statistics-panel');
      await new Promise(resolve => setTimeout(resolve, 150));
      const closed = buttons.activePanel === '' && document.getElementById('tool-panel').classList.contains('hidden');
      await registry.setEnabled('notes-panel', true);
      return { closed, exitedFullscreen: !document.body.classList.contains('tool-panel-fullscreen'),
               hiddenUnchanged: noteButton.classList.contains('hidden') === hiddenBefore };
    } finally {
      document.body.classList.remove('tool-panel-fullscreen');
      buttons.enable('tag-statistics-panel');
      for (const panel of registry.panels) await registry.setEnabled(panel.id, true);
      registry.settings = oldSettings;
      if (originalActive) await buttons._updatePanels(originalActive, false);
    }
  });
  expect(result).to.deep.equal({ closed: true, exitedFullscreen: true, hiddenUnchanged: true });
});

Then('commentary settings preserve and apply custom module order', async function () {
  const result = await appHelper.getWebClient().execute(async () => {
    const registry = require('./app/frontend/components/tool_panel/tool_panels.js');
    const panel = registry.getInstance('commentary-panel');
    const originalGet = ipcSettings.get;
    const originalSet = ipcSettings.set;
    const saved = {};

    try {
      ipcSettings.get = async (key, fallback) => {
        if (key === 'commentaryOrder') return ['Second', 'First'];
        if (key === 'shownCommentaries') return ['Second'];
        return fallback;
      };

      const modules = [
        { name: 'First', description: 'First commentary', category: 'COMMENTARY' },
        { name: 'Second', description: 'Second commentary', category: 'COMMENTARY' }
      ];
      const ordered = await panel.getOrderedCommentaries(modules);

      const list = document.createElement('div');
      list.id = 'commentary-settings-list';
      for (const moduleName of ['Second', 'First']) {
        const row = document.createElement('div');
        row.className = 'commentary-settings-row';
        const checkbox = document.createElement('input');
        checkbox.type = 'checkbox';
        checkbox.setAttribute('data-commentary-name', moduleName);
        checkbox.checked = moduleName === 'Second';
        row.appendChild(checkbox);
        list.appendChild(row);
      }
      document.body.appendChild(list);

      ipcSettings.set = async (key, value) => {
        saved[key] = value.slice();
      };

      await panel.saveCommentarySettings();
      list.remove();

      return {
        ordered: ordered.map(commentary => commentary.name),
        saved
      };
    } finally {
      ipcSettings.get = originalGet;
      ipcSettings.set = originalSet;
    }
  });

  expect(result).to.deep.equal({
    ordered: ['Second', 'First'],
    saved: {
      commentaryOrder: ['Second', 'First'],
      shownCommentaries: ['Second']
    }
  });
});
