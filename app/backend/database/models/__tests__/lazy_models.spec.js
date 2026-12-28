/** @jest-environment node */
'use strict';

const fs = require('fs');
const os = require('os');
const path = require('path');
const Sequelize = require('sequelize');
const createModels = require('../index');

const modelNames = [
  'BibleBook', 'BibleTranslation', 'MetaRecord', 'Note', 'NoteFile', 'Tag',
  'TagGroup', 'TagGroupMember', 'TagNote', 'Verse', 'VerseReference', 'VerseTag'
];
const associationNames = {
  BibleBook: ['VerseReferences'],
  BibleTranslation: ['Verses'],
  Note: ['VerseReference'],
  NoteFile: ['Notes'],
  Tag: ['TagGroups', 'VerseReferences'],
  TagGroup: ['Tags'],
  TagNote: ['Tag'],
  VerseReference: ['Notes', 'Tags']
};

describe('lazy database models', () => {
  let directory;
  let db;
  let eagerSequelize;
  let eager;

  beforeAll(() => {
    eagerSequelize = new Sequelize({ dialect: 'sqlite', storage: ':memory:', logging: false });
    eager = {};
    for (const name of modelNames) {
      eager[name] = require(path.join('..', name.toLowerCase()))(eagerSequelize, Sequelize);
    }
    for (const model of Object.values(eager)) {
      if (model.associate) model.associate(eager);
    }
  });

  afterAll(async () => {
    await eagerSequelize.close();
  });

  beforeEach(() => {
    directory = fs.mkdtempSync(path.join(os.tmpdir(), 'ezra-lazy-models-'));
    db = createModels(directory);
  });

  afterEach(async () => {
    await db.sequelize.close();
    fs.rmSync(directory, { recursive: true, force: true });
    global.sequelize = null;
  });

  test('enumerates models without initializing them', () => {
    expect(Object.keys(db)).toEqual([...modelNames, 'sequelize', 'Sequelize']);
    expect(Object.keys(db.sequelize.models)).toEqual([]);
    expect(global.sequelize).toBe(db.sequelize);
    expect(typeof global.getDatabaseException).toBe('function');
    const files = fs.readdirSync(path.resolve(__dirname, '..'))
      .filter(file => file.endsWith('.js') && file !== 'index.js')
      .sort();
    expect(files).toEqual(modelNames.map(name => `${name.toLowerCase()}.js`).sort());
  });

  test.each(modelNames)('initializes %s and its associations exactly once', first => {
    const model = db[first];
    expect(model.name).toBe(first);
    expect(db[first]).toBe(model);
    expect(db.sequelize.models[first]).toBe(model);
    for (const loaded of Object.values(db.sequelize.models)) {
      expect(Object.keys(loaded.associations).sort()).toEqual(associationNames[loaded.name] || []);
      if (eager[loaded.name]) {
        expect(Object.keys(loaded.rawAttributes).sort()).toEqual(Object.keys(eager[loaded.name].rawAttributes).sort());
        for (const [attribute, definition] of Object.entries(loaded.rawAttributes)) {
          expect(definition.field).toBe(eager[loaded.name].rawAttributes[attribute].field);
          expect(String(definition.type)).toBe(String(eager[loaded.name].rawAttributes[attribute].type));
        }
        for (const [alias, association] of Object.entries(loaded.associations)) {
          const expected = eager[loaded.name].associations[alias];
          expect(association.associationType).toBe(expected.associationType);
          expect(association.foreignKey).toBe(expected.foreignKey);
          expect(association.target.name).toBe(expected.target.name);
          if (association.through) {
            expect(association.through.model.name).toBe(expected.through.model.name);
          }
        }
      }
      for (const association of Object.values(loaded.associations)) {
        expect(db.sequelize.models[association.target.name]).toBe(association.target);
      }
    }

    for (const name of modelNames) {
      expect(db[name].name).toBe(name);
      expect(db.sequelize.models[name]).toBe(db[name]);
    }

    expect(db.BibleBook.associations.VerseReferences.target).toBe(db.VerseReference);
    expect(db.Note.associations.VerseReference.target).toBe(db.VerseReference);
    expect(db.NoteFile.associations.Notes.target).toBe(db.Note);
    expect(db.Tag.associations.VerseReferences.target).toBe(db.VerseReference);
    expect(db.TagGroup.associations.Tags.target).toBe(db.Tag);
    expect(db.BibleTranslation.associations.Verses.target).toBe(db.Verse);
    expect(db.Tag.associations.VerseReferences.through.model.name).toBe('VerseTags');
    expect(db.Tag.associations.VerseReferences.through.model).not.toBe(db.VerseTag);
    expect(db.Tag.associations.TagGroups.through.model.name).toBe('TagGroupMembers');
    expect(db.Tag.associations.TagGroups.through.model).not.toBe(db.TagGroupMember);
  });

  test('supports includes after lazy initialization', async () => {
    fs.copyFileSync(path.resolve(__dirname, '../../../../../ezra.sqlite'), path.join(directory, 'ezra.sqlite'));
    const Tag = db.Tag;
    const VerseReference = db.VerseReference;
    await expect(Tag.findAll({ include: [VerseReference] })).resolves.toEqual(expect.any(Array));
    await expect(db.NoteFile.findAll({ include: [db.Note] })).resolves.toEqual(expect.any(Array));
    await expect(db.BibleBook.findAll({ include: [VerseReference], limit: 1 })).resolves.toEqual(expect.any(Array));
  });

  test('configures every normal and transaction connection', async () => {
    const options = { type: db.Sequelize.QueryTypes.SELECT };
    const [normal, temporary] = await Promise.all([
      db.sequelize.query('PRAGMA synchronous', options),
      db.sequelize.query('PRAGMA temp_store', options)
    ]);
    expect(normal[0].synchronous).toBe(1);
    expect(temporary[0].temp_store).toBe(2);
    expect((await db.sequelize.query('PRAGMA journal_mode', options))[0].journal_mode).not.toBe('wal');

    await db.sequelize.transaction(async transaction => {
      const txOptions = { ...options, transaction };
      expect((await db.sequelize.query('PRAGMA synchronous', txOptions))[0].synchronous).toBe(1);
      expect((await db.sequelize.query('PRAGMA temp_store', txOptions))[0].temp_store).toBe(2);
    });
  });

  test('isolates model instances across repeated factory calls', async () => {
    const other = createModels(directory);
    try {
      expect(other.Tag).not.toBe(db.Tag);
      expect(other.sequelize.models.Tag).toBe(other.Tag);
      expect(db.sequelize.models.Tag).toBe(db.Tag);
    } finally {
      await other.sequelize.close();
    }
  });

  test('does not expose partially initialized models after an error', () => {
    const error = new Error('model definition failed');
    jest.spyOn(db.sequelize, 'define').mockImplementation(() => { throw error; });
    expect(() => db.Tag).toThrow(error);
    expect(() => db.Note).toThrow(error);
  });
});
