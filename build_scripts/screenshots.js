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

const fs = require('fs');
const os = require('os');
const path = require('path');
const { spawnSync } = require('child_process');
const config = require('../screenshots.json');

const root = path.resolve(__dirname, '..');
const outputDir = path.join(root, 'screenshots');
const referencePattern = /^([1-3]?[A-Za-z]+)\.([1-9]\d*)(?:\.([1-9]\d*))?$/;

function reference(value, verseRequired) {
  const match = typeof value === 'string' && referencePattern.exec(value);
  if (!match || Boolean(match[3]) !== verseRequired) {
    throw new Error(`Invalid reference: ${value}`);
  }
  const parsed = { book: match[1], chapter: Number(match[2]) };
  if (verseRequired) parsed.verse = Number(match[3]);
  return parsed;
}

function prepareShot(shot) {
  if (typeof shot.name !== 'string' || !/^[a-z0-9][a-z0-9-]*$/.test(shot.name)) {
    throw new Error(`Invalid screenshot name: ${shot.name}`);
  }
  const passage = reference(shot.passage, false);
  const inPassage = value => {
    const parsed = reference(value, true);
    if (parsed.book !== passage.book || parsed.chapter !== passage.chapter) {
      throw new Error(`${value} is outside ${shot.passage}`);
    }
    return parsed.verse;
  };
  const tags = shot.tags.split(',').map(tag => tag.trim()).filter(Boolean);
  if (new Set(tags).size !== tags.length) {
    throw new Error(`Duplicate tags in ${shot.name}`);
  }
  const assignments = shot.assign.split(';').filter(Boolean).flatMap(entry => {
    const separator = entry.indexOf(':');
    const tag = entry.slice(0, separator).trim();
    const verses = entry.slice(separator + 1).split(',').map(value => value.trim());
    if (separator < 0 || !tags.includes(tag) || !verses.length) {
      throw new Error(`Invalid assignment: ${entry}`);
    }
    return verses.map(value => ({ tag, verse: inPassage(value) }));
  });
  if (typeof shot.tagPanel !== 'boolean' || typeof shot.redLetters !== 'boolean') {
    throw new Error(`Invalid display options in ${shot.name}`);
  }
  return { ...shot, passage, tags, assignments, topVerse: inPassage(shot.topVerse),
           selectedVerse: inPassage(shot.selectedVerse) };
}

function validateConfig(config) {
  if (!config.window || !Number.isInteger(config.window.width) || !Number.isInteger(config.window.height) ||
      config.window.width < 800 || config.window.height < 600) {
    throw new Error('Invalid screenshot window dimensions.');
  }
  if (!Array.isArray(config.languages) || !config.languages.length ||
      config.languages.some(language => language.locale !== 'en' || language.translation !== 'KJV')) {
    throw new Error('Only the bundled English KJV fixture is currently supported.');
  }
  if (!Array.isArray(config.themes) || !config.themes.length ||
      config.themes.some(theme => !['light', 'dark'].includes(theme))) {
    throw new Error('Themes must contain light and/or dark.');
  }
  if (!Array.isArray(config.screenshots) || !config.screenshots.length) {
    throw new Error('At least one screenshot is required.');
  }
  const shots = config.screenshots.map(prepareShot);
  const outputs = new Set();
  for (const language of config.languages) {
    for (const theme of config.themes) {
      for (const shot of shots) {
        const name = `${shot.name}-${language.locale}-${theme}.png`;
        if (outputs.has(name)) throw new Error(`Duplicate output: ${name}`);
        outputs.add(name);
      }
    }
  }
  return shots;
}

function main() {
  if (process.platform !== 'linux') {
    throw new Error('Screenshot generation is supported on Linux only.');
  }
  const shots = validateConfig(config);
  fs.mkdirSync(outputDir, { recursive: true });

  for (const language of config.languages) {
    for (const theme of config.themes) {
      for (const shot of shots) {
        const output = path.join(outputDir, `${shot.name}-${language.locale}-${theme}.png`);
        const tempDir = fs.mkdtempSync(path.join(os.tmpdir(), 'ezra-screenshots-'));
        try {
          const result = spawnSync(process.execPath, [
            path.join(root, 'node_modules', '@wdio', 'cli', 'bin', 'wdio.js'),
            'run', path.join(root, 'wdio.screenshots.conf.js')
          ], {
            cwd: root,
            stdio: 'inherit',
            env: { ...process.env, XDG_CONFIG_HOME: tempDir,
                   EZRA_SCREENSHOT: JSON.stringify({ ...shot, ...language, theme, output, window: config.window }) }
          });
          if (result.error) throw result.error;
          if (result.status !== 0) throw new Error(`Screenshot ${output} failed (${result.signal || result.status}).`);
        } finally {
          fs.rmSync(tempDir, { recursive: true, force: true });
        }
      }
    }
  }
}

if (require.main === module) {
  main();
}

module.exports = { prepareShot, validateConfig };
