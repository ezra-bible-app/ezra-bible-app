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

const base = require('./wdio.conf.js').config;
const fs = require('fs');
const path = require('path');
const { execFileSync } = require('child_process');

if (!process.env.EZRA_SCREENSHOT || !process.env.XDG_CONFIG_HOME) {
  throw new Error('Run screenshots through npm run screenshots, not this configuration directly.');
}

const capabilities = base.capabilities.map(capability => {
  const serviceOptions = capability['wdio:electronServiceOptions'];
  return {
    ...capability,
    'wdio:electronServiceOptions': {
      ...serviceOptions,
      appArgs: [
        ...serviceOptions.appArgs,
        ...(process.env.EZRA_SCREENSHOT_DISABLE_SANDBOX === 'true' ? ['--no-sandbox'] : [])
      ]
    }
  };
});

exports.config = {
  ...base,
  capabilities,
  specs: ['./features/screenshots/capture.js'],
  framework: 'mocha',
  mochaOpts: { timeout: 180000 },
  afterStep: undefined,
  onPrepare: function() {
    const swordDir = path.join(process.env.XDG_CONFIG_HOME, 'ezra-bible-app-test', '.sword');
    fs.mkdirSync(swordDir, { recursive: true });
    execFileSync('tar', ['-xzf', path.join(__dirname, 'features', 'resources', 'kjv.tar.gz'), '-C', swordDir]);
  }
};
