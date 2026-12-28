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

const eventController = require('./event_controller.js');
const assistantController = require('../components/module_assistant/assistant_controller.js');
const moduleCatalog = require('../components/module_assistant/module_catalog.js');
const moduleUpdateController = require('./module_update_controller.js');
const swordModuleHelper = require('../helpers/sword_module_helper.js');
const { html } = require('../helpers/ezra_helper.js');

let active = false;

/**
 * Installs preselected, unlocked SWORD modules and displays a modal progress dialog.
 * Modules count equally toward total progress, including skipped and failed items.
 * Existing modules from a different or unknown source are never overwritten: SWORD
 * does not provide a safe rollback for replacement. Cancellation stops new downloads
 * and requests cancellation of the current download.
 *
 * @param {Array<{repository: string, moduleCode: string}>} modules Repository/module pairs.
 * @returns {Promise<Array<{repository: string, moduleCode: string, status: string, reason: string}>>}
 * Resolves after the result dialog is closed (automatically after four seconds
 * when all requested modules are installed). Status is installed, skipped, failed or
 * cancelled. Declining the initial warning returns cancelled results without
 * accessing repositories or installing modules. Invalid input or a concurrent
 * operation rejects with an Error.
 */
async function installModules(modules) {
  validateModules(modules);
  if (active || !assistantController.isInstallCompleted() ||
      assistantController.isRepositoryUpdateInProgress() ||
      moduleUpdateController.isUpdateInProgress() || ipcNsi.isModuleOperationInProgress()) {
    throw new Error(i18n.t('quick-module-install.busy'));
  }

  active = true;
  assistantController.setInstallInProgress();
  let dialog;
  try {
    dialog = createDialog(modules);
    return await new ModuleInstallation(modules, dialog).run();
  } catch (error) {
    if (dialog) dialog.abort();
    throw error;
  } finally {
    active = false;
    assistantController.setInstallDone();
  }
}

function validateModules(modules) {
  if (!Array.isArray(modules)) throw new TypeError('Expected an array of repository/module pairs');
  const names = new Set();
  for (const item of modules) {
    if (!item || typeof item.repository !== 'string' || !item.repository.trim() ||
        typeof item.moduleCode !== 'string' || !item.moduleCode.trim()) {
      throw new TypeError('Each module needs a repository and moduleCode');
    }
    if (names.has(item.moduleCode)) throw new Error(`Duplicate module: ${item.moduleCode}`);
    names.add(item.moduleCode);
  }
}

class ModuleInstallation {
  constructor(modules, dialog) {
    this.modules = modules;
    this.dialog = dialog;
    this.results = [];
    this.processed = 0;
    this.cancelled = false;
    this.downloading = false;
    this.prepared = false;
    this.repositories = [];
    this.failedRepositories = new Set();
    this.preparationError = '';
  }

  async run() {
    this.dialog.onCancel(() => this.cancel());
    if (!await this.dialog.confirmed) {
      return this.modules.map(item => ({
        repository: item.repository, moduleCode: item.moduleCode, status: 'cancelled', reason: ''
      }));
    }

    for (const item of this.modules) {
      await this.installOne(item);
    }

    const allInstalled = this.results.length > 0 && this.results.every(result => result.status === 'installed');
    this.dialog.finish(this.cancelled, this.modules.length === 0, allInstalled);
    await this.dialog.closed;
    return this.results;
  }

  async cancel() {
    this.cancelled = true;
    this.dialog.cancelling();
    if (this.downloading) {
      try {
        await ipcNsi.cancelInstallation();
      } catch (error) {
        console.error('Unable to cancel module installation:', error);
        this.dialog.showError(i18n.t('quick-module-install.cancel-failed'));
      }
    }
  }

  record(item, status, reason='') {
    this.results.push({ repository: item.repository, moduleCode: item.moduleCode, status, reason });
    this.dialog.addResult(item, status, reason);
    if (status !== 'cancelled') this.processed++;
    this.dialog.setProgress(this.processed, this.modules.length, 0);
  }

