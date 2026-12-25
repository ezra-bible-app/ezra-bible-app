/* This file is part of Ezra Bible App.
   Copyright (C) 2026 Ezra Bible App Development Team <contact@ezrabibleapp.net>
   Licensed under the GNU General Public License, version 2 or later. */

require('../../../../lib/jquery/jquery.js');
const fullscreenController = require('../fullscreen_controller.js');
const WordStudyController = require('../word_study_controller.js');
const eventController = require('../event_controller.js');

describe('word study fullscreen', () => {
  let controller;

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
    controller = Object.create(WordStudyController.prototype);
    controller.strongsBox = $('#strongs-box');
    controller._currentWordElement = $('w');
    controller._wordInfoRequestId = 0;
    controller.bindEvents();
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
    expect(controller.strongsBox.css('display')).toBe('none');
    expect(controller._currentWordElement.hasClass('strongs-hl')).toBe(true);

    controller.strongsBox.show();
    $('#word-study-panel-fullscreen-button').trigger('click');
    expect(document.body.classList.contains('tool-panel-fullscreen')).toBe(false);
    expect(controller.strongsBox.css('display')).not.toBe('none');
  });

  it('does not hide the popup when a different panel enters fullscreen', () => {
    $('#commentary-panel-fullscreen-button').trigger('click');
    expect(controller.strongsBox.css('display')).not.toBe('none');
  });

  it('does not reopen the popup if a pending word lookup finishes in fullscreen', async () => {
    let finishLookup;
    controller.getJsStrongs = () => ({ H1: { lemma: 'lemma' } });
    controller.getStrongsEntryWithRawKey = () => new Promise(resolve => { finishLookup = resolve; });
    controller._wordStudyPanel = { update: jest.fn() };
    const lookup = controller.showWordInfo(['H1'], true, [], controller._currentWordElement[0]);
    $('#word-study-panel-fullscreen-button').trigger('click');
    finishLookup({ key: 'H1', rawKey: 'H1', transcription: '' });
    await lookup;

    expect(controller.strongsBox.css('display')).toBe('none');
    expect(controller._wordStudyPanel.update).toHaveBeenCalledTimes(1);
  });
});
