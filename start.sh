#!/usr/bin/env bash
# Avvia il server Banco dal portatile (macOS / Linux)
set -e
cd "$(dirname "$0")"
echo ".Installazione dipendenze (la prima volta)..."
npm install --silent 2>/dev/null || npm install
echo
node server.js
