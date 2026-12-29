// Every request header a stand-in reads is either the pipeline's own (stripped from every incoming request,
// stand-ins/next/internal-headers.ts) or one a client may send, listed here with why that's safe to trust as
// much as it is. A stand-in that starts reading a new header fails this until it's classified: a new internal
// header can't be added without being stripped.
import assert from "node:assert/strict";
import { readdirSync, readFileSync } from "node:fs";
import { test } from "node:test";
import ts from "typescript";

const { INTERNAL_HEADER_PREFIX, INTERNAL_REQUEST_HEADERS, isInternalRequestHeader } = await import("../stand-ins/next/internal-headers.ts");

/** Headers a client sends, read as the client's (or read from a response, not a request). */
const CLIENT_OR_RESPONSE: Record<string, string> = {
  "x-next-to-start-page": "the page hint: only on /_serverFn/ calls (dropped from every other request), and pageChecks takes it as a claim it checks against the router; trustedHeaders removes it before the function and proxy.ts see headers",
  "x-nextjs-data": "Next.js's own client header: it picks the form of a basePath/trailing-slash redirect's Location, as Next.js does for any client that sends it",
  cookie: "the client's cookies",
  host: "the request's host, as Next.js reads it for has: host",
  // Next keeps client-supplied forwarded values. The Vite and Nitro adapters fill only absent
  // values; the generated pipeline neither routes nor authorizes using them.
  "x-forwarded-for": "client value or socket peer default; not a trusted client identity",
  "x-forwarded-host": "client value or host default; not the request pipeline's routing host",
  "x-forwarded-port": "client value or socket port default",
  "x-forwarded-proto": "client value or socket scheme default; the value is read only for the missing-port fallback",
  accept: "content negotiation: whether a page request is a document (rememberPrefix)",
  "accept-encoding": "content negotiation: Vite's file server / Next.js chooses an encoding; a Range request reads the identity bytes as Next.js does",
  range: "HTTP Range request header: Next.js's send applies it to a static file's bytes",
  "if-range": "HTTP If-Range conditional header: Next.js's send's freshness check for a Range",
  origin: "CSRF check of server functions against the request's origin",
  "user-agent": "bot detection for streaming, as Next.js does",
  "content-type": "the body's type (pages API body parser; NextResponse.json on its own headers)",
  "if-modified-since": "pages API conditional responses",
  "if-none-match": "pages API conditional responses",
  "cache-control": "pages API conditional requests (no-cache), or read from a server function response",
  "content-security-policy": "response policy; an SSR nonce requires matching policies forwarded and returned by the proxy, never a client header alone",
  etag: "read from a response (the static server's validator), not a request",
  "last-modified": "read from a response (the static server's validator), not a request",
  "content-length": "read from a response (a static file's length), not a request",
  location: "read from a response (a redirect), not a request",
  vary: "read from a response (the static server's, merged with a rule's), not a request",
};

/** The header names a stand-in reads: x.headers.get/has(NAME), getRequestHeader(NAME), x.headers[NAME]. */
function readsIn(file: string, text: string): { name: string; at: string; responseFallback?: boolean }[] {
  const source = ts.createSourceFile(file, text, ts.ScriptTarget.Latest, true, file.endsWith(".tsx") ? ts.ScriptKind.TSX : ts.ScriptKind.TS);
  const constants = new Map<string, string>();
  const imported = new Map<string, string>();
  const visitDecl = (node: ts.Node): void => {
    if (ts.isVariableDeclaration(node) && ts.isIdentifier(node.name) && node.initializer && ts.isStringLiteralLike(node.initializer))
      constants.set(node.name.text, node.initializer.text);
    if (ts.isImportSpecifier(node)) imported.set(node.name.text, (node.propertyName ?? node.name).text);
    ts.forEachChild(node, visitDecl);
  };
  visitDecl(source);
  const internal: Record<string, string> = { PATH_PREFIX_HEADER: "x-next-path-prefix", ORIGINAL_COOKIE_HEADER: "x-next-original-cookie", PAGE_LOCATION_HEADER: "x-next-to-start-page" };
  const nameOf = (arg: ts.Expression | undefined): string | null => {
    if (!arg) return null;
    if (ts.isStringLiteralLike(arg)) return arg.text.toLowerCase();
    if (ts.isIdentifier(arg)) {
      const local = constants.get(arg.text);
      if (local) return local.toLowerCase();
      const original = imported.get(arg.text) ?? arg.text;
      if (internal[original]) return internal[original] ?? null;
      return `<${arg.text}>`;
    }
    return `<${arg.getText(source)}>`;
  };
  const found: { name: string; at: string; responseFallback?: boolean }[] = [];
  const at = (node: ts.Node) => `${file}:${source.getLineAndCharacterOfPosition(node.getStart(source)).line + 1}`;
  const visit = (node: ts.Node): void => {
    if (ts.isCallExpression(node) && ts.isPropertyAccessExpression(node.expression)) {
      const method = node.expression.name.text;
      const target = node.expression.expression.getText(source);
      if ((method === "get" || method === "has") && /headers$/i.test(target)) {
        const name = nameOf(node.arguments[0]);
        // Only a direct read from the response parameter in the fallback's
        // own body. A nested callback or a request's .headers must not match.
        const statement = ts.findAncestor(node, ts.isStatement);
        const body = statement?.parent;
        const fn = body && ts.isBlock(body) ? body.parent : undefined;
        const responseFallback = file === "next/server-core.ts" && name === "set-cookie" &&
          method === "get" && target === "headers" && node.arguments.length === 1 &&
          !!fn && ts.isFunctionDeclaration(fn) && fn.name?.text === "responseCookieLines" &&
          fn.body === body && fn.parameters.length === 1 && fn.parameters[0]?.name.getText(source) === "headers" &&
          ts.findAncestor(node, ts.isFunctionLike) === fn;
        if (name) found.push({ name, at: at(node), responseFallback });
      }
    }
    if (ts.isCallExpression(node) && ts.isIdentifier(node.expression) && node.expression.text === "getRequestHeader") {
      const name = nameOf(node.arguments[0]);
      if (name) found.push({ name, at: at(node) });
    }
    if (ts.isElementAccessExpression(node) && /headers$/i.test(node.expression.getText(source)) && !ts.isNumericLiteral(node.argumentExpression)) {
      const name = nameOf(node.argumentExpression);
      if (name) found.push({ name, at: at(node) });
    }
    ts.forEachChild(node, visit);
  };
  visit(source);
  return found;
}

