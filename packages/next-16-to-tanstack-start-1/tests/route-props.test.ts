import assert from "node:assert/strict";
import { mkdirSync, mkdtempSync, rmSync, symlinkSync, writeFileSync } from "node:fs";
import { createRequire } from "node:module";
import { tmpdir } from "node:os";
import { dirname, join } from "node:path";
import { test } from "node:test";
import { fileURLToPath } from "node:url";
import ts from "typescript";
import { createMemoryHistory, createRootRoute, createRoute, createRouter } from "@tanstack/react-router";
import { fixtureApp, PAGE, runFixture } from "./harness.ts";

const require = createRequire(import.meta.url);
const modules = fileURLToPath(new URL("../../../node_modules/", import.meta.url));
const propsFile = "src/start/route-props.d.ts";
const contractFile = "checks/route-contract.ts";
const home = "app/layout.tsx";
const steady = "app/steady/page.tsx";
const handler = "app/api/records/[record]/route.ts";
const layout = "app/(catalog)/shelves/[shelf]/layout.tsx";
const local = "checks/local.ts";
const localGlobal = "checks/local-global.d.ts";

const config = {
  compilerOptions: {
    target: "ES2022", module: "ESNext", moduleResolution: "bundler", jsx: "react-jsx",
    strict: true, noEmit: true, exactOptionalPropertyTypes: true, noUncheckedIndexedAccess: true, types: [],
  },
  include: ["checks/*.ts", "app/**/*.ts", "app/**/*.tsx", ".next/dev/types/**/*.ts"],
  files: ["src/../next-env.d.ts", "./src/../.next/types/routes.d.ts"],
  // Do not rely on include being able to reach a generated declaration.
  exclude: ["src"],
};
const configWithoutOldTypegen = { compilerOptions: config.compilerOptions, include: ["checks/*.ts"] };

const contract = `import type { ReactNode } from "react";
type Equal<A, B> = (<T>() => T extends A ? 1 : 2) extends (<T>() => T extends B ? 1 : 2) ? true : false;
type Assert<T extends true> = T;
type NoAny<T> = 0 extends (1 & T) ? false : true;
type ShelfPage = PageProps<"/shelves/[shelf]">;
type ShelfLayout = LayoutProps<"/shelves/[shelf]">;
type Root = LayoutProps<"/">;
type RecordRoute = RouteContext<"/api/records/[record]">;
type Pages<K extends "/steady" | "/shelves/[shelf]"> = PageProps<K>;
export type Exact = [
  Assert<NoAny<ShelfPage>>,
  Assert<NoAny<ShelfLayout>>,
  Assert<NoAny<RecordRoute>>,
  Assert<Equal<keyof ShelfPage, "params" | "searchParams">>,
  Assert<Equal<ShelfPage["params"], Promise<{ shelf: string }>>>,
  Assert<Equal<ShelfPage["searchParams"], Promise<Record<string, string | string[] | undefined>>>>,
  Assert<Equal<PageProps<"/steady">["params"], Promise<{}>>>,
  Assert<Equal<Pages<"/steady" | "/shelves/[shelf]">["params"], Promise<{} | { shelf: string }>>>,
  Assert<Equal<PageProps<"/catalog/[section]/[...parts]">["params"], Promise<{ section: string; parts: string[] }>>>,
  Assert<Equal<PageProps<"/guides/[[...chapters]]">["params"], Promise<{ chapters?: string[] }>>>,
  Assert<Equal<keyof ShelfLayout, "params" | "children" | "details">>,
  Assert<Equal<ShelfLayout["params"], Promise<{ shelf: string }>>>,
  Assert<Equal<ShelfLayout["details"], ReactNode>>,
  Assert<Equal<Root["children"], ReactNode>>,
  Assert<Equal<Root["params"], Promise<{}>>>,
  Assert<Equal<keyof Root, "params" | "children">>,
  Assert<Equal<keyof RecordRoute, "params">>,
  Assert<Equal<RecordRoute["params"], Promise<{ record: string }>>>,
];
// @ts-expect-error not a page, even though it is an actual route handler
export type HandlerIsNotPage = PageProps<"/api/records/[record]">;
// @ts-expect-error Next 16.2.0 does not add a JS-only page to this key set
export type JSPage = PageProps<"/chalk">;
// @ts-expect-error not a layout
export type PageIsNotLayout = LayoutProps<"/steady">;
// @ts-expect-error not a handler
export type PageIsNotHandler = RouteContext<"/steady">;
// @ts-expect-error concrete URLs are not route patterns
export type Concrete = PageProps<"/shelves/123">;
// @ts-expect-error an exact route key is required
export type Wide = PageProps<string>;
// @ts-expect-error no default generic parameter
export type Missing = PageProps;
// @ts-expect-error a directory without a page/default is not a slot
export type FakeSlot = ShelfLayout["unused"];
// @ts-expect-error indexed path parameters do not admit arbitrary names
export type WrongKey = Awaited<ShelfPage["params"]>["typo"];
`;

