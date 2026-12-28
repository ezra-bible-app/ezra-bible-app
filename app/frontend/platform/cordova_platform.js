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

/* eslint-disable no-undef */

const IpcGeneral = require('../ipc/ipc_general.js');
const IpcI18n = require('../ipc/ipc_i18n.js');
const IpcSettings = require('../ipc/ipc_settings.js');
const i18nController = require('../controllers/i18n_controller.js');
const eventController = require('../controllers/event_controller.js');
const cacheController = require('../controllers/cache_controller.js');
const verseListController = require('../controllers/verse_list_controller.js');
const syncAndroidStatusBar = require('../helpers/android_status_bar.js');

/**
 * This class controls Cordova platform specific functionality and it also contains the entry point to startup on Cordova (init):
 * - Init code with permission handling and nodejs startup
 * - Cordova-specific fullscreen toggling
 * - Code to keep screen awake (keep the display turned on)
 * - Code to copy text to clipboard
 * - Opening external links in the system browser
 * - App version and Dropbox authentication redirect subscription
 */
class CordovaPlatform {
  constructor() {}

  init() {
    console.log("Initializing app on Cordova platform ...");

    this._isFullScreenMode = false;

    // In the Cordova app the first thing we do is showing the global loading indicator.
    // This would happen later again, but only after the nodejs engine is started.
    // In the meanwhile the screen would be just white and that's what we would like to avoid.
    uiHelper.showGlobalLoadingIndicator();

    document.addEventListener('deviceready', async () => {
      if (window.device && device.platform === 'iOS' && device.isVirtual) {
        const viewport = document.querySelector('meta[name="viewport"]');
        if (viewport && viewport.content.includes('viewport-fit=contain')) {
          // Avoid a WebKit visual viewport offset that misdirects Simulator clicks.
          viewport.content = viewport.content.replace('viewport-fit=contain', 'viewport-fit=cover');
          document.body.classList.add('ios-simulator-viewport');
        } else {
          console.error('Cannot configure iOS Simulator viewport: expected viewport-fit=contain.');
        }
      }

      syncAndroidStatusBar();

      var isDebug = await this.isDebug();
      // Enable to test Sentry in debug version
      // isDebug = false;

      // This depends on having cordova-plugin-inappbrowser available
      window.open = cordova.InAppBrowser.open;

      if (!isDebug && window.sendCrashReports) {
        var version = await this.getAppVersion();
        console.log("Configuring Sentry (WebView) with app version: " + version);

        try {
          // Loading Sentry in a try/catch block, because we have observed failures related to this step.
          // If it fails ... startup is broken. Why did it fail previously? After a sentry upgrade the
          // path to the sources had changed and the require statement did not work anymore.

          window.Sentry = require('@sentry/browser/build/npm/cjs');

          if (window.Sentry != null) {
            Sentry.init({
              dsn: 'https://977e321b83ec4e47b7d28ffcbdf0c6a1@sentry.io/1488321',
              release: version
            });
          }
        } catch (error) {
          console.error('Sentry initialization failed with an error!');
          console.log(error);
        }
      }

      // cordova-plugin-ionic-keyboard event binding
      // eslint-disable-next-line no-unused-vars
      window.addEventListener('keyboardDidShow', (event) => {
        document.body.classList.add('keyboard-shown');
        
        // Only scroll selected verse into view in portrait mode
        const isPortrait = screen.orientation.type.startsWith('portrait');
        
        if (isPortrait) {
          // Delay scrolling to allow keyboard animation to complete
          setTimeout(() => {
            verseListController.scrollSelectedVerseIntoView();
          }, 300);
        }
      });

      // cordova-plugin-ionic-keyboard event binding
      // eslint-disable-next-line no-unused-vars
      window.addEventListener('keyboardDidHide', (event) => {
        document.body.classList.remove('keyboard-shown');
      });

      // Set up panel event handler after app initialization
      this.setupPanelScrollHandler();

      this.startNodeJsEngine();
    }, false);
  }

  getOSVersion() {
    // This makes use of the cordova-plugin-device plugin
    let version = parseInt(device.version);
    return version;
  }

  async hasPermission() {
    return new Promise((resolve, reject) => {
      var permissions = cordova.plugins.permissions;

      return permissions.checkPermission(permissions.WRITE_EXTERNAL_STORAGE, (status) => {
        resolve(status.hasPermission);
      }, () => {
        reject("Failed to check permissions!");
      });
    });
  }

