// Checks a running app's pages the way a browser would load them, without a browser: jsdom builds each page
// from the server's HTML, the page's scripts run (module scripts through Node's own module loader), and the
// page reports its status, whether React hydrated it, console and script errors, hydration errors, requests
// that failed, and whether clicking an in-app link navigates on the client (no full page load).
// jsdom has no layout or CSS: stylesheets only load, and APIs it lacks are stubbed (STUBS).
// Requests to other origins are refused, so nothing leaves the machine.
//
// usage: node --experimental-vm-modules scripts/check-pages.mjs <base url> <path>... [--json <file>]
import { writeFileSync } from "node:fs";
import vm from "node:vm";
import jsdom from "jsdom";

const { JSDOM, VirtualConsole, CookieJar, requestInterceptor } = jsdom;
const args = process.argv.slice(2);
const jsonAt = args.indexOf("--json");
const jsonFile = jsonAt === -1 ? null : args.splice(jsonAt, 2)[1];
const [base, ...paths] = args;
const origin = new URL(base).origin;
const QUIET = Number(process.env.CHECK_WAIT ?? 3000);

const STUBS = `
  window.matchMedia ??= (query) => ({ matches: false, media: query, onchange: null, addListener() {}, removeListener() {}, addEventListener() {}, removeEventListener() {}, dispatchEvent() { return false; } });
  window.IntersectionObserver ??= class { observe() {} unobserve() {} disconnect() {} takeRecords() { return []; } };
  window.ResizeObserver ??= class { observe() {} unobserve() {} disconnect() {} };
  window.requestIdleCallback ??= (cb) => setTimeout(() => cb({ didTimeout: false, timeRemaining: () => 50 }), 1);
  window.cancelIdleCallback ??= (id) => clearTimeout(id);
  window.scrollTo = () => {};
  Element.prototype.scrollIntoView ??= function () {};
`;
// Node's web APIs that jsdom's window lacks.
const NODE_GLOBALS = [
  "fetch", "Request", "Response", "ReadableStream", "WritableStream", "TransformStream", "TextEncoderStream", "TextDecoderStream",
  "CompressionStream", "DecompressionStream", "ByteLengthQueuingStrategy", "CountQueuingStrategy", "ReadableStreamDefaultReader",
  "ReadableStreamBYOBReader", "ReadableByteStreamController", "WritableStreamDefaultWriter", "MessageChannel", "MessagePort",
  "BroadcastChannel", "structuredClone",
];

const sameOrigin = (url) => new URL(url).origin === origin;
// What a browser sends with every request; servers pick a page's language and markup from them.
// Cookies the server sets stay for the next requests and for the page's scripts, as in a browser.
const cookieJar = new CookieJar();
async function browserFetch(request) {
  const cookie = cookieJar.getCookieStringSync(request.url);
  if (cookie && !request.headers.has("cookie")) request.headers.set("cookie", cookie);
  const response = await fetch(request, { redirect: "manual" });
  for (const line of response.headers.getSetCookie()) cookieJar.setCookieSync(line, request.url, { ignoreError: true });
  return response;
}
const BROWSER_HEADERS = { "accept-language": "en-US,en;q=0.9", "user-agent": new JSDOM("").window.navigator.userAgent };
// Stylesheets load, so their load events fire: React 19 holds a commit until the page's stylesheets load.
// Other origins (Google Fonts and the like) get an empty response.
const resources = { interceptors: [requestInterceptor((request) => (sameOrigin(request.url) ? undefined : new Response("", { status: 200 })))] };

let messages = [];
const describe = (value) => {
  if (value instanceof Error || value?.message) return `${value.name ?? "Error"}: ${value.message}`;
  if (typeof value === "string") return value;
  try {
    return JSON.stringify(value);
  } catch {
    return String(value);
  }
};
const note = (level, text) => messages.push({ level, text: text.slice(0, 500) });
process.on("unhandledRejection", (reason) => note("error", `unhandled rejection: ${describe(reason)}`));
process.on("uncaughtException", (error) => note("error", `uncaught: ${describe(error)}`));

