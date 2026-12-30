const NotesController = require('../notes_controller.js');
const events = require('../event_controller.js');

describe('note changes in the tab cache', () => {
  let controller;
  let saveTabConfiguration;

  beforeEach(() => {
    saveTabConfiguration = jest.fn().mockResolvedValue();
    window.app_controller = {
      optionsMenu: {},
      hideAllMenus: jest.fn(),
      tab_controller: { persistanceEnabled: true, saveTabConfiguration }
    };
    document.body.innerHTML = '<div class="verse-box" verse-reference-id="eng-john-1"><div class="verse-notes"></div></div>';
    controller = new NotesController();
    controller._platformHelper = { isCordova: () => false };
    controller.currentlyEditedNotes = document.querySelector('.verse-notes');
    controller._saveEditorContent = jest.fn().mockResolvedValue(true);
    controller._renderContent = jest.fn();
  });

  afterEach(() => {
    controller.featureObserver.disconnect();
    events.unsubscribeAll(/.*/);
    document.body.innerHTML = '';
    delete window.app_controller;
    jest.restoreAllMocks();
  });

  it('caches the rendered note after a successful save', async () => {
    saveTabConfiguration.mockImplementation(async () => {
      expect(controller._renderContent).toHaveBeenCalledWith(false);
      expect(controller.currentlyEditedNotes).toBeNull();
    });
    await controller.restoreCurrentlyEditedNotes();
    expect(saveTabConfiguration).toHaveBeenCalledTimes(1);
  });

  it('does not cache a cancelled edit', async () => {
    await controller.restoreCurrentlyEditedNotes(false);
    expect(saveTabConfiguration).not.toHaveBeenCalled();
  });

  it('does not cache a failed save', async () => {
    controller._saveEditorContent.mockResolvedValue(false);
    await controller.restoreCurrentlyEditedNotes();
    expect(controller._renderContent).not.toHaveBeenCalled();
    expect(saveTabConfiguration).not.toHaveBeenCalled();
  });

  it('caches a deleted note after rendering', async () => {
    const note = controller.currentlyEditedNotes;
    await controller._deleteVerseNotes(note);
    expect(controller._saveEditorContent).toHaveBeenCalledWith('');
    expect(controller._renderContent).toHaveBeenCalledWith(true);
    expect(saveTabConfiguration).toHaveBeenCalledTimes(1);
  });

  it('does not render or cache a failed deletion', async () => {
    controller._saveEditorContent.mockResolvedValue(false);
    await controller._deleteVerseNotes(controller.currentlyEditedNotes);
    expect(controller._renderContent).not.toHaveBeenCalled();
    expect(saveTabConfiguration).not.toHaveBeenCalled();
  });

  it('does not cache when tab persistence is disabled', async () => {
    window.app_controller.tab_controller.persistanceEnabled = false;
    await controller.restoreCurrentlyEditedNotes();
    expect(saveTabConfiguration).not.toHaveBeenCalled();
  });
});