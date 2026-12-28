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

const i18nController = require('../controllers/i18n_controller.js');

/**
 * Shared frontend helpers for application controls and presentation.
 *
 * Configures button interactions and progress bars, manages startup and
 * verse-text loading indicators, and positions menus and dialogs. Dialog
 * options and button order account for mobile layouts, Cordova and desktop
 * environment conventions. The helper also switches themes, creates buttons,
 * scrolls within containers, opens external links and displays notifications.
 *
 * Cordova startup subtitles prefer initialized translations, then cached
 * startup strings, then a caller-supplied fallback. Dialog and control methods
 * rely on browser DOM, jQuery UI and application globals such as `platformHelper`
 * and `i18n`; desktop environment detection uses the general IPC facade.
 */
class UiHelper {
  constructor() {
    this.app_container_height = null;
    this.windowWidth = window.innerWidth;
    this._desktopEnvironment = 'unknown';
  }

  configureButtonStyles(context=null) {
    if (context == null) {
      context = document;
    } else if (typeof context === 'string') {
      context = document.querySelector(context);
    } else if (!(context instanceof HTMLElement)) {
      throw new Error('context should be HTMLElement, css selector string or null for the document context');
    }
  
    if (context == null) { return; }
    let buttons = context.querySelectorAll('.fg-button');
  
    for (let i = 0; i < buttons.length; i++) {
      const currentButton = buttons[i];
      const currentButtonClasses = currentButton.classList;
  
      if (!currentButtonClasses.contains("ui-state-disabled") && !currentButtonClasses.contains("events-configured")) {
        currentButton.addEventListener('mouseover', function(e) {
          $(e.target).closest('.fg-button').addClass('ui-state-hover');
        });
  
        currentButton.addEventListener('mouseout', function(e) {
          $(e.target).closest('.fg-button').removeClass('ui-state-hover');
        });
  
        currentButton.addEventListener('mousedown', function(e) {
          uiHelper.handleButtonMousedown($(e.target).closest('.fg-button'), e.target.nodeName != 'INPUT');
        });
  
        currentButton.addEventListener('mouseup', function(e) {
          if(!$(e.target).closest('.fg-button').is('.fg-button-toggleable, .fg-buttonset-single .fg-button,  .fg-buttonset-multi .fg-button') ){
            $(e.target).closest('.fg-button').removeClass("ui-state-active");
          }
        });
  
        currentButton.classList.add('events-configured');
      }
    }
  }
  
  handleButtonMousedown(element, click_checkbox) {
    $(element).parents('.fg-buttonset-single:first').find(".fg-button.ui-state-active").removeClass("ui-state-active");
    if ($(element).is('.ui-state-active.fg-button-toggleable, .fg-buttonset-multi .ui-state-active')) {
      $(element).removeClass("ui-state-active");
    } else { 
      $(element).addClass("ui-state-active");
    }
  
    if (click_checkbox) {
      var embedded_input = $(element).find('input:first');
  
      if (embedded_input.attr('type') == 'checkbox') {
        embedded_input[0].click();
      }
    }
  }
  
  initProgressBar(progressBar) {
    var progressLabel = progressBar.find(".progress-label");
  
    progressBar.progressbar({
      value: false,
      change: function() {
        progressLabel.text( progressBar.progressbar( "value" ) + "%" );
      },
      complete: function() {
        progressLabel.text(i18n.t('general.completed'));
      }
    });
  }

  onResize() {
    this.windowWidth = window.innerWidth;
  }

  getMaxDialogWidth() {
    var width = 800;

    if (this.windowWidth > 400 && this.windowWidth < width) {
      width = this.windowWidth - 20;
    }

    return width;
  }

  showGlobalLoadingIndicator() {
    $('#main-content').hide();
    var loadingIndicator = $('#startup-loading-indicator');
    loadingIndicator.show();
    loadingIndicator.find('.loader').show();
  }
  
  hideGlobalLoadingIndicator() {
    var loadingIndicator = $('#startup-loading-indicator');
    loadingIndicator.hide();
    $('#main-content').show();
  }

  updateLoadingSubtitle(i18nKey, fallbackText="") {
    if (!platformHelper.isCordova()) {
      return;
    }

    let text = null;

    // Prefer the live i18next translation whenever it is fully initialized.
    // This gives the correct localized text even on the very first run, when
    // the localStorage-backed startup cache is still empty.
    if (window.i18n !== undefined &&
        typeof window.i18n.t === 'function' &&
        window.i18n.isInitialized) {
      const translated = window.i18n.t(i18nKey);
      if (translated && translated !== i18nKey) {
        text = translated;
      }
    }

    // Fall back to the cached translation persisted from a previous run.
    if (text == null) {
      const cached = i18nController.getStringForStartup(i18nKey, null);
      if (cached) {
        text = cached;
      }
    }

    // Final fallback: the English literal passed by the caller.
    if (text == null) {
      text = fallbackText;
    }

    this._currentLoadingSubtitleKey = i18nKey;
    this._currentLoadingSubtitleFallback = fallbackText;

    document.querySelector('#loading-subtitle').textContent = text;
  }

