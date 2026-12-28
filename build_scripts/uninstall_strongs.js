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

const fs = require('fs');
const os = require('os');
const path = require('path');

const swordDir = path.join(os.homedir(), '.sword');
const targets = [
  ['modules', 'lexdict', 'zld', 'strongsgreek'],
  ['modules', 'lexdict', 'rawld', 'strongshebrew'],
  ['mods.d', 'strongsgreek.conf'],
  ['mods.d', 'strongshebrew.conf']
];

for (const target of targets) {
  const targetPath = path.join(swordDir, ...target);
  try {
    fs.lstatSync(targetPath);
    fs.rmSync(targetPath, { recursive: true });
    console.log(`Removed ${targetPath}`);
  } catch (error) {
    if (error.code === 'ENOENT') {
      console.log(`Not found: ${targetPath}`);
    } else {
      console.error(`Unable to remove ${targetPath}:`, error);
      process.exitCode = 1;
    }
  }
}
