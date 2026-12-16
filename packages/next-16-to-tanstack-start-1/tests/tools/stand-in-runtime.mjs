// One migrated production app; use Start's actual separate RSC and SSR graphs.
import assert from "node:assert/strict";
import { spawnSync } from "node:child_process";
import { existsSync, mkdirSync, mkdtempSync, renameSync, rmSync, writeFileSync } from "node:fs";
import { tmpdir } from "node:os";
import { dirname, join } from "node:path";
import { test } from "node:test";
import { isDeepStrictEqual } from "node:util";
import { STAND_IN_FILES } from "../../stand-ins.generated.ts";
import { infrastructure, runtimeExports, scenarios, serverHooks } from "../stand-in-inventory.ts";
import { migrateFixture, request, run, withBuiltServer } from "./built-fixture.mjs";

const startedAt = performance.now();
const dir = mkdtempSync(join(tmpdir(), "next-to-start-stand-ins-"));
const write = (path, contents) => {
  const target = join(dir, path);
  mkdirSync(dirname(target), { recursive: true });
  writeFileSync(target, contents);
};
const locale = "/en";
const writeApp = (path, contents) => write(`app/[locale]/${path}`, contents.replace(
  /(?:\.\.\/)+src\/start/g, reference => `../${reference}`,
));
const shared = `
import dynamic from "../../src/start/next/dynamic";
import Link from "../../src/start/next/link";
import Image, { getImageProps } from "next/image";
import Script from "../../src/start/next/script";
import Form from "../../src/start/next/form";
import ErrorPage from "../../src/start/next/error";
import font, { localFamily, fontParts, nextFont, localFont } from "../../src/start/next/font";
import { GeistSans, GeistMono } from "../../src/start/geist/font";
const Lazy = dynamic(() => import("./lazy"));
const opts = { src: "./fixture.woff2" };
export function Examples() {
  return <main>
    <Link href={{ pathname: "/", query: { audited: "yes" } }}>fixture link</Link>
    <Image src="/fixture.svg" alt="fixture image" width={30} height={20} />
    <img {...getImageProps({ src: "/props.svg", alt: "fixture props", width: 40, height: 20 }).props} />
    <Script id="fixture-script" src="/not-fetched.js" />
    <Form action="/server"><button>fixture form</button></Form>
    <ErrorPage statusCode={418} title="fixture error" />
    <p data-fonts={[font(opts).className, localFont(opts).className, nextFont("Example").className,
      localFamily(opts), fontParts("Example").className, GeistSans.className, GeistMono.className].join("|")}>fixture fonts</p>
    <Lazy />
  </main>;
}`;
const server = `
import * as React from "react";
import { Examples } from "../examples/shared";
import { Inter } from "next/font/google";
import Local from "next/font/local";
import { locale } from "next/root-params";
import { headers, cookies } from "../../src/start/next/headers";
import * as cache from "../../src/start/next/cache";
import * as meta from "../../src/start/metadata";
import * as compat from "../../src/start/next/server";
const inter = Inter({ subsets: ["latin"] });
const local = Local({ src: "./fixture.woff2" });
const memo = cache.unstable_cache(async () => "fixture cache");
export const metadata = { title: "fixture page metadata" };
export default async function Page() {
  if (typeof React.useState === "function") throw new Error("expected react-server React");
  const header = (await headers()).get("x-fixture-probe");
  const cookie = (await cookies()).get("fixture")?.value;
  // Tag/refresh mutators are used in actions in Next, not in the render phase.
  cache.unstable_noStore(); cache.noStore();
  cache.cacheLife("default"); cache.unstable_cacheLife("default");
  cache.cacheTag("fixture"); cache.unstable_cacheTag("fixture");
  const metadata = meta.metadataToHead({ title: "fixture title" });
  const head = meta.routeHead(meta.metadataToHead({ title: "fixture head" }), { matches: [], match: { id: "/server" } });
  const robots = meta.robotsToText({ rules: { userAgent: "*", allow: "/" } });
  const sitemap = meta.sitemapToXml([{ url: "https://fixture.invalid/" }]);
  const req = compat.toNextRequest(new Request("https://fixture.invalid/", { headers: { cookie: "fixture=yes" } }));
  const nextReq = new compat.NextRequest("https://fixture.invalid/fixture");
  const event = new compat.NextFetchEvent(nextReq);
  compat.after(() => undefined);
  const next = compat.NextResponse.next({ request: { headers: new Headers({ "x-fixture": "forwarded" }) } });
  const rewrite = compat.NextResponse.rewrite(new URL("https://fixture.invalid/rewritten"));
  const cookieText = compat.serializeCookie({ name: "audit", value: "yes" });
  const response = await compat.appRouteResponse(() => compat.NextResponse.json({ body: "fixture response" }));
  return <>
    <p>{header}::{cookie}</p>
    <p>{await memo()}</p>
    <p className={inter.className + " " + local.className}>fixture inter and local</p>
    <p>root locale {await locale()}</p>
    <p>{metadata.meta?.length}::{head.meta?.length}::{meta.DEFAULT_VIEWPORT.name}</p>
    <pre>{robots}</pre><pre>{sitemap}</pre>
    <p>{req.cookies.get("fixture")?.value}::{(await response.json()).body}</p>
    <p>{event.sourcePage}::{String(compat.userAgent(req).isBot)}::{String(cache.wasRevalidated())}</p>
    <p>{nextReq.nextUrl.pathname}::{String(compat.isNextResponseNext(next))}::{compat.nextRequestHeaders.get(next)?.get("x-fixture")}::{compat.rewriteOf(rewrite)}::{cookieText}</p>
    <Examples />
  </>;
}`;
const client = `
"use client";
import dynamic from "../../../src/start/next/dynamic";
import * as nav from "../../../src/start/next/navigation";
import { useReportWebVitals } from "../../../src/start/next/web-vitals";
import { formatUrl } from "../../../src/start/next/link";
import { Examples } from "../../examples/shared";
const ClientOnly = dynamic(() => import("../../examples/lazy"), {
  ssr: false, loading: () => <p>fixture browser-only fallback</p>
});
export default function Page() {
  useReportWebVitals(() => {});
  nav.useServerInsertedHTML(() => null);
  const router = nav.useRouter();
  const params = nav.useParams();
  const path = nav.usePathname();
  const search = nav.useSearchParams();
  if (!(search instanceof nav.ReadonlyURLSearchParams)) throw new Error("search params shim is missing");
  const segments = nav.useSelectedLayoutSegments();
  const segment = nav.useSelectedLayoutSegment();
  return <>
    <p>{path}::{params.slug}::{search.get("search")}::{typeof router.push}</p>
    <p>{segments.join(",")}::{segment ?? "no segment"}</p>
    <p>{formatUrl({ pathname: "/server", hash: "format-url" })}</p>
    <Examples /><ClientOnly />
  </>;
}`;

