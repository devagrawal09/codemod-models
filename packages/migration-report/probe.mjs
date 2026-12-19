#!/usr/bin/env node
// @ts-nocheck -- standalone Node diagnostic, not part of the app source graph.
import { createHash } from "node:crypto";
import { once } from "node:events";
import { readFile } from "node:fs/promises";
import { request as httpRequest } from "node:http";
import { request as httpsRequest } from "node:https";
import { pathToFileURL } from "node:url";

const redirectStatuses = new Set([301, 302, 303, 307, 308]);
const loopback = new Map([["127.0.0.1", "127.0.0.1"], ["[::1]", "::1"], ["localhost", "127.0.0.1"]]);

function origin(input) {
  const url = new URL(input);
  if (!["http:", "https:"].includes(url.protocol) || !loopback.has(url.hostname) ||
      url.username || url.password || url.pathname !== "/" || url.search || url.hash) {
    throw new Error(`Expected a loopback origin (127.0.0.1, localhost or [::1]), not ${JSON.stringify(input)}`);
  }
  return url;
}

function inventory(report) {
  if (!report || !Array.isArray(report.routes)) throw new TypeError("The report must contain a routes array");
  const samples = new Map();
  const unsampled = [];
  for (const row of report.routes) {
    if (!row || typeof row.route !== "string" || !Array.isArray(row.samples)) {
      throw new TypeError("Each route must have a route string and a samples array");
    }
    if (row.samples.length === 0) unsampled.push(row.route);
    for (const sample of row.samples) {
      if (typeof sample !== "string" || sample[0] !== "/" || sample[1] === "/" || /[\\\u0000-\u001f\u007f]/.test(sample)) {
        throw new TypeError(`Unsafe sample for ${row.route}: ${JSON.stringify(sample)}`);
      }
      if (!samples.has(sample)) samples.set(sample, new Set());
      samples.get(sample).add(row.route);
    }
  }
  if (!samples.size) throw new Error("The report contains no sample URLs");
  return {
    samples: [...samples].sort(([a], [b]) => a < b ? -1 : a > b ? 1 : 0)
      .map(([sample, routes]) => ({ sample, routes: [...routes].sort() })),
    unsampled: [...new Set(unsampled)].sort(),
  };
}

