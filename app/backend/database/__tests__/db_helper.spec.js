/** @jest-environment node */
'use strict';

const fs = require('fs');
const os = require('os');
const path = require('path');
const DbHelper = require('../db_helper');

describe('database migration startup', () => {
  let directory;
  let helper;
  let databases;

  beforeEach(() => {
    directory = fs.mkdtempSync(path.join(os.tmpdir(), 'ezra-migrations-'));
    helper = new DbHelper(directory);
    databases = [];
    const getSequelize = helper.getSequelize.bind(helper);
    jest.spyOn(helper, 'getSequelize').mockImplementation(dir => {
      const sequelize = getSequelize(dir);
      jest.spyOn(sequelize, 'close');
      databases.push(sequelize);
      return sequelize;
    });
    jest.spyOn(console, 'log').mockImplementation(() => {});
  });

  afterEach(() => {
    jest.restoreAllMocks();
    fs.rmSync(directory, { recursive: true, force: true });
  });

  test('copies the template and closes the migration connection on repeated starts', async () => {
    const readdir = jest.spyOn(fs, 'readdir');
    await helper.initDatabase(directory);
    await helper.initDatabase(directory);
    expect(fs.existsSync(path.join(directory, 'ezra.sqlite'))).toBe(true);
    expect(databases).toHaveLength(2);
    for (const database of databases) {
      expect(database.close).toHaveBeenCalledTimes(1);
    }
    const migrationsDir = path.resolve(__dirname, '../migrations');
    expect(readdir.mock.calls.filter(call => call[0] === migrationsDir)).toHaveLength(2);
  });

  test('runs a pending migration and detects a conflicting schema', async () => {
    await helper.initDatabase(directory);
    const setup = helper.getSequelize(directory);
    await setup.query('DELETE FROM BibleBooks WHERE id BETWEEN 83 AND 87');
    await setup.query("DELETE FROM SequelizeMeta WHERE name = '20261213100000-add-lxx-books.js'");
    await setup.close();

    await helper.migrateDatabase(directory);
    const check = helper.getSequelize(directory);
    const [rows] = await check.query('SELECT id FROM BibleBooks WHERE id BETWEEN 83 AND 87');
    expect(rows).toHaveLength(5);
    await check.query("DELETE FROM SequelizeMeta WHERE name = '20261213100000-add-lxx-books.js'");
    await check.close();

    await expect(helper.migrateDatabase(directory)).rejects.toThrow('conflicting IDs or short titles');
    expect(databases[databases.length - 1].close).toHaveBeenCalledTimes(1);
  });

  test('rechecks a restored database instead of relying on process state', async () => {
    await helper.initDatabase(directory);
    await helper.createDatabaseBackup();
    helper.renameCorruptDatabase(1);
    expect(helper.restoreDatabaseBackup()).toBe(true);
    await expect(helper.initDatabase(directory)).resolves.toBeUndefined();
  });
});
