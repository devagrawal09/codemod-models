// Compare the actual production document, including duplicates and missing
// directives. A synthetic metadata object alone doesn't exercise route wiring.
import assert from "node:assert/strict";
import { cpSync, mkdtempSync, rmSync, writeFileSync } from "node:fs";
import { tmpdir } from "node:os";
import { join } from "node:path";
import { JSDOM } from "jsdom";
import { buildMigrated, buildNext, request, run, withBuiltServer } from "./built-fixture.mjs";

const root = mkdtempSync(join(tmpdir(), "metadata-policy-"));
const defaults = ["noindex, nofollow", "noindex, nofollow, max-snippet:10"];
const expected = {
  inherit: ["origin", ...defaults],
  "page-referrer": ["no-referrer", ...defaults],
  override: ["same-origin", "index, follow", "index, nofollow, max-snippet:25"],
  reset: [null, null, null],
  async: ["strict-origin", "noindex, follow", "index, follow, max-image-preview:large"],
  "static-dynamic": ["no-referrer", ...defaults],
};

try {
  for (const framework of ["next", "start"]) {
    const dir = join(root, framework);
    cpSync(new URL("../fixtures/metadata-policy/", import.meta.url), dir, { recursive: true });
    writeFileSync(join(dir, "package.json"), JSON.stringify({
      name: "metadata-policy", private: true,
      scripts: { build: "next build", dev: "next dev", start: "next start" },
      dependencies: { next: "16.2.0", react: "19.2.0", "react-dom": "19.2.0" },
      devDependencies: { typescript: "5.9.3", "@types/node": "^24", "@types/react": "19.2.7", "@types/react-dom": "19.2.3" },
    }));
    writeFileSync(join(dir, "tsconfig.json"), JSON.stringify({
      compilerOptions: {
        target: "ES2020", lib: ["dom", "dom.iterable", "esnext"], skipLibCheck: true, strict: true,
        noEmit: true, esModuleInterop: true, module: "esnext", moduleResolution: "bundler", jsx: "react-jsx",
      },
      include: ["**/*.ts", "**/*.tsx"], exclude: ["node_modules"],
    }));
    if (framework === "next") buildNext(dir);
    else {
      run(dir, "npm", ["install", "--no-audit", "--no-fund"]);
      buildMigrated(dir);
    }
    run(dir, process.execPath, ["node_modules/typescript/bin/tsc", "--noEmit"]);
    await withBuiltServer(dir, { framework, ready: "/inherit" }, async origin => {
      for (const [name, policy] of Object.entries(expected)) {
        const path = name === "static-dynamic" ? "/static/example" : `/${name}`;
        const { status, body } = await request(origin, path, { headers: { "user-agent": "Googlebot/2.1" } });
        assert.equal(status, 200, `${framework} ${path}`);
        const doc = new JSDOM(body).window.document;
        assert.ok(doc.querySelector(`[data-case="${name}"][data-lookalike="not-a-policy"]`));
        const values = key => Array.from(doc.querySelectorAll(`meta[name="${key}"]`), tag => tag.content);
        assert.deepEqual(["referrer", "robots", "googlebot"].map(values), policy.map(value => value ? [value] : []), `${framework} ${path}`);
        assert.deepEqual(values("viewport"), [name === "async" ? "width=640, initial-scale=2" : "width=device-width, initial-scale=1"]);
        assert.deepEqual(values("theme-color"), name === "async" ? ["#123456"] : []);
        console.log(framework, path, "production policy matched");
      }
    });
  }
} finally {
  rmSync(root, { recursive: true, force: true });
}