function checkResponseFallback(reads: ReturnType<typeof readsIn>) {
  const allowed = reads.filter(read => read.responseFallback);
  assert.equal(allowed.length, 1, "expected exactly one response Set-Cookie fallback");
}

test("the response Set-Cookie exception cannot disappear, multiply or move to request headers", () => {
  const scan = (body: string) => readsIn("next/server-core.ts", `function responseCookieLines(headers: Headers) { ${body} }`);
  const read = 'headers.get("set-cookie");';
  checkResponseFallback(scan(read));
  for (const body of ["", read + read, `request.${read}`, `const nested = () => ${read}`]) {
    assert.throws(() => checkResponseFallback(scan(body)), /exactly one response/);
  }
});

test("every request header a stand-in reads is stripped as internal or classified as a client's", () => {
  const dir = new URL("../stand-ins/", import.meta.url);
  const unclassified: string[] = [];
  const seen = new Set<string>();
  const allowed: ReturnType<typeof readsIn> = [];
  for (const file of readdirSync(dir, { recursive: true }) as string[]) {
    if (!/\.tsx?$/.test(file) || file.endsWith(".d.ts") || file.startsWith("next/test-router")) continue;
    // next-config-at-build.ts evaluates next.config at build time: no request.
    if (file === "next-config-at-build.ts") continue;
    for (const read of readsIn(file, readFileSync(new URL(file, dir), "utf8"))) {
      const { name, at } = read;
      seen.add(name);
      // A name read through a variable (next.config's has rules, proxy.ts's own) is the app's, not ours.
      if (name.startsWith("<")) continue;
      // Only ResponseCookies reads this fallback on its own response for
      // Fetch implementations without getSetCookie. Never trust it on a request.
      if (read.responseFallback) {
        allowed.push(read);
        continue;
      }
      if (isInternalRequestHeader(name) || name in CLIENT_OR_RESPONSE) continue;
      unclassified.push(`${at}: ${name}`);
    }
  }
  checkResponseFallback(allowed);
  assert.deepEqual(unclassified, [], "classify each: add it to stand-ins/next/internal-headers.ts (stripped) or to CLIENT_OR_RESPONSE here, with why");
  // The internal ones the stand-ins read are on the strip list, and nothing on it is a client's.
  for (const name of INTERNAL_REQUEST_HEADERS) assert.ok(seen.has(name), `${name} is on the strip list but no stand-in reads it`);
  for (const name of Object.keys(CLIENT_OR_RESPONSE)) assert.ok(!isInternalRequestHeader(name), name);
  assert.equal(INTERNAL_HEADER_PREFIX, "x-middleware-");
});

/**
 * Cookies the stand-ins define and read, client-controlled by nature, each allowed only where it decides nothing
 * on the server: a use anywhere else fails until it's classified.
 */