  async prepareRepositories() {
    if (this.prepared) return;
    this.prepared = true;
    try {
      this.dialog.setMessage(i18n.t('quick-module-install.preparing'));
      this.dialog.setPreparing();
      const configExists = await ipcNsi.repositoryConfigExisting();
      const lastUpdate = await ipcSettings.get('lastSwordRepoUpdate', null);
      this.repositories = configExists ? await ipcNsi.getRepoNames() : [];
      if (!Array.isArray(this.repositories)) throw new Error('Unable to read SWORD repositories');

      if (!this.cancelled && (!configExists || !lastUpdate ||
          this.modules.some(item => !this.repositories.includes(item.repository)))) {
        await this.updateRepositories();
      }
    } catch (error) {
      console.error('Unable to prepare SWORD repositories:', error);
      if (!this.preparationError) this.preparationError = i18n.t('quick-module-install.repository-error');
    }
    this.dialog.setProgress(this.processed, this.modules.length, 0);
  }

  async updateRepositories() {
    this.dialog.setMessage(i18n.t('quick-module-install.updating-repositories'));
    const update = await ipcNsi.updateRepositoryConfig();
    if (update == null) {
      this.preparationError = i18n.t('quick-module-install.response-lost');
      throw new Error('Repository update response was lost');
    }
    if (typeof update !== 'object') throw new Error('Repository update failed');
    const entries = Object.entries(update).filter(([name]) => name !== 'result');
    if (!entries.some(([, success]) => success === true)) throw new Error('Repository update failed');
    this.failedRepositories = new Set(entries.filter(([, success]) => success !== true).map(([name]) => name));
    moduleCatalog.clear();
    await ipcSettings.set('lastSwordRepoUpdate', new Date());
    this.repositories = await ipcNsi.getRepoNames();
    if (!Array.isArray(this.repositories)) throw new Error('Unable to read SWORD repositories');
  }

  async installOne(item) {
    if (this.cancelled) {
      this.record(item, 'cancelled');
      return;
    }
    try {
      this.dialog.setMessage(i18n.t('quick-module-install.installing', { module: item.moduleCode }));
      const local = await ipcNsi.getLocalModuleChecked(item.moduleCode);
      if (this.cancelled) {
        this.record(item, 'cancelled');
      } else if (local) {
        this.handleExistingModule(item, local);
      } else {
        await this.installMissingModule(item);
      }
    } catch (error) {
      console.error(`Unable to install ${item.moduleCode} from ${item.repository}:`, error);
      this.record(item, this.cancelled ? 'cancelled' : 'failed', i18n.t('quick-module-install.download-failed'));
    }
  }

  handleExistingModule(item, local) {
    if (local.repository === item.repository) {
      this.record(item, 'skipped', i18n.t('quick-module-install.already-installed'));
      return;
    }
    const confirmed = window.confirm(i18n.t('quick-module-install.replace-confirm', {
      module: item.moduleCode,
      repository: local.repository || i18n.t('quick-module-install.unknown-source')
    }));
    const reason = confirmed ? 'replacement-unsupported' : 'replacement-declined';
    this.record(item, confirmed ? 'failed' : 'skipped', i18n.t(`quick-module-install.${reason}`));
  }

  async installMissingModule(item) {
    await this.prepareRepositories();
    if (this.cancelled) {
      this.record(item, 'cancelled');
      return;
    }
    if (this.preparationError) {
      this.record(item, 'failed', this.preparationError);
      return;
    }
    if (!this.repositories.includes(item.repository) || this.failedRepositories.has(item.repository)) {
      this.record(item, 'failed', i18n.t('quick-module-install.repository-unavailable'));
      return;
    }
    await ipcNsi.ensureCustomRepositoryModuleMetadataIsCurrent(item.repository);
    const remote = await ipcNsi.getRepoModule(item.repository, item.moduleCode);
    if (this.cancelled) {
      this.record(item, 'cancelled');
    } else if (!remote) {
      this.record(item, 'failed', i18n.t('quick-module-install.module-unavailable'));
    } else if (remote.locked) {
      this.record(item, 'failed', i18n.t('quick-module-install.locked'));
    } else if (!getModuleAddedEvent(remote)) {
      this.record(item, 'failed', i18n.t('quick-module-install.unsupported-type'));
    } else {
      await this.downloadModule(item);
    }
  }