  onRequestPermissionClick() {
    this.permissionRequestTime = new Date();

    this.requestPermission().then((permissionsGranted) => { 

      if (permissionsGranted) {
        this.onPermissionGranted();
      } else {
        this.onPermissionDenied();
      }

    }, (error) =>  {
      console.log(error);
    });
  }

  onPermissionGranted() {
    console.log("Permission to access storage has been GRANTED!");
    this.getPermissionBox().dialog('close');
    this.initPersistenceAndStart();
  }

  onPermissionDenied() {
    console.log("Permission to access storage has been DENIED!");

    var noSystemPermissionsDialogShownTiming = 500;
    var timeSinceRequest = new Date() - this.permissionRequestTime;

    if (timeSinceRequest < noSystemPermissionsDialogShownTiming) {
      // If the request came back in a very short time we assume that the user permanently denied the permission
      // and show a corresponding message.

      var permanentPermissionDecisionInfoPart1 = i18n.t('cordova.permanent-permission-decision-part1');
      var permanentPermissionDecisionInfoPart2 = i18n.t('cordova.permanent-permission-decision-part2');

      $('#permission-decision').html(`
        ${permanentPermissionDecisionInfoPart1}
        <br>
        <br>
        ${permanentPermissionDecisionInfoPart2}
      `);

      $('#enable-access').html('');

    } else {

      var storagePermissionDenied = i18n.t('cordova.storage-permission-denied');
      $('#permission-decision').html(storagePermissionDenied);
    }
  }

  requestPermission() {
    // Note that the following code depends on having cordova-plugin-android-permissions available

    console.log("Getting permissions ...");

    return new Promise((resolve, reject) => {
      var permissions = cordova.plugins.permissions;

      return permissions.requestPermission(
        permissions.WRITE_EXTERNAL_STORAGE,
        (status) => { // success
          if ( status.hasPermission ) {
            resolve(true);
          } else {
            resolve(false);
          }
        },
        () => { // error
          reject("Failed to request permission to write on external storage");
        }
      );

    });
  }

  isDebug() {
    // The following code depends on having cordova-plugin-is-debug available

    return new Promise((resolve, reject) => {
      cordova.plugins.IsDebug.getIsDebug((isDebug) => {
        resolve(isDebug);
      }, (err) => {
        reject(err);
      });
    });
  }

  getPermissionBox() {
    return $('#permissions-box');
  }

  getPermissionInfoMessage() {
    var storageJustification = i18n.t('cordova.storage-justification');
    var enableAccessButtonLabel = i18n.t('cordova.enable-storage-access');

    var infoMessage = `
      <br>
      ${storageJustification}

      <p id='permission-decision' style='color: red;'></p>

      <p id='enable-access' style='text-align: center; margin-top: 2em; margin-bottom: 2em;'>

        <button id='request-write-permissions'
                class='fg-button ui-corner-all ui-state-default'
                style='height: 3em;'>

          ${enableAccessButtonLabel}

        </button>

      </p>
    `;

    return infoMessage;
  }

  showPermissionInfo() {
    console.log("Showing permissions info!");

    var infoMessage = this.getPermissionInfoMessage();
    this.getPermissionBox().find('#permissions-box-content').html(infoMessage);

    $('#request-write-permissions').click(() => {
      this.onRequestPermissionClick();
    });

    uiHelper.hideGlobalLoadingIndicator();

    var welcomeTitle = i18n.t("general.welcome-to-ezra-bible-app");

    let dialogOptions = uiHelper.getDialogOptions(400, null, false, null);
    dialogOptions.dialogClass = 'ezra-dialog welcome-dialog';
    dialogOptions.title = welcomeTitle;
    dialogOptions.dialogClass = 'ezra-dialog dialog-without-close-button android-dialog-large-fontsize';

    this.getPermissionBox().dialog(dialogOptions);
    uiHelper.fixDialogCloseIconOnCordova('welcome-dialog');
  }

  isAndroidWithScopedStorage() {
    const osVersion = this.getOSVersion();
    const FIRST_ANDROID_VERSION_WITH_SCOPED_STORAGE = 11;

    return device.platform == "Android" && osVersion >= FIRST_ANDROID_VERSION_WITH_SCOPED_STORAGE;
  }