  /**
   * Re-applies the most recently requested loading subtitle. Call this after
   * i18next has finished initializing so that any subtitle previously rendered
   * with the English fallback gets replaced with the localized text.
   */
  refreshLoadingSubtitle() {
    if (this._currentLoadingSubtitleKey != null) {
      this.updateLoadingSubtitle(this._currentLoadingSubtitleKey,
                                 this._currentLoadingSubtitleFallback || "");
    }
  }

  getCurrentTextLoadingIndicator(tabIndex=undefined) {
    var currentVerseListMenu = app_controller.getCurrentVerseListMenu(tabIndex);
    var loadingIndicator = currentVerseListMenu.find('.loader');
    return loadingIndicator;
  }

  showTextLoadingIndicator(tabIndex=undefined) {
    var textLoadingIndicator = this.getCurrentTextLoadingIndicator(tabIndex);
    textLoadingIndicator.removeClass('hidden');
  }

  hideTextLoadingIndicator(tabIndex=undefined) {
    var textLoadingIndicator = this.getCurrentTextLoadingIndicator(tabIndex);
    textLoadingIndicator.addClass('hidden');
  }

  showButtonMenu($button, $menu) {
    const OFFSET_FROM_EDGE = 20;
    $button.addClass('ui-state-active');

    var buttonOffset = $button.offset();
    var topOffset = buttonOffset.top + $button.height() + 1;
    var leftOffset = buttonOffset.left;

    if (leftOffset + $menu.width() > this.windowWidth - OFFSET_FROM_EDGE) {
      leftOffset = (this.windowWidth - $menu.width()) / 2;

      if (leftOffset < 0) {
        leftOffset = 0;
      }
    }

    $menu.css('top', topOffset);
    $menu.css('left', leftOffset);
    $menu.show();
  }

  enableButton(button) {
    button.classList.remove('ui-state-disabled');
    button.removeAttribute('disabled');
  }

  disableButton(button) {
    button.classList.add('ui-state-disabled');
    button.setAttribute('disabled', true);
  }

  getDialogOptions(width, height, draggable, position, resizable=false, fullscreen=false) {
    let modal = false;

    if (platformHelper.isMobile() || platformHelper.isCordova() || fullscreen) {
      const safeAreaTop = parseFloat(
        getComputedStyle(document.documentElement).getPropertyValue('--safe-area-top')
      ) || 0;

      width = $(window).width();
      height = $(window).height() - 85 - safeAreaTop;

      if (platformHelper.isCordova()) {
        // eslint-disable-next-line no-undef
        if (Keyboard.isVisible) {
          height = $(window).height() - safeAreaTop;
        }
      }

      draggable = false;
      modal = true;
      position = [0, safeAreaTop];
    }

    if (platformHelper.isCordova()) {
      modal = true;
    }

    let dialogOptions = {
      width: width,
      draggable: draggable,
      resizable: resizable,
      modal: modal,
      dialogClass: 'ezra-dialog'
    };

    if (position != null) {
      dialogOptions.position = position;
    }

    if (height != null) {
      dialogOptions.height = height;
    }

    return dialogOptions;
  }

  /**
   * Loads the Linux desktop environment via IPC and caches it for later use.
   * KDE uses the same dialogue button layout as Windows, while GNOME and most
   * other desktop environments expect the reverse order (see issue #71).
   * This must be called once during startup, after the IPC clients are initialized.
   *
   * @returns {Promise<void>}
   */
  async initDesktopEnvironment() {
    this._desktopEnvironment = 'unknown';

    // nodeIntegration is enabled in the Electron renderer, therefore process.platform is available there
    if (platformHelper.isElectron() &&
        process.platform === 'linux' &&
        typeof window.ipcGeneral !== 'undefined') {
      this._desktopEnvironment = await window.ipcGeneral.getDesktopEnvironment();
    }
  }

