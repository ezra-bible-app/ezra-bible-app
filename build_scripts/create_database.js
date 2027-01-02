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

'use strict';

const fs = require('fs');
const path = require('path');
const Sequelize = require('sequelize');
const Umzug = require('umzug');
const configureSqliteConnections = require('../app/backend/database/sqlite_pragmas');
const seedBibleBooks = require('../app/backend/database/seeders/20180408211615-default-bible-books');

async function createDatabase(databasePath) {
  const file = fs.openSync(databasePath, 'wx');
  fs.closeSync(file);

  const sequelize = new Sequelize({
    dialect: 'sqlite',
    storage: databasePath,
    logging: false,
    transactionType: 'IMMEDIATE',
    retry: { match: [/SQLITE_BUSY/], name: 'query', max: 5 }
  });

  try {
    configureSqliteConnections(sequelize);
    const queryInterface = sequelize.getQueryInterface();
    const umzug = new Umzug({
      storage: 'sequelize',
      storageOptions: { sequelize },
      migrations: {
        params: [queryInterface, Sequelize],
        path: path.resolve(__dirname, '../app/backend/database/migrations')
      }
    });

    umzug.on('migrating', name => console.log(`Applying migration: ${name}`));

    console.log('Creating initial database tables...');
    await umzug.up({ to: '20180408211048-create-bible-book.js' });
    console.log('Seeding the original Bible books...');
    await seedBibleBooks.up(queryInterface, Sequelize);
    console.log('Applying remaining migrations...');
    await umzug.up();
  } finally {
    await sequelize.close();
  }
}

if (process.argv.length !== 3) {
  console.error('Usage: npm run create-db -- <new-database-path>');
  process.exitCode = 1;
} else {
  const databasePath = path.resolve(process.argv[2]);

  createDatabase(databasePath).then(() => {
    console.log(`Created database: ${databasePath}`);
  }).catch(error => {
    console.error(`Could not create database: ${error.message}`);
    console.error('If this command created a new file, it may be incomplete; existing files were not changed.');
    process.exitCode = 1;
  });
}