const importPaths = [
  ...Object.entries(infrastructure).filter(([, [kind]]) => kind === "rsc").map(([file]) => file),
  ...Object.values(scenarios).flatMap(group => Object.keys(group)),
];
const nodeOnlyPaths = Object.entries(infrastructure)
  .filter(([, [kind]]) => kind === "config" || kind === "nitro")
  .map(([file]) => file);
function auditNodeTools() {
  // These helpers run in Vite config or Nitro bootstrap, not bundled into RSC.
  // Verify their native imports under the export condition without forcing
  // Node-only dependencies, such as Vite itself, into the RSC app graph.
  run(dir, process.execPath, ["--conditions=react-server", "--input-type=module", "-e", `
    import assert from "node:assert/strict";
    import * as React from "react";
    await import("vite");
    assert.notEqual(typeof React.useState, "function");
    for (const name of ["window", "document"]) Object.defineProperty(globalThis, name, {
      configurable: true, get() { throw new Error("Node tooling import read " + name); },
    });
    for (const [file, exports] of ${JSON.stringify(nodeOnlyPaths.map(file => [file, runtimeExports(file)]))}) {
      const module = await import("./src/start/" + file);
      for (const exported of exports) assert.ok(exported in module, file + ": " + exported);
    }
  `]);
}
const imports = `
import * as React from "react";
const audit = [
  ${importPaths.map(file => `[${JSON.stringify(file)}, ${JSON.stringify(runtimeExports(file))}, () => import(${JSON.stringify("../../src/start/" + file)})]`).join(",\n  ")}
];
export default async function Page() {
  if (typeof React.useState === "function") throw new Error("expected react-server React");
  const loaded = [];
  const globals = ["window", "document"];
  const original = globals.map(name => Object.getOwnPropertyDescriptor(globalThis, name));
  try {
    for (const name of globals) Object.defineProperty(globalThis, name, {
      configurable: true, get() { throw new Error("RSC import read " + name); },
    });
    for (const [name, exports, load] of audit) {
      try {
        const module = await load();
        for (const exported of exports) {
          if (!(exported in module)) throw new Error("Missing runtime export " + exported);
        }
      } catch (error) {
        throw new Error("RSC import failed: " + name, { cause: error });
      }
      loaded.push(<li key={name}>{name}</li>);
    }
  } finally {
    for (const [index, name] of globals.entries()) {
      if (original[index]) Object.defineProperty(globalThis, name, original[index]);
      else Reflect.deleteProperty(globalThis, name);
    }
  }
  return <ul>{loaded}</ul>;
}`;

