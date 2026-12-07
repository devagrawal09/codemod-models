import assert from "node:assert/strict";
import { test } from "node:test";
import { CLI, run } from "./harness.ts";

const skip = CLI ? false : "set CODEMOD_BIN to a codemod 2.1 CLI";

type Record_ = { verdict: string; rule: string; file: string; line: number; message: string; evidence: { role: string; note: string }[] };

/** `<line> <rule> <verdict>` for every record of a run, and the records by line. */
function read(fixture: string) {
  const output = run("../workflow.ts", `fixtures/${fixture}`, { name: fixture });
  const records: Record_[] = [...output.findings, ...output.cleared, ...output.unknown];
  return { output, lines: records.map((record) => `${record.line} ${record.rule} ${record.verdict}`).sort(), at: (line: number) => records.find((record) => record.line === line)! };
}

test("multer({ dest }): req.file.path is a name the server picks, so reading it is not a path finding", { skip }, () => {
  const { output, lines, at } = read("multer-dest");
  assert.deepEqual(lines, ["10 path-traversal sanitized", "9 path-traversal sanitized"]);
  assert.equal(output.findings.length, 0);
  assert.match(at(9).message, /sets on the server side/);
});

test("diskStorage whose filename is file.originalname: req.file.path is the sender's name in the folder", { skip }, () => {
  const { lines, at } = read("multer-disk-originalname");
  assert.deepEqual(lines, ["13 path-traversal needs_review"]);
  assert.match(at(13).message, /stays in its folder, but it can name any file there/);
});

test("diskStorage whose filename is a timestamp joined to an allow-list replace of originalname: cleared", { skip }, () => {
  const { output, lines } = read("multer-disk-allowlist");
  assert.deepEqual(lines, ["17 path-traversal sanitized"]);
  assert.equal(output.findings.length, 0);
});

test("memoryStorage: req.file.buffer into better-sqlite3 exec is SQL injection from the uploaded content", { skip }, () => {
  const { lines, at } = read("multer-memory-sql");
  assert.deepEqual(lines, ["11 sql-injection tainted"]);
  assert.match(at(11).evidence.find((evidence) => evidence.role === "source")!.note, /file\.buffer$/);
});

test("req.file.originalname joined into a path: a finding, needs_review because the parser keeps it to one name", { skip }, () => {
  const { lines, at } = read("multer-originalname-path");
  assert.deepEqual(lines, ["11 path-traversal needs_review"]);
  assert.match(at(11).message, /file\.originalname/);
});

test("preservePath: true keeps the sender's directories in originalname: tainted", { skip }, () => {
  const { lines } = read("multer-preserve-path");
  assert.deepEqual(lines, ["10 path-traversal tainted"]);
});

test("flow summaries: a cleaner on the path, inside a helper, two helpers deep, on some paths only, a throw-check helper, a recursive pair, a sink inside a helper", { skip }, () => {
  const { lines, at } = read("summaries");
  assert.deepEqual(lines, [
    "49 path-traversal sanitized",
    "53 path-traversal sanitized",
    "57 path-traversal sanitized",
    "61 path-traversal needs_review",
    "65 path-traversal needs_review",
    "69 path-traversal needs_review",
    "73 path-traversal tainted",
    "78 path-traversal tainted",
  ]);
  assert.match(at(53).evidence.map((e) => e.note).join(" | "), /`cleanName`: sanitize-filename\.default, a sanitizer for path/);
  assert.match(at(57).evidence.map((e) => e.note).join(" | "), /`outerClean` passes `name` to `innerClean`.*`innerClean`: sanitize-filename\.default/);
  assert.match(at(61).message, /on some paths only/);
  assert.match(at(65).message, /a check runs/);
  assert.match(at(65).evidence.map((e) => e.note).join(" | "), /a test on `name` that can throw before the return/);
  assert.match(at(69).message, /on some paths only/);
});

test("an allow-list replace: no separator and no dot is a sanitizer; a kept dot alone is needs_review; joined to text it is cleared; a kept slash is not one", { skip }, () => {
  const { lines } = read("allowlist-replace");
  assert.deepEqual(lines, ["14 path-traversal needs_review", "19 path-traversal sanitized", "24 path-traversal tainted", "9 path-traversal sanitized"]);
});
