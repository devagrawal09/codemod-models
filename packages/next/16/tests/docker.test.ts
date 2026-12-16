import { test } from "node:test";
import assert from "node:assert/strict";
import { docker } from "@codemod-models/docker-1";
import { nextImage, leftInImage } from "../src/docker.ts";

const d = docker();

test("standalone recipes with variable-dependent paths are left alone and flagged", () => {
  const image = nextImage("Dockerfile", d.read(`FROM node:22 AS base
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
  const image = nextImage("Dockerfile", d.read(`FROM node:22 AS other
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
  const image = nextImage("Dockerfile", d.read(raw), ".")!;
  assert.equal(image.standalone, false);
  assert.deepEqual(leftInImage(image, d.rewrite("Dockerfile", image.dockerfile, [])).map(f => f.line), [5]);
  const recipe = nextImage("Dockerfile", d.read(`${raw}
FROM node:22
COPY --from=build /repo/.next/standalone ./
RUN mkdir -p .next/cache && echo other-side-effect
run mkdir -p .next/cache
CMD node server.js
`), ".")!.servers[0]!;
  assert.deepEqual(recipe.extras.map(i => i.text), ["run mkdir -p .next/cache"]);
});
