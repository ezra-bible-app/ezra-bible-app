/* This file is part of Ezra Bible App.

   Copyright (C) 2019 - 2027 Ezra Bible App Development Team <contact@ezrabibleapp.net>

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
const path = require('path');

const cordovaRepository = path.resolve(process.argv[2] || '.');
const appPackagePath = path.join(cordovaRepository, 'ezra-bible-app', 'package.json');
const cordovaPackagePath = path.join(cordovaRepository, 'www', 'nodejs-project', 'package.json');

const appPackage = JSON.parse(fs.readFileSync(appPackagePath, 'utf8'));
const cordovaPackage = JSON.parse(fs.readFileSync(cordovaPackagePath, 'utf8'));

function parseVersion(version, dependency) {
  const semanticVersion = typeof version === 'string' &&
    version.match(/^[~^v=]?(\d+)\.(\d+)\.(\d+)(?:-([0-9A-Za-z.-]+))?(?:\+[0-9A-Za-z.-]+)?$/);

  if (!semanticVersion) {
    throw new Error(`Unsupported ${dependency} version: ${version}`);
  }

  return {
    major: Number(semanticVersion[1]),
    minor: Number(semanticVersion[2]),
    patch: Number(semanticVersion[3]),
    prerelease: semanticVersion[4] ? semanticVersion[4].split('.') : []
  };
}

function compareVersions(leftVersion, rightVersion, dependency) {
  const left = parseVersion(leftVersion, dependency);
  const right = parseVersion(rightVersion, dependency);

  for (const part of ['major', 'minor', 'patch']) {
    if (left[part] !== right[part]) {
      return left[part] - right[part];
    }
  }

  if (!left.prerelease.length || !right.prerelease.length) {
    return right.prerelease.length - left.prerelease.length;
  }

  for (let index = 0; index < Math.max(left.prerelease.length, right.prerelease.length); index += 1) {
    if (left.prerelease[index] === undefined) {
      return -1;
    }

    if (right.prerelease[index] === undefined) {
      return 1;
    }

    const leftIdentifier = left.prerelease[index];
    const rightIdentifier = right.prerelease[index];
    const leftNumeric = /^\d+$/.test(leftIdentifier);
    const rightNumeric = /^\d+$/.test(rightIdentifier);

    if (leftIdentifier !== rightIdentifier) {
      if (leftNumeric && rightNumeric) {
        return Number(leftIdentifier) - Number(rightIdentifier);
      }

      if (leftNumeric !== rightNumeric) {
        return leftNumeric ? -1 : 1;
      }

      return leftIdentifier < rightIdentifier ? -1 : 1;
    }
  }

  return 0;
}

let updated = false;

for (const dependency of ['node-sword-interface', 'node-bible-sync']) {
  const appVersion = appPackage.dependencies[dependency];
  const cordovaVersion = cordovaPackage.dependencies[dependency];

  if (compareVersions(appVersion, cordovaVersion, dependency) > 0) {
    cordovaPackage.dependencies[dependency] = appVersion;
    updated = true;
    console.log(`Updated Cordova ${dependency} to ${appVersion}.`);
  } else {
    console.log(`Cordova ${dependency} is already at ${cordovaVersion} or newer.`);
  }
}

if (updated) {
  fs.writeFileSync(cordovaPackagePath, `${JSON.stringify(cordovaPackage, null, 2)}\n`);
}
