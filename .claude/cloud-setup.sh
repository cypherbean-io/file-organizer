#!/bin/bash
# Setup script for this repository's cloud environment.
#
# Nothing runs this file by itself. Paste it into the environment's "Setup script" box
# (claude.ai/code, environment settings), and paste it again when it changes. It runs as
# root before Claude Code starts, and its result is cached for about two days, as long as
# it finishes within roughly five minutes.
#
# Claude may add tools here without asking first: see "Cloud sessions" in CLAUDE.md.
#
# Everything comes from package registries and nodejs.org. GitHub's proxy can refuse downloads
# from the releases page of a repository that isn't attached to the session.
#
# A script that exits non-zero can stop the session from starting, so failures only warn.
# Anyone who can use the environment can read this script: no secrets here.
set -u
export PATH="$PATH:/usr/local/go/bin:/root/.local/bin"
warn() { echo "cloud-setup: $1 did not install" >&2; }

# Secret scan before every push (.claude/hooks/scan-secrets.sh)
( GOBIN=/usr/local/bin go install github.com/zricethezav/gitleaks/v8@v8.30.1 || warn gitleaks ) &

# GitHub Actions linter (.claude/rules/ci.md), no release younger than 7 days
( uv tool install --quiet --exclude-newer "7 days" zizmor || warn zizmor ) &

# The Node version package.json asks for, because the image comes with Node 22. It brings npm 11:
# npm older than 11.10 ignores min-release-age in .npmrc without saying so. The links go into the
# image's own Node folder, because login shells look there first.
NODE=26.15.1
NODE_SHA256=382e7f8a496c242fcfa2063d23d7904cb5b0629a6cb059e26548f047511e41ae
install_node() {
  local file
  file=$(mktemp) &&
    curl -fsSL --retry 3 -o "$file" "https://nodejs.org/dist/v$NODE/node-v$NODE-linux-x64.tar.xz" &&
    echo "$NODE_SHA256  $file" | sha256sum --check --quiet &&
    mkdir -p /opt/node26 &&
    tar -xJf "$file" -C /opt/node26 --strip-components=1 &&
    ln -sf /opt/node26/bin/{node,npm,npx} /opt/node22/bin/ &&
    rm "$file"
}
( install_node || warn node ) &

# Tauri's libraries, and what the window tests need: the WebKit driver and a virtual display
( apt-get update && apt-get install -y --no-install-recommends libwebkit2gtk-4.1-dev \
    librsvg2-dev webkit2gtk-driver xvfb xauth dbus-x11 || warn tauri-libraries ) &
( cargo install tauri-driver --version 2.2.0 --locked --root /usr/local || warn tauri-driver ) &

# Checks Cargo.lock for known vulnerabilities (.claude/rules/dependencies.md)
( cargo install cargo-audit --version 0.23.0 --locked --root /usr/local || warn cargo-audit ) &

# The Rust version and targets this repository pins. This script starts in the folder that
# holds the checkout, and older branches don't have the file.
if [ -f file-organizer/rust-toolchain.toml ]; then
  ( cd file-organizer && rustup toolchain install || warn rust-toolchain ) &
fi

wait
exit 0