type Tree = Record<string, string | null>;
async function withTree<T>(tree: Tree, run: (dir: string) => T | Promise<T>): Promise<T> {
  const dir = mkdtempSync(join(tmpdir(), "route-props-"));
  try {
    symlinkSync(modules, join(dir, "node_modules"), "dir");
    for (const [file, text] of Object.entries(tree)) {
      if (text === null) continue;
      const target = join(dir, file);
      mkdirSync(dirname(target), { recursive: true });
      writeFileSync(target, text);
    }
    return await run(dir);
  } finally {
    rmSync(dir, { recursive: true, force: true });
  }
}

// Generate the oracle from this install of Next, not a second hand-written copy of the expected .d.ts.
function stockRouteTypes(tree: Tree): Promise<string> {
  return withTree(tree, async dir => {
    const { discoverRoutes } = require("next/dist/build/route-discovery");
    const { createRouteTypesManifest } = require("next/dist/server/lib/router-utils/route-types-utils");
    const { generateRouteTypesFile, generateRouteTypesFileStrict } = require("next/dist/server/lib/router-utils/typegen");
    const routes = await discoverRoutes({
      appDir: join(dir, "app"), baseDir: dir, isDev: false, isSrcDir: false, pageExtensions: ["tsx", "ts", "jsx", "js"],
    });
    const manifest = await createRouteTypesManifest({ dir, ...routes });
    const ordinary = generateRouteTypesFile(manifest);
    const strict = generateRouteTypesFileStrict(manifest);
    assert.equal(ordinary.split("declare global {")[1], strict.split("declare global {")[1]);
    return ordinary;
  });
}

function check(tree: Tree, containsStock = false, generated: readonly string[] = []) {
  return withTree(tree, dir => {
    const file = join(dir, "tsconfig.json");
    const config = ts.getParsedCommandLineOfConfigFile(file, {}, {
      ...ts.sys, onUnRecoverableConfigFileDiagnostic(error) { assert.fail(ts.flattenDiagnosticMessageText(error.messageText, "\n")); },
    })!;
    const program = ts.createProgram([...config.fileNames, ...generated.map(path => join(dir, path))], config.options);
    const relative = (name: string) => name.slice(dir.length + 1);
    assert.ok(program.getRootFileNames().includes(join(dir, contractFile)));
    if (!containsStock)
      assert.ok(!program.getSourceFiles().some(file =>
        /\/(?:node_modules\/next|\.next\/)/.test(file.fileName)),
      "a leftover Next declaration must not satisfy the migrated contract");
    return [...config.errors, ...ts.getPreEmitDiagnostics(program)].map(diagnostic =>
      `${diagnostic.file ? relative(diagnostic.file.fileName) : ""} TS${diagnostic.code}: ${ts.flattenDiagnosticMessageText(diagnostic.messageText, " ")}`);
  });
}

