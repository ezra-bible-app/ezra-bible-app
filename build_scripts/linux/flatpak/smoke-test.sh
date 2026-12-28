#!/usr/bin/env bash
set -euo pipefail

app_id=net.ezrabibleapp.electron
arch=${1:-$(flatpak --default-arch)}
case "$arch" in
    aarch64) electron_arch=arm64 ;;
    x86_64) electron_arch=x64 ;;
    *) printf 'Unsupported Flatpak architecture: %s\n' "$arch" >&2; exit 2 ;;
esac
flatpak info --arch="$arch" "$app_id" >/dev/null

# The inner shell expands the JavaScript argument.
# shellcheck disable=SC2016
flatpak run --arch="$arch" --env=ELECTRON_RUN_AS_NODE=1 --command=sh "$app_id" -ec '
    cd /app/lib/ezra-bible-app/resources/app
    /app/lib/ezra-bible-app/ezra-bible-app -e "$1" "$2"
' sh '
    const assert = require("node:assert/strict");
    const fs = require("node:fs");
    const path = require("node:path");
    assert.equal(process.arch, process.argv[1]);
    assert.ok(process.versions.electron);
    const Sword = require("node-sword-interface");
    const swordHome = fs.mkdtempSync("/tmp/ezra-sword-smoke-");
    try {
        const sword = new Sword(swordHome);
        assert.equal(sword.getSwordPath(), path.join(swordHome, ".sword"));
        assert.ok(fs.statSync(sword.getSwordPath()).isDirectory());
    } finally {
        fs.rmSync(swordHome, { recursive: true, force: true });
    }
    const sqlite3 = require("sqlite3");
    const db = new sqlite3.Database(":memory:");
    db.get("SELECT 42 AS answer", (err, row) => {
        assert.ifError(err);
        assert.equal(row.answer, 42);
        db.close();
        console.log(`${process.arch} Electron loaded SWORD and successfully queried SQLite.`);
    });
' "$electron_arch"
