#!/usr/bin/env bash

# This file is part of Ezra Bible App.
#
# Copyright (C) 2019 - 2027 Ezra Bible App Development Team <contact@ezrabibleapp.net>
#
# Ezra Bible App is free software: you can redistribute it and/or modify
# it under the terms of the GNU General Public License as published by
# the Free Software Foundation, either version 2 of the License, or
# (at your option) any later version.
#
# Ezra Bible App is distributed in the hope that it will be useful,
# but WITHOUT ANY WARRANTY; without even the implied warranty of
# MERCHANTABILITY or FITNESS FOR A PARTICULAR PURPOSE.  See the
# GNU General Public License for more details.
#
# You should have received a copy of the GNU General Public License
# along with Ezra Bible App. See the file LICENSE.
# If not, see <http://www.gnu.org/licenses/>.

set -euo pipefail

if [[ $# -ne 1 ]]; then
  echo "Usage: $0 <cordova-repository>" >&2
  exit 1
fi

cordova_repository=$(cd -- "$1" && pwd)
script_directory=$(cd -- "$(dirname -- "${BASH_SOURCE[0]}")" && pwd)

git -C "$cordova_repository" submodule update --init ezra-bible-app
git -C "$cordova_repository/ezra-bible-app" fetch origin master
git -C "$cordova_repository/ezra-bible-app" checkout --detach FETCH_HEAD

node "$script_directory/update-cordova-submodule.js" "$cordova_repository"

git -C "$cordova_repository" add ezra-bible-app
git -C "$cordova_repository" add www/nodejs-project/package.json

if git -C "$cordova_repository" diff --cached --quiet; then
  echo "Submodule is already up to date."
  exit 0
fi

git -C "$cordova_repository" config user.name "github-actions[bot]"
git -C "$cordova_repository" config user.email "41898282+github-actions[bot]@users.noreply.github.com"
git -C "$cordova_repository" commit -m "Update Ezra Bible App submodule"
git -C "$cordova_repository" push origin HEAD:development