// Use the actual generated route files as compiler roots. Only the Start
// transport and Router's generated registration are doubled; TS still checks
// the original page signatures, the emitted invocations and the support types.
function checkGeneratedPages(tree: Tree, paths: readonly string[]) {
  const config = JSON.parse(tree["tsconfig.json"]!);
  return check({
    ...tree,
    "tsconfig.json": JSON.stringify({
      ...config,
      compilerOptions: {
        ...config.compilerOptions,
        paths: {
          "@tanstack/react-router": ["./checks/router.d.ts"],
          "@tanstack/react-start": ["./checks/start.d.ts"],
          "@tanstack/react-start/rsc": ["./checks/rsc.d.ts"],
        },
      },
    }),
    "checks/router.d.ts": `import type { ReactNode } from "react";
type Search = Record<string, string | string[] | undefined>;
type Params = Record<string, string>;
type PageData = { page: ReactNode };
export declare function createFileRoute(id: string): (options: {
  preload?: boolean;
  loaderDeps?: (context: { search: Search }) => { search: Search };
  loader?: (context: { context: { nextToStartContext?: () => unknown }; params: Params; location: { pathname: string; search: Search }; deps: { search: Search } }) => Promise<PageData>;
  staticData?: Record<string, unknown>;
  component: () => ReactNode;
}) => { useLoaderData(): PageData; useParams(): Params; useSearch(): Search };
export declare function useLocation<T>(options: { select(location: { pathname: string }): T }): T;
export declare function useRouter(): { state: { location: { search: Search } } };
`,
    "checks/start.d.ts": `export declare function createServerFn(options: { method: "GET" }): {
  validator<Data>(validate: (data: Data) => Data): {
    handler<Output>(fn: (context: { data: Data }) => Promise<Output>): (input: { data: Data }) => Promise<Output>;
  };
};
`,
    "checks/rsc.d.ts": `import type { ReactNode } from "react";
export declare function renderServerComponent(node: ReactNode): Promise<ReactNode>;
`,
    "src/start/route-work.ts": `export declare function blockingRouteWork<T>(work: () => Promise<T>, notFoundTarget?: string | null): Promise<T>;
export declare function finishBlockingFlight<T>(render: () => Promise<T>): Promise<T>;
`,
  }, false, paths);
}

function matchKeys(source: string, path: string, url: string) {
  const parsed = ts.createSourceFile("route.tsx", source, ts.ScriptTarget.Latest);
  let getDeps: ((input: { search: Record<string, string> }) => { search: Record<string, string> }) | undefined;
  function visit(node: ts.Node) {
    if (ts.isPropertyAssignment(node) && node.name.getText(parsed) === "loaderDeps")
      getDeps = Function(`return (${node.initializer.getText(parsed)})`)();
    ts.forEachChild(node, visit);
  }
  visit(parsed);
  const root = createRootRoute();
  const route = createRoute({ getParentRoute: () => root, path, ...(getDeps ? { loaderDeps: getDeps } : {}) });
  const router = createRouter({ routeTree: root.addChildren([route]), history: createMemoryHistory() });
  return ["old", "new"].map(tag => {
    const match = router.matchRoutes(url, { tag }).at(-1)!;
    assert.equal(match.routeId, route.id);
    return match.id;
  });
}

