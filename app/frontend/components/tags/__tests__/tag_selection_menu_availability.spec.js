/* This file is part of Ezra Bible App.
   Copyright (C) 2026 Ezra Bible App Development Team <contact@ezrabibleapp.net>
   Licensed under the GNU General Public License, version 2 or later. */

const fs = require('fs');
const path = require('path');

require('../../../../../lib/jquery/jquery.js');
const $ = window.jQuery;
const eventController = require('../../../controllers/event_controller.js');
const UiHelper = require('../../../helpers/ui_helper.js');
const TagSelectionMenu = require('../tag_selection_menu.js');
const TagAssignmentPanel = require('../../tool_panel/tag_assignment_panel/tag_assignment_panel.js');

const tabTemplate = fs.readFileSync(path.join(__dirname, '../../../../../html/verse_list_tabs.html'), 'utf8');

describe('tag selection button availability', () => {
  let menu;
  let tagCount;

  function addTab() {
    const tab = document.createElement('div');
    tab.innerHTML = tabTemplate;
    document.body.appendChild(tab);
    return $(tab).find('.tag-select-button');
  }

  beforeEach(() => {
    document.body.innerHTML = '<div id="tags-content-global"></div>';
    window.$ = $;
    window.uiHelper = new UiHelper();
    tagCount = 0;
    window.ipcDb = { getTagCount: jest.fn(async () => tagCount) };
    window.app_controller = {
      getCurrentVerseListMenu: (index = 0) => $('.verse-list-menu').eq(index),
      translation_controller: { getTranslationCount: () => 1 },
      tab_controller: { getTab: () => ({ getTextType: () => 'book' }) }
    };
    window.i18n = { t: jest.fn(() => 'No tags') };
    menu = new TagSelectionMenu();
  });

  afterEach(() => {
    eventController.unsubscribeAll(/.*/);
    delete window.$;
    delete window.ipcDb;
    delete window.app_controller;
    delete window.i18n;
    delete window.uiHelper;
    document.body.innerHTML = '';
  });

  it('starts disabled and remains disabled with an empty database without opening the tag panel', async () => {
    const button = addTab();
    expect(button.hasClass('ui-state-disabled')).toBe(true);

    await eventController.publishAsync('on-tab-added', 0);
    expect(button.hasClass('ui-state-disabled')).toBe(true);

    await menu.handleTagMenuClick({});
    expect(menu.tag_menu_is_opened).toBe(false);
  });

  it('enables each new tab when tags exist', async () => {
    tagCount = 1;
    const firstButton = addTab();
    await eventController.publishAsync('on-tab-added', 0);
    const secondButton = addTab();
    expect(secondButton.hasClass('ui-state-disabled')).toBe(true);
    await eventController.publishAsync('on-tab-added', 1);

    expect(firstButton.hasClass('ui-state-disabled')).toBe(false);
    expect(secondButton.hasClass('ui-state-disabled')).toBe(false);
    expect(firstButton.hasClass('events-configured')).toBe(true);
    expect(secondButton.hasClass('events-configured')).toBe(true);
  });

  it('continues to update all tabs when the first tag is added or the last tag is deleted', async () => {
    const firstButton = addTab();
    const secondButton = addTab();
    await eventController.publishAsync('on-tab-added', 0);
    await eventController.publishAsync('on-tab-added', 1);

    tagCount = 1;
    await TagAssignmentPanel.prototype.updateTagUiBasedOnTagAvailability();
    expect(firstButton.hasClass('ui-state-disabled')).toBe(false);
    expect(secondButton.hasClass('ui-state-disabled')).toBe(false);
    expect(firstButton.hasClass('events-configured')).toBe(true);
    expect(secondButton.hasClass('events-configured')).toBe(true);

    tagCount = 0;
    await TagAssignmentPanel.prototype.updateTagUiBasedOnTagAvailability();
    expect(firstButton.hasClass('ui-state-disabled')).toBe(true);
    expect(secondButton.hasClass('ui-state-disabled')).toBe(true);
  });

  it('keeps new tabs disabled when no translations are installed', async () => {
    tagCount = 1;
    window.app_controller.translation_controller.getTranslationCount = () => 0;
    const button = addTab();

    await eventController.publishAsync('on-tab-added', 0);

    expect(button.hasClass('ui-state-disabled')).toBe(true);
  });
});
