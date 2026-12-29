/** @jest-environment node */
'use strict';

const fs = require('fs');
const os = require('os');
const path = require('path');
const createModels = require('../index');

describe('note persistence', () => {
  let directory;
  let models;
  let previousModels;
  const verse = {
    _bibleBookShortTitle: 'John',
    _bibleBookId: 'john',
    _absoluteVerseNr: 1,
    _chapter: 1,
    _verseNr: 1,
    _isBookNoteVerse: false
  };

  beforeEach(() => {
    directory = fs.mkdtempSync(path.join(os.tmpdir(), 'ezra-note-persistence-'));
    fs.copyFileSync(path.resolve(__dirname, '../../../../../ezra.sqlite'),
      path.join(directory, 'ezra.sqlite'));
    previousModels = global.models;
    models = createModels(directory);
    global.models = models;
  });

  afterEach(async () => {
    global.models = previousModels;
    await models.sequelize.close();
    fs.rmSync(directory, { recursive: true, force: true });
  });

  test('creates, updates, and deletes a note for a verse', async () => {
    const created = await models.Note.persistNote('First note', verse, 'ENGLISH');
    expect(created.success).toBe(true);
    expect(created.dbObject.text).toBe('First note');

    const updated = await models.Note.persistNote('Updated note', verse, 'ENGLISH');
    expect(updated.success).toBe(true);
    expect(updated.dbObject.id).toBe(created.dbObject.id);
    expect(updated.dbObject.text).toBe('Updated note');

    const deleted = await models.Note.persistNote('', verse, 'ENGLISH');
    expect(deleted.success).toBe(true);
    await expect(models.Note.findByPk(created.dbObject.id)).resolves.toBeNull();
  });

  test('keeps notes isolated by active note file', async () => {
    const noteFile = await models.NoteFile.create({ title: 'Smoke test notes' });
    const defaultNote = await models.Note.persistNote('Default note', verse, 'ENGLISH');
    const fileNote = await models.Note.persistNote('File note', verse, 'ENGLISH', noteFile.id);

    expect(defaultNote.success).toBe(true);
    expect(fileNote.success).toBe(true);
    expect(fileNote.dbObject.id).not.toBe(defaultNote.dbObject.id);
    await expect(models.Note.findByPk(fileNote.dbObject.id))
      .resolves.toMatchObject({ text: 'File note', noteFileId: noteFile.id });
    await expect(models.Note.findByPk(defaultNote.dbObject.id))
      .resolves.toMatchObject({ text: 'Default note', noteFileId: null });
  });
});
