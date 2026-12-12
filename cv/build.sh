#!/usr/bin/env bash
# Génère les CV PDF (public/cv/) à partir des sources HTML de ce dossier.
# Usage : bash cv/build.sh
set -euo pipefail

here="$(cd "$(dirname "$0")" && pwd)"
out="$here/../public/cv"
mkdir -p "$out"

chrome="${CHROME:-}"
if [[ -z "$chrome" ]]; then
  chrome="$(ls -d "$HOME"/.cache/ms-playwright/chromium_headless_shell-*/*/chrome-headless-shell 2>/dev/null | sort -V | tail -1 || true)"
fi
if [[ -z "$chrome" ]]; then
  chrome="$(command -v chromium || command -v chromium-browser || command -v google-chrome || true)"
fi
if [[ -z "$chrome" ]]; then
  echo "Chrome/Chromium introuvable : définissez CHROME=/chemin/vers/chrome" >&2
  exit 1
fi

render() {
  "$chrome" --headless --disable-gpu --no-sandbox --no-pdf-header-footer \
    --virtual-time-budget=5000 --print-to-pdf="$out/$2" "file://$here/$1" 2>/dev/null
  echo "✓ public/cv/$2"
}

render cv-fr.html Ibrahim-Dayende-OUGDA-CV-FR.pdf
render cv-en.html Ibrahim-Dayende-OUGDA-Resume-EN.pdf
