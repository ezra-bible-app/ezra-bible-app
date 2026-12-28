/** @jest-environment node */
'use strict';

const configureSqliteConnections = require('../sqlite_pragmas');

describe('SQLite connection configuration', () => {
  test('configures a concurrently acquired connection once', async () => {
    const connection = { run: jest.fn((statement, callback) => setImmediate(callback)) };
    const sequelize = { connectionManager: { getConnection: () => Promise.resolve(connection) } };
    configureSqliteConnections(sequelize);

    const connections = await Promise.all([
      sequelize.connectionManager.getConnection(),
      sequelize.connectionManager.getConnection()
    ]);

    expect(connections).toEqual([connection, connection]);
    expect(connection.run.mock.calls.map(call => call[0])).toEqual([
      'PRAGMA synchronous = NORMAL', 'PRAGMA temp_store = MEMORY'
    ]);
  });

  test('propagates pragma errors to all connection callers', async () => {
    const error = new Error('pragma failed');
    const connection = { run: jest.fn((statement, callback) => setImmediate(() => callback(error))) };
    const sequelize = { connectionManager: { getConnection: () => Promise.resolve(connection) } };
    configureSqliteConnections(sequelize);

    await expect(sequelize.connectionManager.getConnection()).rejects.toBe(error);
    await expect(sequelize.connectionManager.getConnection()).rejects.toBe(error);
    expect(connection.run).toHaveBeenCalledTimes(1);
  });
});
