import assert from "node:assert/strict";
import { test } from "node:test";
import { fixtureApp, runFixture } from "./harness.ts";

async function run(config: string, other: Record<string, string> = {}) {
  const result = await runFixture(fixtureApp({ "next.config.ts": config, ...other }));
  assert.equal(result.status, "succeeded", result.error ?? result.steps.find((step) => step.error)?.error);
  const { flagged, dropped, unknown } = result.output as {
    flagged: { file: string; line: number; why: string }[];
    dropped: { key: string; why: string }[];
    unknown: string[];
  };
  return { config: result.changes!["app.config.ts"]!, flagged, dropped, unknown, changes: result.changes! };
}

const settings = {
  rewrites: (tag: string) => `async rewrites() { return [{ source: "/${tag}-rewrite", destination: "/" }]; }`,
  redirects: (tag: string) => `async redirects() { return [{ source: "/${tag}-login", destination: "/", permanent: false }]; }`,
  headers: (tag: string) => `async headers() { return [{ source: "/", headers: [{ key: "X-Test-Policy", value: "${tag}-policy" }] }]; }`,
  basePath: (tag: string) => `basePath: "/${tag}-base"`,
  trailingSlash: (tag: string) => `trailingSlash: ${tag === "new"}`,
  assetPrefix: (tag: string) => `assetPrefix: "/${tag}-assets"`,
  images: (tag: string) => `images: { unoptimized: ${tag === "new"} }`,
  env: (tag: string) => `env: { CONFIG_LABEL: "${tag}-env" }`,
};
const members = (tag: string) => Object.values(settings).map((render) => render(tag)).join(",\n");

test("an unread later spread leaves unproven fallbacks and names the security risks", async () => {
  const { config, flagged, dropped, changes } = await run(`function choose() { throw new Error("do not run this"); }
const overrides = choose();
export default {
${members("old")},
  ...overrides,
};`);
  assert.match(config, /old-rewrite/);
  assert.match(config, /old-login/);
  assert.match(config, /old-policy/);
  assert.match(config, /old-base/);
  assert.match(config, /old-env/);
  assert.match(config, /settings below may have been replaced/);
  assert.doesNotMatch(config, /\bchoose\(\);/);
  assert.ok(dropped.some(({ key }) => key === "images"));
  const flag = flagged.find(({ why }) => why.includes("...overrides") && /security headers/i.test(why));
  assert.ok(flag, JSON.stringify(flagged));
  for (const key of Object.keys(settings)) assert.match(flag.why, new RegExp(`\\b${key}\\b`));
  assert.match(flag.why, /login redirects.*missing/i);
  assert.match(flag.why, /\.next\/routes-manifest\.json with app\.config\.ts/);
  const report = JSON.parse(changes["src/start/report.json"]!);
  const issue = report.issues.find((entry: { id: string }) => entry.id === "next-config-spread");
  assert.equal(issue?.severity, "changes-behavior");
  assert.match(issue.done, /\.\.\.overrides.*security headers.*login redirects/is);
  const markdown = changes["src/start/REPORT.md"]!;
  assert.match(markdown, /\.\.\.overrides/);
  assert.match(markdown, /Security headers may be missing or wrong/i);
  assert.match(markdown, /Login redirects may be missing or wrong/i);
  assert.match(markdown, /\.next\/routes-manifest\.json/);
  assert.doesNotMatch(markdown, /old-policy|old-login|do not run this/);
});

test("explicit settings after an opaque spread still win", async () => {
  const { config, flagged } = await run(`import pkg from "config-package";
export default {
  ...pkg,
${members("new")},
};`);
  assert.doesNotMatch(config, /config-package/);
  assert.match(config, /new-rewrite/);
  assert.match(config, /new-login/);
  assert.match(config, /new-policy/);
  assert.match(config, /new-base/);
  assert.match(config, /trailingSlash:\s*true/);
  assert.match(config, /new-env/);
  const flag = flagged.find(({ why }) => why.includes("...pkg"));
  assert.ok(flag);
  assert.doesNotMatch(flag.why, /security headers|login redirects/);
});

