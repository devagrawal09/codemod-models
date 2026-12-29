// stand-ins/google-fonts.ts, the migrated build's next/font/google self-hosting, with a stubbed fetch.
import { test } from "node:test";
import assert from "node:assert/strict";
import { mkdtempSync, rmSync } from "node:fs";
import { tmpdir } from "node:os";
import { join } from "node:path";

import { googleFonts, type GoogleFont } from "../stand-ins/google-fonts.ts";

const url = "https://fonts.googleapis.com/css2?family=Inter:wght@100..900&display=swap";
const font: GoogleFont = { family: "Inter", url, preload: ["latin"] };
const face = (subset: string, file: string) => `/* ${subset} */
@font-face {
  font-family: 'Inter';
  src: url(https://fonts.gstatic.com/s/inter/${file}.woff2) format('woff2');
}
`;
const sheet = face("cyrillic", "c") + face("latin", "l");

/** The plugin's hooks, run as Vite runs them for one build or dev server. */
function run(root: string, command: "build" | "serve", request: typeof fetch, fonts = [font], base = "/") {
  const warnings: string[] = [];
  const emitted = new Map<string, string>();
  const plugin = googleFonts(fonts, { fetch: request, retries: 1 }) as unknown as {
    configResolved(config: object): void;
    transform(code: string, id: string): Promise<{ code: string } | null>;
    generateBundle(this: object): Promise<void>;
  };
  plugin.configResolved({ root, base, command, logger: { warn: (m: string) => warnings.push(m), warnOnce: () => {} } });
  return {
    warnings,
    emitted,
    css: async () => (await plugin.transform(".__nf_inter {}", `${root}/src/start/next/fonts.css?transform-only`))!.code,
    preloads: async () => (await plugin.transform("", `${root}/src/start/google-font-preloads.ts`))!.code,
    transform: (id: string) => plugin.transform("", id),
    bundle: () =>
      plugin.generateBundle.call({
        environment: { config: { consumer: "client" } },
        emitFile: (file: { fileName: string; source: Buffer }) => emitted.set(file.fileName, file.source.toString()),
      }),
  };
}

const stub = (seen: string[]) =>
  (async (input: string | URL | Request, init?: RequestInit) => {
    seen.push(String(input));
    assert.match(new Headers(init?.headers).get("user-agent")!, /Chrome/);
    return new Response(String(input) === url ? sheet : `bytes of ${String(input).split("/").at(-1)}`);
  }) as typeof fetch;

const inTemp = async (body: (root: string) => Promise<void>) => {
  const root = mkdtempSync(join(tmpdir(), "google-fonts-"));
  try {
    await body(root);
  } finally {
    rmSync(root, { recursive: true, force: true });
  }
};

test("the stylesheet and font files become the app's own, under the base path, and are fetched once", () =>
  inTemp(async (root) => {
    const seen: string[] = [];
    const first = run(root, "build", stub(seen), [font], "/docs/");
    const css = await first.css();
    await first.bundle();
    assert.doesNotMatch(css, /gstatic|googleapis/);
    assert.match(css, /\.__nf_inter \{\}$/);
    const names = [...css.matchAll(/url\(\/docs\/(_next\/static\/media\/[0-9a-f]{16}\.woff2)\)/g)].map((m) => m[1]!);
    assert.deepEqual(names.map((name) => first.emitted.get(name)), ["bytes of c.woff2", "bytes of l.woff2"]);
    // Only the latin file is preloaded.
    const preloads = await first.preloads();
    assert.ok(preloads.includes(`"href":"/docs/${names[1]}"`), preloads);
    assert.ok(!preloads.includes(names[0]!), preloads);
    assert.equal(seen.length, 3);
    assert.equal(await first.transform(`${root}/src/start/next/fonts.css?url`), null);
    assert.equal(await run(root, "build", stub(seen), [font], "/docs/").css(), css);
    assert.equal(seen.length, 3);
  }));