async function checkPage(path) {
  messages = [];
  const result = { path, status: 0, hydrated: false, errors: [], hydrationErrors: [], failedRequests: [], nav: null };
  // Same-origin redirects are followed, as a browser does; one to another origin ends the check there.
  let url = new URL(path, base).href;
  let response;
  const redirects = [];
  for (;;) {
    response = await browserFetch(new Request(url, { headers: { ...BROWSER_HEADERS, accept: "text/html" } }));
    const location = response.status >= 300 && response.status < 400 ? response.headers.get("location") : null;
    if (!location) break;
    url = new URL(location, url).href;
    redirects.push(sameOrigin(url) ? new URL(url).pathname + new URL(url).search : url);
    if (!sameOrigin(url)) return { ...result, status: response.status, redirect: redirects.join(" -> "), offSite: true };
    if (redirects.length > 5) return { ...result, status: response.status, redirect: redirects.join(" -> "), loop: true };
  }
  result.status = response.status;
  if (redirects.length) result.redirectedTo = redirects.join(" -> ");

  const virtualConsole = new VirtualConsole();
  virtualConsole.on("error", (...a) => note("error", a.map(describe).join(" ")));
  virtualConsole.on("jsdomError", (e) => note(/not implemented: navigation/i.test(e.message) ? "full-load" : "error", `${e.message}${e.cause ? `: ${describe(e.cause)}` : ""}`));
  const dom = new JSDOM(await response.text(), { url, cookieJar, runScripts: "outside-only", pretendToBeVisual: true, virtualConsole, resources });
  const { window } = dom;
  const context = dom.getInternalVMContext();
  for (const name of NODE_GLOBALS) if (window[name] === undefined) window[name] = globalThis[name];
  window.fetch = (input, init) => {
    const target = new URL(typeof input === "string" || input instanceof URL ? String(input) : input.url, window.location.href);
    if (!sameOrigin(target)) return Promise.reject(new TypeError(`refused request to ${target.origin}`));
    const request = new Request(typeof input === "string" || input instanceof URL ? target : new Request(target, input), init);
    // What a browser adds to a same-origin request; servers check them to refuse cross-site requests.
    if (request.method !== "GET" && request.method !== "HEAD" && !request.headers.has("origin")) request.headers.set("origin", origin);
    request.headers.set("sec-fetch-site", "same-origin");
    for (const [key, value] of Object.entries(BROWSER_HEADERS)) if (!request.headers.has(key)) request.headers.set(key, value);
    return browserFetch(request).then((res) => {
      if (!res.ok) note("request", `${request.method} ${target.pathname} ${res.status}`);
      return res;
    });
  };
  vm.runInContext(STUBS, context);
  // jsdom sets document.currentScript only for scripts it runs itself; inline scripts read it to remove themselves.
  let currentScript = null;
  Object.defineProperty(window.document, "currentScript", { configurable: true, get: () => currentScript });

  const modules = new Map();
  const load = (specifier, referrer) => {
    const target = new URL(specifier, referrer).href;
    if (!modules.has(target)) {
      modules.set(target, (async () => {
        if (!sameOrigin(target)) throw new Error(`refused module from ${new URL(target).origin}`);
        return new vm.SourceTextModule(await (await fetch(target)).text(), {
          identifier: target,
          context,
          initializeImportMeta: (meta) => { meta.url = target; },
          importModuleDynamically,
        });
      })());
    }
    return modules.get(target);
  };
  const linker = (specifier, referencing) => load(specifier, referencing.identifier);
  // Imports can overlap (a dynamic import while another module graph links), and two graphs linking at once
  // may both reach one module: modules link one graph at a time, and each evaluates once.
  const evaluated = new WeakMap();
  let linking = Promise.resolve();
  const ready = async (module) => {
    const linked = linking.then(() => (module.status === "unlinked" ? module.link(linker) : undefined));
    linking = linked.catch(() => undefined);
    await linked;
    if (!evaluated.has(module)) evaluated.set(module, module.evaluate());
    await evaluated.get(module);
    return module;
  };
  async function importModuleDynamically(specifier, referencing) {
    return ready(await load(specifier, referencing.identifier ?? url));
  }
  const run = async (fn) => {
    try {
      await fn();
    } catch (error) {
      note("error", `script: ${describe(error)}`);
    }
  };

  const scripts = [...window.document.querySelectorAll("script")].filter((s) => !s.type || /^(text|application)\/javascript$|^module$/.test(s.type));
  // Classic scripts run as the page parses; module scripts after it, in document order.
  for (const script of scripts.filter((s) => s.type !== "module")) {
    await run(async () => {
      const code = script.src ? await (await window.fetch(script.src)).text() : script.textContent;
      currentScript = script;
      try {
        vm.runInContext(code, context, { filename: script.src || `${url}#inline` });
      } finally {
        currentScript = null;
      }
    });
  }
  window.document.dispatchEvent(new window.Event("DOMContentLoaded"));
  for (const [index, script] of scripts.entries()) {
    if (script.type !== "module") continue;
    await run(async () => {
      if (script.src) return ready(await load(script.src, url));
      const identifier = `${url}#inline-module-${index}`;
      return ready(new vm.SourceTextModule(script.textContent, { identifier, context, initializeImportMeta: (meta) => { meta.url = url; }, importModuleDynamically }));
    });
  }
  window.dispatchEvent(new window.Event("load"));
  await new Promise((r) => setTimeout(r, QUIET));
  result.hydrated = [...window.document.body?.querySelectorAll("*") ?? []].some((el) => Object.keys(el).some((k) => k.startsWith("__reactFiber$")));

  const link = [...window.document.querySelectorAll("a[href]")].find((a) => {
    const href = new URL(a.getAttribute("href"), url);
    return sameOrigin(href) && href.pathname !== new URL(url).pathname && !a.target && !a.hasAttribute("download") && !/\.\w{2,4}$/.test(href.pathname) && !href.pathname.startsWith("/api/");
  });
  if (link) {
    const to = new URL(link.getAttribute("href"), url).pathname;
    const before = messages.length;
    link.dispatchEvent(new window.MouseEvent("click", { bubbles: true, cancelable: true, button: 0 }));
    await new Promise((r) => setTimeout(r, QUIET));
    const fullLoad = messages.slice(before).some((m) => m.level === "full-load");
    // A redirect on the way (a guest sent to /login) still counts as client navigation: the page didn't reload.
    result.nav = { to, client: !fullLoad, landed: window.location.pathname };
  }
  for (const m of messages) {
    // Production React names hydration errors by number: 418 (mismatch), 419 and 423 (fell back to client rendering), 425 (text).
    if (m.level === "error" && /hydrat|server rendered HTML|React error #(418|419|421|422|423|425)\b/i.test(m.text)) result.hydrationErrors.push(m.text);
    else if (m.level === "error") result.errors.push(m.text);
    else if (m.level === "request") result.failedRequests.push(m.text);
  }
  window.close();
  return result;
}

const results = [];
for (const path of paths) results.push(await checkPage(path));
if (jsonFile) writeFileSync(jsonFile, `${JSON.stringify(results, null, 2)}\n`);
for (const r of results) {
  const nav = r.nav ? `nav ${r.nav.to} ${r.nav.client ? "client" : "FULL LOAD"}${r.nav.landed !== r.nav.to ? ` (landed on ${r.nav.landed})` : ""}` : "no link";
  const state = r.redirect ? `-> ${r.redirect} (${r.loop ? "REDIRECT LOOP" : "another site, not followed"})` : `${r.hydrated ? "hydrated" : "NOT HYDRATED"}, ${nav}`;
  console.log(`${r.path}${r.redirectedTo ? ` -> ${r.redirectedTo}` : ""} ${r.status} ${state}, ${r.errors.length} errors, ${r.hydrationErrors.length} hydration errors, ${r.failedRequests.length} failed requests`);
  const counts = new Map();
  for (const text of [...r.hydrationErrors, ...r.errors, ...r.failedRequests]) counts.set(text, (counts.get(text) ?? 0) + 1);
  for (const [text, count] of counts) console.log(`  ${count > 1 ? `${count}x ` : ""}${text}`);
}
process.exit(0);