test("migrate exact Next route prop contracts without stale generated roots", async () => {
  const tree = fixtureApp({
    "tsconfig.json": JSON.stringify(config),
    "next-env.d.ts": 'import "./.next/types/routes.d.ts";\n',
    [home]: `export default function Frame({ children }: LayoutProps<"/">) {
  return <html><body>{children}</body></html>;
}
`,
    [steady]: `export default function Steady({ searchParams }: PageProps<"/steady">) {
  return <h1>{String(searchParams)}</h1>;
}
`,
    [layout]: `export default function Shelf({ children, details }: LayoutProps<"/shelves/[shelf]">) {
  return <main>{children}{details}</main>;
}
`,
    "app/(catalog)/shelves/[shelf]/page.tsx": PAGE,
    "app/(catalog)/shelves/[shelf]/@details/default.tsx": PAGE,
    "app/(catalog)/shelves/[shelf]/@details/(.)view/page.tsx": PAGE,
    "app/(catalog)/shelves/[shelf]/view/page.tsx": PAGE,
    "app/(catalog)/shelves/[shelf]/@unused/info.ts": "export const notASlot = true;\n",
    "app/chalk/page.jsx": PAGE,
    "app/catalog/[section]/[...parts]/page.tsx": PAGE,
    "app/guides/[[...chapters]]/page.tsx": PAGE,
    [handler]: `export async function GET(_request: Request, { params }: RouteContext<"/api/records/[record]">) {
  return new Response((await params).record);
}
`,
    [contractFile]: contract,
    [local]: `type PageProps<T> = T;
import type { RouteContext } from "./own-types";
export type Own = [PageProps<42>, RouteContext<false>];
`,
    "checks/own-types.ts": "export type RouteContext<T> = T;\n",
  });
  const stock = await stockRouteTypes(tree);
  assert.deepEqual(await check({ ...tree, ".next/types/routes.d.ts": stock }, true), []);
  const run = await runFixture(tree);
  assert.equal(run.status, "succeeded", run.steps.find(step => step.error)?.error ?? run.error ?? "");
  const merged = { ...tree, ...run.changes, ".next/types/routes.d.ts": stock, ".next/dev/types/routes.d.ts": stock };
  assert.ok(run.changes[propsFile], "missing replacement for Next typegen");
  assert.equal(run.changes[local], undefined, "local and imported names must be left alone");
  assert.deepEqual(await check(merged), []);
  assert.match(run.changes["src/routes/__root.tsx"]!, /const nextProps = \{ children: props\.children, params: Promise\.resolve\(\{\}\) \}; return RootLayout\(nextProps\)/);
  assert.match(run.changes["src/routes/steady/index.tsx"]!, /params:.*searchParams:/s);
});

test("server page cache keys include the query independently of page prop declarations", async () => {
  const tree = fixtureApp({
    "tsconfig.json": JSON.stringify(configWithoutOldTypegen),
    [contractFile]: `export type FilterProps = PageProps<"/filters">;\n`,
    "app/filters/page.tsx": `import type { FilterProps } from "../../checks/route-contract";
export default async function Filters({ "searchParams": query }: FilterProps) {
  return <p>{(await query).tag}</p>;
}
`,
    "app/cards/[card]/page.tsx": `export default async function Card({ params }: { params: Promise<{ card: string }> }) {
  return <p>{(await params).card}</p>;
}
`,
    "app/narrow/[slug]/page.tsx": `export default async function Narrow({ params }: { params: Promise<{ slug: string }>; searchParams: Promise<{ tag: string }> }) {
  return <p>{(await params).slug}</p>;
}
`,
    "app/narrow-ui/[slug]/page.tsx": `"use client";
import { use } from "react";
export default function Narrow({ params }: { params: Promise<{ slug: string }>; searchParams: Promise<{ tag: string }> }) {
  return <p>{use(params).slug}</p>;
}
`,
    "app/view/[view]/page.tsx": `"use client";
import { use } from "react";
type ViewProps = PageProps<"/view/[view]">;
export default function View({ params }: ViewProps) {
  return <p>{use(params).view}</p>;
}
`,
    "app/list/[list]/page.tsx": `export default async function List({ params }: PageProps<"/list/[list]">) {
  return <p>{(await params).list}</p>;
}
`,
    "app/head/[entry]/page.tsx": `export function generateViewport({ searchParams }: PageProps<"/head/[entry]">) {
  return searchParams.then(query => ({ themeColor: String(query.tag) }));
}
export default async function Entry({ params }: PageProps<"/head/[entry]">) {
  return <p>{(await params).entry}</p>;
}
`,
  });
  const run = await runFixture(tree);
  assert.equal(run.status, "succeeded", run.steps.find(step => step.error)?.error ?? run.error ?? "");
  const pages = ["src/routes/filters/index.tsx", "src/routes/cards/$card/index.tsx",
    "src/routes/list/$list/index.tsx", "src/routes/view/$view/index.tsx"];
  const [filters, cards, list, view] = pages.map(path => run.changes[path]!);
  const viewport = run.changes["src/routes/head/$entry/index.tsx"]!;
  assert.ok(filters && cards && list && view);
  assert.match(filters, /loaderDeps:.*search/);
  assert.match(filters, /deps\.search/);
  for (const page of [cards, list]) {
    assert.match(page, /loaderDeps:.*search/);
    assert.doesNotMatch(page, /deps\.search|data\.search/);
  }
  assert.doesNotMatch(view, /useSearch/);
  for (const page of [list, view]) assert.match(page, /searchParams: syncable\(\{\}\)\s*\}/);
  assert.match(viewport, /loaderDeps:.*search/);
  assert.match(viewport, /generateViewport[^\n]*searchParams: syncable\(data.search\)/);
  const [oldCards, newCards] = matchKeys(cards, "/cards/$card", "/cards/one");
  const [oldFilters, newFilters] = matchKeys(filters, "/filters", "/filters");
  assert.notEqual(oldCards, newCards, "a query-only navigation reloads the params-only server page");
  assert.notEqual(oldFilters, newFilters, "a page reading the query gets a different loader identity");
  assert.deepEqual(await checkGeneratedPages({ ...tree, ...run.changes }, [...pages,
    "src/routes/narrow/$slug/index.tsx", "src/routes/narrow-ui/$slug/index.tsx"]), []);
});

