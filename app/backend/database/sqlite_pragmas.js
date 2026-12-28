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
