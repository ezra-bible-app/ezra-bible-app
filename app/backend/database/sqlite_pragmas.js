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

'use strict';

function configureSqliteConnections(sequelize) {
  const manager = sequelize.connectionManager;
  const getConnection = manager.getConnection.bind(manager);
  const configured = new WeakMap();

  manager.getConnection = function(options) {
    return getConnection(options).then(connection => {
      if (!configured.has(connection)) {
        const ready = new Promise((resolve, reject) => {
          connection.run('PRAGMA synchronous = NORMAL', error => {
            if (error) return reject(error);
            connection.run('PRAGMA temp_store = MEMORY', error => {
              if (error) return reject(error);
              resolve();
            });
          });
        });
        configured.set(connection, ready);
      }

      return configured.get(connection).then(() => connection);
    });
  };
}

module.exports = configureSqliteConnections;
