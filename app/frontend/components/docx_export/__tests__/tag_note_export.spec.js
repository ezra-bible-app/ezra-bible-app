/* This file is part of Ezra Bible App.
   Licensed under the GNU General Public License, version 2 or later. */

jest.mock('../export_controller.js', () => ({ saveWordDocument: jest.fn() }));
jest.mock('../../../helpers/export_helper.js', () => ({ showSaveDialog: jest.fn(async () => '/test.docx') }));
jest.mock('../../../helpers/sword_module_helper.js', () => ({ isPublicDomain: jest.fn(async () => true) }));

const DocxExport = require('../docx_export.js');
const exportController = require('../export_controller.js');

describe('tagged verse export with note taking disabled', () => {
  let requests;

  beforeEach(() => {
    requests = [];
    window.i18n = { t: key => key };
    window.ipcDb = { getTagNote: jest.fn(async () => ({ introduction: 'Intro', conclusion: 'End' })) };
    window.app_controller = {
      tab_controller: { getTab: () => ({
        getBibleTranslationId: () => 'KJV',
        getTagIdList: () => '1',
        getTagTitleList: () => 'Example'
      }) },
      text_controller: { requestVersesForSelectedTags: jest.fn((...args) => requests.push(args)) }
    };
    document.documentElement.classList.add('feature-ezraTaggingSystem');
  });

  afterEach(() => {
    document.documentElement.classList.remove('feature-ezraTaggingSystem', 'feature-ezraNoteTaking');
    delete window.i18n;
    delete window.ipcDb;
    delete window.app_controller;
    jest.clearAllMocks();
  });

  it('exports tagged verses without fetching notes when note taking is disabled', async () => {
    await new DocxExport()._runExport('TAGGED_VERSES_WITH_NOTES');
    await requests[0][3](['verse'], ['book']);
    expect(ipcDb.getTagNote).not.toHaveBeenCalled();
    expect(exportController.saveWordDocument).toHaveBeenCalledWith(
      '/test.docx', expect.any(String), ['verse'], 'tagged-verses', ['book']
    );
  });

  it('exports tag and verse notes when note taking is enabled', async () => {
    document.documentElement.classList.add('feature-ezraNoteTaking');
    await new DocxExport()._runExport('TAGGED_VERSES_WITH_NOTES');
    await requests[0][3](['verse'], ['book'], [], { verse: 'note' });
    expect(exportController.saveWordDocument).toHaveBeenCalledWith(
      '/test.docx', 'Example', ['verse'], 'tagged-verses-with-notes', ['book'],
      { introduction: 'Intro', conclusion: 'End', verse: 'note' }
    );
  });

  it('falls back to tagged verses if note taking is disabled during export', async () => {
    document.documentElement.classList.add('feature-ezraNoteTaking');
    let finish;
    ipcDb.getTagNote.mockImplementation(() => new Promise(resolve => { finish = resolve; }));
    await new DocxExport()._runExport('TAGGED_VERSES_WITH_NOTES');
    const pending = requests[0][3](['verse'], ['book'], [], { verse: 'note' });
    document.documentElement.classList.remove('feature-ezraNoteTaking');
    finish({ introduction: 'Intro', conclusion: 'End' });
    await pending;
    expect(requests).toHaveLength(2);
    await requests[1][3](['verse'], ['book']);
    expect(exportController.saveWordDocument).toHaveBeenCalledWith(
      '/test.docx', expect.any(String), ['verse'], 'tagged-verses', ['book']
    );
  });
});
