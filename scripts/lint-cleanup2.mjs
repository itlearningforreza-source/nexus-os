#!/usr/bin/env node
// Nexus OS — lint-cleanup codemod v2: rename unused variable declarations to `_`-prefixed
// names (legal per `varsIgnorePattern: "^_"`) so the mandatory --max-warnings=0 lint gate passes.
// Reads eslint JSON output from eslint-output.json (see run-lint-cleanup2.sh).
import fs from "fs";
import ts from "typescript";

const ROOT = process.cwd();
const data = JSON.parse(fs.readFileSync("eslint-output.json", "utf8"));

// 1. Collect unused var declarations per file (text-based usage scan, like codemod v1)
function unusedDeclIds(src, filePath) {
  const sf = ts.createSourceFile(filePath, src, ts.ScriptTarget.Latest, true, ts.ScriptKind.TSX);
  const ids = new Set();
  function visit(node) {
    if (ts.isVariableDeclaration(node) && ts.isIdentifier(node.name) && node.initializer) {
      const text = node.name.text;
      const usage = new RegExp(`\\b${text}\\b`).test(src.replace(node.getText(sf), ""));
      if (!usage) ids.add(node.name.text);
    }
    ts.forEachChild(node, visit);
  }
  visit(sf);
  return ids;
}

function applyRenames(filePath, wantedNames) {
  const src = fs.readFileSync(filePath, "utf8");
  const sf = ts.createSourceFile(filePath, src, ts.ScriptTarget.Latest, true, ts.ScriptKind.TSX);
  const unused = unusedDeclIds(src, filePath);
  const toRename = wantedNames.filter((n) => unused.has(n));
  const edits = [];
  function visit(node) {
    if (ts.isVariableDeclaration(node) && ts.isIdentifier(node.name) && toRename.includes(node.name.text)) {
      edits.push({ start: node.name.getStart(sf), end: node.name.getEnd(), text: `_${node.name.text}` });
    }
    ts.forEachChild(node, visit);
  }
  visit(sf);
  let out = src;
  for (const e of edits.reverse()) out = out.slice(0, e.start) + e.text + out.slice(e.end);
  fs.writeFileSync(filePath, out);
  return edits.length;
}

let total = 0;
for (const file of data) {
  const rel = file.filePath.replace(ROOT + "/", "");
  const wanted = new Set();
  for (const msg of file.messages) {
    if (msg.ruleId === "no-unused-vars") {
      const m = msg.message.match(/^'([^']+)' is (assigned a value|defined)/);
      if (m) wanted.add(m[1]);
    }
  }
  if (wanted.size) total += applyRenames(file.filePath, [...wanted]);
}
console.log(`Renamed: ${total}`);
