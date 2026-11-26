#!/usr/bin/env node
// Nexus OS — lint-cleanup codemod: removes unused import specifiers/declarations.
// Safe heuristic: an imported binding whose local name does not appear anywhere else
// in the same file is removed (type/usage search is text-based, so type-only usage counts as usage).
import ts from "typescript";
import fs from "fs";
import path from "path";

const ROOT = process.cwd();
const exts = [".ts", ".tsx"];

function* walk(dir) {
  for (const e of fs.readdirSync(dir, { withFileTypes: true })) {
    const p = path.join(dir, e.name);
    if (e.isDirectory()) {
      if (["node_modules", ".next", "dist", "coverage", "releases"].includes(e.name)) continue;
      yield* walk(p);
    } else if (exts.includes(path.extname(e.name))) {
      yield p;
    }
  }
}

let totalRemoved = 0;
for (const file of walk(ROOT)) {
  const src = fs.readFileSync(file, "utf8");
  const sf = ts.createSourceFile(file, src, ts.ScriptTarget.Latest, true, ts.ScriptKind.TSX);
  const edits = [];
  sf.statements.forEach((stmt) => {
    if (!ts.isImportDeclaration(stmt) || !stmt.importClause) return;
    const clause = stmt.importClause;
    const removed = [];
    const specifiers = stmt.importClause.namedBindings;
    if (specifiers && ts.isNamedImports(specifiers)) {
      const keep = [];
      for (const el of specifiers.elements) {
        const localName = el.name.text;
        const usage = new RegExp(`\\b${localName}\\b`).test(src.replace(stmt.getFullText(sf), ""));
        if (!usage) removed.push(`${el.getText(sf)}`);
        else keep.push(el);
      }
      if (removed.length) {
        if (keep.length) {
          const named = `{ ${keep.map((k) => k.getText(sf)).join(", ")} }`;
          const newClause = clause.name
            ? `${clause.name.text}, ${named}`
            : named;
          const decl = `import ${newClause} from ${stmt.moduleSpecifier.getText(sf)};`;
          edits.push({ start: stmt.getStart(sf), end: stmt.getEnd(), text: decl });
        } else {
          edits.push({ start: stmt.getStart(sf), end: stmt.getEnd(), text: "" });
        }
      }
    } else if (specifiers && ts.isNamespaceImport(specifiers)) {
      const ns = specifiers.name.text;
      if (!new RegExp(`\\b${ns}\\b`).test(src.replace(stmt.getFullText(sf), ""))) {
        edits.push({ start: stmt.getStart(sf), end: stmt.getEnd(), text: "" });
      }
    } else if (!specifiers && clause.name) {
      // default import only
      if (!new RegExp(`\\b${clause.name.text}\\b`).test(src.replace(stmt.getFullText(sf), ""))) {
        edits.push({ start: stmt.getStart(sf), end: stmt.getEnd(), text: "" });
      }
    }
    totalRemoved += edits.length;
  });
  if (edits.length) {
    let out = src;
    for (const e of edits.reverse()) out = out.slice(0, e.start) + e.text + out.slice(e.end);
    // clean up now-dangling blank lines produced by import removals
    fs.writeFileSync(file, out.replace(/\n{3,}/g, "\n\n"));
    console.log(`${path.relative(ROOT, file)}: removed ${edits.length}`);
  }
}
console.log(`Total edits: ${totalRemoved}`);