const navigation = {
  redirect: ["redirect('/en/server', RedirectType.replace)", 307, "/en/server"],
  permanentRedirect: ["permanentRedirect('/en/server')", 308, "/en/server"],
  notFound: ["notFound()", 404, undefined],
  unstable_rethrow: ["try { notFound(); } catch (error) { unstable_rethrow(error); }", 404, undefined],
};
const forbidden = [...serverHooks, "useServerInsertedHTML"];
const clientOnlyCalls = [...forbidden, "useReportWebVitals"];

function writeForbidden(compat) {
  if (!compat) {
    write("app/forbidden/page.tsx", `
      import { ${forbidden.join(", ")} } from "next/navigation";
      export default function Page() {
        ${forbidden.map(hook => `${hook}(${hook === "useServerInsertedHTML" ? "() => null" : ""});`).join("\n")}
        return <p>unreachable</p>;
      }`);
    return;
  }
  for (const hook of clientOnlyCalls) {
    const module = hook === "useReportWebVitals" ? "web-vitals" : "navigation";
    writeApp(`forbidden/${hook.toLowerCase()}/page.tsx`, `
      import { ${hook} } from "../../../src/start/next/${module}";
      export default function Page() { ${hook}(${hook === "useReportWebVitals" || hook === "useServerInsertedHTML" ? "() => null" : ""}); return <p>unexpected hook continuation</p>; }`);
  }
}

function assertNextDiagnostics() {
  const build = spawnSync(process.execPath, ["node_modules/next/dist/bin/next", "build", "--webpack"], {
    cwd: dir, encoding: "utf8", env: { ...process.env, NEXT_TELEMETRY_DISABLED: "1" },
  });
  const output = build.stdout + build.stderr;
  assert.ok(build.status > 0, output);
  for (const hook of forbidden) {
    assert.ok(output.includes(`depends on \`${hook}\` into a React Server Component`), `Next compile diagnostic for ${hook}:\n${output}`);
  }
  console.log(`Next 16.2.0 rejected ${forbidden.length} RSC hook imports before boot`);
  for (const file of ["app/forbidden", ".next", "tsconfig.json", "next-env.d.ts"]) rmSync(join(dir, file), { recursive: true, force: true });
}

const controls = Object.keys(navigation).map(name => [name, name.toLowerCase().replaceAll("_", "-")]);
const controlBody = (name, module, client) => `
  ${client ? '"use client";' : ""}
  import { RedirectType, redirect, permanentRedirect, notFound, unstable_rethrow } from ${JSON.stringify(module)};
  export default function Page() { ${navigation[name][0]}; return <p>unexpected terminal continuation</p>; }
`;
async function clientControls(origin, prefix) {
  return Object.fromEntries(await Promise.all(controls.map(async ([name, slug]) => {
    const result = await request(origin, `${prefix}/client-control/${slug}`);
    assert.doesNotMatch(result.body, /<p>unexpected terminal continuation<\/p>/);
    return [name, {
      status: result.status,
      location: result.headers.location,
      notFoundBody: /<p>fixture not found<\/p>/.test(result.body),
    }];
  })));
}

