'use strict';

const books = [
  { id: 83, number: 83, shortTitle: '3Macc', longTitle: 'III Maccabees' },
  { id: 84, number: 84, shortTitle: '4Macc', longTitle: 'IV Maccabees' },
  { id: 85, number: 85, shortTitle: 'EpJer', longTitle: 'Epistle of Jeremiah' },
  { id: 86, number: 86, shortTitle: 'PssSol', longTitle: 'Psalms of Solomon' },
  { id: 87, number: 87, shortTitle: 'Odes', longTitle: 'Odes' }
];

module.exports = {
  up: async (queryInterface, Sequelize) => {
    await queryInterface.sequelize.transaction(async transaction => {
      const conflicts = await queryInterface.sequelize.query(
        'SELECT id, shortTitle FROM BibleBooks WHERE id IN (:ids) OR shortTitle IN (:titles)',
        {
          replacements: { ids: books.map(book => book.id), titles: books.map(book => book.shortTitle) },
          type: Sequelize.QueryTypes.SELECT,
          transaction
        }
      );

      if (conflicts.length > 0) {
        throw new Error('Cannot add LXX books: BibleBooks contains conflicting IDs or short titles.');
      }

      await queryInterface.bulkInsert('BibleBooks', books, { transaction });
    });
  },

  down: async (queryInterface, Sequelize) => {
    await queryInterface.sequelize.transaction(async transaction => {
      const ids = books.map(book => book.id);
      const references = await queryInterface.sequelize.query(
        'SELECT id FROM VerseReferences WHERE bibleBookId IN (:ids) UNION ALL SELECT id FROM Tags WHERE bibleBookId IN (:ids) LIMIT 1',
        { replacements: { ids }, type: Sequelize.QueryTypes.SELECT, transaction }
      );

      if (references.length > 0) {
        throw new Error('Cannot remove LXX books while they have verse references or tags.');
      }

      await queryInterface.bulkDelete('BibleBooks', {
        [Sequelize.Op.or]: books.map(book => ({ id: book.id, shortTitle: book.shortTitle }))
      }, { transaction });
    });
  }
};