test("a query change reloads a server page without props, but not its parent layout", async () => {
  const run = await runFixture(fixtureApp({
    "app/news/layout.tsx": `export default async function Shell({ children }) { return <main>{children}</main>; }`,
    "app/news/page.tsx": `export const dynamic = "force-dynamic";
export default async function News() { return <p>{Date.now()}</p>; }`,
  }));
  assert.equal(run.status, "succeeded", run.error ?? "");
  const page = run.changes["src/routes/news/index.tsx"]!;
  const layout = run.changes["src/routes/news/route.tsx"]!;
  assert.ok(page && layout);
  const [before, after] = matchKeys(page, "/news", "/news");
  assert.notEqual(before, after);
  assert.match(page, /preload: false/, "never cache a speculative page checked against the previous URL");
  assert.match(page, /Page\(\)/);
  assert.doesNotMatch(page, /data\.search|deps\.search|searchParams:/);
  assert.doesNotMatch(layout, /loaderDeps/);
  assert.match(layout, /preload: false/);
});

test("params-only wrappers preserve PageProps through intersections and interface bases", async () => {
  const tree = fixtureApp({
    "tsconfig.json": JSON.stringify(configWithoutOldTypegen),
    [contractFile]: `type ServerBase = PageProps<"/server-extend/[entry]">;
export interface ServerProps extends ServerBase {}
interface ClientBase extends PageProps<"/client-intersect/[entry]"> {}
export type ClientProps = ClientBase & {};
`,
    "app/server-intersect/[entry]/page.tsx": `type Props = PageProps<"/server-intersect/[entry]"> & {};
export default async function Page({ params }: Props) {
  return <p>{(await params).entry}</p>;
}
`,
    "app/server-extend/[entry]/page.tsx": `import type { ServerProps as Props } from "../../../checks/route-contract";
export default async function Page({ params }: Props) {
  return <p>{(await params).entry}</p>;
}
`,
    "app/client-intersect/[entry]/page.tsx": `"use client";
import { use } from "react";
import type { ClientProps as Props } from "../../../checks/route-contract";
export default function Page({ params }: Props) {
  return <p>{use(params).entry}</p>;
}
`,
    "app/client-extend/[entry]/page.tsx": `"use client";
import { use } from "react";
type Base = PageProps<"/client-extend/[entry]">;
interface Props extends Base {}
export default function Page({ params }: Props) {
  return <p>{use(params).entry}</p>;
}
`,
    "app/server-opaque/[entry]/page.tsx": `type Props = PageProps<"/server-opaque/[entry]"> & Pick<{ searchParams: Promise<{ tag: string }> }, "searchParams">;
export default async function Page({ params }: Props) {
  return <p>{(await params).entry}</p>;
}
`,
    "app/client-opaque/[entry]/page.tsx": `"use client";
import { use } from "react";
type Extra = Pick<{ searchParams: Promise<{ tag: string }> }, "searchParams">;
interface Base extends PageProps<"/client-opaque/[entry]"> {}
type Props = Base & Extra;
export default function Page({ params }: Props) {
  return <p>{use(params).entry}</p>;
}
`,
  });
  const run = await runFixture(tree);
  assert.equal(run.status, "succeeded", run.steps.find(step => step.error)?.error ?? run.error ?? "");
  const paths = ["server-intersect", "server-extend", "client-intersect", "client-extend"]
    .map(route => `src/routes/${route}/$entry/index.tsx`);
  const serverOpaque = "src/routes/server-opaque/$entry/index.tsx";
  const clientOpaque = "src/routes/client-opaque/$entry/index.tsx";
  assert.deepEqual(await checkGeneratedPages({ ...tree, ...run.changes }, [...paths, serverOpaque, clientOpaque]), []);
  for (const path of paths) {
    const page = run.changes[path]!;
    assert.match(page, /searchParams: syncable\(\{\}\)\s*\}/);
    if (path.includes("/server-")) assert.match(page, /loaderDeps:.*search/);
    else assert.doesNotMatch(page, /loaderDeps/);
    assert.doesNotMatch(page, /deps\.search|useSearch|\} as Props\b|\(props as Props\)/);
  }
  assert.match(run.changes[serverOpaque]!, /search: \(typeof window === "undefined" \? .*nextToStartPageSearch : undefined\) \?\? deps\.search/);
  assert.match(run.changes[clientOpaque]!, /useRouter\(\)\.state\.location\.search/);
  assert.match(run.changes[serverOpaque]!, /loaderDeps:.*search/);
  assert.doesNotMatch(run.changes[clientOpaque]!, /useSearch/);
});