  async startNodeJsEngine() {
    var isDebug = await this.isDebug();

    console.log("Starting up nodejs engine!");
    nodejs.channel.setListener(this.mainProcessListener);

    if (window.startupProfile) window.startupProfile.mark('node-start');
    nodejs.startWithScript(`
      console.log("Running NodeJS on platform " + process.platform);

      const Main = require('cordova_main.js');

      global.main = new Main();
      main.init(${isDebug});

    `, async (error) => {
      if (!error && window.startupProfile) window.startupProfile.mark('node-start-accepted');

      uiHelper.updateLoadingSubtitle("cordova.init-i18n", "Initializing i18n");

      window.ipcI18n = new IpcI18n();
      await i18nController.initI18N();

      const osVersion = this.getOSVersion();

      if (device.platform == "Android") {
        if (osVersion >= 11) {
          // On Android 11 we start directly without asking for storage permissions, because we store everything internally
          this.initPersistenceAndStart();
        } else {
          // On Android < 11 we first need to check storage permissions, because we are using the external storage (/sdcard).
          this.hasPermission().then((result) => {
            if (result == true) {
              this.initPersistenceAndStart();
            } else {
              this.showPermissionInfo();
            }
          }, () => {
            console.log("Failed to check existing permissions ...");
          });
        }
      } else if (device.platform == "iOS") {
        this.initPersistenceAndStart();
      }
    });
  }

  async initPersistenceAndStart() {
    uiHelper.showGlobalLoadingIndicator();

    const androidVersion = this.getOSVersion();
    window.ipcGeneral = new IpcGeneral();

    console.log("Initializing persistent IPC ...");
    if (window.startupProfile) window.startupProfile.mark('persistent-ipc-start');
    if (await ipcGeneral.initPersistentIpc(androidVersion) !== true) {
      throw new Error('Failed to initialize persistent IPC.');
    }
    if (window.startupProfile) window.startupProfile.mark('persistent-ipc-ready');

    // Now that persistent IPC (settings backend) is ready, we can create ipcSettings
    // early so that cacheController can be used before startup.initApplication().
    window.ipcSettings = new IpcSettings();

    const hasCachedTabs = await cacheController.hasCachedItem('tabConfiguration');
    const hasModuleSnapshot = localStorage.getItem('ezra.localModuleSnapshot') !== null;
    const hasDbStartupCache = localStorage.getItem('ezra.dbStartupCache') !== null;

    window.dbInitialized = false;
    window.swordInitialized = false;

    // Cached data can render while the backend starts, but uncached calls must wait.
    const connectionType = navigator.connection ? navigator.connection.type : 'unknown';
    window.cordovaSwordReady = (async () => {
      if (!hasCachedTabs || !hasModuleSnapshot) {
        uiHelper.updateLoadingSubtitle("cordova.init-sword", "Initializing SWORD");
      }
      if (window.startupProfile) window.startupProfile.mark('sword-start');
      if (await ipcGeneral.initSword() !== true) {
        throw new Error('Failed to initialize SWORD.');
      }
      window.swordInitialized = true;
      if (window.startupProfile) window.startupProfile.mark('sword-ready');
    })();

    // Let cached tabs render without competing with database initialization.
    // Uncached database requests and startup completion can release this gate earlier.
    let requestDatabase;
    const databaseRequested = new Promise(resolve => { requestDatabase = resolve; });
    let tabLoadedSubscription;
    const startDatabase = () => {
      if (tabLoadedSubscription) {
        tabLoadedSubscription.remove();
        tabLoadedSubscription = null;
      }
      requestDatabase();
    };
    window.cordovaStartDatabase = startDatabase;
    if (hasCachedTabs && hasModuleSnapshot && hasDbStartupCache) {
      tabLoadedSubscription = eventController.subscribe('on-tab-controller-loaded', startDatabase);
    } else {
      startDatabase();
    }

    window.cordovaBackendReady = (async () => {
      await window.cordovaSwordReady;
      await databaseRequested;
      if (!hasCachedTabs || !hasDbStartupCache) {
        uiHelper.updateLoadingSubtitle("cordova.init-database", "Initializing database");
      }
      if (window.startupProfile) window.startupProfile.mark('database-start');
      const initDbResult = await ipcGeneral.initDatabase(androidVersion, connectionType);
      if (!Number.isInteger(initDbResult)) {
        throw new Error('Failed to initialize database: no valid result received.');
      }
      window.dbInitialized = true;
      if (window.startupProfile) window.startupProfile.mark('database-ready');
      delete window.cordovaStartDatabase;
      return initDbResult;
    })();
    window.cordovaBackendReady.catch(error => console.error('Cordova backend initialization failed:', error));

    if (hasCachedTabs && hasModuleSnapshot) {
      eventController.subscribe('on-startup-completed', async () => {
        await app_controller.book_selection_menu.updateAvailableBooks();
        await window.ipcNsi.refreshLocalModuleSnapshot();
      });
    }

    // Refresh the i18n translation cache for the active locale once the node backend
    // is fully responsive. Fire-and-forget: failures are non-fatal (logged in IpcI18n).
    eventController.subscribe('on-startup-completed', async () => {
      const currentLocale = i18nController.getLocale();
      if (currentLocale && window.ipcI18n) {
        window.ipcI18n.refreshTranslation(currentLocale);
      }
    });

    eventController.subscribe('on-startup-completed', async () => {
      await ipcDb.initDbStartupCacheRefresh();
      if (hasCachedTabs && hasDbStartupCache) {
        await app_controller.book_selection_menu.updateAvailableBooks();
        await eventController.publishAsync('on-db-refresh', { startup: true });
      }
    });

    await startup.initApplication(window.cordovaBackendReady);
  }

