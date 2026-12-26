/* This file is part of Ezra Bible App.
   Copyright (C) 2026 Ezra Bible App Development Team <contact@ezrabibleapp.net>
   Licensed under the GNU General Public License, version 2 or later. */

const fs = require('fs');
const path = require('path');

jest.mock('dropbox', () => ({ DropboxAuth: jest.fn() }));

const OptionsMenu = require('../options_menu.js');
const referenceVerseController = require('../../../controllers/reference_verse_controller.js');
const verseListController = require('../../../controllers/verse_list_controller.js');

describe('user data indicators option', () => {
  let menu;
  let reference;
  let verseList;
  let navigation;
  let indicator;
  let style;

  beforeEach(() => {
    reference = document.createElement('div');
    verseList = document.createElement('div');
    navigation = document.createElement('div');
    navigation.className = 'navigation-pane navigation-pane-chapters';
    navigation.innerHTML = '<i class="tag-indicator" style="visibility: visible"></i>';
    indicator = navigation.firstElementChild;
    document.body.append(reference, verseList, navigation);

    style = document.createElement('style');
    style.textContent = fs.readFileSync(path.join(__dirname, '../../../../../css/navigation_pane.css'), 'utf8');
    document.head.appendChild(style);
    jest.spyOn(referenceVerseController, 'getCurrentReferenceVerse').mockReturnValue([reference]);
    jest.spyOn(verseListController, 'getCurrentVerseList').mockReturnValue([verseList]);
    window.app_controller = {
      navigation_pane: { getCurrentNavigationPane: jest.fn().mockReturnValue([navigation]) }
    };
    menu = Object.create(OptionsMenu.prototype);
    menu._userDataIndicatorOption = { isChecked: true };
  });

  afterEach(() => {
    style.remove();
    reference.remove();
    verseList.remove();
    navigation.remove();
    delete window.app_controller;
    jest.restoreAllMocks();
  });

  it('shows and hides chapter tag indicators with the option', () => {
    expect(getComputedStyle(indicator).display).toBe('none');

    menu.showOrHideUserDataIndicatorsBasedOnOption(2);
    expect(app_controller.navigation_pane.getCurrentNavigationPane).toHaveBeenCalledWith(2);
    expect(navigation.classList.contains('with-tag-indicators')).toBe(true);
    expect(getComputedStyle(indicator).display).toBe('block');
    expect(reference.classList.contains('verse-list-without-user-data-indicators')).toBe(false);
    expect(verseList.classList.contains('verse-list-without-user-data-indicators')).toBe(false);

    menu._userDataIndicatorOption.isChecked = false;
    menu.showOrHideUserDataIndicatorsBasedOnOption(2);
    expect(navigation.classList.contains('with-tag-indicators')).toBe(false);
    expect(getComputedStyle(indicator).display).toBe('none');
    expect(reference.classList.contains('verse-list-without-user-data-indicators')).toBe(true);
    expect(verseList.classList.contains('verse-list-without-user-data-indicators')).toBe(true);

    menu._userDataIndicatorOption.isChecked = true;
    menu.showOrHideUserDataIndicatorsBasedOnOption(2);
    expect(getComputedStyle(indicator).display).toBe('block');
  });
});
