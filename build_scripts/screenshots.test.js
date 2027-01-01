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

const { test } = require('node:test');
const assert = require('node:assert/strict');
const { prepareShot, validateConfig } = require('./screenshots.js');
const config = require('../screenshots.json');

const fixture = {
  name: 'sample',
  passage: 'Eph.2',
  tags: 'Grace,Faith',
  assign: 'Grace:Eph.2.8;Faith:Eph.2.8,Eph.2.9',
  tagPanel: true,
  topVerse: 'Eph.2.7',
  selectedVerse: 'Eph.2.8',
  redLetters: false
};

test('parses a passage, verse selections and assignments', () => {
  const shot = prepareShot(fixture);
  assert.deepEqual(shot.passage, { book: 'Eph', chapter: 2 });
  assert.equal(shot.topVerse, 7);
  assert.equal(shot.selectedVerse, 8);
  assert.deepEqual(shot.assignments, [
    { tag: 'Grace', verse: 8 },
    { tag: 'Faith', verse: 8 },
    { tag: 'Faith', verse: 9 }
  ]);
});

test('rejects unsafe names, missing tags and verses outside the passage', () => {
  assert.throws(() => prepareShot({ ...fixture, name: '../image' }), /Invalid screenshot name/);
  assert.throws(() => prepareShot({ ...fixture, assign: 'Unknown:Eph.2.8' }), /Invalid assignment/);
  assert.throws(() => prepareShot({ ...fixture, selectedVerse: 'Eph.3.1' }), /outside/);
});

test('the repository screenshot configuration is valid', () => {
  assert.doesNotThrow(() => validateConfig(config));
});
