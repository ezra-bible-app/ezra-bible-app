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

const languages = require('../../../lib/languages.json');
const { trimLanguages } = require('../../../build_scripts/trim_languages_transform.js');

const trimmedLanguages = trimLanguages(languages);
const locales = ['en', 'ar', 'de', 'es', 'fr', 'nl', 'pt-BR', 'ro', 'ru', 'sk', 'sl', 'uk'];
const historicalTypes = ['ancient', 'extinct', 'historical'];

function loadMapper(data) {
  let mapper;
  jest.isolateModules(() => {
    jest.doMock('../../../lib/languages.json', () => data);
    mapper = require('../language_mapper.js');
  });
  return mapper;
}

// The properties of the language details, which are used by the app
function getUsedDetails(mapper, code, locale) {
  const details = mapper.getLanguageDetails(code, locale);

  return [
    mapper.getLanguageName(code, locale),
    details.languageCode,
    details.languageName,
    details.languageScript,
    details.languageRegion,
    details.localized,
    historicalTypes.includes(details.type),
    Boolean(details.iso6391),
    Boolean(details.iso6392T),
    Boolean(details.iso6393)
  ];
}

describe('trim_languages_transform', () => {
  test('keeps all language information used by the app', () => {
    const original = loadMapper(languages);
    const trimmed = loadMapper(trimmedLanguages);
    const codes = Object.entries(languages).flatMap(([code, language]) =>
      [code, ...Object.keys(language.regions || {}).map(region => `${code}-${region}`)]);
    codes.push('zh-Hans', 'sr-Latn');

    const differences = codes.flatMap(code => locales
      .filter(locale => JSON.stringify(getUsedDetails(original, code, locale)) !== JSON.stringify(getUsedDetails(trimmed, code, locale)))
      .map(locale => `${code}/${locale}`));

    expect(differences).toEqual([]);
  });

  test('reduces the size of the language data considerably', () => {
    expect(JSON.stringify(trimmedLanguages).length).toBeLessThan(JSON.stringify(languages).length * 0.7);
  });
});
