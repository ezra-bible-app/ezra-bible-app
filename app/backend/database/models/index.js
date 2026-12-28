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

global.sequelize = null;

global.getDatabaseException = function(exception) {
  var errorMessage = exception;

  if (exception.name) {
    errorMessage = exception.name;
  }

  if (exception.original) {
    errorMessage += " / " + exception.original;
  }

  return {
    success: false,
    exception: errorMessage
  };
};

const timing = require('../startup_timing');
const configureSqliteConnections = require('../sqlite_pragmas');

const modelDefinitions = {
  BibleBook: { load: () => require('./biblebook'), dependencies: ['VerseReference'] },
  BibleTranslation: { load: () => require('./bibletranslation'), dependencies: ['Verse'] },
  MetaRecord: { load: () => require('./metarecord'), dependencies: [] },
  Note: { load: () => require('./note'), dependencies: ['VerseReference', 'NoteFile'] },
  NoteFile: { load: () => require('./notefile'), dependencies: ['Note'] },
  Tag: { load: () => require('./tag'), dependencies: ['VerseReference', 'TagGroup'] },
  TagGroup: { load: () => require('./taggroup'), dependencies: ['Tag'] },
  TagGroupMember: { load: () => require('./taggroupmember'), dependencies: [] },
  TagNote: { load: () => require('./tagnote'), dependencies: ['Tag'] },
  Verse: { load: () => require('./verse'), dependencies: ['BibleTranslation'] },
  VerseReference: { load: () => require('./versereference'), dependencies: ['Tag', 'Note', 'BibleBook'] },
  VerseTag: { load: () => require('./versetag'), dependencies: [] }
};

module.exports = function(dbDir) {
  const endFactory = timing.start('models.total');
  try {
    const db = {};
    const path = require('path');
    const endSequelizeRequire = timing.start('models.sequelize.require');
    let Sequelize;
    try {
      Sequelize = require('sequelize');
    } finally {
      endSequelizeRequire();
    }

    const config = {
      username: null,
      password: null,
      database: "ezra-project",
      host: null,
      dialect: "sqlite",
      storage: path.join(dbDir, 'ezra.sqlite'),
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

    const endSequelizeInit = timing.start('models.sequelize.init');
    let sequelize;
    try {
      sequelize = new Sequelize(config.database, config.username, config.password, config);
      configureSqliteConnections(sequelize);
    } finally {
      endSequelizeInit();
    }
    global.sequelize = sequelize;

    const models = {};
    const associated = new Set();
    let loading = false;
    let loadingError;
    let failed = false;

    function loadModel(name) {
      if (failed) throw loadingError;
      if (loading) {
        if (!models[name]) throw new Error(`Missing association dependency: ${name}`);
        return models[name];
      }
      if (associated.has(name)) return models[name];

      const endLoad = timing.start(`model.${name}.load`);
      loading = true;
      try {
        const required = new Set();
        function collect(modelName) {
          if (required.has(modelName)) return;
          required.add(modelName);
          modelDefinitions[modelName].dependencies.forEach(collect);
        }
        collect(name);

        // Define the full dependency closure before associating any of it.
        for (const modelName of Object.keys(modelDefinitions)) {
          if (!required.has(modelName) || models[modelName]) continue;
          const definition = modelDefinitions[modelName];
          const endRequire = timing.start(`model.${modelName}.require`);
          let defineModel;
          try {
            defineModel = definition.load();
          } finally {
            endRequire();
          }
          const endInit = timing.start(`model.${modelName}.init`);
          try {
            models[modelName] = defineModel(sequelize, Sequelize);
            if (models[modelName].name !== modelName) {
              throw new Error(`Unexpected model name for ${modelName}: ${models[modelName].name}`);
            }
          } finally {
            endInit();
          }
        }

        for (const modelName of Object.keys(modelDefinitions)) {
          if (!required.has(modelName) || associated.has(modelName)) continue;
          const model = models[modelName];
          if (model.associate) {
            const endAssociate = timing.start(`model.${modelName}.associate`);
            try {
              model.associate(db);
            } finally {
              endAssociate();
            }
          }
          associated.add(modelName);
        }
        return models[name];
      } catch (error) {
        failed = true;
        loadingError = error;
        throw error;
      } finally {
        loading = false;
        endLoad();
      }
    }

    for (const modelName of Object.keys(modelDefinitions)) {
      Object.defineProperty(db, modelName, {
        enumerable: true,
        configurable: true,
        get: () => loadModel(modelName),
        set: value => {
          Object.defineProperty(db, modelName, {
            value, enumerable: true, configurable: true, writable: true
          });
        }
      });
    }

    db.sequelize = sequelize;
    db.Sequelize = Sequelize;

    return db;
  } finally {
    endFactory();
  }
};
