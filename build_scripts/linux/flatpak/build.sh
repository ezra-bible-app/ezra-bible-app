#!/usr/bin/env bash
set -euo pipefail

# Resolve the repository and translate Flatpak architectures to the names
# expected by Docker and Electron.
scripts=$(cd -- "$(dirname -- "${BASH_SOURCE[0]}")" && pwd)
root=$(git -C "$scripts" rev-parse --show-toplevel)
app_id=net.ezrabibleapp.electron
arch=x86_64
if [[ ${1:-} == --arch ]]; then
    arch=${2:?Usage: build.sh [--arch aarch64|x86_64] [output-directory]}
    shift 2
fi
case "$arch" in
    aarch64) docker_arch=arm64; electron_arch=arm64 ;;
    x86_64) docker_arch=amd64; electron_arch=x64 ;;
    *) printf 'Unsupported Flatpak architecture: %s\n' "$arch" >&2; exit 2 ;;
esac
runtime=25.08
branch=stable
image="ezra-bible-app-flatpak-build:$docker_arch"
output=${1:-"$root/release/flatpak"}

# Keep all intermediate files together under the output directory so the
# completed bundle can be moved there atomically at the end.
mkdir -p "$output"
output=$(cd -- "$output" && pwd)
work=$(mktemp -d "$output/.build.XXXXXX")
trap 'rm -rf -- "$work"' EXIT

# Build the architecture-specific toolchain image, then stage the repository
# contents (including local edits) into a clean source tree for the container.
docker build --platform "linux/$docker_arch" --tag "$image" "$scripts"
mkdir "$work/source" "$work/package"
# Include working-tree edits and new, non-ignored files, but not build products.
git -C "$root" ls-files -z --cached --others --exclude-standard |
    while IFS= read -r -d '' file; do
        if [[ -f "$root/$file" || -L "$root/$file" ]]; then
            printf '%s\0' "$file"
        fi
    done |
    tar -C "$root" --null -T - -cf - |
    tar -C "$work/source" -xf -

# Compile and package Electron inside the matching container, where native
# dependencies can be built for the target architecture.
docker_opts=(--volume "$work:/work:Z")
if [[ ${EZRA_FLATPAK_DISABLE_BUILD_LABEL:-0} == 1 ]]; then
    docker_opts=(--security-opt label=disable --volume "$work:/work")
fi
docker run --rm --platform "linux/$docker_arch" --user "$(id -u):$(id -g)" \
    --env HOME=/tmp "${docker_opts[@]}" --workdir /work/source \
    "$image" bash -euc '
        test "$(node -p process.arch)" = "$1"
        # The native addons use Node-API and can be built with the image headers.
        export npm_config_nodedir=/usr/local npm_config_build_from_source=true
        export ELECTRON_SKIP_BINARY_DOWNLOAD=1
        npm install --include=dev --no-audit --no-fund
        electron_version=$(node -p "require(\"./package.json\").devDependencies.electron")
        # SQLite crashes at load time when built with the standalone Node headers.
        env -u npm_config_nodedir npm_config_target="$electron_version" \
            npm_config_disturl=https://electronjs.org/headers npm rebuild sqlite3
        npm run purge-build-artifacts
        # Native SWORD code needs a real filesystem path to locales.d.
        ./node_modules/.bin/electron-packager . ezra-bible-app \
            --platform=linux --arch="$1" --prune=true --no-asar --out=/work/package \
            --electron-version="$electron_version"
    ' bash "$electron_arch"

# Assemble the Flatpak filesystem from the packaged app and its launcher,
# desktop entry, icon, and AppStream metadata.
build="$work/flatpak"
flatpak build-init --arch="$arch" "$build" "$app_id" \
    org.freedesktop.Sdk org.freedesktop.Platform "$runtime"
install -d "$build/files/lib" "$build/files/bin"
mv "$work/package/ezra-bible-app-linux-$electron_arch" "$build/files/lib/ezra-bible-app"
install -m755 "$scripts/ezra-bible-app" "$build/files/bin/"
sed "s/^Icon=.*/Icon=$app_id/" "$root/ezra-bible-app.desktop" |
    install -Dm644 /dev/stdin "$build/files/share/applications/$app_id.desktop"
install -Dm644 "$root/icons/ezra.svg" "$build/files/share/icons/hicolor/scalable/apps/$app_id.svg"
install -Dm644 "$scripts/$app_id.metainfo.xml" "$build/files/share/metainfo/$app_id.metainfo.xml"

# Export a local Flatpak repository, create the distributable bundle, and only
# then place it at the requested output path.
flatpak build-finish --command=ezra-bible-app \
    --share=ipc --share=network --socket=x11 --socket=pulseaudio --device=dri \
    "$build"
flatpak build-export --arch="$arch" "$work/repo" "$build" "$branch"
bundle="$output/ezra-bible-app-$arch.flatpak"
flatpak build-bundle --arch="$arch" --runtime-repo=https://flathub.org/repo/flathub.flatpakrepo \
    "$work/repo" "$work/ezra-bible-app-$arch.flatpak" "$app_id" "$branch"
mv "$work/ezra-bible-app-$arch.flatpak" "$bundle"
printf 'Built %s\n' "$bundle"
