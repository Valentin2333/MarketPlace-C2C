import { execFileSync } from "node:child_process";
import { existsSync, readFileSync } from "node:fs";
import path from "node:path";
import { fileURLToPath } from "node:url";
import ts from "typescript";

const repoRoot = path.resolve(
  path.dirname(fileURLToPath(import.meta.url)),
  "..",
  "..",
);

const GENERATED_ALLOWLIST = new Set<string>([
  "apps/mobile/expo-env.d.ts",
  "pnpm-lock.yaml",
]);

const SCRIPT_EXTENSIONS = new Set([
  ".ts",
  ".tsx",
  ".mts",
  ".cts",
  ".js",
  ".jsx",
  ".mjs",
  ".cjs",
]);
const JSON_EXTENSIONS = new Set([".json", ".jsonc"]);
const HASH_EXTENSIONS = new Set([".yml", ".yaml", ".toml", ".sh"]);
const HASH_FILENAMES = new Set([
  ".gitignore",
  ".gitattributes",
  ".editorconfig",
  ".git-blame-ignore-revs",
  ".nvmrc",
  ".npmrc",
  "CODEOWNERS",
]);

const TRIPLE_SLASH_REFERENCE = /^\/\/\/\s*<reference\s/;

interface Finding {
  file: string;
  line: number;
  column: number;
  text: string;
}

function listFiles(): string[] {
  const output = execFileSync(
    "git",
    ["ls-files", "-z", "--cached", "--others", "--exclude-standard"],
    { cwd: repoRoot, encoding: "utf8", maxBuffer: 64 * 1024 * 1024 },
  );
  const files = output.split("\0").filter(Boolean);
  return [...new Set(files)].filter((file) =>
    existsSync(path.join(repoRoot, file)),
  );
}

function scriptKind(file: string): ts.ScriptKind {
  const ext = path.extname(file);
  if (ext === ".tsx") return ts.ScriptKind.TSX;
  if (ext === ".jsx") return ts.ScriptKind.JSX;
  if (ext === ".js" || ext === ".mjs" || ext === ".cjs")
    return ts.ScriptKind.JS;
  return ts.ScriptKind.TS;
}

function scriptComments(file: string, text: string): ts.CommentRange[] {
  const source = ts.createSourceFile(
    file,
    text,
    ts.ScriptTarget.Latest,
    true,
    scriptKind(file),
  );
  const found = new Map<number, ts.CommentRange>();
  const jsxTextStarts = new Set<number>();
  const shebangEnd = ts.getShebang(text)?.length ?? 0;

  const isJsDoc = (node: ts.Node): boolean =>
    node.kind >= ts.SyntaxKind.FirstJSDocNode &&
    node.kind <= ts.SyntaxKind.LastJSDocNode;

  const findJsxText = (node: ts.Node): void => {
    if (node.kind === ts.SyntaxKind.JsxText) jsxTextStarts.add(node.pos);
    if (isJsDoc(node)) return;
    for (const child of node.getChildren(source)) findJsxText(child);
  };

  const collect = (pos: number, trailing: boolean): void => {
    if (jsxTextStarts.has(pos)) return;
    const ranges = trailing
      ? ts.getTrailingCommentRanges(text, pos)
      : ts.getLeadingCommentRanges(text, Math.max(pos, shebangEnd));
    for (const range of ranges ?? []) found.set(range.pos, range);
  };

  const visit = (node: ts.Node): void => {
    if (node.kind === ts.SyntaxKind.JsxText || isJsDoc(node)) return;
    collect(node.pos, false);
    collect(node.end, true);
    for (const child of node.getChildren(source)) visit(child);
  };

  findJsxText(source);
  visit(source);
  return [...found.values()];
}

function jsonComments(text: string): ts.CommentRange[] {
  const scanner = ts.createScanner(
    ts.ScriptTarget.Latest,
    false,
    ts.LanguageVariant.Standard,
    text,
  );
  const ranges: ts.CommentRange[] = [];
  for (
    let token = scanner.scan();
    token !== ts.SyntaxKind.EndOfFileToken;
    token = scanner.scan()
  ) {
    if (
      token === ts.SyntaxKind.SingleLineCommentTrivia ||
      token === ts.SyntaxKind.MultiLineCommentTrivia
    ) {
      ranges.push({
        kind: token,
        pos: scanner.getTokenStart(),
        end: scanner.getTokenEnd(),
      });
    }
  }
  return ranges;
}

function hashCommentColumns(line: string, lineIndex: number): number[] {
  if (lineIndex === 0 && line.startsWith("#!")) return [];
  let quote: '"' | "'" | null = null;
  for (let i = 0; i < line.length; i++) {
    const char = line[i];
    if (quote) {
      if (char === "\\" && quote === '"') i++;
      else if (char === quote) quote = null;
      continue;
    }
    if (char === '"' || char === "'") {
      quote = char;
      continue;
    }
    if (char === "#" && (i === 0 || /\s/.test(line[i - 1] ?? ""))) {
      return [i];
    }
  }
  return [];
}

function lineAndColumn(text: string, pos: number): [number, number] {
  const before = text.slice(0, pos);
  const line = before.split("\n").length;
  const column = pos - before.lastIndexOf("\n");
  return [line, column];
}

function check(file: string): Finding[] {
  const base = path.basename(file);
  if (base.startsWith(".env")) return [];
  const ext = path.extname(file);
  const isScript = SCRIPT_EXTENSIONS.has(ext);
  const isJson = JSON_EXTENSIONS.has(ext);
  const isHash = HASH_EXTENSIONS.has(ext) || HASH_FILENAMES.has(base);
  if (!isScript && !isJson && !isHash) return [];

  const text = readFileSync(path.join(repoRoot, file), "utf8");
  const findings: Finding[] = [];

  if (isScript || isJson) {
    const ranges = isScript ? scriptComments(file, text) : jsonComments(text);
    for (const range of ranges) {
      const comment = text.slice(range.pos, range.end);
      if (isScript && TRIPLE_SLASH_REFERENCE.test(comment)) continue;
      const [line, column] = lineAndColumn(text, range.pos);
      findings.push({ file, line, column, text: comment });
    }
    return findings;
  }

  text.split("\n").forEach((line, index) => {
    for (const column of hashCommentColumns(line, index)) {
      findings.push({
        file,
        line: index + 1,
        column: column + 1,
        text: line.slice(column),
      });
    }
  });
  return findings;
}

const findings = listFiles()
  .filter((file) => !GENERATED_ALLOWLIST.has(file))
  .flatMap(check)
  .sort((a, b) => a.file.localeCompare(b.file) || a.line - b.line);

if (findings.length > 0) {
  for (const finding of findings) {
    const preview = finding.text.replace(/\s+/g, " ").slice(0, 80);
    console.error(
      `${finding.file}:${finding.line}:${finding.column}  ${preview}`,
    );
  }
  console.error(
    `\n${findings.length} comment(s) found. Code comments are not allowed (see CONTRIBUTING.md).`,
  );
  process.exit(1);
}

console.log("check-no-comments: no comments found.");
