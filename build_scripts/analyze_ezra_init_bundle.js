#!/usr/bin/env node

// Analyzes the Cordova bundles. Sizes are the UTF-8 source bytes of each module as reported
// by `browserify --deps` (after transforms, without the Browserify wrapper).

const fs = require('fs');
const path = require('path');
const { spawnSync } = require('child_process');

const projectRoot = path.resolve(__dirname, '..');
const documentPath = path.join(projectRoot, 'doc/ezra-init-bundle-composition.md');
const { scripts } = require('../package.json');

// Reads the Browserify invocations from package.json, so that they are only defined there
function getBundles(scriptName) {
  return scripts[scriptName].split('&&')
    .map(command => command.trim().split(/\s+/))
    .filter(tokens => tokens[0].endsWith('browserify'))
    .map(tokens => {
      // --debug adds inline source maps to transformed modules, which would distort their sizes
      const args = tokens.slice(1).filter(token => token !== '--debug');
      const [, output] = args.splice(args.indexOf('-o'), 2);
      return { args, output };
    });
}

function getModules({ args }) {
  const result = spawnSync(
    path.join(projectRoot, 'node_modules/.bin/browserify'),
    [...args, '--deps'],
    { cwd: projectRoot, encoding: 'utf8', maxBuffer: 50 * 1024 * 1024 }
  );

  if (result.status !== 0) {
    throw new Error(`Browserify failed:\n${result.stderr || result.stdout}`);
  }

  return JSON.parse(result.stdout).map(entry => ({
    file: path.relative(projectRoot, path.resolve(projectRoot, entry.file)).split(path.sep).join('/'),
    size: Buffer.byteLength(entry.source),
    deps: Object.values(entry.deps || {}).filter(dep => typeof dep === 'string')
  }));
}

function getPackageName(file) {
  const segments = file.split('node_modules/');
  if (segments.length === 1) return null;

  const parts = segments[segments.length - 1].split('/');
  return parts[0].startsWith('@') ? `${parts[0]}/${parts[1]}` : parts[0];
}

function getCategory(file) {
  if (getPackageName(file)) return 'npm';
  // lib/ holds third-party code and data, apart from Ezra's own startup profiler
  if (file.startsWith('lib/') && file !== 'lib/startup_profile.js') return 'vendored';
  return 'internal';
}

