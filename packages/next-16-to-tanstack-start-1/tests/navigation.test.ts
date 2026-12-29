import assert from "node:assert/strict";
import { test } from "node:test";

import { migrate, outputOf } from "./harness.ts";

const PAGE = `export default function Page() {\n  return <h1>Page</h1>;\n}\n`;
/** Pages at /login, /automations and /automations/[ruleId], beside the harness's home page. */
/** vitest as an installed package, so a test file's imports all resolve. */
const VITEST = { "node_modules/vitest/package.json": `{ "name": "vitest", "version": "4.0.0" }` };
const ROUTES = {
  "app/login/page.tsx": PAGE,
  "app/automations/page.tsx": PAGE,
  "app/automations/[ruleId]/page.tsx": PAGE,
};

test("a link to a page route becomes TanStack Router's Link with to and params", async () => {
  const out = await migrate({
    ...ROUTES,
    "components/nav.tsx": `import Link from "next/link";

export function Nav({ rule }: { rule: { id: string } }) {
  return (
    <nav>
      <Link href="/login" className="item">Log in</Link>
      <Link href={\`/automations/\${rule.id}\`} replace scroll={false} prefetch={false} />
    </nav>
  );
}
`,
  });
  assert.equal(
    out["components/nav.tsx"],
    `import { Link } from "@tanstack/react-router";

export function Nav({ rule }: { rule: { id: string } }) {
  return (
    <nav>
      <Link to="/login" className="item">Log in</Link>
      <Link to="/automations/$ruleId" params={{ ruleId: String(rule.id) }} replace resetScroll={false} preload={false} />
    </nav>
  );
}
`,
  );
});

test("a link whose URL isn't shown to be a page keeps the stand-in, as NextLink beside native links", async () => {
  const out = await migrate({
    ...ROUTES,
    "components/nav.tsx": `import Link from "next/link";

export function Nav({ href, id }: { href: string; id: number }) {
  return (
    <nav>
      <Link href="/automations">All</Link>
      <Link href={href}>There</Link>
      <Link href="/login?next=/automations">Log in</Link>
      <Link href={\`/automations/\${id}\`}>One</Link>
    </nav>
  );
}
`,
  });
  assert.equal(
    out["components/nav.tsx"],
    `import NextLink from "../src/start/next/link";
import { Link } from "@tanstack/react-router";

export function Nav({ href, id }: { href: string; id: number }) {
  return (
    <nav>
      <Link to="/automations">All</Link>
      <NextLink href={href}>There</NextLink>
      <NextLink href="/login?next=/automations">Log in</NextLink>
      <Link to="/automations/$ruleId" params={{ ruleId: String(id) }}>One</Link>
    </nav>
  );
}
`,
  );
});

test("a URL read through a const becomes to and params when every read of the const does, and the const goes", async () => {
  const out = await migrate({
    ...ROUTES,
    "components/rule.tsx": `import Link from "next/link";

export function Rule({ rule }: { rule: { id: string } }) {
  const href = \`/automations/\${encodeURIComponent(rule.id)}\`;
  return <Link href={href}>{rule.id}</Link>;
}

export function Copyable({ rule }: { rule: { id: string } }) {
  const href = \`/automations/\${rule.id}\`;
  return <Link href={href} onClick={() => navigator.clipboard.writeText(href)}>{rule.id}</Link>;
}
`,
  });
  assert.equal(
    out["components/rule.tsx"],
    `import NextLink from "../src/start/next/link";
import { Link } from "@tanstack/react-router";

export function Rule({ rule }: { rule: { id: string } }) {
  return <Link to="/automations/$ruleId" params={{ ruleId: String(rule.id) }}>{rule.id}</Link>;
}

export function Copyable({ rule }: { rule: { id: string } }) {
  const href = \`/automations/\${rule.id}\`;
  return <NextLink href={href} onClick={() => navigator.clipboard.writeText(href)}>{rule.id}</NextLink>;
}
`,
  );
});

