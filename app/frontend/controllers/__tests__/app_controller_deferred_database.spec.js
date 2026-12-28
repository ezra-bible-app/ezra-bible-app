/* This file is part of Ezra Bible App.
   Copyright (C) 2026 Ezra Bible App Development Team <contact@ezrabibleapp.net>
   Licensed under the GNU General Public License, version 2 or later. */

jest.mock('dropbox', () => ({ DropboxAuth: jest.fn() }));
jest.mock('../../components/tool_panel/tool_panels.js', () => ({ getInstance: jest.fn() }));
jest.mock('../../components/type_face_settings.js', () => ({ init: jest.fn() }));
jest.mock('../../helpers/section_label_helper.js', () => ({ initHelper: jest.fn() }));

const toolPanels = require('../../components/tool_panel/tool_panels.js');
const eventController = require('../event_controller.js');
const AppController = require('../app_controller.js');

describe('saved tag group with deferred database startup', () => {
  afterEach(() => {
    jest.restoreAllMocks();
    delete window.ipcDb;
    delete window.ipcNsi;
    delete window.ipcSettings;
    delete window.dbInitialized;
    delete window.cordovaBackendReady;
    delete window.cordovaStartDatabase;
    document.body.innerHTML = '';
  });

  it('restores the saved group once the database is ready', async () => {
    const tagGroup = { id: 7, title: 'Saved' };
    const tagPanel = {};
    toolPanels.getInstance.mockReturnValue(tagPanel);
    const list = document.createElement('div');
    list.id = 'tag-panel-tag-group-list';
    list._tagGroupManager = { getItemById: jest.fn().mockResolvedValue(tagGroup) };
    document.body.appendChild(list);
    window.ipcDb = {};
    window.ipcNsi = {};
    window.ipcSettings = { get: jest.fn().mockResolvedValue(7) };
    window.dbInitialized = false;
    let finishDatabase;
    window.cordovaBackendReady = new Promise(resolve => { finishDatabase = resolve; });
    let reportStarted;
    const started = new Promise(resolve => { reportStarted = resolve; });
    window.cordovaStartDatabase = jest.fn(reportStarted);
    const publish = jest.spyOn(eventController, 'publishAsync').mockResolvedValue([]);
    const controller = new AppController();
    controller.tab_controller = {
      getTab: () => ({ isValid: () => false }),
      loadTabConfiguration: jest.fn(),
      bindEvents: jest.fn()
    };
    controller.book_selection_menu = { updateAvailableBooks: jest.fn() };

    const loading = controller.loadSettings();
    await started;
    expect(list._tagGroupManager.getItemById).not.toHaveBeenCalled();
    window.dbInitialized = true;
    finishDatabase();
    await loading;
    expect(list._tagGroupManager.getItemById).toHaveBeenCalledWith(7);
    expect(publish).toHaveBeenCalledWith('on-tag-group-selected', tagGroup);
    expect(controller.tab_controller.bindEvents).toHaveBeenCalled();
  });
});
