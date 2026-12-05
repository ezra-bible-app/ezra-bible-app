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

const languageMapper = require('../language_mapper');

describe('languageMapper', () => {

  it('gets two letter code language details', () => {
    const details = languageMapper.getLanguageDetails('es');
    expect(details.languageName).toEqual('Spanish');
    expect(details.type).toEqual('living');
    expect(details.localized).toEqual(true);
  });

  it('gets three letter code language details', () => {
    const result = languageMapper.getLanguageDetails('grc');
    expect(result.languageName).toEqual('Ancient Greek');
    expect(result.type).toEqual('historical');
    expect(result.localized).toEqual(true);
  });

  it('gets language name', () => {
    const result = languageMapper.getLanguageName('ro');
    expect(result).toEqual('Romanian');
  });

  it('returns result even when Intl API is not available', () => {
    const result = languageMapper.getLanguageName('he', 'ru');
    expect(result).toEqual('Иврит');
  });
});