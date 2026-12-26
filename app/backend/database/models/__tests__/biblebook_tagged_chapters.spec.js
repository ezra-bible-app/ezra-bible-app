/**
 * @jest-environment node
 */

/* This file is part of Ezra Bible App.
   Copyright (C) 2026 Ezra Bible App Development Team <contact@ezrabibleapp.net>
   Licensed under the GNU General Public License, version 2 or later. */

const Sequelize = require('sequelize');
const defineBibleBook = require('../biblebook.js');
const defineVerseTag = require('../versetag.js');

describe('tagged chapters', () => {
  let sequelize;
  let book;
  let VerseTag;
  let previousModels;

  beforeAll(async () => {
    sequelize = new Sequelize('sqlite::memory:', { logging: false });
    const BibleBook = defineBibleBook(sequelize, Sequelize.DataTypes);
    VerseTag = defineVerseTag(sequelize, Sequelize.DataTypes);
    previousModels = global.models;
    global.models = { VerseTag };
    book = BibleBook.build({ id: 1, shortTitle: 'Gen' }, { isNewRecord: false });

    await sequelize.query('CREATE TABLE BibleBooks (id INTEGER PRIMARY KEY, shortTitle TEXT)');
    await sequelize.query('CREATE TABLE Tags (id INTEGER PRIMARY KEY, title TEXT)');
    await sequelize.query('CREATE TABLE VerseReferences (id INTEGER PRIMARY KEY, bibleBookId INTEGER, chapter INTEGER, verseNr INTEGER, absoluteVerseNrEng INTEGER, absoluteVerseNrHeb INTEGER)');
    await sequelize.query('CREATE TABLE VerseTags (id INTEGER PRIMARY KEY, verseReferenceId INTEGER, tagId INTEGER)');
    await sequelize.query("INSERT INTO BibleBooks VALUES (1, 'Gen'), (2, 'Exod')");
    await sequelize.query("INSERT INTO Tags VALUES (1, 'A'), (2, 'B'), (3, 'C')");
    await sequelize.query('INSERT INTO VerseReferences VALUES (1, 1, 1, 1, 1, 2), (2, 1, 2, 1, 2, 3), (3, 1, 2, 2, 3, 4), (4, 1, 3, 1, 4, 5), (5, 2, 4, 1, 5, 6), (6, 1, 4, 1, 6, 7)');
    await sequelize.query('INSERT INTO VerseTags VALUES (1, 1, 1), (2, 2, 1), (3, 2, 2), (4, 3, 3), (5, 4, 3), (6, 5, 1), (7, 6, 999), (8, 999, 1)');
  });

  afterAll(async () => {
    global.models = previousModels;
    if (sequelize) await sequelize.close();
  });

  it.each([
    ['eng', null],
    ['heb', null],
    ['eng', [1]],
    ['eng', [2, 3]],
    ['heb', []],
    ['eng', ['1']],
    ['eng', [1, '2']]
  ])('matches the original chapter indicators for %s and filter %j', async (versification, tagIds) => {
    const oldRows = await book.getVerseTags(versification);
    const grouped = VerseTag.groupVerseTagsByVerse(oldRows.map(row => row.get({ plain: true })), versification);
    const oldChapters = [];
    for (let chapter = 1; chapter <= 4; chapter++) {
      const hasTag = Object.values(grouped).some(tags => tags.some(tag =>
        (tagIds === null || tagIds.includes(tag.tagId)) && tag.chapter == chapter));
      if (hasTag) oldChapters.push(chapter);
    }

    const chapters = await book.getTaggedChapters(tagIds);
    expect(chapters.map(Number).sort((a, b) => a - b)).toEqual(oldChapters);
  });

  it('rejects invalid filters', async () => {
    await expect(book.getTaggedChapters('1')).rejects.toThrow('tagIds must be an array or null');
  });
});
