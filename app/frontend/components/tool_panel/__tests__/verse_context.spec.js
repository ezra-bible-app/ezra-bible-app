/* This file is part of Ezra Bible App.
   Copyright (C) 2026 Ezra Bible App Development Team <contact@ezrabibleapp.net>
   Licensed under the GNU General Public License, version 2 or later. */

const fs = require('fs');
const path = require('path');
require('../../../../../lib/jquery/jquery.js');

jest.mock('../../../helpers/sword_url_helper.js', () => ({ initSwordUrlLinks: jest.fn() }));
jest.mock('dropbox', () => ({ DropboxAuth: jest.fn() }));

const { renderVerseContext } = require('../verse_context.js');
const WordStudyPanel = require('../word_study_panel/word_study_panel.js');
const WordStudyController = require('../../../controllers/word_study_controller.js');
const CommentaryPanel = require('../commentary_panel.js');
const i18nHelper = require('../../../helpers/i18n_helper.js');
const OptionsMenu = require('../../options_menu/options_menu.js');
const referenceVerseController = require('../../../controllers/reference_verse_controller.js');
const verseListController = require('../../../controllers/verse_list_controller.js');

describe('fullscreen tool panel verse context', () => {
  let context;

  beforeEach(() => {
    window.$ = window.jQuery;
    document.documentElement.classList.add('feature-ezraWordStudy');
    document.body.innerHTML = `
      <div class="verse-list-rtl">
        <div class="verse-box" verse-bible-book-short="Gen">
          <div class="verse-reference-content">1:1</div>
          <div class="verse-text first-bible-text"><w class="strongs-hl">First</w><sup class="strongs">H1</sup> verse</div>
          <div class="verse-text second-bible-text"><w>Second</w> translation</div>
        </div>
        <div class="verse-box" verse-bible-book-short="Exod">
          <div class="verse-reference-content">1:2</div>
          <div class="verse-text first-bible-text">Another verse</div>
        </div>
      </div>
      <div id="word-study-panel-wrapper">
        <div id="word-study-panel-verse-context" class="tool-panel-verse-context"></div>
        <div id="word-study-panel-content"></div>
      </div>
      <div id="commentary-panel-verse-context" class="tool-panel-verse-context"></div>`;
    context = document.getElementById('word-study-panel-verse-context');
    window.uiHelper = { configureButtonStyles: jest.fn() };
    window.ipcDb = { getBookTitleTranslation: jest.fn(async code => ({ Gen: 'Genesis', Exod: 'Exodus' })[code]) };
  });

  afterEach(() => {
    document.documentElement.classList.remove('feature-ezraWordStudy');
    delete window.$;
    delete window.uiHelper;
    delete window.ipcNsi;
    delete window.ipcDb;
    delete window.app_controller;
    delete window.platformHelper;
    delete window.i18n;
    document.head.innerHTML = '';
    document.body.innerHTML = '';
    document.body.className = '';
    jest.restoreAllMocks();
  });

  it('renders the source translation without injected Strong’s numbers or highlights', () => {
    const source = document.querySelector('.second-bible-text');
    renderVerseContext(context, source);

    expect(context.textContent).toBe('1:1Second translation');
    expect(context.querySelector('.verse-text').dir).toBe('rtl');
    expect(context.querySelector('.second-bible-text')).toBeNull();

    renderVerseContext(context, document.querySelector('.first-bible-text'));
    expect(context.textContent).toBe('1:1First verse');
    expect(context.querySelector('.strongs-hl')).toBeNull();
    expect(document.querySelector('.verse-box .strongs-hl')).not.toBeNull();

    renderVerseContext(context, null);
    expect(context.childNodes).toHaveLength(0);
  });

  it('removes cross references and footnotes while preserving verse words in both panels', () => {
    const source = document.querySelector('.first-bible-text');
    source.innerHTML = `Before <note class="sword-note" type="crossReference" style="display:inline-block">
      <div class="sword-xref-marker">x</div><reference>John 1:1</reference></note>
      <div class="sword-xref-marker">x</div><q class="sword-quote-jesus"><w>Jesus</w> spoke</q>
      <note class="sword-note" type="study"><div class="sword-note-marker">a</div>Footnote text</note>
      <div class="sword-note-marker">b</div>`;
    const word = source.querySelector('w');
    const commentaryContext = document.getElementById('commentary-panel-verse-context');
    renderVerseContext(context, source, word);
    renderVerseContext(commentaryContext, source);

    for (const panelContext of [context, commentaryContext]) {
      expect(panelContext.querySelector('.sword-xref-marker')).toBeNull();
      expect(panelContext.querySelector('[type="crossReference"]')).toBeNull();
      expect(panelContext.textContent).not.toContain('John 1:1');
      expect(panelContext.querySelector('.sword-quote-jesus').textContent).toBe('Jesus spoke');
      expect(panelContext.querySelector('.sword-note')).toBeNull();
      expect(panelContext.querySelector('.sword-note-marker')).toBeNull();
      expect(panelContext.textContent).not.toContain('Footnote text');
    }
    expect(context.querySelector('.verse-context-strongs-hl').textContent).toBe('Jesus');
    expect(source.querySelectorAll('.sword-xref-marker')).toHaveLength(2);
    expect(source.querySelectorAll('.sword-note-marker')).toHaveLength(2);
  });

  it('updates red-letter styling for both contexts when the display option changes', () => {
    const menu = Object.create(OptionsMenu.prototype);
    menu._redLetterOption = { isChecked: true };
    jest.spyOn(referenceVerseController, 'getCurrentReferenceVerse').mockReturnValue($());
    jest.spyOn(verseListController, 'getCurrentVerseList').mockReturnValue($());
    const commentaryContext = document.getElementById('commentary-panel-verse-context');
    const source = document.querySelector('.first-bible-text');
    source.innerHTML = '<q class="sword-quote-jesus">Jesus spoke</q>';
    renderVerseContext(context, source);
    renderVerseContext(commentaryContext, source);
    const mainCss = fs.readFileSync(path.join(__dirname, '../../../../../css/main.css'), 'utf8');
    const style = document.createElement('style');
    style.textContent = mainCss;
    document.head.appendChild(style);
    const rules = Array.from(style.sheet.cssRules);
    expect(rules.find(rule => rule.selectorText === '.verse-list-with-red-letters .sword-quote-jesus')
      .style.getPropertyValue('color')).toBe('var(--text-color-red)');
    expect(rules.find(rule => rule.selectorText === '.darkmode--activated .verse-list-with-red-letters .sword-quote-jesus')
      .style.getPropertyValue('color')).toBe('var(--text-color-red-darkmode)');

    menu.renderRedLettersBasedOnOption();
    expect(context.classList.contains('verse-list-with-red-letters')).toBe(true);
    expect(commentaryContext.classList.contains('verse-list-with-red-letters')).toBe(true);
    menu._redLetterOption.isChecked = false;
    menu.renderRedLettersBasedOnOption();
    expect(context.classList.contains('verse-list-with-red-letters')).toBe(false);
    expect(commentaryContext.classList.contains('verse-list-with-red-letters')).toBe(false);
  });

  it('only displays context in panel fullscreen mode', () => {
    const style = document.createElement('style');
    style.textContent = fs.readFileSync(path.join(__dirname, '../../../../../css/tool_panel.css'), 'utf8');
    document.head.appendChild(style);
    renderVerseContext(context, document.querySelector('.first-bible-text'));

    expect(getComputedStyle(context).display).toBe('none');
    document.body.classList.add('tool-panel-fullscreen');
    expect(getComputedStyle(context).display).toBe('block');
    document.body.classList.remove('tool-panel-fullscreen');
    expect(getComputedStyle(context).display).toBe('none');
  });

  it('disables vertical overscroll on tool panel scroll containers only', () => {
    const style = document.createElement('style');
    style.textContent = fs.readFileSync(path.join(__dirname, '../../../../../css/tool_panel.css'), 'utf8');
    document.head.appendChild(style);
    const panel = document.createElement('aside');
    panel.id = 'tool-panel';
    const scrollContainerIds = ['tags-content-global', 'tag-statistics-panel-content', 'word-study-panel-wrapper',
      'dictionary-panel-keys', 'dictionary-panel-content', 'dictionary-panel-reference-box',
      'commentary-panel-main-content', 'commentary-panel-reference-box', 'compare-panel-wrapper', 'notes-panel-content'];
    for (const id of scrollContainerIds) {
      const container = document.createElement('div');
      container.id = id;
      container.classList.add('scrollable');
      panel.appendChild(container);
    }
    const rule = Array.from(style.sheet.cssRules).find(item => item.selectorText === '#tool-panel .scrollable');

    expect(rule.style.getPropertyValue('overscroll-behavior-y')).toBe('none');
    for (const id of scrollContainerIds) {
      expect(panel.querySelector(`#${id}`).matches(rule.selectorText)).toBe(true);
    }
    const outside = document.createElement('div');
    outside.className = 'scrollable';
    expect(outside.matches(rule.selectorText)).toBe(false);
  });

  it('highlights only the exact source word without changing the source verse', () => {
    const source = document.querySelector('.first-bible-text');
    source.innerHTML = '<w class="strongs-hl">Repeated</w> and <span><w>Repeated</w></span>';
    const words = source.querySelectorAll('w');
    renderVerseContext(context, source, words[1]);

    const displayedWords = context.querySelectorAll('w');
    expect(displayedWords[0].classList.contains('strongs-hl')).toBe(false);
    expect(displayedWords[0].classList.contains('verse-context-strongs-hl')).toBe(false);
    expect(displayedWords[1].classList.contains('verse-context-strongs-hl')).toBe(true);
    expect(words[0].classList.contains('strongs-hl')).toBe(true);
    expect(words[1].classList.contains('verse-context-strongs-hl')).toBe(false);

    renderVerseContext(context, source, words[0]);
    expect(context.querySelectorAll('.verse-context-strongs-hl')).toHaveLength(1);
    expect(context.querySelector('w').classList.contains('verse-context-strongs-hl')).toBe(true);
    renderVerseContext(context, source);
    expect(context.querySelector('.verse-context-strongs-hl')).toBeNull();
  });

  it('uses distinct highlight colors in light and dark modes', () => {
    const style = document.createElement('style');
    style.textContent = fs.readFileSync(path.join(__dirname, '../../../../../css/tool_panel.css'), 'utf8');
    document.head.appendChild(style);
    const word = document.querySelector('.second-bible-text w');
    renderVerseContext(context, word.closest('.verse-text'), word);
    const highlightedWord = context.querySelector('.verse-context-strongs-hl');
    expect(getComputedStyle(highlightedWord).backgroundColor).toBe('rgb(196, 220, 255)');
    document.body.classList.add('darkmode--activated');
    const rules = Array.from(style.sheet.cssRules);
    expect(rules.find(rule => rule.selectorText === '.darkmode--activated #word-study-panel-verse-context .verse-context-strongs-hl')
      .style.getPropertyValue('background-color')).toBe('var(--highlight-object-color-dark)');
  });

  it('keeps the original verse while navigating Strong’s entries and clears it for a search', async () => {
    const panel = Object.create(WordStudyPanel.prototype);
    panel.getJsStrongs = () => ({ H1: { lemma: 'lemma' } });
    panel.getHeader = () => '';
    panel.getBreadcrumbs = () => '';
    panel.getExtendedStrongsInfo = async () => '';
    panel.wordStudyPanelHeader = $('<div>');
    panel.wordStudyPanelHelp = $('<div>');
    panel.wordStudyPanelBreadcrumbs = $('<div>');
    panel.wordStudyPanelContent = $('#word-study-panel-content');
    panel.wordStudyPanelCopyButton = $('<div>');
    panel._occurrencesHelper = { attachOccurrencesEventHandlers: jest.fn() };
    panel._vinesHelper = { attachVinesEventHandlers: jest.fn() };

    const entry = { key: 'H1', rawKey: 'H1' };
    const word = document.querySelector('.second-bible-text w');
    await panel.update(entry, [], true, {}, word);
    expect(context.textContent).toBe('Genesis 1:1Second translation');
    expect(context.querySelector('w').classList.contains('verse-context-strongs-hl')).toBe(true);
    await panel.update(entry);
    expect(context.textContent).toBe('Genesis 1:1Second translation');
    expect(context.querySelector('w').classList.contains('verse-context-strongs-hl')).toBe(true);
    await panel.update(entry, [], true);
    expect(context.textContent).toBe('');
  });

  it('updates localized book names without duplicating them and uses the Psalm name', async () => {
    const panel = Object.create(WordStudyPanel.prototype);
    panel._contextReferenceSequence = 0;
    panel._contextBookCode = 'Gen';
    renderVerseContext(context, document.querySelector('.first-bible-text'));

    await panel.updateVerseContextReference();
    expect(context.querySelector('strong').textContent).toBe('Genesis 1:1');
    window.ipcDb.getBookTitleTranslation.mockResolvedValue('Génesis');
    await panel.updateVerseContextReference();
    expect(context.querySelector('strong').textContent).toBe('Génesis 1:1');

    panel._contextBookCode = 'Ps';
    jest.spyOn(i18nHelper, 'getPsalmTranslation').mockResolvedValue('Psalm');
    await panel.updateVerseContextReference();
    expect(context.querySelector('strong').textContent).toBe('Psalm 1:1');
  });

  it('does not apply an outdated book name after the context changes', async () => {
    const panel = Object.create(WordStudyPanel.prototype);
    panel._contextReferenceSequence = 0;
    panel._contextBookCode = 'Gen';
    let finishFirst;
    window.ipcDb.getBookTitleTranslation.mockImplementation(code => code === 'Gen'
      ? new Promise(resolve => { finishFirst = resolve; })
      : Promise.resolve('Exodus'));
    renderVerseContext(context, document.querySelector('.first-bible-text'));
    const first = panel.updateVerseContextReference();
    renderVerseContext(context, document.querySelectorAll('.first-bible-text')[1]);
    panel._contextBookCode = 'Exod';
    await panel.updateVerseContextReference();
    finishFirst('Genesis');
    await first;
    expect(context.querySelector('strong').textContent).toBe('Exodus 1:2');
  });

  it('passes the actual source word to the word study panel', async () => {
    const controller = Object.create(WordStudyController.prototype);
    controller.getJsStrongs = () => ({ H1: { lemma: 'lemma' } });
    controller.getStrongsEntryWithRawKey = async () => ({ key: 'H1', rawKey: 'H1', transcription: '' });
    controller.strongsBox = $('<div>');
    controller._currentWordElement = null;
    controller._wordInfoRequestId = 0;
    controller._wordStudyPanel = { update: jest.fn() };
    const word = document.querySelector('.second-bible-text w');

    await controller.showWordInfo(['H1'], false, [], word);
    expect(controller._wordStudyPanel.update).toHaveBeenCalledWith(
      expect.objectContaining({ key: 'H1' }), [], true, {}, word);
    await controller.showWordInfo(['H1'], false);
    expect(controller._wordStudyPanel.update).toHaveBeenLastCalledWith(
      expect.objectContaining({ key: 'H1' }), [], true, {}, null);
  });

  it('does not replace newer word study content with a slower earlier update', async () => {
    const panel = Object.create(WordStudyPanel.prototype);
    panel.getJsStrongs = () => ({ H1: { lemma: 'first' }, H2: { lemma: 'second' } });
    panel.getHeader = () => '';
    panel.getBreadcrumbs = () => '';
    let finishFirst;
    panel.getExtendedStrongsInfo = entry => entry.key === 'H1'
      ? new Promise(resolve => { finishFirst = resolve; })
      : Promise.resolve('second content');
    panel.wordStudyPanelHeader = $('<div>');
    panel.wordStudyPanelHelp = $('<div>');
    panel.wordStudyPanelBreadcrumbs = $('<div>');
    panel.wordStudyPanelContent = $('#word-study-panel-content');
    panel.wordStudyPanelCopyButton = $('<div>');
    panel._occurrencesHelper = { attachOccurrencesEventHandlers: jest.fn() };
    panel._vinesHelper = { attachVinesEventHandlers: jest.fn() };
    const words = document.querySelectorAll('.verse-box w');

    const first = panel.update({ key: 'H1', rawKey: 'H1' }, [], true, {}, words[0]);
    await panel.update({ key: 'H2', rawKey: 'H2' }, [], true, {}, words[1]);
    finishFirst('first content');
    await first;

    expect(context.textContent).toBe('Genesis 1:1Second translation');
    expect(panel.wordStudyPanelContent.text()).toBe('second content');
  });

  it('ignores a slower word lookup after a newer word has been chosen', async () => {
    const controller = Object.create(WordStudyController.prototype);
    controller.getJsStrongs = () => ({ H1: { lemma: 'first' }, H2: { lemma: 'second' } });
    controller._wordInfoRequestId = 0;
    controller._currentWordElement = null;
    controller.strongsBox = $('<div>');
    controller._wordStudyPanel = { update: jest.fn() };
    let finishFirst;
    controller.getStrongsEntryWithRawKey = rawKey => rawKey === 'H1'
      ? new Promise(resolve => { finishFirst = resolve; })
      : Promise.resolve({ key: 'H2', rawKey: 'H2', transcription: '' });
    const words = document.querySelectorAll('.verse-box w');

    const first = controller.showWordInfo(['H1'], false, [], words[0]);
    await controller.showWordInfo(['H2'], false, [], words[1]);
    finishFirst({ key: 'H1', rawKey: 'H1', transcription: '' });
    await first;

    expect(controller._wordStudyPanel.update).toHaveBeenCalledTimes(1);
    expect(controller._wordStudyPanel.update).toHaveBeenCalledWith(
      expect.objectContaining({ key: 'H2' }), [], true, {}, words[1]);
  });

  it('tracks the first commentary verse and clears it when the selection is empty', async () => {
    const panel = Object.create(CommentaryPanel.prototype);
    panel.isPanelActive = () => true;
    panel._refreshSequence = 0;
    document.body.insertAdjacentHTML('beforeend', `
      <div id="commentary-panel-help-no-commentaries"></div>
      <div id="commentary-panel-header"></div>
      <div id="commentary-panel-content"></div>
      <div id="commentary-panel-reference-box"></div>`);
    window.ipcNsi = { getAllLocalModules: async () => [] };
    window.app_controller = { verse_selection: {
      getSelectedVerseBoxes: () => document.querySelectorAll('.verse-box'),
      getSelectedVerseLabelText: async () => '1:1'
    } };
    window.i18n = { t: key => key };
    window.platformHelper = { isCordova: () => false };
    panel.showHelpBox = jest.fn();
    panel.performContentRefresh = jest.fn();

    await panel.performRefresh(document.querySelectorAll('.verse-box'));
    const commentaryContext = document.getElementById('commentary-panel-verse-context');
    expect(commentaryContext.textContent).toBe('Genesis 1:1First verse');
    expect(commentaryContext.querySelector('.verse-context-strongs-hl')).toBeNull();
    await panel.performRefresh([document.querySelectorAll('.verse-box')[1]]);
    expect(commentaryContext.textContent).toBe('Exodus 1:2Another verse');
    window.ipcDb.getBookTitleTranslation.mockResolvedValue('Éxodo');
    await panel.performRefresh([document.querySelectorAll('.verse-box')[1]]);
    expect(commentaryContext.textContent).toBe('Éxodo 1:2Another verse');
    document.querySelectorAll('.verse-box')[1].setAttribute('verse-bible-book-short', 'Ps');
    jest.spyOn(i18nHelper, 'getPsalmTranslation').mockResolvedValue('Psalm');
    await panel.performRefresh([document.querySelectorAll('.verse-box')[1]]);
    expect(commentaryContext.textContent).toBe('Psalm 1:2Another verse');
    window.app_controller.verse_selection.getSelectedVerseBoxes = () => [];
    await panel.performRefresh([]);
    expect(commentaryContext.textContent).toBe('');
  });

  it('ignores a stale commentary book name after the selection changes or clears', async () => {
    const panel = Object.create(CommentaryPanel.prototype);
    panel.isPanelActive = () => true;
    panel._refreshSequence = 0;
    document.body.insertAdjacentHTML('beforeend', `
      <div id="commentary-panel-help-no-commentaries"></div>
      <div id="commentary-panel-header"></div>
      <div id="commentary-panel-content"></div>
      <div id="commentary-panel-reference-box"></div>`);
    window.ipcNsi = { getAllLocalModules: async () => [] };
    window.app_controller = { verse_selection: {
      getSelectedVerseBoxes: () => document.querySelectorAll('.verse-box'),
      getSelectedVerseLabelText: async () => '1:2'
    } };
    window.i18n = { t: key => key };
    window.platformHelper = { isCordova: () => false };
    panel.showHelpBox = jest.fn();
    panel.performContentRefresh = jest.fn();
    let finishFirst;
    window.ipcDb.getBookTitleTranslation.mockImplementation(code => code === 'Gen'
      ? new Promise(resolve => { finishFirst = resolve; })
      : Promise.resolve('Exodus'));
    const boxes = document.querySelectorAll('.verse-box');
    const first = panel.performRefresh([boxes[0]]);
    await panel.performRefresh([boxes[1]]);
    finishFirst('Genesis');
    await first;
    const commentaryContext = document.getElementById('commentary-panel-verse-context');
    expect(commentaryContext.querySelector('strong').textContent).toBe('Exodus 1:2');

    const pending = panel.performRefresh([boxes[0]]);
    window.app_controller.verse_selection.getSelectedVerseBoxes = () => [];
    await panel.performRefresh([]);
    finishFirst('Genesis');
    await pending;
    expect(commentaryContext.textContent).toBe('');
  });

  it('does not render a stale commentary after the selected verse changes', async () => {
    const panel = Object.create(CommentaryPanel.prototype);
    panel._refreshSequence = 1;
    let finishFirst;
    panel.getCommentaryContent = boxes => boxes[0] === 'first'
      ? new Promise(resolve => { finishFirst = resolve; })
      : Promise.resolve('second commentary');
    panel.renderContentInPanel = jest.fn();
    panel.attachContentEventListeners = jest.fn();
    panel.getBoxContent = () => document.createElement('div');
    window.platformHelper = { isCordova: () => false };

    const first = panel.performContentRefresh(['first'], true, 1);
    panel._refreshSequence = 2;
    await panel.performContentRefresh(['second'], true, 2);
    finishFirst('first commentary');
    await first;

    expect(panel.renderContentInPanel).toHaveBeenCalledTimes(1);
    expect(panel.renderContentInPanel).toHaveBeenCalledWith('second commentary');
  });
});
