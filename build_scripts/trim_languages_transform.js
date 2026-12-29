/* This file is part of Ezra Bible App.

   Copyright (C) 2026 Ezra Bible App Development Team <contact@ezrabibleapp.net>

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

// Browserify transform, which drops the data from lib/languages.json that the app does not use

const path = require('path');
const { Transform } = require('stream');

const languagesFile = path.resolve(__dirname, '../lib/languages.json');

function trimLanguage(language) {
  // eslint-disable-next-line no-unused-vars
  const { scope, iso6392B, ...trimmed } = language;

  // Only historical language types are relevant, and 'living' is by far the most frequent one
  if (trimmed.type === 'living') delete trimmed.type;
  // The language name falls back to the English name
  if (trimmed.name === trimmed.en) delete trimmed.name;
  // Only the presence of this code is checked
  if (trimmed.iso6393) trimmed.iso6393 = 1;

  return trimmed;
}

function trimLanguages(languages) {
  return Object.fromEntries(Object.entries(languages).map(([code, language]) => [code, trimLanguage(language)]));
}

module.exports = function trimLanguagesTransform(file) {
  if (path.resolve(file) !== languagesFile) {
    return new Transform({ transform: (chunk, encoding, callback) => callback(null, chunk) });
  }

  const chunks = [];

  return new Transform({
    transform(chunk, encoding, callback) {
      chunks.push(chunk);
      callback();
    },
    flush(callback) {
      try {
        const languages = JSON.parse(Buffer.concat(chunks).toString('utf8'));
        callback(null, JSON.stringify(trimLanguages(languages)));
      } catch (error) {
        callback(error);
      }
    }
  });
};

module.exports.trimLanguages = trimLanguages;
