/* This file is part of Ezra Bible App.
   Licensed under the GNU General Public License, version 2 or later. */

const fs = require('fs');
const path = require('path');
const NotesController = require('../notes_controller.js');
const events = require('../event_controller.js');

describe('tag note feature availability', () => {
  let controller;

  beforeEach(() => {
    window.app_controller = { optionsMenu: {}, hideAllMenus: jest.fn() };
    document.documentElement.classList.add('feature-ezraNoteTaking', 'feature-ezraTaggingSystem');
    document.body.innerHTML = '<div class="verse-notes tag-notes tag-intro-notes" notes-id="1"></div>';
    controller = new NotesController();
  });

  afterEach(() => {
    controller.featureObserver.disconnect();
    events.unsubscribeAll(/.*/);
    document.documentElement.classList.remove('feature-ezraNoteTaking', 'feature-ezraTaggingSystem');
    document.body.innerHTML = '';
    document.head.innerHTML = '';
    delete window.app_controller;
    jest.restoreAllMocks();
  });

  test.each([
    [true, true, 'block'],
    [true, false, 'none'],
    [false, true, 'none'],
    [false, false, 'none']
  ])('tag note visibility requires note taking (%s) and tagging (%s)', (noteTaking, tagging, display) => {
    const style = document.createElement('style');
    style.textContent = fs.readFileSync(path.join(__dirname, '../../../../css/feature_flags.css'), 'utf8');
    document.head.appendChild(style);
    document.documentElement.classList.toggle('feature-ezraNoteTaking', noteTaking);
    document.documentElement.classList.toggle('feature-ezraTaggingSystem', tagging);
    expect(getComputedStyle(document.querySelector('.tag-notes')).display).toBe(display);
  });

  test.each(['feature-ezraNoteTaking', 'feature-ezraTaggingSystem'])(
    'saves and closes an open tag note when %s is disabled',
    async feature => {
      controller.currentlyEditedNotes = document.querySelector('.tag-notes');
      controller.currentNoteIsTagNote = true;
      controller._platformHelper = { isCordova: () => false };
      controller._saveEditorContent = jest.fn().mockResolvedValue(true);
      controller._renderContent = jest.fn();
      document.documentElement.classList.remove(feature);
      await new Promise(resolve => setTimeout(resolve, 0));
      expect(controller._saveEditorContent).toHaveBeenCalledTimes(1);
      expect(controller._renderContent).toHaveBeenCalledWith(false);
      expect(controller.currentlyEditedNotes).toBeNull();
    }
  );

  it('blocks editing while disabled and allows it again when re-enabled', async () => {
    const note = document.querySelector('.tag-notes');
    const event = { target: note, stopPropagation: jest.fn() };
    controller.restoreCurrentlyEditedNotes = jest.fn().mockResolvedValue();
    controller._createEditor = jest.fn();
    controller._setupVerseNoteButtons = jest.fn();
    document.documentElement.classList.remove('feature-ezraNoteTaking');
    await controller._handleNotesClick(event);
    expect(controller._createEditor).not.toHaveBeenCalled();
    document.documentElement.classList.add('feature-ezraNoteTaking');
    await controller._handleNotesClick(event);
    expect(controller._createEditor).toHaveBeenCalledWith(note, null);
  });

  it('does not open an editor if note taking is disabled while another editor is closing', async () => {
    const note = document.querySelector('.tag-notes');
    let finish;
    controller.restoreCurrentlyEditedNotes = jest.fn(() => new Promise(resolve => { finish = resolve; }));
    controller._createEditor = jest.fn();
    const opening = controller._handleNotesClick({ target: note, stopPropagation: jest.fn() });
    document.documentElement.classList.remove('feature-ezraNoteTaking');
    finish();
    await opening;
    expect(controller._createEditor).not.toHaveBeenCalled();
  });
});