function getSizeWithoutSourceMap(filePath) {
  const content = fs.readFileSync(filePath, 'utf8');
  return Buffer.byteLength(content.replace(/\n\/\/# sourceMappingURL=data:.*\s*$/, '\n'));
}

function formatBytes(bytes) {
  if (bytes >= 1000 * 1000) return `${(bytes / (1000 * 1000)).toFixed(2)} MB`;
  return `${Math.round(bytes / 1000)} KB`;
}

const sum = modules => modules.reduce((total, module) => total + module.size, 0);
const percent = (size, total) => `${(size / total * 100).toFixed(2)}%`;
const link = file => `[${path.basename(file)}](../${file})`;
const table = (header, alignment, rows) => [header, alignment, ...rows].join('\n');

const [mainBundle] = getBundles('bundle');
const lazyBundles = getBundles('bundle-lazy').map(bundle => ({ ...bundle, modules: getModules(bundle) }));
const mainModules = getModules(mainBundle);
const total = sum(mainModules);

const bundleRows = [mainBundle, ...lazyBundles].map(({ output }, index) => {
  const filePath = path.join(projectRoot, output);
  if (!fs.existsSync(filePath)) throw new Error(`Bundle not found: ${filePath}. Run "npm run bundle" first.`);

  return `| \`${output}\` | ${index === 0 ? 'Startup' : 'On first use'} | ${formatBytes(getSizeWithoutSourceMap(filePath))} |`;
});

const bundleTable = table('| File | Loaded | Size on disk |', '|---|---|---:|', bundleRows);

const categoryRow = (label, categories) => {
  const modules = mainModules.filter(module => categories.includes(getCategory(module.file)));
  return `| ${label} | ${modules.length} | ${formatBytes(sum(modules))} | ${percent(sum(modules), total)} |`;
};

const categoryRows = [
  categoryRow('Ezra internal code', ['internal']),
  categoryRow('npm third-party code', ['npm']),
  categoryRow('Vendored third-party code and data', ['vendored']),
  categoryRow('**Third-party total**', ['npm', 'vendored']),
  categoryRow('**Total**', ['internal', 'npm', 'vendored'])
];

const overallTable = table('| Category | Modules | Source size | Share |', '|---|---:|---:|---:|', categoryRows);

const largestRows = [...mainModules]
  .sort((left, right) => right.size - left.size)
  .slice(0, 10)
  .map(({ file, size }) => `| [\`${file}\`](../${file}) | ${formatBytes(size)} | ${percent(size, total)} |`);

const largestTable = table('| Module | Source size | Share |', '|---|---:|---:|', largestRows);

// Browserifying without any -u exclusions also yields the packages that are not shipped at all
const unexcludedModules = getModules({
  args: mainBundle.args.filter((arg, index, args) => arg !== '-u' && args[index - 1] !== '-u')
});

function getPackageSizes(modules) {
  const sizes = new Map();
  for (const module of modules) {
    const name = getPackageName(module.file);
    // browser-resolve only provides Browserify's empty stub for ignored modules
    if (name && name !== 'browser-resolve') sizes.set(name, (sizes.get(name) || 0) + module.size);
  }
  return sizes;
}

const mainPackages = getPackageSizes(mainModules);
const lazyPackages = lazyBundles.map(({ output, modules }) => ({ output, sizes: getPackageSizes(modules) }));
const unexcludedPackages = getPackageSizes(unexcludedModules);

function findUsers(name) {
  // Lazy libraries are requested by name through lazy_library_helper.js
  const lazyBundle = lazyPackages.find(({ sizes }) => sizes.has(name));
  const libraryName = lazyBundle && path.basename(lazyBundle.output, '.js');
  const lazyPattern = new RegExp(`lazyLibraryHelper\\.(get|load)\\('${libraryName}'\\)`);

  return unexcludedModules.filter(module => {
    if (getCategory(module.file) !== 'internal') return false;
    if (lazyBundle) return lazyPattern.test(fs.readFileSync(path.join(projectRoot, module.file), 'utf8'));
    return module.deps.some(dep => getPackageName(dep.split(path.sep).join('/')) === name);
  }).map(module => module.file).sort();
}

const packageNames = new Set([...unexcludedPackages, ...mainPackages, ...lazyPackages.flatMap(({ sizes }) => [...sizes])]
  .map(([name]) => name));

// Startup bundle first, then the lazy bundles, then packages that are not shipped
const bundleOrder = [mainBundle, ...lazyBundles].map(({ output }) => output);
const bundleRank = output => output ? bundleOrder.indexOf(output) : bundleOrder.length;

// Transitive dependencies are not listed, since no Ezra module uses them directly
const dependencyRows = [...packageNames]
  .map(name => {
    const lazyBundle = lazyPackages.find(({ sizes }) => sizes.has(name));
    const size = mainPackages.get(name) || (lazyBundle && lazyBundle.sizes.get(name)) || unexcludedPackages.get(name);
    const output = mainPackages.has(name) ? mainBundle.output : lazyBundle && lazyBundle.output;
    return { name, size, output };
  })
  .sort((left, right) => bundleRank(left.output) - bundleRank(right.output) || right.size - left.size)
  .map(dependency => ({ ...dependency, users: findUsers(dependency.name).map(link).join(', ') }))
  .filter(({ users }) => users)
  .map(({ name, size, output, users }) => {
    const bundle = output ? `\`${path.basename(output)}\`` : 'Not shipped';
    return `| \`${name}\` | ${bundle} | ${formatBytes(size)} | ${users} |`;
  });

const dependencyHeader = '| Dependency | Bundle | Source size | Ezra module(s) using it |';
const dependencyTable = table(dependencyHeader, '|---|---|---:|---|', dependencyRows);

const sections = {
  BUNDLES: bundleTable,
  OVERALL_COMPOSITION: overallTable,
  LARGEST_MODULES: largestTable,
  NPM_DEPENDENCIES: dependencyTable
};

function replaceMarkedSection(markdown, markerName, replacement) {
  const startMarker = `<!-- BEGIN GENERATED:${markerName} -->`;
  const endMarker = `<!-- END GENERATED:${markerName} -->`;
  const start = markdown.indexOf(startMarker);
  const end = markdown.indexOf(endMarker);

  if (start === -1 || end === -1) {
    throw new Error(`Missing generated-section markers for ${markerName}`);
  }

  return markdown.slice(0, start + startMarker.length) + `\n${replacement}\n` + markdown.slice(end);
}

if (process.argv.includes('--update')) {
  let markdown = fs.readFileSync(documentPath, 'utf8');
  for (const [markerName, content] of Object.entries(sections)) {
    markdown = replaceMarkedSection(markdown, markerName, content);
  }

  fs.writeFileSync(documentPath, markdown);
  console.log(`Updated ${path.relative(projectRoot, documentPath)} with generated bundle analysis.`);
} else {
  console.log(Object.values(sections).join('\n\n'));
}
