import { test } from "node:test";
import assert from "node:assert/strict";
import { manifest, migrate, outputOf } from "./harness.ts";

test("boundary imports check conditional exports and the server-only dependency closure", async () => {
  const app = {
    ".gitignore": "node_modules/\n",
    "app/intl/page.tsx": `export default () => <h1>Intl</h1>`,
    "app/intl/not-found.tsx": `import { getLocale } from "next-intl/server"; export default function Missing() { return <p>{getLocale.name}</p>; }`,
    "node_modules/.pnpm/next-intl@4.16.3/node_modules/next-intl/package.json": JSON.stringify({
      name: "next-intl", exports: { "./server": { "react-server": "./server.js", default: "./browser.js" } },
    }),
    "app/database/page.tsx": `export default () => <h1>Database</h1>`,
    "app/database/not-found.tsx": `import { PrismaClient } from "@prisma/client"; export default function Missing() { return <p>{PrismaClient.name}</p>; }`,
    "app/data/page.tsx": `export default () => <h1>Data</h1>`,
    "app/data/not-found.tsx": `import { Show } from "./show"; export default function Missing() { return <Show />; }`,
    "app/data/show.tsx": `import "shared"; export const Show = () => <p>Data</p>;`,
    "package.json": manifest({ dependencies: { next: "16.2.0", shared: "1.0.0" } }),
    "package-lock.json": JSON.stringify({
      lockfileVersion: 3,
      packages: {
        "": { name: "app", dependencies: { next: "16.2.0", shared: "1.0.0" } },
        "node_modules/shared": { version: "1.0.0", dependencies: { "data-server": "1.0.0" } },
        "node_modules/data-server": { version: "1.0.0", dependencies: { "server-only": "0.0.1" } },
        "node_modules/server-only": { version: "0.0.1" },
      },
    }),
    "app/unknown/page.tsx": `export default () => <h1>Unknown</h1>`,
    "app/unknown/not-found.tsx": `import "mystery-ui"; import type { Type } from "ignore-types"; import { useState } from "react"; export default function Missing() { return <p>{useState.name}</p>; }`,
  };
  const out = await migrate(app);
  for (const path of ["intl", "database", "data"])
    assert.doesNotMatch(out[`src/routes/${path}/index.tsx`]!, /notFoundComponent/, path);
  assert.match(out["src/routes/unknown/index.tsx"]!, /notFoundComponent/);
  const { flagged } = await outputOf(app);
  for (const [file, specifier] of [
    ["app/intl/not-found.tsx", "next-intl/server"],
    ["app/database/not-found.tsx", "@prisma/client"],
    ["app/data/not-found.tsx", "shared"],
  ]) {
    assert.ok(flagged.some(flag => flag.file === file && flag.why.includes(`${specifier} (server-only)`)), specifier);
  }
  const unknown = flagged.filter(flag => flag.why.includes("unverified package import in a browser boundary"));
  assert.equal(unknown.length, 1);
  assert.match(unknown[0]!.why, /mystery-ui/);
});
