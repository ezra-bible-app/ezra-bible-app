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

/* global iziToast */
const quickModuleInstallController = require('../../../controllers/quick_module_install_controller.js');
const swordUrlHelper = require('../../../helpers/sword_url_helper.js');

/**
 * The VinesHelper handles all Vine's Expository Dictionary related functionality
 * for the WordStudyPanel, including index generation and rendering of Vines links.
 * 
 * @category Component
 */
class VinesHelper {
  constructor(wordStudyPanel) {
    this._wordStudyPanel = wordStudyPanel;
    this._installInProgress = false;
    this._indexInProgress = false;
  }

  async getVinesContent(strongsEntry) {
    // Vines only applies to Greek Strong's numbers
    if (!strongsEntry.key || strongsEntry.key[0] !== 'G') {
      return '';
    }

    // Check if the Vines module is installed
    var dictModuleIds = await ipcNsi.getAllLocalModuleIds('DICT');
    var vinesInstalled = dictModuleIds.includes('Vines');

    if (!vinesInstalled) {
      return this._getVinesNotInstalledHtml();
    }

    if (this._indexInProgress) {
      return this._getVinesIndexProgressHtml();
    }

    var indexExists = await ipcGeneral.vinesIndexExists();
    if (!indexExists) {
      return this._getVinesIndexNotAvailableHtml();
    }

    return await this._getVinesLinksHtml(strongsEntry.key);
  }

  _getVinesNotInstalledHtml() {
    return `
      <div id='vines-box'>
        <div class='dictionary-section'>
          <div class='bold word-study-title' style='margin-bottom: 0.5em'>Vine's Expository Dictionary</div>
          <div class='dictionary-content'>
            <p>${i18n.t('word-study-panel.vines-not-installed')}</p>
            <button type='button' id='install-vines-button'
                    class='fg-button ui-corner-all ui-state-default'>
              ${i18n.t('quick-module-install.install-vines')}
            </button>
          </div>
        </div>
        <hr></hr>
      </div>
    `;
  }

  _getVinesIndexNotAvailableHtml() {
    return `
      <div id='vines-box'>
        <div class='dictionary-section'>
          <div class='bold word-study-title' style='margin-bottom: 0.5em'>Vine's Expository Dictionary</div>
          <div class='dictionary-content'>
            <p>${i18n.t('word-study-panel.vines-index-not-available')}</p>
            <button id='generate-vines-index-button'
                    class='fg-button ui-corner-all ui-state-default'>
              ${i18n.t('word-study-panel.generate-index')}
            </button>
          </div>
        </div>
        <hr></hr>
      </div>
    `;
  }

  _getVinesIndexProgressHtml() {
    return `
      <div id='vines-box'>
        <div class='dictionary-section'>
          <div class='bold word-study-title' style='margin-bottom: 0.5em'>Vine's Expository Dictionary</div>
          <div class='dictionary-content'>
            <div id='vines-index-progress-bar' class='progress-bar'>
              <div class='progress-label'>0%</div>
            </div>
          </div>
        </div>
        <hr></hr>
      </div>
    `;
  }

  async _getVinesLinksHtml(strongsKey) {
    var vinesKeys = await ipcGeneral.getVinesKeysForStrongs(strongsKey);

    let content = !vinesKeys || vinesKeys.length === 0
      ? `<p>${i18n.t('word-study-panel.vines-no-entry')}</p>`
      : vinesKeys.map((key) => {
        return `<a href="sword://Vines/${key}" style="cursor: pointer;">${key}</a>`;
      }).join('<br>');

    return `
      <div id='vines-box'>
        <div class='dictionary-section'>
          <div class='bold word-study-title' style='margin-bottom: 0.5em'>Vine's Expository Dictionary</div>
          <div class='dictionary-content'>${content}</div>
        </div>
        <hr></hr>
      </div>
    `;
  }

  attachVinesEventHandlers() {
    const panelContent = this._wordStudyPanel.wordStudyPanelContent[0];

    const installButton = panelContent.querySelector('#install-vines-button');
    if (installButton != null) {
      installButton.disabled = this._installInProgress;
      installButton.addEventListener('click', () => this.installVines());
    }

    let generateButton = panelContent.querySelector('#generate-vines-index-button');
    if (generateButton != null) {
      generateButton.addEventListener('click', () => {
        this.handleGenerateVinesIndex();
      });
    }

    const progressBar = panelContent.querySelector('#vines-index-progress-bar');
    if (progressBar) uiHelper.initProgressBar($(progressBar));
  }

  async installVines() {
    if (this._installInProgress) return;
    this._installInProgress = true;
    const panelContent = this._wordStudyPanel.wordStudyPanelContent[0];
    const button = panelContent.querySelector('#install-vines-button');
    if (button) button.disabled = true;
    try {
      const results = await quickModuleInstallController.installModules([
        { repository: 'Xiphos', moduleCode: 'Vines' }
      ]);
      if (results.some(result => result.status === 'installed')) {
        await new Promise(resolve => setTimeout(resolve, 1000));
        await this.handleGenerateVinesIndex();
      } else if (results.some(result => result.status === 'skipped')) {
        await this._refreshVinesBox();
      }
    } catch (error) {
      console.error('Unable to install Vine\'s dictionary:', error);
      iziToast.error({
        message: error.message === i18n.t('quick-module-install.busy')
          ? i18n.t('quick-module-install.busy') : i18n.t('quick-module-install.start-failed'),
        position: platformHelper.getIziPosition()
      });
    } finally {
      this._installInProgress = false;
      const currentButton = panelContent.querySelector('#install-vines-button');
      if (currentButton) currentButton.disabled = false;
    }
  }

  async _refreshVinesBox() {
    const panelContent = this._wordStudyPanel.wordStudyPanelContent[0];
    const vinesBox = panelContent.querySelector('#vines-box');
    const entry = this._wordStudyPanel.currentStrongsEntry;
    if (!vinesBox || !entry) return;
    const content = await this.getVinesContent(entry);
    if (!vinesBox.isConnected || this._wordStudyPanel.currentStrongsEntry !== entry) return;
    vinesBox.outerHTML = content;
    const newVinesBox = panelContent.querySelector('#vines-box');
    if (!newVinesBox) return;
    uiHelper.configureButtonStyles(newVinesBox);
    this.attachVinesEventHandlers();
    swordUrlHelper.initSwordUrlLinks(newVinesBox, null);
  }

  async handleGenerateVinesIndex() {
    if (this._indexInProgress) return;
    this._indexInProgress = true;
    try {
      await this._refreshVinesBox();
      const result = await ipcGeneral.buildVinesIndex(progress => {
        const progressBar = this._wordStudyPanel.wordStudyPanelContent[0].querySelector('#vines-index-progress-bar');
        if (progressBar) $(progressBar).progressbar('value', progress.totalPercent);
      });
      if (result !== 0) throw new Error('Vine\'s index generation did not complete');
    } catch (error) {
      console.error('Unable to generate Vine\'s index:', error);
      iziToast.error({
        message: i18n.t('word-study-panel.vines-index-failed'),
        position: platformHelper.getIziPosition()
      });
    } finally {
      this._indexInProgress = false;
      await this._refreshVinesBox();
    }
  }
}

module.exports = VinesHelper;
