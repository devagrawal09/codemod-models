import assert from "node:assert/strict";
import { execFileSync } from "node:child_process";
import { mkdtempSync, mkdirSync, writeFileSync, symlinkSync, rmSync } from "node:fs";
import { tmpdir } from "node:os";
import { join } from "node:path";
import { test } from "node:test";
import { ROUNDTRIP_SNAPSHOT } from "../migration/roundtrip.ts";

test("round-trip forward seals physical bytes at a scoped Git root and rejects unproved files", () => {
  const root = mkdtempSync(join(tmpdir(), "next-start-provenance-"));
  const write = (path: string, body: string) => writeFileSync(join(root, path), body);
  const git = (...args: string[]) => execFileSync("git", args, { cwd: root, stdio: "pipe" });
  const snapshot = (...args: string[]) => JSON.parse(execFileSync(process.execPath, ["-e", ROUNDTRIP_SNAPSHOT, ...args],
    { cwd: root, stdio: "pipe" }).toString());
  try {
    mkdirSync(join(root, "apps/web"), { recursive: true });
    write("apps/web/page.tsx", "before\r\n");
    write(".gitignore", "not-tracked\n");
    write("sibling.txt", "leave intact");
    git("init"); git("add", "."); git("-c","user.name=Fixture","-c","user.email=fixture@example.invalid","commit","-m","baseline");
    const base = snapshot("before","apps/web");
    assert.equal(base.app, "apps/web");
    assert.equal(base.schemaVersion, 1);
    mkdirSync(join(root,"apps/web/.output"));
    write("apps/web/.output/not-application-source", "ignored");
    assert.deepEqual(snapshot("before","apps/web").files,base.files);
    write("not-tracked","new ignored file");
    assert.throws(()=>snapshot("before","apps/web"), /unexpected or mode-changed path/);
    rmSync(join(root,"not-tracked"));
    symlinkSync("page.tsx",join(root,"apps/web/not-tracked"));
    assert.throws(()=>snapshot("before","apps/web"), /non-regular/);
    rmSync(join(root,"apps/web/not-tracked"));
    write("apps/web/page.tsx","edited\r\n");
    assert.throws(()=>snapshot("before","apps/web"), /worktree bytes differ/);
    const after = snapshot("after","apps/web",base.baseCommit);
    assert.notEqual(after.files[1].sha256, base.files[1].sha256);
    assert.deepEqual(after.files.filter((f: {path:string})=>f.path.endsWith("sibling.txt")),
      base.files.filter((f: {path:string})=>f.path.endsWith("sibling.txt")));
  } finally {rmSync(root,{recursive:true,force:true});}
});
