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
# Everything comes from package registries. GitHub's proxy can refuse downloads from the
# releases page of a repository that isn't attached to the session.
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

# npm 11.10 or later for min-release-age in .npmrc: older versions ignore the setting without
# saying so, and the image had npm 10.9 in December 2026.
( npm install -g npm@11 || warn npm ) &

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