try {
  write("package.json", JSON.stringify({
    name: "stand-in-runtime-fixture", type: "module", private: true,
    scripts: { build: "next build", start: "next start" },
    dependencies: { next: "16.2.0", react: "19.2.7", "react-dom": "19.2.7", "web-vitals": "5.2.0" },
    devDependencies: { typescript: "^5.9.3", "@types/react": "^19.2.0", "@types/node": "^22.0.0" },
  }));
  write("app/layout.tsx", `export default function Layout({children}) { return <html><body>{children}</body></html>; }`);
  write("app/page.tsx", `export default function Page() { return <p>ready</p>; }`);
  run(dir, "npm", ["install", "--no-audit", "--no-fund"]);
  writeForbidden(false);
  assertNextDiagnostics();
  const missing = `export default function Missing() { return <p>fixture not found</p>; }`;
  write("app/not-found.tsx", missing);
  for (const [name, slug] of controls) write(`app/client-control/${slug}/page.tsx`, controlBody(name, "next/navigation", true));
  run(dir, process.execPath, ["node_modules/next/dist/bin/next", "build", "--webpack"]);
  const nextClient = await withBuiltServer(dir, { framework: "next" }, origin => clientControls(origin, ""));
  for (const file of ["app", ".next", "tsconfig.json", "next-env.d.ts"]) rmSync(join(dir, file), { recursive: true, force: true });
  writeApp("layout.tsx", `export default function Layout({children}) { return <html><body>{children}</body></html>; }`);
  writeApp("page.tsx", `export default function Page() { return <p>ready</p>; }`);
  writeApp("not-found.tsx", missing);
  writeApp("examples/lazy.tsx", `export default function Lazy() { return <b>fixture lazy content</b>; }`);
  writeApp("examples/shared.tsx", shared);
  writeApp("server/page.tsx", server);
  writeApp("server/fixture.woff2", "fixture font asset; not downloaded by these HTTP probes");
  writeApp("client/[slug]/page.tsx", client);
  writeApp("imports/page.tsx", imports);
  writeApp("cache/route.ts", `
    import * as cache from "../../src/start/next/cache";
    export async function POST() {
      cache.revalidateTag("fixture"); cache.updateTag("fixture"); cache.revalidatePath("/en/server");
      cache.refresh(); cache.unstable_expireTag("fixture"); cache.unstable_expirePath("/en/server");
      return Response.json({ revalidated: cache.wasRevalidated() });
    }`);
  for (const [name, slug] of controls) {
    writeApp(`${slug}/page.tsx`, controlBody(name, "../../src/start/next/navigation", false));
    writeApp(`client-control/${slug}/page.tsx`, controlBody(name, "../../../src/start/next/navigation", true));
  }
  writeForbidden(true);
  migrateFixture(dir);
  for (const file of ["next/image.tsx", "next/image-component.tsx", "next/image-props.ts", "next/root-params.ts", "next/font-google.ts"]) {
    assert.ok(existsSync(join(dir, "src/start", file)), `migration emitted ${file}`);
  }
  // Some templates are normally pruned based on usage. Install only the missing
  // copies in this synthetic fixture; real emitted files still come from the CLI.
  for (const [file, contents] of Object.entries(STAND_IN_FILES)) {
    if (file !== "next/font-google.ts" && !existsSync(join(dir, "src/start", file))) write(`src/start/${file}`, contents);
  }
  auditNodeTools();
  const negative = join(dir, "src/routes/$locale/forbidden");
  const parked = join(dir, "negative-routes");
  renameSync(negative, parked);
  run(dir, process.execPath, ["node_modules/vite/bin/vite.js", "build"]);

  const failures = [];
  const check = (label, fn) => {
    try { fn(); }
    catch (error) { failures.push(new Error(label, { cause: error })); }
  };
  const startClient = await withBuiltServer(dir, { framework: "start", ready: locale }, async origin => {
    const imported = await request(origin, `${locale}/imports`);
    check("RSC module import audit", () => {
      assert.equal(imported.status, 200);
      for (const file of importPaths) assert.ok(imported.body.includes(`<li>${file}</li>`), file);
    });
    for (const [url, markers] of [
      ["/server", [
        /fixture header(?:(?:<!-- -->)|:)*fixture cookie/, /fixture cache/, /fixture inter and local/,
        /root locale (?:<!-- -->)?en/, /User-agent: \*/i, /fixture response/,
        /<title>fixture page metadata<\/title>/, /fixture\.invalid/, /audit=yes/,
      ]],
      ["/client/example?search=value", [/client\/example.*example.*value.*function/, /fixture browser-only fallback/, /\/server#format-url/]],
    ]) {
      const result = await request(origin, locale + url, { headers: { "x-fixture-probe": "fixture header", cookie: "fixture=fixture%20cookie" } });
      check(url, () => {
        assert.equal(result.status, 200);
        for (const marker of [
          /<a[^>]*href="\/\?audited=yes"[^>]*>fixture link<\/a>/,
          /<img[^>]*alt="fixture image"[^>]*src="\/fixture\.svg"/,
          /<img[^>]*alt="fixture props"[^>]*src="\/props\.svg"/,
          /<form[^>]*action="\/server"/, /fixture error/,
          /data-fonts="[^"]+"/, /<b>fixture lazy content<\/b>/,
          ...markers,
        ]) assert.match(result.body, marker, `${url}: ${marker}`);
        assert.doesNotMatch(result.body, /<script[^>]+id="fixture-script"/, "afterInteractive Script only installs in a browser");
      });
    }
    for (const [name, [, status, location]] of Object.entries(navigation)) {
      const result = await request(origin, `${locale}/${name.toLowerCase().replaceAll("_", "-")}`);
      check(name, () => {
        assert.equal(result.status, status);
        if (location) assert.equal(result.headers.location, location);
        else assert.match(result.body, /fixture not found/);
      });
    }
    const cache = await request(origin, `${locale}/cache`, { method: "POST" });
    check("cache mutation request", () => {
      assert.equal(cache.status, 200);
      assert.deepEqual(JSON.parse(cache.body), { revalidated: true });
    });
    return await clientControls(origin, locale);
  });
  assert.deepEqual(failures.map(error => ({ case: error.message, error: error.cause?.message })), []);
  console.log(`RSC import audit: ${importPaths.length} templates, ${importPaths.flatMap(runtimeExports).length} exports; ${nodeOnlyPaths.length} Node tooling modules, ${nodeOnlyPaths.flatMap(runtimeExports).length} exports under native react-server`);
  const clientControlsMatch = isDeepStrictEqual(startClient, nextClient);
  if (!clientControlsMatch) {
    assert.deepEqual(startClient, Object.fromEntries(controls.map(([name]) => [
      name, { status: 200, location: undefined, notFoundBody: false },
    ])));
  }
  await test("Client Component SSR terminal navigation matches Next", {
    todo: clientControlsMatch ? false : "Start commits a 200 shell when a Client Component throws a terminal during SSR",
  }, () => {
    assert.deepEqual(startClient, nextClient);
  });
  renameSync(parked, negative);
  const build = spawnSync(process.execPath, ["node_modules/vite/bin/vite.js", "build"], { cwd: dir, encoding: "utf8" });
  assert.ifError(build.error);
  assert.equal(build.signal, null);
  if (build.status !== 0) {
    const output = build.stdout + build.stderr;
    for (const hook of forbidden) assert.match(output, new RegExp(`${hook}[^\\n]*(?:client|server)|(?:client|server)[^\\n]*${hook}\\b`, "i"));
    console.log("Start rejected the RSC navigation hooks before boot");
  } else {
    const observedHooks = {};
    await withBuiltServer(dir, { framework: "start", ready: locale }, async origin => {
      for (const hook of clientOnlyCalls) {
        const result = await request(origin, `${locale}/forbidden/${hook.toLowerCase()}`);
        observedHooks[hook] = result.status;
      }
    });
    // Pin the observed failure modes. A new outcome must be reviewed; it isn't
    // automatically a pass just because these cases currently have a TODO.
    assert.deepEqual(observedHooks, Object.fromEntries(clientOnlyCalls.map(hook => [hook, hook === "useServerInsertedHTML" ? 200 : 500])));
    await test("Start rejects client hooks at build/import time with a named diagnostic, like Next", {
      todo: "Start has no equivalent of Next's RSC import validator yet",
    }, () => {
      assert.deepEqual(observedHooks, {}, "These forbidden calls passed build; values are their request-time HTTP statuses");
    });
  }
} finally {
  rmSync(dir, { recursive: true, force: true });
  console.log(`Stand-in production fixture: ${((performance.now() - startedAt) / 1000).toFixed(1)}s`);
}
