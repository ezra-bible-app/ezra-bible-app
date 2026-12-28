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

/* eslint-disable no-undef */

const fs = require('fs-extra');
const path = require('path');
const timing = require('./startup_timing');
const configureSqliteConnections = require('./sqlite_pragmas');
const endSequelizeRequire = timing.start('migration.sequelize.require');
let Sequelize;
try {
  Sequelize = require('sequelize');
} finally {
  endSequelizeRequire();
}
const Umzug = require("umzug");
const PlatformHelper = require("../../lib/platform_helper.js");

const DB_FILE_NAME = 'ezra.sqlite'
const DB_BACKUP_FILE_NAME = 'ezra-backup.sqlite'

/**
 * Prepares and maintains the SQLite database used by the backend.
 *
 * Copies the bundled database template into the user-data directory when
 * needed, resolves the configured database directory and applies pending Umzug
 * migrations through a temporary Sequelize connection. The connection uses
 * the shared SQLite configuration, immediate transactions and busy retries,
 * and is closed after migration even if an error occurs.
 *
 * Backup, restore and corrupt-file renaming operations work on database files
 * in the user-data directory; migration can target a separately configured
 * directory. Startup timing spans cover database preparation and migrations.
 */
class DbHelper {
  constructor(userDataDir) {
    this.platformHelper = new PlatformHelper();

    if (userDataDir === undefined) {
      console.log('Cannot initialize DbHelper with userDataDir "undefined"');
    }

    this.userDataDir = userDataDir;
  }

  async initDatabase(databaseDir) {
    const endTotal = timing.start('database.prepare');
    try {
      const endTemplate = timing.start('database.template');
      try {
        this.initDbInUserDir();
      } finally {
        endTemplate();
      }
      await this.migrateDatabase(databaseDir);
    } finally {
      endTotal();
    }
  }

  async createDatabaseBackup() {
    const dbPath = path.join(this.userDataDir, DB_FILE_NAME);
    const backupDbPath = path.join(this.userDataDir, DB_BACKUP_FILE_NAME);

    console.log(`Creating database backup at ${backupDbPath}`);
    return fs.copy(dbPath, backupDbPath);
  }

  renameCorruptDatabase(iteration) {
    const dbPath = path.join(this.userDataDir, DB_FILE_NAME);

    if (fs.existsSync(dbPath)) {
      const now = Date.now();
      let dbBackupFileName = `ezra-${now}-${iteration}.sqlite`;
      let dbBackupPath = path.join(this.userDataDir, dbBackupFileName);

      console.log(`Renaming corrupt database file to ${dbBackupPath}`);
      fs.moveSync(dbPath, dbBackupPath);
    }
  }

  restoreDatabaseBackup() {
    const dbPath = path.join(this.userDataDir, DB_FILE_NAME);
    const backupDbPath = path.join(this.userDataDir, DB_BACKUP_FILE_NAME);

    if (fs.existsSync(backupDbPath)) {

      console.log(`Restoring database backup from ${backupDbPath} at ${dbPath}`);
      fs.copySync(backupDbPath, dbPath);

      return true;
    } else {
      return false;
    }
  }

  initDbInUserDir() {
    const dbPath = path.join(this.userDataDir, DB_FILE_NAME);

    if (!fs.existsSync(dbPath)) {
      console.log('Database not yet existing in user directory!');
      console.log('Setting up empty database from template.');
      const templatePath = path.join(__dirname, '../../../ezra.sqlite');
      fs.copySync(templatePath, dbPath);
    }
  }

  getDatabaseDir(isDebug) {
    var databaseDir = this.userDataDir;
    var databaseDirKind = "default";

    var config = ipc.ipcSettingsHandler.getConfig();

    if (config !== undefined && config.has('customDatabaseDir')) {
      databaseDir = config.get('customDatabaseDir', null);
      databaseDirKind = "custom";
    }
    
    var databaseDirString = databaseDir;
    if (isDebug) {
      databaseDirString += " ";
    } else {
      databaseDirString = "";
    }

    var message = `Using ${databaseDirKind} database dir ${databaseDirString}for database access!`;
    console.log(message);

    return databaseDir;
  }

  getDbFilePath(databaseDir) {
    var dbPath = path.join(databaseDir, DB_FILE_NAME);
    return dbPath;
  }

  getSequelize(databaseDir) {
    var config = {
      username: null,
      password: null,
      database: "ezra-bible-app",
      host: null,
      dialect: "sqlite",
      storage: this.getDbFilePath(databaseDir),
      logging: false,
      transactionType: "IMMEDIATE",
      retry: {
        match: [
          /SQLITE_BUSY/,
        ],
        name: 'query',
        max: 5
      }
    };
  
    var sequelize = new Sequelize(config.database, config.username, config.password, config);
    configureSqliteConnections(sequelize);
    return sequelize;
  }

  async migrateDatabase(databaseDir) {
    const endMigration = timing.start('migration.total');
    let sequelize;
    try {
      const endInit = timing.start('migration.sequelize.init');
      try {
        sequelize = this.getSequelize(databaseDir);
      } finally {
        endInit();
      }

      const umzug = new Umzug({
        storage: 'sequelize',
        storageOptions: { sequelize },
        migrations: {
          params: [ sequelize.getQueryInterface(), Sequelize ],
          path: path.resolve(__dirname, '../database/migrations')
        }
      });

      const pending = umzug.pending.bind(umzug);
      umzug.pending = function() {
        const endPending = timing.start('migration.pending');
        try {
          return pending().finally(endPending);
        } catch (error) {
          endPending();
          throw error;
        }
      };
      umzug.once('migrating', () => console.log("Applying database migrations ..."));

      const endUp = timing.start('migration.up');
      let migrations;
      try {
        migrations = await umzug.up();
      } finally {
        endUp();
      }

      if (migrations.length > 0) console.log("Executed the following migrations:");
      for (const migration of migrations) {
        console.log(migration.file);
      }
    } finally {
      try {
        if (sequelize) await sequelize.close();
      } finally {
        endMigration();
      }
    }
  }
}

module.exports = DbHelper;