test("relative, index, and tsconfig import targets carry the winning settings", async () => {
  for (const [request, file] of [
    ["./overrides.ts", "overrides.ts"],
    ["./overrides", "overrides.ts"],
    ["./folder", "folder/index.ts"],
    ["@/overrides", "config/overrides.ts"],
  ] as const) {
    const { config, flagged, dropped, unknown } = await run(`import overrides from "${request}";
export default {
${members("old")},
  ...overrides,
};`, {
      [file]: `const defaults = { ${members("new")} };
export default { ...defaults };`,
      "tsconfig.json": JSON.stringify({ compilerOptions: { paths: { "@/*": ["./config/*"] } } }),
    });
    assert.doesNotMatch(config, /old-(?:rewrite|login|policy|base|env)|trailingSlash:\s*false/, request);
    for (const [key, marker] of Object.entries({
      rewrites: "new-rewrite", redirects: "new-login", headers: "new-policy",
      basePath: "new-base", trailingSlash: "true", env: "new-env",
    })) assert.match(config, new RegExp(`${key}[\\s\\S]*?(?:overrides|${marker})`), request);
    assert.match(config, /overrides|new-rewrite/, request);
    assert.ok(!flagged.some(({ why }) => /spread options are not evaluated|security headers/i.test(why)), JSON.stringify(flagged));
    assert.ok(dropped.some(({ key }) => key === "images"), request);
    assert.ok(unknown.includes("assetPrefix"), request);
  }
});

test("two readable spreads use each last key and keep earlier keys not replaced", async () => {
  const { config, flagged } = await run(`import first from "./first.ts";
const second = { ...{ ${settings.headers("new")} }, ${settings.rewrites("new")} };
export default { ...first, ...second };`, {
    "first.ts": `export default { ${members("old")} };`,
  });
  assert.match(config, /rewrites: second\["rewrites"\]/);
  assert.match(config, /headers: second\["headers"\]/);
  assert.match(config, /redirects.*(?:first|old-login)/);
  assert.doesNotMatch(config, /old-rewrite|old-policy/);
  assert.ok(!flagged.some(({ why }) => /spread options are not evaluated/.test(why)), JSON.stringify(flagged));
});

test("an explicit setting after a readable spread wins for every carried setting", async () => {
  const { config, flagged, dropped, unknown } = await run(`import overrides from "./overrides.mjs";
export default {
  ...overrides,
${members("new")},
};`, { "overrides.mjs": `export default { ${members("old")} };` });
  assert.doesNotMatch(config, /overrides|old-/);
  for (const key of ["rewrites", "redirects", "headers", "basePath", "trailingSlash", "env"] as const)
    assert.ok(config.includes(settings[key]("new")), key);
  assert.ok(!flagged.some(({ why }) => why.startsWith("Unread next.config ")), JSON.stringify(flagged));
  assert.ok(dropped.some(({ key }) => key === "images"));
  assert.ok(unknown.includes("assetPrefix"));
});

test("a conditional spread only puts keys its branches can supply in doubt", async () => {
  const { config, flagged } = await run(`const override = process.env.ON ? { basePath: "/maybe" } : { trailingSlash: true };
export default {
  ${settings.headers("old")},
  ${settings.redirects("old")},
  ${settings.basePath("old")},
  ...override,
};`);
  assert.match(config, /old-policy/);
  assert.match(config, /old-login/);
  assert.doesNotMatch(config, /"\/maybe"/);
  const flag = flagged.find(({ why }) => why.includes("...override"));
  assert.match(flag?.why ?? "", /may set or replace basePath, trailingSlash\./);
  assert.doesNotMatch(flag!.why, /security headers|login redirects/i);
});

test("an unread inner layer doesn't hide explicit members of an inline spread", async () => {
  const { config, flagged } = await run(`function read() { throw new Error("not a config value"); }
export default {
  ...{
    ...read(),
    ${settings.headers("new")},
    ${settings.redirects("old")},
    ...(process.env.ON ? { basePath: "/maybe" } : {}),
  },
};`);
  assert.match(config, /new-policy/);
  assert.match(config, /old-login/);
  assert.doesNotMatch(config, /\/maybe/);
  const flag = flagged.find(({ why }) => why.includes("...read()"));
  assert.equal(flag?.line, 4);
  assert.doesNotMatch(flag?.why ?? "", /Security headers|Login redirects/);
});

test("a named local keeps its visible methods without executing discarded spreads", async () => {
  const { config, flagged } = await run(`function read() { throw new Error("do not load"); }
const rules = {
  ...read(),
  ${settings.headers("new")},
  ...(process.env.ON ? { basePath: "/maybe" } : {}),
};
export default { ...rules };`);
  assert.match(config, /headers: rules\["headers"\]/);
  assert.match(config, /new-policy/);
  assert.doesNotMatch(config, /\.\.\.read|\/maybe/);
  assert.ok(flagged.some(({ why }) => why.includes("...read()") && why.includes("Login redirects may be missing")));
  assert.ok(!flagged.some(({ why }) => why.includes("Security headers may be missing")));
});

