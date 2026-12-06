import assert from "node:assert/strict";
import { readFileSync, readdirSync } from "node:fs";
import { describe, it } from "node:test";

const root = new URL("../../xlnetsUtils/", import.meta.url);
const read = (path) => readFileSync(new URL(path, root), "utf8");
const locales = readdirSync(new URL("_locales/", root));
const messages = Object.fromEntries(locales.map((l) => [l, JSON.parse(read(`_locales/${l}/messages.json`))]));

function usedKeys() {
  const keys = new Set();
  const sources = ["popup.js", "background.js", "lib/shortcut.js"].map(read).join("\n");
  for (const m of sources.matchAll(/\bt\("([A-Za-z]+)"/g)) keys.add(m[1]);
  // Claves elegidas con un ternario dentro de t(...) y claves de error/mensaje sueltas.
  for (const m of sources.matchAll(/\bt\(([^()]*\?[^()]*)\)/g)) {
    for (const q of m[1].matchAll(/"([A-Za-z]+)"/g)) keys.add(q[1]);
  }
  for (const m of sources.matchAll(/"((?:err|msg|badge|transform)[A-Z][A-Za-z]*)"/g)) keys.add(m[1]);
  for (const m of read("popup.html").matchAll(/data-i18n(?:-[a-z-]+)?="([A-Za-z]+)"/g)) keys.add(m[1]);
  for (const m of read("manifest.json").matchAll(/__MSG_([A-Za-z]+)__/g)) keys.add(m[1]);
  return keys;
}

describe("traducciones", () => {
  it("todos los idiomas tienen las mismas claves", () => {
    const [first, ...rest] = locales;
    for (const locale of rest) {
      assert.deepEqual(Object.keys(messages[locale]).sort(), Object.keys(messages[first]).sort(), locale);
    }
  });

  for (const locale of locales) {
    it(`${locale}: existen todos los textos que usa la extensión`, () => {
      const missing = [...usedKeys()].filter((k) => !messages[locale][k]);
      assert.deepEqual(missing, []);
    });
  }
});
