/* This file is part of Ezra Bible App.

   Copyright (C) 2026 Ezra Bible App Development Team <contact@ezrabibleapp.net>

   Ezra Bible App is free software: you can redistribute it and/or modify
   it under the terms of the GNU General Public License as published by
   the Free Software Foundation, either version 2 of the License, or
   (at your option) any later version. */

const { test } = require('node:test');
const assert = require('node:assert/strict');
const fs = require('fs');
const os = require('os');
const path = require('path');
const CloudModuleHelper = require('./cloud_module_helper.js');

function isDevotional(module) {
  return module.category === CloudModuleHelper.SWORD_MODULE_TYPE.DEVOTIONAL;
}

test('cloud configurations classify devotionals by category only', t => {
  const directory = fs.mkdtempSync(path.join(os.tmpdir(), 'ezra-devotional-test-'));
  t.after(() => fs.rmSync(directory, { recursive: true, force: true }));
  const helper = new CloudModuleHelper({}, {});
  const parse = (name, content) => {
    const configPath = path.join(directory, `${name}.conf`);
    fs.writeFileSync(configPath, `[${name}]\nDescription=${name}\nLang=en\nModDrv=RawLD4\n${content}`);
    return helper.parseModuleConfig(configPath);
  };
  const feature = parse('feature', 'Feature=StrongsNumbers\nFeature=DailyDevotion\n');
  const category = parse('category', 'Category=Daily Devotional\n');
  const similar = parse('similar', 'Feature=DailyDevotionExtra\n');
  assert.equal(feature.type, 'Lexicons / Dictionaries');
  assert.equal(feature.category, undefined);
  assert.equal(feature.hasDailyDevotion, undefined);
  assert.equal(isDevotional(feature), false);
  assert.equal(isDevotional(category), true);
  assert.equal(isDevotional(similar), false);
});

test('old cloud metadata is refreshed and refresh failures are surfaced', async t => {
  const directory = fs.mkdtempSync(path.join(os.tmpdir(), 'ezra-devotional-cache-test-'));
  t.after(() => fs.rmSync(directory, { recursive: true, force: true }));
  const config = { get: key => key === 'cloudSyncCustomModuleRepo' ? '/modules' : null };
  const helper = new CloudModuleHelper({ getUserDataPath: () => directory }, {}, () => config);
  helper.isCustomModuleRepoEnabled = () => true;
  helper.getActiveProvider = () => 'dropbox';
  const cachePath = helper.getCacheFilePath();
  fs.writeFileSync(cachePath, JSON.stringify({ provider: 'dropbox', repoPath: '/modules', modules: [] }));
  let refreshes = 0;
  helper.updateCloudModulesCache = async () => {
    refreshes++;
    fs.writeFileSync(cachePath, JSON.stringify({ provider: 'dropbox', repoPath: '/modules', modules: [], metadataVersion: 2 }));
    return true;
  };
  await helper.ensureCustomRepositoryModuleMetadataIsCurrent();
  await helper.ensureCustomRepositoryModuleMetadataIsCurrent();
  assert.equal(refreshes, 1);
  fs.writeFileSync(cachePath, JSON.stringify({ provider: 'dropbox', repoPath: '/modules', modules: [] }));
  helper.updateCloudModulesCache = async () => false;
  await assert.rejects(helper.ensureCustomRepositoryModuleMetadataIsCurrent(), /Unable to refresh/);
});
