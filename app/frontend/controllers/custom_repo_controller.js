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

/**
 * This controller manages the configuration of custom SWORD repositories.
 * @module customRepoController
 * @category Controller
 */

const Mousetrap = require('mousetrap');
const PlatformHelper = require('../../lib/platform_helper.js');
const platformHelper = new PlatformHelper();
const { html } = require('../helpers/ezra_helper.js');

function isFeatureEnabled() {
  return document.documentElement.classList.contains('feature-ezraCustomRepositories');
}

module.exports.showCustomRepoDialog = async function() {
  if (!isFeatureEnabled()) return;

  const dialogBoxTemplate = html`
  <div id="custom-repo-dialog" style="padding: 1em;">
    <p style="margin: 0 0 0.75em 0; color: #555; line-height: 1.4;">
      ${i18n.t('custom-repositories.description')}
    </p>
    <div id="custom-repo-list-section">
      <h3 style="margin: 0 0 0.5em 0;">${i18n.t('custom-repositories.list-headline')}</h3>
      <div id="custom-repo-list" style="min-height: 2.5em;"></div>
    </div>
    <div id="custom-repo-add-section">
      <h3>${i18n.t('custom-repositories.add-repository')}</h3>
      <table style="border-collapse: separate; border-spacing: 0 0.5em;">
        <tr>
          <td style="padding-right: 1em;"><label>${i18n.t('custom-repositories.name-optional')}</label></td>
          <td><text-field id="custom-repo-name" style="width: 20em;"></text-field></td>
        </tr>
        <tr>
          <td style="padding-right: 1em;"><label>${i18n.t('custom-repositories.url')}</label></td>
          <td>
            <text-field id="custom-repo-url" style="width: 20em;"></text-field>
            <div id="custom-repo-url-error" role="alert" style="display: none; color: #b00020;">${i18n.t('custom-repositories.error-invalid-url')}</div>
          </td>
        </tr>
        <tr>
          <td style="padding-right: 1em;"><label>${i18n.t('custom-repositories.protocol')}</label></td>
          <td>
            <label style="margin-right: 1em;"><input type="radio" name="custom-repo-protocol" value="FTP" checked> FTP</label>
            <label style="margin-right: 1em;"><input type="radio" name="custom-repo-protocol" value="HTTP"> HTTP</label>
            <label><input type="radio" name="custom-repo-protocol" value="HTTPS"> HTTPS</label>
          </td>
        </tr>
        <tr>
          <td style="padding-right: 1em;"><label>${i18n.t('custom-repositories.host')}</label></td>
          <td><text-field id="custom-repo-host" style="width: 20em;"></text-field></td>
        </tr>
        <tr>
          <td style="padding-right: 1em;"><label>${i18n.t('custom-repositories.path')}</label></td>
          <td><text-field id="custom-repo-path" style="width: 20em;" placeholder="/pub/sword/raw"></text-field></td>
        </tr>
      </table>
    </div>
    <div style="margin-top: 0.75em;">
      <button id="custom-repo-add-button" class="fg-button ui-corner-all ui-state-default">${i18n.t('custom-repositories.add')}</button>
    </div>
    <div id="custom-repo-loading" style="display: none; margin-top: 0.75em; align-items: center;">
      <span id="custom-repo-loading-message" style="margin-right: 0.5em;">${i18n.t('custom-repositories.adding-repository')}</span>
      <loading-indicator></loading-indicator>
    </div>
  </div>
  `;

  document.querySelector('#boxes').appendChild(dialogBoxTemplate.content);
  const $dialogBox = $('#custom-repo-dialog');

  const width = 600;
  const height = 540;

  let featureObserver;
  let dialogOptions = uiHelper.getDialogOptions(width, height, true);
  dialogOptions.title = i18n.t('custom-repositories.dialog-title');
  dialogOptions.dialogClass = 'ezra-dialog custom-repo-dialog';
  dialogOptions.close = () => {
    if (featureObserver) featureObserver.disconnect();
    $dialogBox.dialog('destroy');
    $dialogBox.remove();
  };

  dialogOptions.buttons = {};

  $dialogBox.dialog(dialogOptions);
  featureObserver = new MutationObserver(() => {
    if (!isFeatureEnabled()) {
      $dialogBox.dialog('close');
    }
  });
  featureObserver.observe(document.documentElement, { attributes: true, attributeFilter: ['class'] });
  uiHelper.configureButtonStyles(document.getElementById('custom-repo-dialog'));
  uiHelper.fixDialogCloseIconOnCordova('custom-repo-dialog');
  Mousetrap.bind('esc', () => { $dialogBox.dialog('close'); });

  await refreshRepoList();

  const urlField = document.getElementById('custom-repo-url');
  const hostField = document.getElementById('custom-repo-host');
  const pathField = document.getElementById('custom-repo-path');
  urlField.addEventListener('input', () => updateFieldsFromUrl());
  urlField.addEventListener('keyup', () => {
    if (!urlField.value.trim()) {
      document.getElementById('custom-repo-url-error').style.display = 'none';
    }
  });

  for (const field of [hostField, pathField]) {
    field.addEventListener('input', updateUrlFromFields);
    field.addEventListener('keyup', updateUrlFromFields);
  }
  document.querySelectorAll('input[name="custom-repo-protocol"]').forEach(radio => {
    radio.addEventListener('change', updateUrlFromFields);
  });

  document.getElementById('custom-repo-add-button').addEventListener('click', async () => {
    await addCustomRepo();
  });

  uiHelper.configureButtonStyles(document.getElementById('custom-repo-add-section'));

  function updateUrlFromFields() {
    const protocol = $('input[name="custom-repo-protocol"]:checked').val().toLowerCase();
    const host = hostField.value.trim();
    let repoPath = pathField.value.trim();
    if (repoPath && !repoPath.startsWith('/')) {
      repoPath = '/' + repoPath;
    }

    urlField.value = host ? `${protocol}://${host}${repoPath}` : '';
    updateFieldsFromUrl(false);
  }

  function updateFieldsFromUrl(updateFields=true) {
    const urlValue = urlField.value.trim();
    const errorEl = document.getElementById('custom-repo-url-error');
    if (!urlValue) {
      errorEl.style.display = 'none';
      return true;
    }

    let url;
    try {
      url = new URL(urlValue);
    } catch {
      errorEl.style.display = 'block';
      return false;
    }

    const protocol = url.protocol.slice(0, -1).toUpperCase();
    if (!['FTP', 'HTTP', 'HTTPS'].includes(protocol) || !url.hostname ||
        url.username || url.password || url.search || url.hash) {
      errorEl.style.display = 'block';
      return false;
    }

    errorEl.style.display = 'none';
    if (updateFields) {
      $(`input[name="custom-repo-protocol"][value="${protocol}"]`).prop('checked', true);
      hostField.value = url.host;
      pathField.value = url.pathname;
    }
    return true;
  }

  async function refreshRepoList() {
    const repos = await ipcNsi.getCustomRepositories();
    if (!isFeatureEnabled()) return;
    const listContainer = document.getElementById('custom-repo-list');
    if (!listContainer) return;

    if (!repos || repos.length === 0) {
      listContainer.innerHTML = `<p style="margin: 0; padding: 0.3em 0; color: #666;">${i18n.t('custom-repositories.no-custom-repos')}</p>`;
      return;
    }

    listContainer.innerHTML = '';
    const table = document.createElement('table');
    table.style.cssText = 'width: 100%; border-collapse: collapse;';

    repos.forEach(repo => {
      const row = document.createElement('tr');
      row.innerHTML =
        `<td class="custom-repo-protocol" style="padding: 0.3em 0.5em;">${repo.protocol}</td>` +
        `<td class="custom-repo-name" style="padding: 0.3em 0.5em; font-weight: bold;">${repo.name}</td>` +
        `<td class="custom-repo-host" style="padding: 0.3em 0.5em;">${repo.host}</td>` +
        `<td class="custom-repo-path" style="padding: 0.3em 0.5em;">${repo.path}</td>` +
        `<td class="custom-repo-remove" style="padding: 0.3em 0.5em;">` +
        `<button class="remove-custom-repo-button fg-button ui-corner-all ui-state-default" data-name="${repo.name}">` +
        `${i18n.t('custom-repositories.remove')}` +
        `</button></td>`;
      table.appendChild(row);
    });

    listContainer.appendChild(table);

    $(listContainer).find('.remove-custom-repo-button').on('click', async function() {
      const name = $(this).data('name');
      await removeCustomRepo(name);
    });

    uiHelper.configureButtonStyles(listContainer);
  }

  async function addCustomRepo() {
    if (!updateFieldsFromUrl(false)) {
      return;
    }

    const protocol = $('input[name="custom-repo-protocol"]:checked').val();
    const host = document.getElementById('custom-repo-host').value.trim();
    const name = document.getElementById('custom-repo-name').value.trim() || host;
    const repoPath = document.getElementById('custom-repo-path').value.trim();

    if (!host || !repoPath) {
      // eslint-disable-next-line no-undef
      iziToast.error({
        title: i18n.t('custom-repositories.dialog-title'),
        message: i18n.t('custom-repositories.error-missing-host-path'),
        position: platformHelper.getIziPosition(),
        timeout: 5000
      });
      return;
    }

    if (!isFeatureEnabled()) return;

    const addButton = document.getElementById('custom-repo-add-button');
    addButton.style.display = 'none';
    const loadingEl = document.getElementById('custom-repo-loading');
    let loadingShown = false;
    const loadingDelay = setTimeout(() => {
      loadingEl.style.display = 'flex';
      loadingShown = true;
    }, 100);

    let result = null;
    try {
      result = await ipcNsi.addCustomRepository(protocol, name, host, repoPath);
    } catch (error) {
      console.error('Failed to add custom repository:', error);
    } finally {
      clearTimeout(loadingDelay);
      if (loadingShown) {
        loadingEl.style.display = 'none';
      }
    }
    if (!isFeatureEnabled()) return;

    if (!result || !result.success) {
      addButton.style.display = '';
      let errorKey = 'custom-repositories.error-invalid-config';
      if (result && result.error === 'duplicate-name') {
        errorKey = 'custom-repositories.error-duplicate-name';
      } else if (result && result.error === 'duplicate-url-path') {
        errorKey = 'custom-repositories.error-duplicate-url-path';
      } else if (result && result.error === 'repository-refresh-failed') {
        errorKey = 'module-assistant.update-data.update-repository-data-failed';
      }

      // eslint-disable-next-line no-undef
      iziToast.error({
        title: i18n.t('custom-repositories.dialog-title'),
        message: i18n.t(errorKey),
        position: platformHelper.getIziPosition(),
        timeout: 5000
      });
      return;
    }

    document.getElementById('custom-repo-name').value = '';
    urlField.value = '';
    document.getElementById('custom-repo-host').value = '';
    document.getElementById('custom-repo-path').value = '';
    $('input[name="custom-repo-protocol"][value="FTP"]').prop('checked', true);
    addButton.style.display = '';

    await refreshRepoList();
  }

  async function removeCustomRepo(name) {
    if (!isFeatureEnabled()) return;
    await ipcNsi.removeCustomRepository(name);
    await refreshRepoList();
  }
};