test("a page without declared parameters is called without arguments and flagged", async () => {
  const file = "app/legacy/page.tsx";
  const route = "src/routes/legacy/index.tsx";
  const tree = fixtureApp({
    [contractFile]: "export {};\n",
    "tsconfig.json": JSON.stringify(configWithoutOldTypegen),
    [file]: `export default async function Legacy() {
  return <p>{String(arguments[0])}</p>;
}
`,
  });
  const run = await runFixture(tree);
  assert.equal(run.status, "succeeded", run.steps.find(step => step.error)?.error ?? run.error ?? "");
  assert.deepEqual(await checkGeneratedPages({ ...tree, ...run.changes }, [route]), []);
  assert.match(run.changes[route]!, /\bPage\(\)/);
  const { flagged } = run.output as { flagged: { file: string; why: string }[] };
  assert.ok(flagged.some(flag => flag.file === file && /arguments.*declared parameter/.test(flag.why)));
});

test("an external TypeScript root can collide but cannot opt in sibling uses or expose sibling paths", async () => {
  const south = "apps/south";
  const north = "apps/north";
  const tree = {
    ...fixtureApp({}, `${north}/app`),
    "package.json": JSON.stringify({ private: true, workspaces: ["apps/*"] }),
    [`${north}/package.json`]: fixtureApp()["package.json"],
    [`${north}/tsconfig.json`]: JSON.stringify({
      ...configWithoutOldTypegen, files: ["../../apps/south/globals.d.ts"],
    }),
    [`${north}/${contractFile}`]: `export type View = LayoutProps<"/">;\n`,
    [`${south}/globals.d.ts`]: `export type OtherApp = PageProps<"/">;
declare global { type LayoutProps<K> = K; }
`,
  };
  const run = await runFixture(tree, { params: { app: north, install: false, finalize: false } });
  assert.equal(run.status, "succeeded", run.steps.find(step => step.error)?.error ?? run.error ?? "");
  assert.equal(run.changes[`${north}/${propsFile}`], undefined);
  assert.ok(Object.keys(run.changes).every(path => !path.startsWith(`${south}/`)));
  const { flagged } = run.output as { flagged: { file: string; why: string }[] };
  const collision = flagged.find(flag => flag.why.startsWith("LayoutProps:"));
  assert.equal(collision?.file, `${north}/tsconfig.json`);
  assert.match(collision?.why ?? "", /external TypeScript root/);
  assert.doesNotMatch(JSON.stringify(collision), /south|globals\.d\.ts/);
});

