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

const { test } = require('node:test');
const assert = require('node:assert/strict');
const { retryCollectedOriginalApi } = require('./wdio_electron_cdp');

const copy = { functionDeclaration: 'async () => { globalThis.originalApi = {}; }' };

test('retries only the idempotent API copy after its promise is collected', async () => {
  class Bridge {
    async send() {
      this.calls = (this.calls || 0) + 1;
      if (this.calls === 1) throw new Error('Promise was collected');
      return 'copied';
    }
  }
  retryCollectedOriginalApi(Bridge);
  const bridge = new Bridge();
  assert.equal(await bridge.send('Runtime.callFunctionOn', copy), 'copied');
  assert.equal(bridge.calls, 2);
});

test('propagates other failures and does not retry application commands', async () => {
  class Bridge {
    async send() {
      this.calls = (this.calls || 0) + 1;
      throw new Error('Promise was collected');
    }
  }
  retryCollectedOriginalApi(Bridge);
  const bridge = new Bridge();
  await assert.rejects(bridge.send('Runtime.callFunctionOn', { functionDeclaration: '() => performAction()' }),
                       /Promise was collected/);
  assert.equal(bridge.calls, 1);
  await assert.rejects(bridge.send('Runtime.callFunctionOn', copy), /Promise was collected/);
  assert.equal(bridge.calls, 3);
});

test('propagates unrelated API copy errors without retrying', async () => {
  class Bridge {
    async send() {
      this.calls = (this.calls || 0) + 1;
      throw new Error('Connection closed');
    }
  }
  retryCollectedOriginalApi(Bridge);
  const bridge = new Bridge();
  await assert.rejects(bridge.send('Runtime.callFunctionOn', copy), /Connection closed/);
  assert.equal(bridge.calls, 1);
});
