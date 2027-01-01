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

function retryCollectedOriginalApi(CdpBridge) {
  const send = CdpBridge.prototype.send;
  CdpBridge.prototype.send = async function(method, ...params) {
    try {
      return await send.call(this, method, ...params);
    } catch (error) {
      const declaration = params[0] && params[0].functionDeclaration;
      if (method !== 'Runtime.callFunctionOn' || !error || error.message !== 'Promise was collected' ||
          typeof declaration !== 'string' || !declaration.includes('globalThis.originalApi = {}')) {
        throw error;
      }

      // The service only copies the API here; retrying other commands could repeat side effects.
      console.warn('Electron API copy promise was collected; retrying once.');
      return send.call(this, method, ...params);
    }
  };
}

module.exports = { retryCollectedOriginalApi };