  mainProcessListener(message) {
    console.log(message);
    if (window.startupProfile && typeof message === 'string' &&
        message.startsWith('nodejs: cordova_main.js loaded / data dir:')) {
      window.startupProfile.mark('node-bridge-ready');
    }
  }

  toggleFullScreen() {
    // Note that the following code depends on having cordova-plugin-fullscreen available

    if (this._isFullScreenMode) {
      this._isFullScreenMode = false;

      if (device.platform == "Android") {
        AndroidFullScreen.showSystemUI(() => {
          theme_controller.syncAndroidStatusBar();
        }, () => {
          console.error("Could not leave immersive mode");
        });
      } else if (device.platform == "iOS") {
        if (window.StatusBar) {
          StatusBar.show();
        }
      }

    } else {
      this._isFullScreenMode = true;

      if (device.platform == "Android") {
        AndroidFullScreen.immersiveMode(() => {
          // console.log("Entered immersive / fullscreen mode");
        }, () => {
          console.error("Could not switch to immersive mode");
        });
      } else if (device.platform == "iOS") {
        if (window.StatusBar) {
          StatusBar.hide();
        }
      }
    }
  }

  isFullScreen() {
    return this._isFullScreenMode;
  }

  openLinkInBrowser(link) {
    window.open(link, '_system');
  }

  async getAppVersion() {
    return await cordova.getAppVersion.getVersionNumber();
  }

  onDropboxAuthRedirect(callback) {
    universalLinks.subscribe('launchedAppFromLink', (eventData) => {
      callback(eventData.url);
    });
  }

  keepScreenAwake() {
    // Note that the following code depends on having cordova-plugin-insomnia available
    window.plugins.insomnia.keepAwake();
  }

  allowScreenToSleep() {
    // Note that the following code depends on having cordova-plugin-insomnia available
    window.plugins.insomnia.allowSleepAgain();
  }

  copyTextToClipboard(text) {
    // Note that the following code depends on having cordova-clipboard available
    cordova.plugins.clipboard.copy(text);
  }

  copyHtmlToClipboard(html) {
    this.copyTextToClipboard(html);
  }

  copyToClipboard(text, html, onSuccess, onError) {
    cordova.plugins.clipboard.copy(text, onSuccess, onError);
  }

  setupPanelScrollHandler() {
    // Subscribe to the startup-completed event to ensure app is fully initialized
    eventController.subscribe('on-startup-completed', () => {
      // Subscribe to the generic panel switched event
      // When any panel is opened (isOpen === true), scroll the selected verse into view
      eventController.subscribe('on-panel-switched', (isOpen) => {
        if (isOpen) {
          // Only scroll selected verse into view in portrait mode
          const isPortrait = screen.orientation.type.startsWith('portrait');
          
          if (isPortrait) {
            verseListController.scrollSelectedVerseIntoView();
          }
        }
      });
    });
  }
}

module.exports = CordovaPlatform;
