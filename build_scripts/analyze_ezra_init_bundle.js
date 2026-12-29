#!/usr/bin/env node

const fs = require('fs');
const path = require('path');
const { spawnSync } = require('child_process');

const projectRoot = path.resolve(__dirname, '..');
const bundlePath = path.join(projectRoot, 'dist/ezra_init.js');
const documentPath = path.join(projectRoot, 'doc/ezra-init-bundle-composition.md');

const browserifyArgs = [
  'app/frontend/ezra_init.js',
  '-u', 'node_modules/electron/index.js',
  '-u', '@electron/remote',
  '-u', 'sanitize-html',
  '-u', 'app/frontend/helpers/emoji_helper.js',
  '-u', 'app/frontend/helpers/fs_helper.js',
  '-t', 'brfs',
  '--bare',
  '--ignore-missing'
];

function runBrowserify(extraArgs) {
  const result = spawnSync(
    path.join(projectRoot, 'node_modules/.bin/browserify'),
    [...browserifyArgs, ...extraArgs],
    { cwd: projectRoot, encoding: 'utf8', maxBuffer: 50 * 1024 * 1024 }
  );

  if (result.status !== 0) {
    throw new Error(`Browserify failed:\n${result.stderr || result.stdout}`);
  }

  return result.stdout;
}

function classifyFile(filePath) {
  const resolved = path.resolve(filePath);

  if (resolved.includes(`${path.sep}node_modules${path.sep}`)) {
    const packageTail = resolved.split(`${path.sep}node_modules${path.sep}`, 2)[1];
    const parts = packageTail.split(path.sep);
    const packageName = parts[0].startsWith('@') ? `${parts[0]}/${parts[1]}` : parts[0];
    return { category: 'npm', packageName };
  }

  if (resolved.startsWith(path.join(projectRoot, 'lib') + path.sep)) {
    return { category: 'vendored' };
  }

  return { category: 'internal' };
}

function formatBytes(bytes) {
  if (bytes >= 1000 * 1000) {
    return `${(bytes / (1000 * 1000)).toFixed(2)} MB`;
  }

  return `${Math.round(bytes / 1000)} KB`;
}

function linkForAppModule(appModule) {
  const relativePath = `../${appModule}`;
  return `[${path.basename(appModule)}](${relativePath})`;
}

const listOutput = runBrowserify(['--list']);
const listFiles = listOutput.trim().split('\n').filter(Boolean);
const depsOutput = runBrowserify(['--deps']);
const depsEntries = JSON.parse(depsOutput);

if (!fs.existsSync(bundlePath)) {
  throw new Error(`Bundle not found: ${bundlePath}`);
}

const bundle = fs.readFileSync(bundlePath, 'utf8');
const modulePattern = /(?:\{|,)(\d+):\[function\(require,module,exports\)\{/g;
const moduleMatches = [...bundle.matchAll(modulePattern)];

const composition = { internal: { count: 0, size: 0 }, npm: { count: 0, size: 0 }, vendored: { count: 0, size: 0 } };
const packageSizes = new Map();

for (let index = 0; index < moduleMatches.length; index++) {
  const match = moduleMatches[index];
  const start = match.index + match[0].length;
  const end = index + 1 < moduleMatches.length ? moduleMatches[index + 1].index : bundle.lastIndexOf('},{');
  const size = end - start;
  const filePath = listFiles[index] || '';
  const classified = classifyFile(filePath);

  composition[classified.category].count++;
  composition[classified.category].size += size;

  if (classified.category === 'npm') {
    packageSizes.set(classified.packageName, (packageSizes.get(classified.packageName) || 0) + size);
  }
}

const packageUsers = new Map();

for (const entry of depsEntries) {
  const entryFile = path.resolve(entry.file);
  if (!entryFile.includes(`${path.sep}app${path.sep}`)) {
    continue;
  }

  const relativeAppFile = path.relative(projectRoot, entryFile).split(path.sep).join('/');

  for (const resolved of Object.values(entry.deps || {})) {
    if (typeof resolved !== 'string' || !resolved.includes(`${path.sep}node_modules${path.sep}`)) {
      continue;
    }

    const packageTail = resolved.split(`${path.sep}node_modules${path.sep}`, 2)[1];
    const parts = packageTail.split(path.sep);
    const packageName = parts[0].startsWith('@') ? `${parts[0]}/${parts[1]}` : parts[0];

    if (!packageUsers.has(packageName)) {
      packageUsers.set(packageName, new Set());
    }

    packageUsers.get(packageName).add(relativeAppFile);
  }
}

const npmPackages = [...packageSizes.entries()].sort((left, right) => right[1] - left[1]);

let dependencyTable = '| Dependency | Approximate bundled source size | Approximate bundle share | Ezra module(s) using it |\n';
dependencyTable += '|---|---:|---:|---|\n';

for (const [packageName, size] of npmPackages) {
  const users = [...(packageUsers.get(packageName) || [])].sort();
  const userText = users.length > 0
    ? users.map(linkForAppModule).join(', ')
    : 'Transitive dependency; no direct Ezra import found';

  dependencyTable += `| \`${packageName}\` | ${formatBytes(size)} | ${(size / bundle.length * 100).toFixed(2)}% | ${userText} |\n`;
}

const overallTable = '| Category | Modules | Approximate share of bundled source |\n'
  + '|---|---:|---:|\n'
  + `| Ezra internal code | ${composition.internal.count} | ${(composition.internal.size / bundle.length * 100).toFixed(2)}% |\n`
  + `| npm third-party code | ${composition.npm.count} | ${(composition.npm.size / bundle.length * 100).toFixed(2)}% |\n`
  + `| Vendored third-party code | ${composition.vendored.count} | ${(composition.vendored.size / bundle.length * 100).toFixed(2)}% |\n`
  + `| **Third-party total** | **${composition.npm.count + composition.vendored.count}** | **${((composition.npm.size + composition.vendored.size) / bundle.length * 100).toFixed(2)}%** |`;

function replaceMarkedSection(markdown, markerName, replacement) {
  const startMarker = `<!-- BEGIN GENERATED:${markerName} -->`;
  const endMarker = `<!-- END GENERATED:${markerName} -->`;
  const start = markdown.indexOf(startMarker);
  const end = markdown.indexOf(endMarker);

  if (start === -1 || end === -1) {
    throw new Error(`Missing generated-section markers for ${markerName}`);
  }

  return markdown.slice(0, start + startMarker.length)
    + `\n${replacement}\n`
    + markdown.slice(end);
}

const shouldUpdate = process.argv.includes('--update');

if (shouldUpdate) {
  let markdown = fs.readFileSync(documentPath, 'utf8');
  markdown = replaceMarkedSection(markdown, 'OVERALL_COMPOSITION', overallTable);
  markdown = replaceMarkedSection(markdown, 'NPM_DEPENDENCIES', dependencyTable.trimEnd());

  markdown = markdown.replace(/The Cordova bundle is approximately \*\*[^*]+\*\* and contains \*\*\d+ Browserify modules\*\*\./,
    `The Cordova bundle is approximately **${formatBytes(Buffer.byteLength(bundle))}** and contains **${moduleMatches.length} Browserify modules**.`);
  markdown = markdown.replace(/based on the source-character sizes of the \d+ module bodies/,
    `based on the source-character sizes of the ${moduleMatches.length} module bodies`);

  fs.writeFileSync(documentPath, markdown);
  console.log(`Updated ${path.relative(projectRoot, documentPath)} with generated bundle analysis.`);
} else {
  console.log(overallTable);
  console.log('\nNpm dependencies:\n');
  console.log(dependencyTable);
}