  /**
   * Returns the given cancel and action dialog buttons in platform-specific order.
   * On Electron Windows and KDE Linux the action button is expected on the
   * left side of a dialogue. On macOS, GNOME and other desktop environments,
   * and on Cordova for Android and iOS, it is expected on the right side.
   * See https://github.com/ezra-bible-app/ezra-bible-app/issues/71
   *
   * @param {string} cancelButtonLabel The label of the button cancelling the dialogue
   * @param {Function|Object} cancelButton The cancel button click handler or button definition
   * @param {string} actionButtonLabel The label of the button triggering the dialogue action
   * @param {Function|Object} actionButton The action button click handler or button definition
   * @returns {Object} The buttons object in platform-specific order
   */
  getDialogButtons(cancelButtonLabel, cancelButton, actionButtonLabel, actionButton) {
    // nodeIntegration is enabled in the Electron renderer, therefore process.platform is available there
    const isWindows = platformHelper.isElectron() && process.platform === 'win32';
    const isKde = platformHelper.isElectron() &&
                  process.platform === 'linux' &&
                  this._desktopEnvironment === 'kde';
    const buttons = {};

    if (isWindows || isKde) {
      buttons[actionButtonLabel] = actionButton;
      buttons[cancelButtonLabel] = cancelButton;
    } else {
      buttons[cancelButtonLabel] = cancelButton;
      buttons[actionButtonLabel] = actionButton;
    }

    return buttons;
  }

  switchToDarkTheme(docObject, mainElementId) {
    this.switchToTheme(docObject, 'css/jquery-ui/dark-hive/jquery-ui.css');
    docObject.getElementById(mainElementId).classList.add('darkmode--activated');
  }
  
  switchToRegularTheme(docObject, mainElementId) {
    this.switchToTheme(docObject, 'css/jquery-ui/cupertino/jquery-ui.css');
    docObject.getElementById(mainElementId).classList.remove('darkmode--activated');
  }

  switchToTheme(docObject, theme) {
    var currentTheme = docObject.getElementById("theme-css").href;
  
    if (currentTheme.indexOf(theme) == -1) { // Only switch the theme if it is different from the current theme
      docObject.getElementById("theme-css").href = theme;
    }
  }

  fixDialogCloseIconOnCordova(dialogClass) {
    if (!platformHelper.isCordova()) {
      return;
    }

    let dialogElements = document.getElementsByClassName(dialogClass);

    if (dialogElements != null) {
      let dialog = dialogElements[0];

      if (dialog != null) {
        let closeIcon = dialog.querySelector('.ui-icon-closethick');

        if (closeIcon != null) {
          let newIcon = document.createElement('i');
          newIcon.setAttribute('class', 'fa-solid fa-rectangle-xmark close-dialog-icon');
          newIcon.setAttribute('style', 'font-size: 150%; color: darkslategray; position: relative; right: 10px; bottom: 1px');

          closeIcon.replaceWith(newIcon);
        }
      }
    }
  }

  addButton(referenceElement, cssClass, localeId, onClickFunction, isDisabled=false, insertAfter=false) {
    let button = document.createElement('button');
    button.classList.add(cssClass);
    button.classList.add('fg-button');
    button.classList.add('ui-corner-all');
    button.classList.add('ui-state-default');
    
    if (isDisabled) {
      button.classList.add('ui-state-disabled');
    }

    button.innerText = i18n.t(localeId);
    button.setAttribute('i18n', localeId);

    if (insertAfter) {
      referenceElement.after(button);
    } else {
      referenceElement.append(button);
    }

    button.addEventListener('click', () => {
      if (button.classList.contains('ui-state-disabled')){
        return;
      }
      
      onClickFunction();
    });
  }

  /**
   * Scrolls the container so that the element with the given anchor name (or id) is at its top.
   * Only the container is scrolled (never its ancestors), unlike window.location = '#anchor' or scrollIntoView().
   */
  scrollToAnchor(container, anchorName) {
    if (container == null || anchorName == null) {
      return false;
    }

    const escaped = CSS.escape(anchorName);
    const target = container.querySelector(`[name="${escaped}"], [id="${escaped}"]`);

    if (target == null) {
      return false;
    }

    this.scrollElementToTop(container, target);
    return true;
  }

  scrollElementToTop(container, element) {
    const containerRect = container.getBoundingClientRect();
    const elementRect = element.getBoundingClientRect();
    container.scrollTop += elementRect.top - containerRect.top;
  }

  scrollElementToBottom(container, element) {
    const containerRect = container.getBoundingClientRect();
    const elementRect = element.getBoundingClientRect();
    container.scrollTop += elementRect.bottom - containerRect.bottom;
  }

  openLinkInBrowser(link) {
    if (platformHelper.isElectron()) {

      require("electron").shell.openExternal(link);

    } else if (platformHelper.isCordova()) {

      window.open(link, '_system');

    }
  }

  showSuccessMessage(message, timeout=3000) {
    const position = platformHelper.getIziPosition();

    // eslint-disable-next-line no-undef
    iziToast.success({
      message: message,
      position: position,
      timeout: timeout
    });
  }
}

module.exports = UiHelper;
