/* This file is part of Ezra Bible App.
   Copyright (C) 2026 Ezra Bible App Development Team <contact@ezrabibleapp.net>
   Licensed under the GNU General Public License, version 2 or later. */

const fs = require('fs');
const path = require('path');
require('../../../../../lib/jquery/jquery.js');

jest.mock('../../../helpers/sword_url_helper.js', () => ({ initSwordUrlLinks: jest.fn() }));

const { renderVerseContext } = require('../verse_context.js');
const WordStudyPanel = require('../word_study_panel/word_study_panel.js');
const WordStudyController = require('../../../controllers/word_study_controller.js');
const CommentaryPanel = require('../commentary_panel.js');

describe('fullscreen tool panel verse context', () => {
  let context;

  beforeEach(() => {
    window.$ = window.jQuery;
    document.body.innerHTML = `
      <div class="verse-list-rtl">
        <div class="verse-box">
          <div class="verse-reference-content">1:1</div>
          <div class="verse-text first-bible-text"><w class="strongs-hl">First</w><sup class="strongs">H1</sup> verse</div>
          <div class="verse-text second-bible-text"><w>Second</w> translation</div>
        </div>
        <div class="verse-box">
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
  });

  afterEach(() => {
    delete window.$;
    delete window.uiHelper;
    delete window.ipcNsi;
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
    expect(context.textContent).toBe('1:1Second translation');
    await panel.update(entry);
    expect(context.textContent).toBe('1:1Second translation');
    await panel.update(entry, [], true);
    expect(context.textContent).toBe('');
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

    expect(context.textContent).toBe('1:1Second translation');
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
    expect(commentaryContext.textContent).toBe('1:1First verse');
    await panel.performRefresh([document.querySelectorAll('.verse-box')[1]]);
    expect(commentaryContext.textContent).toBe('1:2Another verse');
    window.app_controller.verse_selection.getSelectedVerseBoxes = () => [];
    await panel.performRefresh([]);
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