test("a workspace dependency not loaded by TypeScript does not claim a route helper", async () => {
  const app = "apps/north";
  const own = JSON.parse(fixtureApp()["package.json"]!);
  const tree = {
    ...fixtureApp({}, `${app}/app`),
    "package.json": JSON.stringify({ private: true, workspaces: ["apps/*", "modules/*"] }),
    [`${app}/package.json`]: JSON.stringify({ ...own, dependencies: { ...own.dependencies, "@fixture/tools": "*" } }),
    [`${app}/tsconfig.json`]: JSON.stringify(configWithoutOldTypegen),
    [`${app}/${contractFile}`]: `export type Props = PageProps<"/">;\n`,
    "modules/tools/package.json": JSON.stringify({ name: "@fixture/tools", version: "1.0.0" }),
    "modules/tools/local-globals.ts": `export {}; declare global { type PageProps<K> = K; }\n`,
  };
  const run = await runFixture(tree, { params: { app, install: false, finalize: false } });
  assert.equal(run.status, "succeeded", run.steps.find(step => step.error)?.error ?? run.error ?? "");
  assert.ok(run.changes[`${app}/${propsFile}`]);
  assert.doesNotMatch(JSON.stringify(run.output), /local-globals\.ts/);
});

test("keep handwritten globals instead of merging or replacing them", async () => {
  const tree = fixtureApp({
    "base.json": JSON.stringify({ ...config, files: [localGlobal, ...config.files], include: ["checks/*.ts"] }),
    "tsconfig.json": '{ "extends": "./base.json" }\n',
    [localGlobal]: `export {};
declare global {
  interface PageProps<K extends number> { readonly key: K }
}
`,
    "checks/global-script.d.ts": "type RouteContext<T> = T;\n",
    [contractFile]: `import type { ReactNode } from "react";
type Existing = PageProps<3>["key"];
type AlsoExisting = RouteContext<42>;
export const own: [Existing, AlsoExisting, LayoutProps<"/">["children"]] = [3, 42, null];
export const node: ReactNode = own[2];
`,
  });
  const run = await runFixture(tree);
  assert.equal(run.status, "succeeded", run.steps.find(step => step.error)?.error ?? run.error ?? "");
  assert.ok(run.changes[propsFile]);
  assert.doesNotMatch(run.changes[propsFile]!, /\b(?:PageProps|RouteContext)\b/);
  assert.equal(run.changes[localGlobal], undefined);
  assert.equal(run.changes["base.json"], undefined, "the shared base config is not owned");
  assert.deepEqual(JSON.parse(run.changes["tsconfig.json"]!).files, ["./" + localGlobal, propsFile]);
  assert.deepEqual(await check({ ...tree, ...run.changes }), []);
});

