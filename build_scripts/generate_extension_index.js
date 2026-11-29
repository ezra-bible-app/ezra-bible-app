/* This file is part of Ezra Bible App. Licensed under GPL-2.0-or-later. */
const fs = require('fs');
const path = require('path');

const root = path.join(__dirname, '../app/extensions');
const extensions = fs.readdirSync(root, { withFileTypes: true })
  .filter(entry => entry.isDirectory())
  .sort((a, b) => a.name.localeCompare(b.name))
  .map(entry => {
    const directory = path.join(root, entry.name);
    const manifest = JSON.parse(fs.readFileSync(path.join(directory, 'manifest.json'), 'utf8'));
    const files = [manifest.main, manifest.style, ...(manifest.templates || [])];
    const assets = {};
    for (const file of files) {
      if (typeof file !== 'string' || path.isAbsolute(file) || file.split(/[\\/]/).includes('..')) {
        throw new Error(`Invalid asset path in ${entry.name}`);
      }
      assets[file] = fs.readFileSync(path.join(directory, file), 'utf8');
    }
    return { directory: entry.name, manifest, assets };
  });
fs.writeFileSync(path.join(root, 'index.json'), JSON.stringify(extensions, null, 2) + '\n');
