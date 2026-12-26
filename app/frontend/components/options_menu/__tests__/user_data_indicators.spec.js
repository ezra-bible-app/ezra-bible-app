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
    style.textContent = ['navigation_pane.css', 'feature_flags.css']
      .map(file => fs.readFileSync(path.join(__dirname, '../../../../../css', file), 'utf8')).join('\n');
    document.head.appendChild(style);
    document.documentElement.classList.add('feature-ezraTaggingSystem');
    jest.spyOn(referenceVerseController, 'getCurrentReferenceVerse').mockReturnValue([reference]);
    jest.spyOn(verseListController, 'getCurrentVerseList').mockReturnValue([verseList]);
    window.app_controller = {
      navigation_pane: { getCurrentNavigationPane: jest.fn().mockReturnValue([navigation]) }
    };
    menu = Object.create(OptionsMenu.prototype);
    menu._tagIndicatorOption = { isChecked: true };
    menu._noteIndicatorOption = { isChecked: true };
  });

  afterEach(() => {
    style.remove();
    reference.remove();
    verseList.remove();
    navigation.remove();
    document.documentElement.classList.remove('feature-ezraTaggingSystem');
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

    menu._tagIndicatorOption.isChecked = false;
    menu.showOrHideUserDataIndicatorsBasedOnOption(2);
    expect(navigation.classList.contains('with-tag-indicators')).toBe(false);
    expect(getComputedStyle(indicator).display).toBe('none');
    expect(reference.classList.contains('verse-list-without-tag-indicators')).toBe(true);
    expect(reference.classList.contains('verse-list-without-note-indicators')).toBe(false);
    expect(reference.classList.contains('verse-list-without-user-data-indicators')).toBe(false);
    expect(verseList.classList.contains('verse-list-without-user-data-indicators')).toBe(false);

    menu._noteIndicatorOption.isChecked = false;
    menu.showOrHideUserDataIndicatorsBasedOnOption(2);
    expect(reference.classList.contains('verse-list-without-user-data-indicators')).toBe(true);
    expect(verseList.classList.contains('verse-list-without-user-data-indicators')).toBe(true);

    menu._tagIndicatorOption.isChecked = true;
    menu.showOrHideUserDataIndicatorsBasedOnOption(2);
    expect(getComputedStyle(indicator).display).toBe('block');
    expect(reference.classList.contains('verse-list-without-note-indicators')).toBe(true);
    expect(reference.classList.contains('verse-list-without-user-data-indicators')).toBe(false);
  });

  it('hides chapter indicators when tagging is disabled without changing the saved option', () => {
    menu.showOrHideUserDataIndicatorsBasedOnOption(2);
    expect(getComputedStyle(indicator).display).toBe('block');

    document.documentElement.classList.remove('feature-ezraTaggingSystem');
    expect(getComputedStyle(indicator).display).toBe('none');
    expect(getComputedStyle(navigation).width).toBe('3.2em');
    expect(menu._tagIndicatorOption.isChecked).toBe(true);

    document.documentElement.classList.add('feature-ezraTaggingSystem');
    expect(getComputedStyle(indicator).display).toBe('block');
    expect(getComputedStyle(navigation).width).toBe('5.2em');
  });
});