test("a router used only to push and replace becomes useNavigate, typed where the URL is a page route", async () => {
  const out = await migrate({
    ...ROUTES,
    "components/actions.tsx": `"use client";
import { useCallback } from "react";
import { useRouter } from "next/navigation";

export function Actions({ rule, next }: { rule: { id: string }; next: string }) {
  const router = useRouter();
  const open = useCallback(() => {
    router.push(\`/automations/\${rule.id}\`);
  }, [router, rule.id]);
  return (
    <>
      <button onClick={open}>Open</button>
      <button onClick={() => router.replace("/login", { scroll: false })}>Log in</button>
      <button onClick={() => void router.push(next)}>Next</button>
    </>
  );
}
`,
  });
  assert.equal(
    out["components/actions.tsx"],
    `"use client";
import { useCallback } from "react";
import { useNavigate } from "@tanstack/react-router";

export function Actions({ rule, next }: { rule: { id: string }; next: string }) {
  const navigate = useNavigate();
  const open = useCallback(() => {
    void navigate({ to: "/automations/$ruleId", params: { ruleId: String(rule.id) } });
  }, [navigate, rule.id]);
  return (
    <>
      <button onClick={open}>Open</button>
      <button onClick={() => void navigate({ to: "/login", replace: true, resetScroll: false })}>Log in</button>
      <button onClick={() => void navigate({ href: next })}>Next</button>
    </>
  );
}
`,
  );
});

test("a router that also refreshes or goes back becomes TanStack Router's useRouter", async () => {
  const out = await migrate({
    ...ROUTES,
    "components/toolbar.tsx": `"use client";
import { usePathname, useRouter } from "next/navigation";

export function Toolbar() {
  const router = useRouter();
  const pathname = usePathname();
  return (
    <>
      <button onClick={() => router.refresh()}>Reload {pathname}</button>
      <button onClick={() => router.back()}>Back</button>
      <button onClick={() => router.push("/automations")}>All</button>
    </>
  );
}
`,
  });
  assert.equal(
    out["components/toolbar.tsx"],
    `"use client";
import { usePathname } from "../src/start/next/navigation";
import { useRouter } from "@tanstack/react-router";
import { refreshVisiblePage } from "../src/start/shallow-history";

export function Toolbar() {
  const router = useRouter();
  const pathname = usePathname();
  return (
    <>
      <button onClick={() => void refreshVisiblePage(router)}>Reload {pathname}</button>
      <button onClick={() => router.history.back()}>Back</button>
      <button onClick={() => void router.navigate({ to: "/automations" })}>All</button>
    </>
  );
}
`,
  );
});

test("a router passed on as a value keeps the stand-in", async () => {
  const source = `"use client";
import { useRouter } from "next/navigation";
import { track } from "./track";

export function Tracked() {
  const router = useRouter();
  track(router);
  return <button onClick={() => router.push("/login")}>Log in</button>;
}
`;
  const out = await migrate({ ...ROUTES, "components/tracked.tsx": source, "components/track.ts": `export const track = (value: unknown) => value;\n` });
  assert.equal(out["components/tracked.tsx"], source.replace("next/navigation", "../src/start/next/navigation"));
});

test("notFound() and redirect() statements throw TanStack Router's values", async () => {
  const out = await migrate({
    ...ROUTES,
    "lib/guard.ts": `import { notFound, redirect } from "next/navigation";

export function guard(user: { id: string } | null, rule: { id: string } | undefined, next: string) {
  if (!user) redirect("/login");
  if (next) return redirect(next);
  if (!rule) notFound();
  return rule;
}
`,
  });
  assert.equal(
    out["lib/guard.ts"],
    `import { notFound, redirect } from "@tanstack/react-router";

export function guard(user: { id: string } | null, rule: { id: string } | undefined, next: string) {
  if (!user) throw redirect({ to: "/login" });
  if (next) throw redirect({ href: next });
  if (!rule) throw notFound();
  return rule;
}
`,
  );
});

test("a redirect to a template that builds the whole path keeps it a path, not a route param", async () => {
  const out = await migrate({
    "app/[locale]/page.tsx": PAGE,
    "app/automations/[ruleId]/page.tsx": PAGE,
    "lib/guard.ts": `import { redirect } from "next/navigation";

const paths = { profile: "settings/profile" };

export function guard(mode: string, rule: { id: string }) {
  if (mode === "whole") redirect(\`/\${paths.profile}\`);
  if (mode === "segment") redirect(\`/automations/\${rule.id}\`);
}
`,
  });
  assert.equal(
    out["lib/guard.ts"],
    `import { redirect } from "@tanstack/react-router";

const paths = { profile: "settings/profile" };

export function guard(mode: string, rule: { id: string }) {
  if (mode === "whole") throw redirect({ href: \`/\${paths.profile}\` });
  if (mode === "segment") throw redirect({ to: "/automations/$ruleId", params: { ruleId: String(rule.id) } });
}
`,
  );
});

test("notFound() inside an expression keeps the stand-in for the module", async () => {
  const source = `import { notFound } from "next/navigation";

export const required = <T,>(value: T | null): T => value ?? notFound();
export function check(ok: boolean) {
  if (!ok) notFound();
}
`;
  const out = await migrate({ ...ROUTES, "lib/required.tsx": source });
  assert.equal(out["lib/required.tsx"], source.replace("next/navigation", "../src/start/next/navigation"));
});