  async downloadModule(item) {
    this.dialog.setMessage(i18n.t('quick-module-install.installing', { module: item.moduleCode }));
    this.downloading = true;
    let result;
    try {
      result = await ipcNsi.installModule(item.repository, item.moduleCode, progress => {
        if (progress && Number.isFinite(progress.totalPercent)) {
          this.dialog.setProgress(this.processed, this.modules.length, progress.totalPercent);
        }
      });
    } finally {
      this.downloading = false;
    }
    if (result == null) {
      const wasCancelled = this.cancelled;
      this.cancelled = true;
      try {
        await ipcNsi.cancelInstallation();
      } catch (error) {
        console.error('Unable to cancel installation after losing its response:', error);
      }
      this.record(item, wasCancelled ? 'cancelled' : 'failed', i18n.t('quick-module-install.response-lost'));
      return;
    }
    if (result !== 0) {
      this.record(item, this.cancelled ? 'cancelled' : 'failed', i18n.t('quick-module-install.download-failed'));
      return;
    }

    const installed = await ipcNsi.getLocalModuleChecked(item.moduleCode);
    if (!installed) throw new Error('Module was not found after installation');
    const event = getModuleAddedEvent(installed);
    if (!event) throw new Error('Installed module has an unsupported type');
    swordModuleHelper.resetModuleCache();
    await eventController.publishAsync(event, item.moduleCode);
    this.record(item, 'installed');
  }
}

function getModuleAddedEvent(module) {
  if (swordModuleHelper.isDevotional(module)) return 'on-devotional-added';
  if (swordModuleHelper.isBibleModule(module)) return 'on-translation-added';
  if (swordModuleHelper.isDictionaryModule(module)) return 'on-dictionary-added';
  if (swordModuleHelper.isCommentaryModule(module)) return 'on-commentary-added';
  return null;
}

