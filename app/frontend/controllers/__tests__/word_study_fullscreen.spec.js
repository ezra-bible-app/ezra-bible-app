/* This file is part of Ezra Bible App.
   Copyright (C) 2026 Ezra Bible App Development Team <contact@ezrabibleapp.net>
   Licensed under the GNU General Public License, version 2 or later. */

require('../../../../lib/jquery/jquery.js');
const fullscreenController = require('../fullscreen_controller.js');
const WordStudyEventHandler = require('../../components/tool_panel/word_study_panel/word_study_event_handler.js');
const eventController = require('../event_controller.js');

describe('word study fullscreen', () => {
  let handler;

  beforeEach(() => {
    window.$ = window.jQuery;
    document.documentElement.classList.add('feature-ezraWordStudy');
    window.platformHelper = { isMac: () => false, isWin: () => false, isLinux: () => false };
    window.i18n = { t: key => key };
    document.body.innerHTML = `
      <div id="strongs-box">H1</div>
      <w class="strongs-hl">word</w>
      <div id="word-study-panel-fullscreen-button" class="panel-fullscreen-button"><i></i></div>
      <div id="commentary-panel-fullscreen-button" class="panel-fullscreen-button"><i></i></div>`;
    handler = Object.create(WordStudyEventHandler.prototype);
    handler.strongsBox = $('#strongs-box');
    handler._currentWordElement = $('w');
    handler._wordInfoRequestId = 0;
    handler.bindEvents();
    fullscreenController.init();
  });

  afterEach(() => {
    document.documentElement.classList.remove('feature-ezraWordStudy');
    eventController.unsubscribeAll(/.*/);
    $(document).off('click', '.panel-fullscreen-button');
    $(document).off('keyup');
    document.body.innerHTML = '';
    document.body.className = '';
    delete window.$;
    delete window.platformHelper;
    delete window.i18n;
  });

  it('hides the popup on entering word study fullscreen without clearing the word highlight', () => {
    $('#word-study-panel-fullscreen-button').trigger('click');
    expect(document.body.classList.contains('tool-panel-fullscreen')).toBe(true);
    expect(handler.strongsBox.css('display')).toBe('none');
    expect(handler._currentWordElement.hasClass('strongs-hl')).toBe(true);

    handler.strongsBox.show();
    $('#word-study-panel-fullscreen-button').trigger('click');
    expect(document.body.classList.contains('tool-panel-fullscreen')).toBe(false);
    expect(handler.strongsBox.css('display')).not.toBe('none');
  });

  it('does not hide the popup when a different panel enters fullscreen', () => {
    $('#commentary-panel-fullscreen-button').trigger('click');
    expect(handler.strongsBox.css('display')).not.toBe('none');
  });

  it('does not reopen the popup if a pending word lookup finishes in fullscreen', async () => {
    let finishLookup;
    handler.getJsStrongs = () => ({ H1: { lemma: 'lemma' } });
    handler.getStrongsEntryWithRawKey = () => new Promise(resolve => { finishLookup = resolve; });
    handler._wordStudyPanel = { update: jest.fn() };
    const lookup = handler.showWordInfo(['H1'], true, [], handler._currentWordElement[0]);
    $('#word-study-panel-fullscreen-button').trigger('click');
    finishLookup({ key: 'H1', rawKey: 'H1', transcription: '' });
    await lookup;

    expect(handler.strongsBox.css('display')).toBe('none');
    expect(handler._wordStudyPanel.update).toHaveBeenCalledTimes(1);
  });
});
