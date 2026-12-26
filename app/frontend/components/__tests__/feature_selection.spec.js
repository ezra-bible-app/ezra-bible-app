/* This file is part of Ezra Bible App.
   Licensed under the GNU General Public License, version 2 or later. */

require('../../../../lib/jquery/jquery.js');
const featureSelection = require('../feature_selection.js');

describe('feature selection dialog', () => {
  let dialogOptions;

  beforeEach(() => {
    document.body.innerHTML = '<div id="boxes"></div>';
    window.$ = window.jQuery;
    window.featureFlags = { ezraNoteFiles: false, ezraWordStudy: true };
    window.featureFlagOverrides = {};
    window.i18n = { t: key => key };
    window.ipcSettings = { set: jest.fn().mockResolvedValue() };
    window.uiHelper = {
      getDialogOptions: () => ({}),
      fixDialogCloseIconOnCordova: jest.fn()
    };
    window.platformHelper = { isMobile: () => false, isCordova: () => false };
    $.fn.dialog = jest.fn(function(options) {
      if (typeof options === 'object') dialogOptions = options;
      return this;
    });
  });

  afterEach(() => {
    dialogOptions.close();
    delete $.fn.dialog;
    delete window.$;
    delete window.featureFlags;
    delete window.featureFlagOverrides;
    delete window.i18n;
    delete window.ipcSettings;
    delete window.uiHelper;
    delete window.platformHelper;
    document.body.innerHTML = '';
  });

  it('places each toggle before its label and keeps it functional', async () => {
    featureSelection.showDialog();
    const rows = document.querySelectorAll('.feature-selection-row');
    expect(rows).toHaveLength(2);
    for (const row of rows) {
      expect(row.children[0].matches('button.feature-flag-toggle')).toBe(true);
      expect(row.children[1].matches('.feature-selection-label')).toBe(true);
    }

    const button = rows[0].children[0];
    expect(button.getAttribute('aria-checked')).toBe('false');
    button.click();
    await Promise.resolve();
    expect(button.getAttribute('aria-checked')).toBe('true');
    expect(window.featureFlags.ezraNoteFiles).toBe(true);
    expect(window.ipcSettings.set).toHaveBeenCalledWith('featureFlags', { ezraNoteFiles: true });
    document.documentElement.classList.remove('feature-ezraNoteFiles');
  });

  it('places BibleSync last while preserving the order of other features', () => {
    window.featureFlags = {
      ezraBibleSync: true,
      ezraNoteFiles: false,
      ezraCloudSync: true,
      extraFeature: false
    };
    featureSelection.showDialog();
    const buttons = Array.from(document.querySelectorAll('.feature-flag-toggle'));
    expect(buttons.map(button => $(button).data('featureFlag'))).toEqual([
      'ezraNoteFiles', 'ezraCloudSync', 'extraFeature', 'ezraBibleSync'
    ]);
    expect(Object.keys(window.featureFlags)).toEqual([
      'ezraBibleSync', 'ezraNoteFiles', 'ezraCloudSync', 'extraFeature'
    ]);
  });
});