function htmlTitle(bytes, contentType) {
  if (!/^\s*(?:text\/html|application\/xhtml\+xml)\b/i.test(contentType ?? "")) return null;
  // Raw title text, not browser normalization. Skip comments and raw-text
  // elements so literal tags inside an inline script are not page titles.
  // Quoted ">" characters aren't tag terminators.
  const html = bytes.toString("utf8");
  const tags = /<!--[^]*?(?:-->|$)|<(title|script|style|textarea)(?=[\s>])(?:[^>"']|"[^"]*"|'[^']*')*>/gi;
  let match;
  while ((match = tags.exec(html))) {
    if (!match[1]) continue;
    const tag = match[1].toLowerCase();
    const end = new RegExp(`</${tag}\\s*>`, "gi");
    end.lastIndex = tags.lastIndex;
    const closing = end.exec(html);
    if (!closing) return null;
    if (tag === "title") return html.slice(tags.lastIndex, closing.index);
    tags.lastIndex = end.lastIndex;
  }
  return null;
}

async function readHop(url, base, options) {
  if (url.origin !== base.origin || !loopback.has(url.hostname) || url.username || url.password) {
    throw new Error("Attempted request outside the configured loopback origin");
  }
  const requester = url.protocol === "https:" ? httpsRequest : httpRequest;
  // Never resolve even 'localhost' via DNS. The application still receives
  // the caller's exact Host, useful for middleware, redirects and locale rules.
  const req = requester({
    hostname: loopback.get(url.hostname),
    port: url.port,
    path: url.pathname + url.search,
    method: "GET",
    headers: { host: url.host, "accept-encoding": "identity" },
    agent: false,
    signal: AbortSignal.timeout(options.timeoutMs),
  });
  req.end();
  const [res] = await once(req, "response");
  const hash = createHash("sha256");
  const contentType = res.headers["content-type"] ?? null;
  const encoding = res.headers["content-encoding"] ?? "identity";
  const captureTitle = /^\s*(?:text\/html|application\/xhtml\+xml)\b/i.test(contentType ?? "") && encoding === "identity";
  const buffers = captureTitle ? [] : null;
  let bytes = 0;
  for await (const chunk of res) {
    bytes += chunk.length;
    if (bytes > options.maxBytes) {
      res.destroy();
      throw new Error(`Response exceeds ${options.maxBytes} bytes`);
    }
    hash.update(chunk);
    buffers?.push(chunk);
  }
  return {
    url: url.pathname + url.search,
    status: res.statusCode,
    location: res.headers.location ?? null,
    contentType,
    title: buffers ? htmlTitle(Buffer.concat(buffers, bytes), contentType) : null,
    contentEncoding: encoding,
    bodyBytes: bytes,
    bodySha256: hash.digest("hex"),
  };
}

async function probe(base, sample, options) {
  const hops = [];
  let url = new URL(sample, base);
  const visited = new Set();
  let stop = "response";
  try {
    for (;;) {
      // Fragments do not participate in the HTTP request or loop detection.
      const httpTarget = url.pathname + url.search;
      if (visited.has(httpTarget)) { stop = "redirect-loop"; break; }
      visited.add(httpTarget);
      const hop = await readHop(url, base, options);
      hops.push(hop);
      if (!redirectStatuses.has(hop.status) || hop.location === null) break;
      let target;
      try { target = new URL(hop.location, url); } catch { stop = "invalid-location"; break; }
      if (target.origin !== base.origin || target.username || target.password) { stop = "off-origin"; break; }
      if (hops.length > options.maxHops) { stop = "hop-limit"; break; }
      url = target;
    }
  } catch (error) {
    return { hops, stop: "error", error: error instanceof Error ? { code: error.code ?? null, message: error.message } : { code: null, message: String(error) } };
  }
  return { hops, stop };
}

function comparableLocation(location, base) {
  if (location === null) return null;
  // Leave relative Location spelling exact. Normalize the configured origin
  // only in absolute/scheme-relative values, since paired servers use different
  // ports. Keep raw Location on every output row for independent review.
  if (!/^(?:https?:)?\/\//i.test(location)) return location;
  const authority = /^(?:https?:)?\/\/[^/?#]*/i.exec(location)?.[0];
  if (!authority) return location;
  try {
    const parsed = new URL(location, base);
    if (parsed.origin === base.origin && !parsed.username && !parsed.password) {
      const protocolRelative = authority.startsWith("//");
      return (protocolRelative ? "//<same-origin>" : parsed.protocol + "//<same-origin>") + location.slice(authority.length);
    }
  } catch { /* preserve the invalid Location verbatim */ }
  return location;
}

const defaults = { timeoutMs: 15_000, maxBytes: 32 * 1024 * 1024, maxHops: 8 };

export async function compare(report, stockOrigin, migratedOrigin, options = {}) {
  const stock = origin(stockOrigin);
  const migrated = origin(migratedOrigin);
  const checks = { ...defaults, ...options };
  for (const key of Object.keys(defaults)) {
    if (!Number.isSafeInteger(checks[key]) || checks[key] < (key === "maxHops" ? 0 : 1)) {
      throw new TypeError(`Invalid ${key}: ${JSON.stringify(checks[key])}`);
    }
  }
  const { samples, unsampled } = inventory(report);
  const summary = { routes: report.routes.length, samples: samples.length, httpMatches: 0, bodyMatches: 0, exactMatches: 0, errors: 0, limited: 0 };
  const rows = [];
  for (const sample of samples) {
    // Consecutive and deterministic: same request order to each service.
    const before = await probe(stock, sample.sample, checks);
    const after = await probe(migrated, sample.sample, checks);
    const error = before.stop === "error" || after.stop === "error";
    const limited = before.stop === "hop-limit" || after.stop === "hop-limit";
    const comparable = !error && !limited && before.stop === after.stop &&
      before.hops.length === after.hops.length;
    const bodyMatch = comparable && before.hops.every((hop, j) =>
      hop.bodySha256 === after.hops[j].bodySha256 && hop.bodyBytes === after.hops[j].bodyBytes);
    const httpMatch = comparable && before.hops.every((hop, j) => {
      const other = after.hops[j];
      return hop.url === other.url && hop.status === other.status && hop.contentType === other.contentType &&
        hop.title === other.title && hop.contentEncoding === other.contentEncoding &&
        comparableLocation(hop.location, stock) === comparableLocation(other.location, migrated);
    });
    const exactMatch = httpMatch && bodyMatch;
    summary.errors += Number(error);
    summary.limited += Number(limited);
    summary.httpMatches += Number(httpMatch);
    summary.bodyMatches += Number(bodyMatch);
    summary.exactMatches += Number(exactMatch);
    rows.push({ ...sample, stock: before, migrated: after, matches: { http: httpMatch, body: bodyMatch, exact: exactMatch } });
  }
  return { summary, unsampled, rows };
}

async function main(args) {
  if (args.length !== 3) {
    console.error("Usage: node paired-probe.mjs REPORT.json STOCK_ORIGIN MIGRATED_ORIGIN");
    return 2;
  }
  const result = await compare(JSON.parse(await readFile(args[0], "utf8")), args[1], args[2]);
  console.log(JSON.stringify(result, null, 2));
  if (result.summary.errors || result.summary.limited) return 2;
  return result.summary.samples === result.summary.exactMatches ? 0 : 1;
}

if (process.argv[1] && import.meta.url === pathToFileURL(process.argv[1]).href) {
  try { process.exitCode = await main(process.argv.slice(2)); }
  catch (error) { console.error(error instanceof Error ? error.message : String(error)); process.exitCode = 2; }
}