test("a side-effect import can mutate another module's const export", async () => {
  for (const [trigger, patch] of [
    [`import "./patch.ts";`, `rules.headers = async () => [];`],
    [`import { harden } from "./patch.ts";\nharden();`, `export function harden() { rules.headers = async () => []; }`],
  ]) {
    const { config, flagged } = await run(`import rules from "./rules.ts";
${trigger}
export default { ${settings.headers("old")}, ...rules };`, {
      "rules.ts": `export default { ${settings.basePath("new")} };`,
      "patch.ts": `import rules from "./rules.ts"; ${patch}`,
    });
    assert.match(config, /old-policy/);
    assert.doesNotMatch(config, /rules\["basePath"\]/);
    assert.ok(flagged.some(({ why }) => why.includes("...rules") && why.includes("Security headers may be missing")));
  }
});

test("a config factory can spread a plain const declared inside it", async () => {
  const { config, flagged } = await run(`export default () => {
  const local = { ${settings.headers("new")} };
  return { ${settings.headers("old")}, ...local };
};`);
  assert.match(config, /headers: local\["headers"\]/);
  assert.doesNotMatch(config, /old-policy/);
  assert.ok(!flagged.some(({ why }) => why.startsWith("Unread next.config ")));
});

test("a spread winner that reads a dropped setting through this flags the risk at its source", async () => {
  const { config, flagged } = await run(`import rules from "./rules.ts";
export default { ...rules };`, {
    "rules.ts": `export default {
  poweredByHeader: false,
  async headers() { return this.poweredByHeader === false ? [{ source: "/", headers: [{ key: "X-Frame-Options", value: "DENY" }] }] : []; },
};`,
  });
  assert.match(config, /headers: rules\["headers"\]/);
  assert.ok(flagged.some(({ file, line, why }) => file === "rules.ts" && line === 3 && why.includes("Security headers may be missing")));
});

test("a literal computed key narrows the warning but does not replace a fallback", async () => {
  const { config, flagged, changes } = await run(`export default {
  ${settings.headers("old")},
  ...{ ["headers"]: async () => [] },
  ...{ ["PRIVATE_TOKEN_MARKER"]: 1 },
};`);
  assert.match(config, /old-policy/);
  assert.ok(flagged.some(({ line, why }) => line === 3 && why.includes("may set or replace headers.")));
  assert.ok(flagged.some(({ line, why }) => line === 4 && why.includes("may set or replace other settings.")));
  assert.doesNotMatch(changes["src/start/report.json"]!, /PRIVATE_TOKEN_MARKER/);
  assert.doesNotMatch(changes["src/start/REPORT.md"]!, /PRIVATE_TOKEN_MARKER/);
});

test("an ambiguous import and a module with an initializer call stay unverified", async () => {
  const source = `import rules from "./rules";
export default { ${settings.headers("old")}, ...rules };`;
  for (const other of [
    {
      "rules.ts": `export default { ${settings.headers("new")} };`,
      "rules/index.ts": `export default { ${settings.headers("new")} };`,
    },
    {
      "rules.ts": `const secret = load("must-not-reach-the-report");
export default { ${settings.headers("new")}, env: secret };`,
    },
  ]) {
    const { config, flagged, changes } = await run(source, other as Record<string, string>);
    assert.match(config, /old-policy/);
    assert.doesNotMatch(config, /from "\.\/rules/);
    assert.ok(flagged.some(({ why }) => why.includes("...rules") && /Security headers may be missing/.test(why)));
    assert.doesNotMatch(changes["src/start/report.json"]!, /must-not-reach-the-report/);
  }
});

test("without a spread the writer still emits the original projection", async () => {
  const { config } = await run(`export default { typedRoutes: true, basePath: "/base", images: { unoptimized: true } };`);
  assert.equal(config, `export default {\n  basePath: "/base",\n};`);
});

test("a computed spread member and a conditional spread are not guesses", async () => {
  for (const spread of [
    `...{ [process.env.KEY ?? "headers"]: [] }`,
    `...(process.env.ON ? { ${settings.headers("new")} } : {})`,
  ]) {
    const { config, flagged } = await run(`export default {
  ${settings.headers("old")},
  ${spread},
  ${settings.rewrites("new")},
};`);
    assert.match(config, /old-policy/);
    assert.doesNotMatch(config, /new-policy/);
    assert.match(config, /new-rewrite/);
    assert.ok(flagged.some(({ line, why }) => line === 3 && /^Unread next\.config (?:spread|computed key)/.test(why) &&
      /security headers.*missing/i.test(why)), JSON.stringify(flagged));
  }
});
