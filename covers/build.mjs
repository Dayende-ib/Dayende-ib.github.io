/*
 * Schémas servant de couverture aux projets sans capture d'écran (public/projects/*.webp).
 * Libellés techniques uniquement : la même image sert en français et en anglais.
 * Le contenu reste dans la colonne centrale pour survivre aux recadrages (carte, image OG).
 * Usage : node covers/build.mjs
 */
import { execFileSync, execSync } from "node:child_process";
import { mkdtempSync, rmSync, writeFileSync } from "node:fs";
import { tmpdir } from "node:os";
import path from "node:path";
import { fileURLToPath, pathToFileURL } from "node:url";
import sharp from "sharp";

const root = path.join(path.dirname(fileURLToPath(import.meta.url)), "..");
const font = (name) => pathToFileURL(path.join(root, "src/assets/og", name)).href;

const chrome =
  process.env.CHROME ??
  execSync("ls -d $HOME/.cache/ms-playwright/chromium_headless_shell-*/*/chrome-headless-shell | sort -V | tail -1")
    .toString()
    .trim();

/** Chaque ligne du schéma contient un ou plusieurs blocs [titre, sous-titre] */
const covers = {
  "dayende-os": {
    accent: "#4b8cf7",
    rows: [
      [["Caddy", "HTTPS"]],
      [["n8n"], ["PostgreSQL"], ["Redis"]],
      [["Docker Compose", "Ubuntu VPS"]],
      [["restic", "Backblaze B2"], ["Agents", "Telegram"]]
    ]
  }
};

const html = ({ accent, rows }) => `<!doctype html><meta charset="utf-8"><style>
@font-face { font-family: display; src: url("${font("BricolageGrotesque-SemiBold.ttf")}"); }
@font-face { font-family: sans; src: url("${font("Inter-Regular.ttf")}"); }
* { margin: 0; box-sizing: border-box; }
body { width: 1600px; height: 900px; overflow: hidden; color: #f3f4f7; background: #090a10;
  display: flex; flex-direction: column; align-items: center; justify-content: center; padding-top: 40px; }
body::before { content: ""; position: fixed; inset: 0;
  background: radial-gradient(closest-side at 50% 50%, ${accent}30, transparent 100%),
    linear-gradient(#ffffff0a 1px, transparent 1px) 0 0 / 64px 64px,
    linear-gradient(90deg, #ffffff0a 1px, transparent 1px) 0 0 / 64px 64px; }
.row { position: relative; display: flex; gap: 16px; width: 620px; }
.node { flex: 1 1 auto; padding: 0 22px; height: 124px; display: flex; flex-direction: column; align-items: center; justify-content: center;
  border: 2px solid ${accent}66; border-radius: 28px; background: #10121b; }
b { font: 600 38px display; white-space: nowrap; }
span { font: 24px sans; color: #a0a5b5; margin-top: 4px; white-space: nowrap; }
.link { position: relative; width: 2px; height: 48px; background: ${accent}; }
</style><body>${rows
  .map(
    (row) =>
      `<div class="row">${row
        .map(([title, sub]) => `<div class="node"><b>${title}</b>${sub ? `<span>${sub}</span>` : ""}</div>`)
        .join("")}</div>`
  )
  .join('<div class="link"></div>')}</body>`;

const work = mkdtempSync(path.join(tmpdir(), "covers-"));
try {
  for (const [name, cover] of Object.entries(covers)) {
    const page = path.join(work, `${name}.html`);
    const png = path.join(work, `${name}.png`);
    writeFileSync(page, html(cover));
    execFileSync(
      chrome,
      ["--headless", "--no-sandbox", "--allow-file-access-from-files", "--hide-scrollbars", "--window-size=1600,900", "--virtual-time-budget=3000", `--screenshot=${png}`, pathToFileURL(page).href],
      { stdio: "ignore" }
    );
    await sharp(png).webp({ quality: 90 }).toFile(path.join(root, "public/projects", `${name}.webp`));
    console.log(`✓ public/projects/${name}.webp`);
  }
} finally {
  rmSync(work, { recursive: true, force: true });
}