test("a module a test loads with next/navigation mocked keeps the stand-in, so the mock still reaches it", async () => {
  const component = `"use client";
import { useRouter } from "next/navigation";

export function Open() {
  const router = useRouter();
  return <button onClick={() => router.push("/login")}>Open</button>;
}
`;
  const out = await migrate({
    ...ROUTES,
    ...VITEST,
    "components/open.tsx": component,
    "components/open.test.tsx": `import { expect, it, vi } from "vitest";
import { Open } from "./open";

const push = vi.fn();
vi.mock("next/navigation", () => ({ useRouter: () => ({ push }) }));

it("opens", () => {
  expect(Open).toBeDefined();
});
`,
  });
  assert.equal(out["components/open.tsx"], component.replace("next/navigation", "../src/start/next/navigation"));
  assert.match(out["components/open.test.tsx"]!, /vi\.mock\("\.\.\/src\/start\/next\/navigation"/);
});

test("a link in a module a test loads keeps the stand-in, which renders without a router", async () => {
  const component = `import Link from "next/link";\n\nexport const Home = () => <Link href="/login">Log in</Link>;\n`;
  const out = await migrate({
    ...ROUTES,
    ...VITEST,
    "components/home.tsx": component,
    "components/home.test.tsx": `import { expect, it } from "vitest";\nimport { Home } from "./home";\n\nit("renders", () => {\n  expect(Home).toBeDefined();\n});\n`,
  });
  assert.equal(out["components/home.tsx"], component.replace("next/link", "../src/start/next/link"));
});

test("a Jest test outside src keeps its navigation mock and the import it mocks", async () => {
  const component = `"use client";
import { useRouter } from "next/navigation";
export function Open() {
  const router = useRouter();
  return <button onClick={() => router.push("/")}>Open</button>;
}
`;
  const out = await migrate({
    "src/client/open.tsx": component,
    "__tests__/unit/open.test.tsx": `import { Open } from "../../src/client/open";
jest.mock("next/navigation", () => ({ useRouter: jest.fn() }));
test("opens", () => expect(Open).toBeDefined());
`,
  }, "src/app");
  assert.equal(out["src/client/open.tsx"], component.replace("next/navigation", "../start/next/navigation"));
  assert.match(out["__tests__/unit/open.test.tsx"]!, /jest\.mock\("\.\.\/\.\.\/src\/start\/next\/navigation"/);
});

test("Next-provided boundary markers do not make unrelated navigation look test-reachable", async () => {
  const other = `import Link from "next/link";\n\nexport const Other = () => <Link href="/login">Log in</Link>;\n`;
  const files = {
    ...ROUTES,
    ...VITEST,
    "components/value.ts": `import "server-only";\nexport const value = 1;\n`,
    "components/browser.ts": `import "client-only";\nexport const browser = 2;\n`,
    "components/value.test.ts": `import { value } from "./value";\nimport { browser } from "./browser";\nexport const sample = value + browser;\n`,
    "components/other.tsx": other,
    "components/widget.tsx": `"use client";\nimport "client-only";\nexport const Widget = () => <span>OK</span>;\n`,
  };
  // Next 16.4.6 builds and serves both markers without installing either
  // package. A client importing the server marker still fails at build time.
  const out = await migrate(files);
  assert.match(out["components/other.tsx"] ?? "", /import \{ Link \} from "@tanstack\/react-router"/);
  assert.equal(out["components/widget.tsx"] ?? files["components/widget.tsx"], files["components/widget.tsx"]);
  const { flagged } = await outputOf(files);
  assert.ok(!flagged.some(flag => flag.why.includes("resolves to no file and no installed package")));
});

test("a test's import that resolves nowhere leaves every call site on its stand-in, and is flagged", async () => {
  const component = `import Link from "next/link";\n\nexport const Other = () => <Link href="/login">Log in</Link>;\n`;
  const files = {
    ...ROUTES,
    "components/other.tsx": component,
    "components/home.test.tsx": `import { expect, it } from "vitest";\nimport { Home } from "~/components/home";\n\nit("renders", () => {\n  expect(Home).toBeDefined();\n});\n`,
  };
  const out = await migrate(files);
  assert.equal(out["components/other.tsx"], component.replace("next/link", "../src/start/next/link"));
  const { flagged } = await outputOf(files);
  assert.deepEqual(flagged, [
    {
      file: "components/home.test.tsx",
      line: 1,
      why: `"vitest" resolves to no file and no installed package (and 1 more imports), so what tests load is unknown: 1 next/link and next/navigation call sites keep their stand-ins in case a test reaches them. The workflow did not install on the source. A new migration using prepared original source can observe those imports; finalization-only does not replay analysis`,
    },
  ]);
});

// A missing generated client keeps test-visible links on their stand-ins.
test("unresolved generated imports are reported without installing or running lifecycle scripts during planning", async () => {
  const { runWorkflow } = await import("./harness.ts");
  const { fileURLToPath } = await import("node:url");
  const { manifest, LAYOUT, PAGE } = await import("./harness.ts");
  const run = await runWorkflow(fileURLToPath(new URL("../workflow.ts", import.meta.url)), {
    host: "quickjs",
    params: { finalize: false },
    target: {
      ...ROUTES,
      "package.json": manifest({ scripts: { postinstall: "prisma generate" } }),
      "package-lock.json": JSON.stringify({ lockfileVersion: 3, packages: {} }),
      "app/layout.tsx": LAYOUT,
      "app/page.tsx": PAGE,
      "components/other.tsx": `import Link from "next/link";\n\nexport const Other = () => <Link href="/login">Log in</Link>;\n`,
      "components/db.test.tsx": `import { client } from "../generated/prisma";\nimport { Other } from "./other";\nclient; Other;\n`,
    },
  });
  assert.equal(run.status, "succeeded", run.steps.find((s) => s.error)?.error ?? run.error ?? "");
  const install = run.steps.find((s) => s.label.startsWith("Install dependencies from the lockfile"));
  assert.equal(install, undefined, "planning did not install");
  const out = run.output as { summary: string; flagged: { why: string }[] };
  const flag = out.flagged.find((f) => f.why.includes("so what tests load is unknown"));
  assert.ok(flag, JSON.stringify(out.flagged));
  assert.match(flag.why, /"\.\.\/generated\/prisma" resolves to no file/);
  assert.match(flag.why, /prepared original source.*finalization-only does not replay analysis/);
  assert.match(out.summary, /1 install script not run/);
});

test("a link whose href is a prop goes native when every caller passes a page route, and the prop's type narrows to them", async () => {
  const out = await migrate({
    ...ROUTES,
    "components/item.tsx": `import Link from "next/link";

interface ItemProps {
  href: string;
  label: string;
}

export function Item({ href, label }: ItemProps) {
  return <Link href={href}>{label}</Link>;
}
`,
    "components/menu.tsx": `import { Item } from "./item";

export const Menu = () => (
  <>
    <Item href="/login" label="Log in" />
    <Item href="/automations" label="All" />
    <Item href="/login" label="Again" />
  </>
);
`,
  });
  assert.equal(
    out["components/item.tsx"],
    `import { Link } from "@tanstack/react-router";

interface ItemProps {
  href: "/automations" | "/login";
  label: string;
}

export function Item({ href, label }: ItemProps) {
  return <Link to={href}>{label}</Link>;
}
`,
  );
  assert.equal(out["components/menu.tsx"], undefined);
});

test("a link whose href is a prop keeps the stand-in when a caller passes anything but a page route", async () => {
  const item = `import Link from "next/link";

export function Item({ href }: { href: string }) {
  return <Link href={href}>Go</Link>;
}
`;
  const out = await migrate({
    ...ROUTES,
    "components/item.tsx": item,
    "components/menu.tsx": `import { Item } from "./item";

export const Menu = ({ docs }: { docs: string }) => (
  <>
    <Item href="/login" />
    <Item href={docs} />
  </>
);
`,
  });
  assert.equal(out["components/item.tsx"], item.replace("next/link", "../src/start/next/link"));
});

test("a link whose href is a prop keeps the stand-in when the component is also used as a value, not only rendered", async () => {
  const item = `import Link from "next/link";

export function Item({ href }: { href: string }) {
  return <Link href={href}>Go</Link>;
}
`;
  const out = await migrate({
    ...ROUTES,
    "components/item.tsx": item,
    "components/menu.tsx": `import { Item } from "./item";

export const items = [Item];
export const Menu = () => <Item href="/login" />;
`,
  });
  assert.equal(out["components/item.tsx"], item.replace("next/link", "../src/start/next/link"));
});

test("a caller in another file at the same byte offset as the component's declaration still counts", async () => {
  // The declaration was told apart from its uses by offset alone.
  const menu = `import { Item } from "./item";\nexport const Menu = ({ docs }: { docs: string }) => <Item href={docs} />;\n`;
  const useAt = menu.indexOf("<Item") + 1;
  const tail = `import Link from "next/link";\n\nexport function Item({ href }: { href: string }) {\n  return <Link href={href}>Go</Link>;\n}\n`;
  const pad = useAt - tail.indexOf("function Item") - "function ".length - "//\n".length;
  assert.ok(pad >= 0);
  const item = `//${"x".repeat(pad)}\n${tail}`;
  assert.equal(item.indexOf("function Item") + "function ".length, useAt);
  const out = await migrate({
    ...ROUTES,
    "components/item.tsx": item,
    "components/menu.tsx": menu,
    "components/nav.tsx": `import { Item } from "./item";\nexport const Nav = () => <Item href="/login" />;\n`,
  });
  assert.equal(out["components/item.tsx"], item.replace("next/link", "../src/start/next/link"));
});

test("the prop's callers come from symbols' references, not a call graph of the whole repository", async () => {
  // A callGraph() query can build a graph of every package in a monorepo.
  // References give the same call sites without building the whole graph.
  const { readFileSync } = await import("node:fs");
  const navigation = readFileSync(new URL("../migration/navigation.ts", import.meta.url), "utf8");
  assert.doesNotMatch(navigation, /\bcallGraph\(/);
});

test("the run reports how many call sites went native and why the others stayed", async () => {
  const out = (await outputOf({
    ...ROUTES,
    "components/nav.tsx": `import Link from "next/link";
import { useRouter } from "next/navigation";

export function Nav({ href }: { href: string }) {
  const router = useRouter();
  return (
    <nav>
      <Link href="/login">Log in</Link>
      <Link href={href}>There</Link>
      <button onClick={() => router.push(href)}>Go</button>
    </nav>
  );
}
`,
  })) as unknown as { navigation: unknown; summary: string };
  // The headline first (the CLI prints only the start of the output), then the table.
  const [headline, ...table] = out.summary.split("\n\n");
  assert.match(headline!, /^Report: src\/start\/report\.json and src\/start\/REPORT\.md\.\nMoved the target to TanStack Start \(\d+ routes?\): \d+ flags? to review\.\nThe whole output \(flagged, skipped, lifecycleScriptsSkipped, unknown\) is in `codemod workflow status --id <run id> --format json`/);
  assert.equal(
    table.join("\n\n"),
    [
      "next/link, next/navigation  native  kept",
      "--------------------------  ------  ----",
      "<Link href>                      1     1",
      "useRouter()                      1     0",
      "router.push/replace              1     0",
      "notFound()                       0     0",
      "redirect()                       0     0",
      "--------------------------  ------  ----",
      "total                            3     1",
      "",
      "Kept on the stand-in because:",
      "  1  <Link>: the href isn't shown to be a page route",
    ].join("\n"),
  );
  assert.deepEqual(out.navigation, {
    link: { native: 1, standIn: 1 },
    useRouter: { native: 1, standIn: 0 },
    navigate: { typed: 0, href: 1, standIn: 0 },
    notFound: { native: 0, standIn: 0 },
    redirect: { native: 0, standIn: 0 },
    kept: { "<Link>: the href isn't shown to be a page route": 1 },
  });
});

test("the next/link stand-in isn't written when every link went native and nothing else imports it", async () => {
  const out = await migrate({
    ...ROUTES,
    "components/nav.tsx": `import Link from "next/link";\n\nexport const Nav = () => <Link href="/login">Log in</Link>;\n`,
  });
  assert.equal(out["src/start/next/link.tsx"], undefined);
  assert.ok(out["src/start/next/navigation.ts"] === undefined);
  assert.ok(!/next\/link/.test(out["vite.config.ts"]!));
  assert.ok(!JSON.stringify(JSON.parse(out["tsconfig.json"] ?? "{}")).includes("next/link"));
});

test("native refresh preserves the void expression result and leaves unrelated promises alone", async () => {
  const out = await migrate({
    "components/reload.tsx": `"use client";
import { useRouter } from "next/navigation";
export function useReload(other: { refresh(): Promise<number> }) {
  const router = useRouter();
  return async (ready: boolean) => {
    const value: void = ready ? router.refresh() : undefined;
    await other.refresh();
    return value;
  };
}`,
  });
  const code = out["components/reload.tsx"]!;
  assert.ok(code.includes("await other.refresh();"));
  const expression = code.match(/const value: void = (.+);/)![1]!;
  let calls = 0;
  const run = Function("ready", "router", "refreshVisiblePage", `return ${expression}`);
  const refresh = () => { calls++; return Promise.resolve(); };
  assert.equal(run(false, {}, refresh), undefined);
  assert.equal(calls, 0);
  assert.equal(run(true, {}, refresh), undefined);
  assert.equal(calls, 1);
});
