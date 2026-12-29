import { test } from "node:test";
import assert from "node:assert/strict";
import { docker } from "@codemod-models/docker-1";
import { getNextImage, leftInImage } from "../src/docker.ts";

const d = docker();

test("standalone recipes with variable-dependent paths are left alone and flagged", () => {
  const image = getNextImage("Dockerfile", d.read(`FROM node:22 AS base
WORKDIR /srv
WORKDIR $HOME/app
FROM base AS runtime
COPY --from=build /repo/.next/standalone ./
CMD node server.js
FROM node:22 AS other
COPY --from=build /repo/.next/standalone $DEPLOYMENT/
CMD node server.js
FROM base AS reset
WORKDIR /server
COPY --from=build /repo/.next/standalone ./
CMD node server.js
`), ".")!;
  assert.deepEqual(image.servers.map(recipe => recipe.stage.name), ["reset"]);
  assert.deepEqual(leftInImage(image, d.rewrite("Dockerfile", image.dockerfile, [])).filter(f => /variable-dependent/.test(f.why)).map(f => f.line), [5, 8]);
});

test("do not infer standalone recipes from suffixes or rewrite ambiguous copies and commands", () => {
  const image = getNextImage("Dockerfile", d.read(`FROM node:22 AS other
COPY --from=build /repo/notapps/web/.next/standalone ./
CMD node server.js
FROM node:22 AS duplicate
COPY --from=build /repo/apps/web/.next/standalone ./
COPY --from=build /repo/apps/web/.next/standalone ./backup
CMD node apps/web/server.js
FROM node:22 AS custom
COPY --from=build /repo/apps/web/.next/standalone ./
CMD node other-server.js
`), "apps/web")!;
  assert.deepEqual(image.servers, []);
  const flags = leftInImage(image, d.rewrite("Dockerfile", image.dockerfile, []));
  assert.deepEqual(flags.filter(f => /more than once/.test(f.why)).map(f => f.line), [5, 6]);
  assert.deepEqual(flags.filter(f => /recognized command/.test(f.why)).map(f => f.line), [9]);
});

test("Docker leftovers exclude heredoc bodies and preserve mixed shell instructions", () => {
  const raw = `FROM node:22 AS runtime
RUN <<'EOF'
COPY --from=build /example/.next/standalone ./
EOF
CMD npm exec next start
`;
  const image = getNextImage("Dockerfile", d.read(raw), ".")!;
  assert.equal(image.standalone, false);
  assert.deepEqual(leftInImage(image, d.rewrite("Dockerfile", image.dockerfile, [])).map(f => f.line), [5]);
  const recipe = getNextImage("Dockerfile", d.read(`${raw}
FROM node:22
COPY --from=build /repo/.next/standalone ./
RUN mkdir -p .next/cache && echo other-side-effect
run mkdir -p .next/cache
CMD node server.js
`), ".")!.servers[0]!;
  assert.deepEqual(recipe.extras.map(i => i.text), ["run mkdir -p .next/cache"]);
});

// The Sol review: migrating apps/web deleted a cache-only RUN for /app/otherapps/web/.next/cache (a
// suffix match), and kept `mkdir -p .next/cache` under WORKDIR /app/apps/web (no WORKDIR resolution).
test("the cache directory is matched as a whole path in the image, relative paths against their WORKDIR", () => {
  const recipe = (body: string) => getNextImage("Dockerfile", d.read(`FROM node:22
WORKDIR /app
COPY --from=build /repo/apps/web/.next/standalone ./
${body}
CMD node apps/web/server.js
`), "apps/web")!.servers[0]?.extras.map((i) => i.text.replace(/\s+/g, " ")) ?? "stage left as it is";
  assert.deepEqual(recipe("RUN mkdir -p /app/otherapps/web/.next/cache"), [], "another app's path that ends the same way");
  assert.deepEqual(recipe("RUN mkdir -p /app/apps/web/.next/cache"), ["RUN mkdir -p /app/apps/web/.next/cache"]);
  assert.deepEqual(recipe("WORKDIR /app/apps/web\nRUN mkdir -p .next/cache && chown nextjs .next/cache"), ["RUN mkdir -p .next/cache && chown nextjs .next/cache"]);
  assert.deepEqual(recipe("WORKDIR /srv\nRUN mkdir -p .next/cache"), [], "a WORKDIR where the app isn't");
  // A WORKDIR a variable decides: the whole stage is left as it is, and flagged.
  assert.equal(recipe("ARG DIR\nWORKDIR $DIR\nRUN mkdir -p .next/cache"), "stage left as it is");
  assert.deepEqual(recipe("RUN mkdir -p $APP/.next/cache"), [], "a path a variable decides");
  assert.deepEqual(recipe("COPY --from=build /repo/apps/web/.next/static ./apps/web/.next/static"), ["COPY --from=build /repo/apps/web/.next/static ./apps/web/.next/static"]);
  assert.deepEqual(recipe("COPY --from=build /repo/otherapps/web/.next/static ./x"), [], "another app's static files");
});

// the fixture's Dockerfile made the cache directory and chowned it in one RUN; it stayed and was flagged.
test("the image cache directory made and chowned in one RUN is a standalone extra; one that does more is not", () => {
  const recipe = getNextImage("Dockerfile", d.read(`FROM node:22
WORKDIR /app
COPY --from=build /repo/apps/web/.next/standalone ./
RUN mkdir -p apps/web/.next/cache && chown -R nextjs:nodejs apps/web/.next/cache
RUN mkdir apps/web/.next && \\
    chown nextjs:nodejs apps/web/.next
RUN mkdir -p apps/web/.next/cache && chown nextjs apps/web/.next/cache && rm -rf /tmp/x
RUN mkdir -p apps/other/.next/cache
CMD node apps/web/server.js
`), "apps/web")!.servers[0]!;
  // The reader joins continuation lines.
  assert.deepEqual(recipe.extras.map(i => i.text.replace(/\s+/g, " ")), [
    "RUN mkdir -p apps/web/.next/cache && chown -R nextjs:nodejs apps/web/.next/cache",
    "RUN mkdir apps/web/.next && chown nextjs:nodejs apps/web/.next",
  ]);
});