test("use neither comments, qualified names nor module-local types as evidence of a Next global", async () => {
  const tree = fixtureApp({
    "tsconfig.json": JSON.stringify(configWithoutOldTypegen),
    [contractFile]: `// PageProps<"/"> is a documentation example.
type PageProps<T> = T;
namespace Local { export type RouteContext<T> = T }
function helper<LayoutProps>(_value: LayoutProps) {}
export type Own = [PageProps<1>, Local.RouteContext<2>];
`,
  });
  const run = await runFixture(tree);
  assert.equal(run.status, "succeeded", run.steps.find(step => step.error)?.error ?? run.error ?? "");
  assert.equal(run.changes[propsFile], undefined);
  assert.deepEqual(await check({ ...tree, ...run.changes }), []);
});

test("report the exact use instead of inventing a handler context when there are no handlers", async () => {
  const tree = fixtureApp({
    "tsconfig.json": JSON.stringify(configWithoutOldTypegen),
    [contractFile]: `export type NotGenerated = RouteContext<"/api/missing">;
export type StillGenerated = PageProps<"/">;
`,
  });
  const run = await runFixture(tree);
  assert.equal(run.status, "succeeded", run.steps.find(step => step.error)?.error ?? run.error ?? "");
  assert.ok(run.changes[propsFile]);
  assert.doesNotMatch(run.changes[propsFile]!, /\bRouteContext\b/);
  const { flagged, report } = run.output as {
    flagged: { file: string; line?: number; why: string }[];
    report: { issues: { id: string; done: string }[] };
  };
  const matches = flagged.filter(flag => flag.why.startsWith("RouteContext:"));
  assert.equal(matches.length, 1);
  assert.equal(matches[0]!.file, contractFile);
  assert.equal(matches[0]!.line, 1);
  assert.match(matches[0]!.why, /source has no App Router route handler/);
  assert.match(report.issues.find(issue => issue.id === "route-props-proof")!.done, /source has no App Router route handler/);
  assert.deepEqual(await check({ ...tree, ...run.changes }), [
    `${contractFile} TS2304: Cannot find name 'RouteContext'.`,
  ]);
});

test("flag unproved TypeScript roots instead of loading a second set of globals", async () => {
  const tree = fixtureApp({
    "next.config.mjs": `export default { typescript: { tsconfigPath: "tsconfig.build.json" } };\n`,
    "tsconfig.json": JSON.stringify(configWithoutOldTypegen),
    "tsconfig.build.json": JSON.stringify(configWithoutOldTypegen),
    [contractFile]: `export type Props = PageProps<"/">;\n`,
  });
  const run = await runFixture(tree);
  assert.equal(run.status, "succeeded", run.steps.find(step => step.error)?.error ?? run.error ?? "");
  assert.equal(run.changes[propsFile], undefined);
  assert.equal(run.changes["tsconfig.build.json"], undefined);
  const { flagged } = run.output as { flagged: { file: string; line?: number; why: string }[] };
  const finding = flagged.find(flag => flag.why.startsWith("PageProps:"));
  assert.equal(finding?.file, contractFile);
  assert.equal(finding?.line, 1);
  assert.match(finding?.why ?? "", /non-default or dynamic tsconfigPath/);
});

test("identify authored references that could load stale Next globals", async () => {
  const tree = fixtureApp({
    "tsconfig.json": JSON.stringify(configWithoutOldTypegen),
    "checks/old-type-root.d.ts": `/// <reference path="../.next/dev/types/routes.d.ts" />\n`,
    [contractFile]: `export type Props = LayoutProps<"/">;\n`,
  });
  const run = await runFixture(tree);
  assert.equal(run.status, "succeeded", run.steps.find(step => step.error)?.error ?? run.error ?? "");
  assert.equal(run.changes[propsFile], undefined, "do not introduce duplicate ambient route types");
  assert.equal(run.changes["checks/old-type-root.d.ts"], undefined, "do not rewrite an authored reference");
  const { flagged } = run.output as { flagged: { file: string; line?: number; why: string }[] };
  const finding = flagged.find(flag => flag.why.startsWith("Next typegen reference:"));
  assert.equal(finding?.file, "checks/old-type-root.d.ts");
  assert.equal(finding?.line, 1);
  assert.match(finding?.why ?? "", /Remove or replace the authored reference/);
});