test("quoted sources with or without format keep the chosen subset when two faces share a file", () =>
  inTemp(async (root) => {
    const source = "https://fonts.gstatic.com/s/inter/shared.woff2";
    const stylesheet = `/* Google Fonts stylesheet */
/* cyrillic */
@font-face {
  SRC: URL( "${source}" ) FORMAT('woff2') ;
  unicode-range: U+0400-045F;
}
/* latin */
@font-face
{
  src: url(
    '${source}'
  );
  unicode-range: U+0000-00FF;
}
body { font-family: 'Inter'; }`;
    const seen: string[] = [];
    const request = (async (input: string) => {
      seen.push(input);
      return new Response(input === url ? stylesheet : "shared bytes");
    }) as typeof fetch;
    const build = run(root, "build", request, [font], "/docs/");
    const css = await build.css();
    await build.bundle();
    const [name] = build.emitted.keys();
    assert.ok(name);
    assert.deepEqual([...build.emitted.values()], ["shared bytes"]);
    assert.deepEqual(seen, [url, source]);
    const href = `/docs/${name}`;
    assert.ok(css.includes(`SRC: url(${href}) FORMAT('woff2') ;`));
    assert.ok(css.includes(`src: url(${href});`));
    assert.ok(css.includes("/* Google Fonts stylesheet */"));
    assert.ok(css.includes("unicode-range: U+0000-00FF;"));
    assert.doesNotMatch(css, /gstatic|body \{/);
    assert.equal((await build.preloads()).split(href).length, 2, "one preload for the shared file");
  }));

test("a failed download fails the build, and vite dev warns and shows the fallback font", () =>
  inTemp(async (root) => {
    let tries = 0;
    const offline = (async () => {
      tries++;
      throw new Error("getaddrinfo ENOTFOUND");
    }) as typeof fetch;
    await assert.rejects(run(root, "build", offline).css(), /Failed to fetch `Inter` from Google Fonts: getaddrinfo ENOTFOUND/);
    assert.equal(tries, 2);
    const dev = run(root, "serve", offline);
    assert.equal(await dev.css(), ".__nf_inter {}");
    assert.match(dev.warnings.join(), /Failed to fetch `Inter`.*Using the fallback font/);
  }));

test("a font file that answers with an error fails the build, and nothing outside Google Fonts is fetched", () =>
  inTemp(async (root) => {
    const missing = (async (input: string) => new Response(input === url ? sheet : "no", { status: input === url ? 200 : 404 })) as unknown as typeof fetch;
    await assert.rejects(run(root, "build", missing).css(), /answered 404/);
    const seen: string[] = [];
    const elsewhere = { family: "Inter", url: "https://example.com/css2" };
    await assert.rejects(run(root, "build", stub(seen), [elsewhere]).css(), /not a Google Fonts URL/);
    assert.deepEqual(seen, []);
  }));

test("unexpected sheets cannot make browsers load a remote stylesheet or enter the app as other CSS", async () => {
  for (const suffix of ['@import "https://example.com/elsewhere.css";', "p { color: red; }", "/* not closed"]) {
    await inTemp(async (root) => {
      const request = (async (_input: string, init: RequestInit) => {
        assert.equal(init.redirect, "error");
        return new Response(sheet + suffix);
      }) as unknown as typeof fetch;
      await assert.rejects(run(root, "build", request).css(), /unsupported Google Fonts CSS/);
    });
  }
});

test("an unsupported source in one face rejects the sheet before downloading any font files", async () => {
  const source = "https://fonts.gstatic.com/s/inter/l.woff2";
  for (const declaration of [
    `src: url(${source}) format('woff2')`, // no semicolon
    `src: url(${source}), url(${source});`,
    `src: url(${source}); src: url(${source});`,
    `src: url(${source}); font-family: /* unsupported here */ 'Inter';`,
  ]) {
    await inTemp(async (root) => {
      const seen: string[] = [];
      const request = (async (input: string) => {
        seen.push(input);
        return new Response(face("cyrillic", "c") + `/* latin */ @font-face { ${declaration} }`);
      }) as unknown as typeof fetch;
      await assert.rejects(run(root, "build", request).css(), /unsupported font source/);
      assert.deepEqual(seen, [url], declaration);
    });
  }
});

test("Google-only font download policy rejects foreign hosts, credentials, custom ports, schemes, and paths", async () => {
  for (const bad of [
    "https://example.com/s/font/a.woff2",
    "https://fonts.gstatic.com:444/s/font/a.woff2",
    "https://u:p@fonts.gstatic.com/s/font/a.woff2",
    "http://fonts.gstatic.com/s/font/a.woff2",
    "https://fonts.gstatic.com/elsewhere/a.woff2",
    "https://fonts.gstatic.com/s/font/a.css",
  ]) {
    await inTemp(async (root) => {
      const seen: string[] = [];
      const request = (async (input: string, init: RequestInit) => {
        seen.push(input);
        assert.equal(init.redirect, "error");
        return new Response(sheet.replace("https://fonts.gstatic.com/s/inter/l.woff2", bad));
      }) as unknown as typeof fetch;
      await assert.rejects(run(root, "build", request).css(), /not a Google Fonts URL/);
      assert.deepEqual(seen, [url], bad);
    });
  }
});

test("under Vitest nothing is downloaded", () =>
  inTemp(async (root) => {
    const seen: string[] = [];
    process.env.VITEST = "true";
    try {
      assert.equal(await run(root, "serve", stub(seen)).transform(`${root}/src/start/next/fonts.css`), null);
    } finally {
      delete process.env.VITEST;
    }
    assert.deepEqual(seen, []);
  }));
