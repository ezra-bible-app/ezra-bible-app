/* This file is part of Ezra Bible App.

   Copyright (C) 2019 - 2026 Ezra Bible App Development Team <contact@ezrabibleapp.net>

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

const Mousetrap = require('mousetrap');
const { getPlatform } = require('../helpers/ezra_helper.js');
const eventController = require('../controllers/event_controller.js');

/**
 * This controller handles the fullscreen toggling of the app.
 * @module fullscreenController
 * @category Controller
 */

/**
 * Initializes fullscreen handling
 */
module.exports.init = function() {
  if (platformHelper.isMac()) {
    require('electron').ipcRenderer.on('fullscreen-changed', (event, message) => {
      onFullscreenChanged();
    });
  } else {
    $('.fullscreen-button').bind('click', () => {
      toggleFullScreen();
    });
  }

  if (platformHelper.isWin() || platformHelper.isLinux()) {
    Mousetrap.bind('f11', () => {
      toggleFullScreen();
    });
  }

  initPanelFullscreen();
};

function exitPanelFullscreen() {
  if (!document.body.classList.contains('tool-panel-fullscreen')) {
    return;
  }

  document.body.classList.remove('tool-panel-fullscreen');

  document.querySelectorAll('.panel-fullscreen-button').forEach((button) => {
    button.setAttribute('title', i18n.t('menu.fullscreen'));
    button.querySelector('i').classList.add('fa-expand');
    button.querySelector('i').classList.remove('fa-compress');
  });
}

function initPanelFullscreen() {
  $(document).on('click', '.panel-fullscreen-button', (event) => {
    event.preventDefault();
    event.stopPropagation();

    const isFullscreen = document.body.classList.toggle('tool-panel-fullscreen');
    if (isFullscreen && event.currentTarget.id === 'word-study-panel-fullscreen-button') {
      eventController.publish('on-word-study-panel-fullscreen-entered');
    }

    document.querySelectorAll('.panel-fullscreen-button').forEach((button) => {
      button.setAttribute('title', isFullscreen ? i18n.t('menu.exit-fullscreen') : i18n.t('menu.fullscreen'));
      button.querySelector('i').classList.toggle('fa-expand', !isFullscreen);
      button.querySelector('i').classList.toggle('fa-compress', isFullscreen);
    });
  });

  eventController.subscribe('on-tab-added', () => {
    exitPanelFullscreen();
  });

  eventController.subscribe('on-panel-switched', () => {
    var toolPanel = document.getElementById('tool-panel');
    if (toolPanel && toolPanel.classList.contains('hidden')) {
      exitPanelFullscreen();
    }
  });
}

function toggleFullScreen() {
  var platform = getPlatform();
  platform.toggleFullScreen();

  onFullscreenChanged();
}

function onFullscreenChanged() {
  var platform = getPlatform();
  var isFullScreen = platform.isFullScreen();

  eventController.publish('on-fullscreen-changed', isFullScreen);
  
  const fullScreenButton = document.getElementById('app-container').querySelector('.fullscreen-button');

  if (isFullScreen) {
    fullScreenButton.setAttribute('title', i18n.t('menu.exit-fullscreen'));
    fullScreenButton.firstElementChild.classList.add('fa-compress');
    fullScreenButton.firstElementChild.classList.remove('fa-expand');

    document.body.classList.add('fullscreen');    

  } else {
    fullScreenButton.setAttribute('title', i18n.t('menu.fullscreen'));
    fullScreenButton.firstElementChild.classList.add('fa-expand');
    fullScreenButton.firstElementChild.classList.remove('fa-compress');

    document.body.classList.remove('fullscreen');
  }
}
