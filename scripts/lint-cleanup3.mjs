#!/usr/bin/env node
// Nexus OS — lint-cleanup codemod v3: uses ESLint's exact line/column coordinates
// to rename unused variables to `_`-prefixed names. Reads eslint-output.json.
import fs from "fs";

const data = JSON.parse(fs.readFileSync("eslint-output.json", "utf8"));
const cache = new Map();
function linesOf(file) {
  if (!cache.has(file)) cache.set(file, fs.readFileSync(file, "utf8").split("\n"));
  return cache.get(file);
}
let total = 0;
for (const file of data) {
  const msgs = file.messages.filter((m) => m.ruleId === "no-unused-vars");
  if (!msgs.length) continue;
  const lines = linesOf(file.filePath);
  for (const m of msgs) {
    const mm = m.message.match(/^'([^']+)'/);
    if (!mm) continue;
    const name = mm[1];
    const lineIdx = m.line - 1;
    const col0 = (m.column || 1) - 1;
    if (lines[lineIdx].slice(col0, col0 + name.length) !== name) {
      console.log(`skip (mismatch): ${file.filePath}:${m.line}:${m.column} expected '${name}' got '${lines[lineIdx].slice(col0, col0 + name.length)}'`);
      continue;
    }
    lines[lineIdx] = lines[lineIdx].slice(0, col0) + "_" + name + lines[lineIdx].slice(col0 + name.length);
    total++;
  }
  for (const [f, l] of cache) fs.writeFileSync(f, l.join("\n"));
}
console.log(`Renamed: ${total}`);
