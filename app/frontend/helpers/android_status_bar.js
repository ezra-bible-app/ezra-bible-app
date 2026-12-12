/* This file is part of Ezra Bible App.

   Copyright (C) 2026 Ezra Bible App Development Team <contact@ezrabibleapp.net>

   Ezra Bible App is free software: you can redistribute it and/or modify
   it under the terms of the GNU General Public License as published by
   the Free Software Foundation, either version 2 of the License, or
   (at your option) any later version.

   Ezra Bible App is distributed in the hope that it will be useful,
   but WITHOUT ANY WARRANTY; without even the implied warranty of
   MERCHANTABILITY or FITNESS FOR A PARTICULAR PURPOSE.  See the
   GNU General Public License for more details.

   You should have received a copy of the GNU General Public License
   along with Ezra Bible App. See the file LICENSE.
   If not, see <http://www.gnu.org/licenses/>. */

/**
 * Matches the Android status bar background and icon contrast to the active
 * app theme. Requires cordova-plugin-statusbar and must run after deviceready.
 * Does nothing on other platforms.
 */
function syncAndroidStatusBar() {
  if (!platformHelper.isCordova() || !platformHelper.isAndroid()) {
    return;
  }

  if (!window.StatusBar) {
    console.error('Cannot update Android status bar: StatusBar plugin is unavailable.');
    return;
  }

  const backgroundColor = window.getComputedStyle(document.body).getPropertyValue('--background-color').trim();
  if (backgroundColor) {
    window.StatusBar.backgroundColorByHexString(backgroundColor);
  } else {
    console.error('Cannot update Android status bar background: app background color is unavailable.');
  }

  if (document.body.classList.contains('darkmode--activated')) {
    window.StatusBar.styleLightContent();
  } else {
    window.StatusBar.styleDefault();
  }
}

module.exports = syncAndroidStatusBar;
