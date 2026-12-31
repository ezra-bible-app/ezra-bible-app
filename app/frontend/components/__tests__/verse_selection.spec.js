jest.mock('../../controllers/event_controller.js', () => ({ subscribe: jest.fn(), subscribeMultiple: jest.fn() }));
jest.mock('../../controllers/verse_list_controller.js', () => ({ getCurrentVerseListFrame: jest.fn(), getCurrentVerseList: jest.fn() }));
jest.mock('../../controllers/longpress_controller.js', () => ({ subscribe: jest.fn() }));
jest.mock('../../helpers/ezra_helper.js', () => ({ getPlatform: jest.fn().mockReturnValue('electron') }));

const verseListController = require('../../controllers/verse_list_controller.js');
const VerseSelection = require('../verse_selection.js');

describe('configured screenshot verse selection', () => {
  beforeEach(() => {
    window.ipcSettings = { get: jest.fn().mockResolvedValue('John.3.16'), delete: jest.fn().mockResolvedValue() };
    window.app_controller = { tab_controller: { saveTabConfiguration: jest.fn().mockResolvedValue() } };
  });

  afterEach(() => {
    delete window.ipcSettings;
    delete window.app_controller;
  });

  it('selects John 3:16 after the verse frame renders', async () => {
    const verseBox = document.createElement('div');
    verseBox.className = 'verse-box';
    verseBox.innerHTML = '<a class="nav" name="verse-list-tabs-1-1 John 3:16"></a><div class="verse-text-container"></div>';

    const frameElement = document.createElement('div');
    frameElement.appendChild(verseBox);
    const frame = {
      jquery: 'jquery',
      length: 1,
      find: jest.fn().mockReturnValue({
        toArray: () => [verseBox]
      })
    };
    verseListController.getCurrentVerseListFrame.mockReturnValue(frame);

    const selection = new VerseSelection();
    selection.setVerseAsSelection = jest.fn().mockResolvedValue();
    selection.updateSelected = jest.fn();
    selection.updateViewsAfterVerseSelection = jest.fn();
    selection.publishVersesSelected = jest.fn().mockResolvedValue();

    await selection.selectConfiguredVerse(0);

    expect(selection.setVerseAsSelection).toHaveBeenCalledWith(verseBox.querySelector('.verse-text-container'));
    expect(window.ipcSettings.delete).toHaveBeenCalledWith('ezraScreenshotSelectedVerse');
  });
});