const COOKIE_USES: Record<string, { where: (string | RegExp)[]; why: string }> = {
  __next_path_prefix: {
    // The server reads it to clear a stale one, and (clientPrefix) to see that a navigation's page now routes under
    // another prefix than the browser's router adds, which only makes the browser load the document again; the
    // browser's router reads it to show URLs without the prefix.
    where: ["next/request.ts#rememberPrefix", "next/request.ts#clientPrefix", /^path-prefix\.ts#client$/],
    why: "the server never routes by it (it takes the prefix from its own proxy run); a client that sets it can at most make its own navigation reload the document, where the pipeline routes it; in the browser it only steers the client router, whose data comes through server functions pageChecks checks",
  },
};

test("every cookie a stand-in reads by name is used only where it's classified as the client's to set", () => {
  const dir = new URL("../stand-ins/", import.meta.url);
  const misplaced: string[] = [];
  const defined = new Set<string>();
  for (const file of readdirSync(dir, { recursive: true }) as string[]) {
    if (!/\.tsx?$/.test(file) || file.endsWith(".d.ts")) continue;
    const text = readFileSync(new URL(file, dir), "utf8");
    const source = ts.createSourceFile(file, text, ts.ScriptTarget.Latest, true, file.endsWith(".tsx") ? ts.ScriptKind.TSX : ts.ScriptKind.TS);
    // Cookie names a stand-in defines (const X_COOKIE = "name") or reads literally (cookies.get("name")).
    const names = new Map<string, string>();
    const collect = (node: ts.Node): void => {
      if (ts.isVariableDeclaration(node) && ts.isIdentifier(node.name) && /_COOKIE$/.test(node.name.text) && node.initializer && ts.isStringLiteralLike(node.initializer))
        names.set(node.name.text, node.initializer.text);
      if (ts.isCallExpression(node) && ts.isPropertyAccessExpression(node.expression) && /^(get|has)$/.test(node.expression.name.text) && /cookies\)?$/.test(node.expression.expression.getText(source)) && node.arguments[0] && ts.isStringLiteralLike(node.arguments[0]))
        misplaced.push(`${file}: cookies.${node.expression.name.text}(${JSON.stringify(node.arguments[0].text)}): classify it in COOKIE_USES`);
      ts.forEachChild(node, collect);
    };
    collect(source);
    for (const [constant, name] of names) {
      defined.add(name);
      const allowed = COOKIE_USES[name];
      const where = (node: ts.Node): string => {
        for (let n: ts.Node | undefined = node.parent; n; n = n.parent) {
          if (ts.isFunctionDeclaration(n) && n.name) return `${file}#${n.name.text}`;
          if (ts.isCallExpression(n) && ts.isPropertyAccessExpression(n.expression) && /^(client|server)$/.test(n.expression.name.text)) return `${file}#${n.expression.name.text}`;
        }
        return `${file}#<module>`;
      };
      const visit = (node: ts.Node): void => {
        if (ts.isIdentifier(node) && node.text === constant && !ts.isVariableDeclaration(node.parent)) {
          const at = where(node);
          if (!allowed || !allowed.where.some((w) => (typeof w === "string" ? w === at : w.test(at)))) misplaced.push(`${at}: ${name}`);
        }
        ts.forEachChild(node, visit);
      };
      visit(source);
    }
  }
  assert.deepEqual(misplaced, [], "a cookie read where it isn't classified: take the value from the pipeline instead, or classify the use with why it decides nothing on the server");
  for (const name of Object.keys(COOKIE_USES)) assert.ok(defined.has(name), `${name} is classified but no stand-in defines it`);
});

test("internal header names match whatever case or spelling the client sends", () => {
  for (const name of ["x-next-path-prefix", "X-Next-Path-Prefix", "X-NEXT-ORIGINAL-COOKIE", "x-middleware-rewrite", "X-Middleware-Request-X-User"])
    assert.ok(isInternalRequestHeader(name), name);
  for (const name of ["x-next-to-start-page", "x-nextjs-data", "cookie", "x-pathname", "x-next-path-prefix-x"]) assert.ok(!isInternalRequestHeader(name), name);
});

// next.config's header rules can match a request header (has/missing): the one function that matches them strips
// the pipeline's internal headers itself, so a page, a static file or any future caller matches rules on the request
// a client could actually send, never on a forged internal header.
test("the header-rule matcher strips internal headers itself, whoever calls it", () => {
  const source = readFileSync(new URL("../stand-ins/next/request.ts", import.meta.url), "utf8");
  const start = source.indexOf("function ruleHeadersFrom(");
  assert.ok(start >= 0, "ruleHeadersFrom is in request.ts");
  // The async one only hands its rules to it.
  const outer = source.slice(source.indexOf("async function ruleHeaders("), start);
  assert.match(outer, /return ruleHeadersFrom\(/);
  assert.doesNotMatch(outer, /matchRuleParts/);
  const body = source.slice(start, source.indexOf("\n}\n", start));
  assert.match(body, /const seen = new Request\(url, \{ method: request\.method, headers: withoutHint\(withoutInternalHeaders\(request\.headers\), true\) \}\);/, "it builds the stripped request first");
  assert.doesNotMatch(body, /matchRuleParts\(rule, request,/, "and matches only on that one");
  assert.match(body, /matchRuleParts\(rule, seen,/);
});
