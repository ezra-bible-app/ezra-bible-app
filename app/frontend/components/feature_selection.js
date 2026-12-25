/* global iziToast */

const { html } = require('../helpers/ezra_helper.js');

const SETTINGS_KEY = 'featureFlags';
const dialogTemplate = html`
<div id="feature-selection-box">
  <div id="feature-selection-list"></div>
</div>
`;

/**
 * Update a feature flag and its document class.
 *
 * @param {string} name - Configured feature flag name
 * @param {boolean} [enabled] - Explicit state, or toggle when omitted
 * @returns {boolean} The resulting state
 */
module.exports.toggleFeatureFlag = function(name, enabled) {
  if (typeof name !== 'string' ||
      !Object.prototype.hasOwnProperty.call(window.featureFlags, name)) {
    throw new Error(`Unknown feature flag "${name}"`);
  }
  if (typeof window.featureFlags[name] !== 'boolean') {
    throw new TypeError(`Feature flag "${name}" must have a boolean value`);
  }
  if (typeof enabled !== 'undefined' && typeof enabled !== 'boolean') {
    throw new TypeError('Feature flag state must be a boolean');
  }

  const nextState = typeof enabled === 'boolean' ? enabled : !window.featureFlags[name];
  window.featureFlags[name] = nextState;
  document.documentElement.classList.toggle(`feature-${name}`, nextState);
  return nextState;
};

window.toggleFeatureFlag = module.exports.toggleFeatureFlag;

function updateToggle(button, name, enabled) {
  const featureName = i18n.t(`feature-flags.${name}`);
  button
    .attr('aria-checked', String(enabled))
    .attr('aria-label', i18n.t(enabled ? 'feature-flags.turn-off' : 'feature-flags.turn-on', {
      feature: featureName
    }));
}

function reportSaveError(error) {
  console.error('Could not save feature flag settings:', error);
  iziToast.error({
    message: i18n.t('feature-flags.save-error', { error: error.message }),
    position: platformHelper.getIziPosition()
  });
}

function createFeatureRow(name, enabled) {
  const row = $('<div class="feature-selection-row">');
  const label = $('<span class="feature-selection-label">').text(i18n.t(`feature-flags.${name}`));
  const button = $('<button type="button" class="bible-sync-toggle feature-flag-toggle" role="switch">')
    .append('<span class="bible-sync-toggle-track" aria-hidden="true"><span></span></span>');

  updateToggle(button, name, enabled);
  button.on('click', async () => {
    if (button.prop('disabled')) return;
    const previousState = window.featureFlags[name];
    const nextState = !previousState;
    const hadPreviousOverride = Object.prototype.hasOwnProperty.call(window.featureFlagOverrides, name);
    const previousOverride = window.featureFlagOverrides[name];
    const toggles = $('#feature-selection-list .feature-flag-toggle');

    toggles.prop('disabled', true);
    module.exports.toggleFeatureFlag(name, nextState);
    window.featureFlagOverrides[name] = nextState;
    updateToggle(button, name, nextState);
    try {
      await ipcSettings.set(SETTINGS_KEY, { ...window.featureFlagOverrides });
    } catch (error) {
      if (window.featureFlags[name] === nextState) {
        module.exports.toggleFeatureFlag(name, previousState);
      }
      if (hadPreviousOverride) {
        window.featureFlagOverrides[name] = previousOverride;
      } else {
        delete window.featureFlagOverrides[name];
      }
      updateToggle(button, name, previousState);
      reportSaveError(error);
    } finally {
      toggles.prop('disabled', false);
    }
  });

  row.append(label, button);
  return row;
}

module.exports.showDialog = function() {
  document.querySelector('#boxes').appendChild(dialogTemplate.content.cloneNode(true));
  const $dialogBox = $('#feature-selection-box');
  const list = $dialogBox.find('#feature-selection-list');
  Object.entries(window.featureFlags).forEach(([name, enabled]) => {
    list.append(createFeatureRow(name, enabled));
  });

  return new Promise(resolve => {
    const dialogOptions = uiHelper.getDialogOptions(Math.min(400, window.innerWidth - 30), null, true);
    dialogOptions.title = i18n.t('feature-flags.title');
    dialogOptions.modal = true;
    dialogOptions.resizable = dialogOptions.draggable;
    dialogOptions.dialogClass = 'ezra-dialog feature-selection-dialog';
    dialogOptions.maxHeight = window.innerHeight - 30;
    dialogOptions.close = () => {
      $dialogBox.dialog('destroy');
      $dialogBox.remove();
      resolve();
    };
    if (!platformHelper.isMobile() && !platformHelper.isCordova()) {
      dialogOptions.dialogClass += ' feature-selection-dialog-desktop';
    }
    $dialogBox.dialog(dialogOptions);
    uiHelper.fixDialogCloseIconOnCordova('feature-selection-dialog');
  });
};
