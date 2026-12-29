import assert from "node:assert/strict";
import { test } from "node:test";
import { migrate, outputOf } from "./harness.ts";

test("an unhandled miss uses the Next default fallback without replacing an authored boundary", async () => {
  const fallback = await migrate({});
  assert.match(fallback["src/routes/__root.tsx"]!, /import NotFound from "\.\.\/start\/default-not-found";[\s\S]*notFoundComponent: NotFound,/);
  assert.match(fallback["src/start/default-not-found.tsx"]!, /This page could not be found\./);

  const authored = await migrate({
    "app/not-found.tsx": `export default function Missing() { return <h1>Visit the map</h1>; }\n`,
  });
  assert.match(authored["src/routes/__root.tsx"]!, /import NotFound from "\.\.\/\.\.\/app\/not-found";[\s\S]*notFoundComponent: NotFound,/);
  assert.doesNotMatch(authored["src/routes/__root.tsx"]!, /default-not-found/);
});

test("a global-not-found file is flagged separately from the root fallback", async () => {
  const boundary = `export default function Missing() { return <html><body>gone</body></html>; }\n`;
  const { flagged } = await outputOf({ "app/global-not-found.tsx": boundary, "next.config.ts": `export default { experimental: { globalNotFound: true } };\n` });
  assert.ok(flagged.some(({ file, why }) => file === "app/global-not-found.tsx" && /isn't migrated/.test(why)), JSON.stringify(flagged));
  const near = await outputOf({ "components/global-not-found.tsx": boundary });
  assert.ok(!near.flagged.some(({ why }) => /global-not-found isn't migrated/.test(why)));
});