function createDialog(modules) {
  const template = html`
    <div>
      <style>
        .quick-module-install-dialog .quick-install-warning { color: #f00a; }
        .quick-module-install-dialog .quick-install-results { max-height: 30vh; overflow-y: auto; }
        .quick-module-install-dialog .quick-install-results:not(:empty) { padding-top: 0.75em; }
        .quick-module-install-dialog .error, .quick-module-install-dialog .quick-install-error { color: var(--text-color-red); }
        .darkmode--activated .quick-module-install-dialog .error,
        .darkmode--activated .quick-module-install-dialog .quick-install-error { color: var(--text-color-red-darkmode); }
        .quick-install-buttons .ui-dialog-buttonset {
          display: flex;
          float: none;
          justify-content: flex-end;
          width: 100%;
        }
        .quick-install-buttons .quick-install-confirm { order: 1; }
        .quick-install-buttons .quick-install-cancel { order: 2; margin-right: 0; }
      </style>
      <p class="quick-install-modules"></p>
      <p class="quick-install-warning"></p>
      <p class="quick-install-message" aria-live="polite"></p>
      <p class="quick-install-auto-close" aria-live="polite" hidden><span class="quick-install-auto-close-message"></span> <span class="quick-install-auto-close-dots" aria-hidden="true"></span></p>
      <div class="quick-install-progress progress-bar" style="display: none"><div class="progress-label"></div></div>
      <div class="quick-install-results" aria-live="polite" style="display: none"></div>
      <p class="quick-install-error" role="alert"></p>
    </div>
  `;
  const element = template.content.firstElementChild;
  document.body.appendChild(template.content);
  const $element = $(element);
  const $progress = $element.find('.quick-install-progress');
  const moduleList = element.querySelector('.quick-install-modules');
  const warning = element.querySelector('.quick-install-warning');
  const message = element.querySelector('.quick-install-message');
  const autoCloseMessage = element.querySelector('.quick-install-auto-close');
  const autoCloseDots = element.querySelector('.quick-install-auto-close-dots');
  const error = element.querySelector('.quick-install-error');
  const list = element.querySelector('.quick-install-results');

  moduleList.textContent = `${i18n.t('quick-module-install.modules-to-install')}: ` +
    modules.map(item => `${item.moduleCode} (${item.repository})`).join(', ');
  warning.innerHTML = i18n.t('module-assistant.internet-usage-note');
  $progress.progressbar({ value: 0 });

  let running = false;
  let started = false;
  let cancelCallback = () => {};
  let button;
  let confirmButton;
  let autoCloseTimer;
  let autoCloseDotsTimer;
  let confirm;
  const confirmed = new Promise(resolve => { confirm = resolve; });
  let closeDialog;
  const closed = new Promise(resolve => { closeDialog = resolve; });

  const options = uiHelper.getDialogOptions(Math.min(520, window.innerWidth - 20), null, true, null);
  options.title = i18n.t('quick-module-install.title');
  options.closeText = i18n.t('quick-module-install.close');
  options.modal = true;
  options.dialogClass = 'ezra-dialog quick-module-install-dialog';
  options.buttons = uiHelper.getDialogButtons(
    i18n.t('general.cancel'),
    {
      text: i18n.t('general.cancel'),
      class: 'fg-button ui-corner-all ui-state-default quick-install-cancel',
      click: () => {
        if (started) cancelCallback();
        else $element.dialog('close');
      }
    },
    i18n.t('general.install'),
    {
      text: i18n.t('general.install'),
      class: 'fg-button ui-corner-all ui-state-default quick-install-confirm',
      click: () => {
        if (started) return;
        started = true;
        running = true;
        warning.remove();
        confirmButton.remove();
        $progress.show();
        list.style.display = '';
        $element.dialog('widget').find('.ui-dialog-titlebar-close').hide();
        confirm(true);
      }
    }
  );
  options.beforeClose = () => !running;
  options.close = () => {
    clearTimeout(autoCloseTimer);
    clearInterval(autoCloseDotsTimer);
    if (!started) confirm(false);
    $element.dialog('destroy');
    element.remove();
    closeDialog();
  };

  $element.dialog(options);
  const dialogWidget = $element.dialog('widget')[0];
  dialogWidget.querySelector('.ui-dialog-buttonpane').classList.add('quick-install-buttons');
  button = dialogWidget.querySelector('.quick-install-cancel');
  confirmButton = dialogWidget.querySelector('.quick-install-confirm');
  uiHelper.configureButtonStyles(dialogWidget);

  uiHelper.fixDialogCloseIconOnCordova('quick-module-install-dialog');

  return {
    closed,
    confirmed,
    onCancel: callback => { cancelCallback = callback; },
    cancelling: () => {
      button.disabled = true;
      message.textContent = i18n.t('quick-module-install.cancelling');
    },
    showError: text => { error.textContent = text; },
    setMessage: text => { message.textContent = text; },
    setPreparing: () => {
      $progress.progressbar('value', false);
      $progress.find('.progress-label').text('');
    },
    setProgress: (completed, total, current) => {
      const percent = total ? Math.floor((completed + Math.max(0, Math.min(100, current)) / 100) * 100 / total) : 100;
      $progress.progressbar('value', percent);
      $progress.find('.progress-label').text(`${percent}%`);
    },
    addResult: (item, status, reason) => {
      if (status === 'installed') return;
      const row = document.createElement('div');
      row.textContent = `${item.moduleCode} (${item.repository}): ${i18n.t(`quick-module-install.${status}`)}${reason ? ` - ${reason}` : ''}`;
      if (status === 'failed') row.classList.add('error');
      list.appendChild(row);
    },
    finish: (cancelled, empty, allInstalled) => {
      running = false;
      if (empty) {
        $progress.progressbar('value', 100);
        $progress.find('.progress-label').text('100%');
      }
      const summary = cancelled
        ? (list.children.length ? 'cancelled-summary' : 'cancelled-no-results')
        : (list.children.length ? 'finished' : 'finished-no-results');
      message.textContent = i18n.t(`quick-module-install.${summary}`);
      button.remove();
      $element.dialog('widget').find('.ui-dialog-buttonpane').hide();
      $element.dialog('widget').find('.ui-dialog-titlebar-close').show();
      if (!cancelled && allInstalled && !error.textContent) {
        element.querySelector('.quick-install-auto-close-message').textContent = i18n.t('quick-module-install.auto-close');
        autoCloseMessage.hidden = false;
        autoCloseDotsTimer = setInterval(() => { autoCloseDots.textContent += '.'; }, 1000);
        autoCloseTimer = setTimeout(() => $element.dialog('close'), 4000);
      }
    },
    abort: () => {
      running = false;
      $element.dialog('close');
    }
  };
}

module.exports = { installModules };
