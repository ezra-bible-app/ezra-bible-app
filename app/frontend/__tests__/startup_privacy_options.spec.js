/* This file is part of Ezra Bible App.

   Copyright (C) 2026 Ezra Bible App Development Team <contact@ezrabibleapp.net>

   Ezra Bible App is free software: you can redistribute it and/or modify
   it under the terms of the GNU General Public License as published by
   the Free Software Foundation, either version 2 of the License, or
   (at your option) any later version. */

jest.mock('../helpers/ui_helper.js');
jest.mock('../controllers/cloud_sync/cloud_sync_controller.js', () => ({}));

require('../../../lib/jquery/jquery.js');
require('../../../lib/jquery-ui/jquery-ui.js');
const Startup = require('../startup.js');

describe('privacy options dialog', () => {
  beforeEach(() => {
    document.body.innerHTML = `
      <div id="privacy-options-box"></div>
      <div id="checkNewReleasesOption"></div>
      <div id="sendCrashReportsOption"></div>
    `;
    window.i18n = { t: key => key };
    $.fn.localize = function() { return this; };
    uiHelper.getMaxDialogWidth.mockReturnValue(400);
    uiHelper.getDialogOptions.mockReturnValue({});
  });

  afterEach(() => {
    document.body.innerHTML = '';
    delete window.i18n;
  });

  it('opens as a flex layout on iOS and still closes and resolves', async () => {
    const startup = new Startup();
    startup._platformHelper = {
      isElectron: () => false,
      isCordova: () => true,
      isIOS: () => true
    };

    const confirmation = startup.confirmPrivacyOptions();
    const dialog = $('#privacy-options-box');
    expect(dialog.dialog('isOpen')).toBe(true);
    expect(dialog.dialog('widget').css('display')).toBe('flex');

    dialog.dialog('close');
    await expect(confirmation).resolves.toBeUndefined();
    expect(document.getElementById('privacy-options-box')).toBeNull();
  });
});
