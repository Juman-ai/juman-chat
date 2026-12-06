// SPDX-License-Identifier: AGPL-3.0-or-later
//
// WCAG contrast check for the Juman tokens in app/juman-theme.css.
// No dependencies. Run: npm run check:contrast. Exits 1 on any failure.
//
// Text (status words, button labels): >= 4.5:1. Icons and the focus ring: >= 3:1.
// Status line colours are decoration (the icon and word carry the meaning):
// listed, not gated.

import { readFileSync } from "node:fs";
import { fileURLToPath } from "node:url";

const cssPath = fileURLToPath(
  new URL("../app/juman-theme.css", import.meta.url),
);
const css = readFileSync(cssPath, "utf8");

const vars = {};
for (const [, name, value] of css.matchAll(/--([\w-]+):\s*([^;]+);/g))
  vars[name] = value.trim();

function resolve(name, seen = new Set()) {
  if (seen.has(name)) throw new Error(`Cycle at --${name}`);
  seen.add(name);
  const value = vars[name];
  if (value === undefined)
    throw new Error(`Missing --${name} in juman-theme.css`);
  const ref = value.match(/^var\(--([\w-]+)\)$/);
  if (ref) return resolve(ref[1], seen);
  if (/^#[0-9a-f]{3}([0-9a-f]{3})?$/i.test(value)) return value;
  throw new Error(`--${name} is not a hex colour or a var(): ${value}`);
}

function luminance(hex) {
  let h = hex.slice(1);
  if (h.length === 3) h = [...h].map((c) => c + c).join("");
  const [r, g, b] = [0, 2, 4].map((i) => {
    const v = parseInt(h.slice(i, i + 2), 16) / 255;
    return v <= 0.03928 ? v / 12.92 : ((v + 0.055) / 1.055) ** 2.4;
  });
  return 0.2126 * r + 0.7152 * g + 0.0722 * b;
}

function ratio(a, b) {
  const [hi, lo] = [luminance(a), luminance(b)].sort((x, y) => y - x);
  return (hi + 0.05) / (lo + 0.05);
}

const BACKGROUNDS = ["juman-surface", "juman-paper", "juman-cream"];
const TONES = ["error", "note", "ok", "unchecked"];

const checks = [];
const add = (fg, bg, min, what) => checks.push({ fg, bg, min, what });

for (const tone of TONES) {
  const text = `juman-status-${tone}-text`;
  add(text, `juman-status-${tone}-fill`, 4.5, "status text on its fill");
  for (const bg of BACKGROUNDS) add(text, bg, 4.5, "status text, no fill");
  // Icons are drawn in the text colour; 3:1 is implied by 4.5:1 but stated for the record
  add(text, `juman-status-${tone}-fill`, 3, "status icon on its fill");
}
for (const bg of BACKGROUNDS) add("ring", bg, 3, "focus ring");
add("juman-paper", "juman-navy", 4.5, "button: paper on navy");
add("juman-ink", "juman-cream", 4.5, "ink on cream");
add("juman-ink", "juman-paper", 4.5, "quiet button: ink on paper");
add("juman-navy", "juman-paper", 4.5, "navy link on paper");
add("juman-navy", "juman-surface", 4.5, "navy link on white");
add("juman-navy", "juman-cream", 4.5, "navy link on cream");
add(
  "juman-status-unchecked-text",
  "juman-paper",
  4.5,
  "disabled-accept reason on paper",
);
add(
  "juman-status-unchecked-text",
  "juman-cream",
  4.5,
  "disabled-accept reason on cream",
);
// Policy line in the findings sidebar (white card)
add("juman-ink", "juman-surface", 4.5, "policy line, with a policy: ink");
add(
  "juman-status-unchecked-text",
  "juman-surface",
  4.5,
  "policy line, no policy: unchecked text",
);
add(
  "juman-status-unchecked-text",
  "juman-surface",
  3,
  "policy line, no policy: unchecked icon",
);

let failed = 0;
const rows = checks.map(({ fg, bg, min, what }) => {
  const r = ratio(resolve(fg), resolve(bg));
  const pass = r >= min;
  if (!pass) failed++;
  return {
    pass,
    line: `${pass ? "PASS" : "FAIL"}  ${r.toFixed(2).padStart(5)} >= ${min}  --${fg} on --${bg}  (${what})`,
  };
});

console.log("Juman contrast check: app/juman-theme.css\n");
for (const { line } of rows) console.log(line);

console.log("\nDecoration only (not gated):");
for (const tone of TONES) {
  const line = `juman-status-${tone}-line`;
  const r = ratio(resolve(line), resolve(`juman-status-${tone}-fill`));
  console.log(
    `info  ${r.toFixed(2).padStart(5)}        --${line} on --juman-status-${tone}-fill`,
  );
}

console.log(`\n${checks.length - failed} passed, ${failed} failed.`);
process.exit(failed ? 1 : 0);
