import type { SgNode } from "codemod/ast-grep";
import type { EntryPointRule } from "codemod/semantic";

/** Where a library's API is: its modules, the names it puts in the global scope, and the versions the facts were written for. */
export interface LibraryId {
  name: string;
  ecosystem: "npm" | "pypi" | "crates" | "platform";
  /** Module specifiers that reach it (`pg`, `node:fs`, `fs`); a specifier under one (`jose/jwt/verify`) counts too. */
  modules: string[];
  /** Names available without an import (`fetch`, `crypto`), also reached as `globalThis.x`, `window.x`, `self.x`. */
  globals?: string[];
  /** The version range the facts were written against, as documentation: `8.x`. */
  modeledFor: string;
}

/**
 * An API of a library, as a path from a module's exports. `()` means "the value that call or
 * `new` returns", so a method of a value is written after it: `exec`, `subtle.sign`,
 * `Pool().query`, `default().raw`. The default export called directly is `default`, and a value
 * called as a function (a tagged template or a call) is `default()()`. A `*` segment matches any
 * one name: `PrismaClient().*.create`.
 */
export type Api = string;

/**
 * One argument of a call: by position; a property of an options object at a position (a path
 * for nested options); or an argument of a later call in the same chain
 * (`new SignJWT(p).setProtectedHeader({ alg })`).
 *
 * Python (`ecosystem: "pypi"`): `{ arg, option }` is the parameter named `option`, passed by that
 * keyword or at position `arg` (counting after `self`); `arg: -1` for a keyword-only parameter. A
 * list (`["headers", "alg"]`) is the parameter, then keys of a dict passed there. An
 * Api path is the dotted import path without its top-level name
 * (`hazmat.primitives.asymmetric.rsa.generate_private_key` for `cryptography`, `auth.jwt.encode`
 * for `google.auth.jwt.encode`), so `from a.b import c` and `import a.b as m` reach the same path.
 */
export type Arg = number | { arg: number; option: string | string[] } | { chain: string; arg: number; option?: string | string[] };

/** What a sink does with its dangerous argument. */
export type SinkKind = "sql" | "nosql" | "command" | "path" | "url" | "html" | "code" | "redirect" | "deserialize" | "log";

/** A call that must not receive untrusted input in `args`. */
export interface Sink {
  api: Api;
  kind: SinkKind;
  /** The arguments that must not hold untrusted input. Other arguments (bound parameters) are safe. */
  args: Arg[];
  /** How the value is read when one API has several ways: a shell string, an argv program, raw text. */
  variant?: "shell" | "argv" | "raw" | "identifier";
  /** An option value that turns the call into this sink (`spawn(cmd, args, { shell: true })`). */
  when?: { arg: Arg; equals: string | boolean };
  /** An option whose presence makes the call safe (`send(req, path, { root })`). */
  unless?: { arg: Arg };
  note?: string;
}

/** A call whose result is safe for the listed sink kinds. */
export interface Sanitizer {
  api: Api;
  for: SinkKind[];
  note?: string;
}

/**
 * A call that answers whether a value is safe for the listed sink kinds, used in a condition:
 * `if (!isPathInside(p, root)) return`.
 */
export interface Check {
  api: Api;
  for: SinkKind[];
  note?: string;
}

/**
 * A call whose result still carries its input: `path.join(a, b)`, `String(x)`, `x.trim()`.
 * Give `api` for an export, or `method` for a method of any value (a string method).
 */
export interface Propagator {
  api?: Api;
  method?: string;
}

/** What a sensitive action does. */
export type ActionKind = "db-write" | "db-delete" | "db-read" | "db-raw" | "exec" | "fs-write" | "fs-delete" | "payment" | "email" | "outbound-request" | "secret-read" | "queue" | "admin";

/** A call that changes or reveals something worth guarding. */
export interface SensitiveAction {
  api: Api;
  kind: ActionKind;
  /** For `db-raw`: the argument holding the statement, so a literal `INSERT`, `UPDATE` or `DELETE` decides. */
  statement?: Arg;
  note?: string;
}

/**
 * A guard a library offers. `middleware`: the call returns a function that rejects
 * unauthenticated requests when it runs before a handler. `check`: calling it rejects by itself
 * (throws, redirects, ends the response). `identity`: it returns who is calling, or nothing; it
 * is a guard only when the code rejects on nothing.
 */
export interface GuardApi {
  api: Api;
  as: "middleware" | "check" | "identity";
  proves: "authentication" | "authorization" | "csrf" | "rate-limit";
  note?: string;
}

/** What a crypto operation does. */
export type CryptoOperation = "sign" | "verify" | "keygen" | "key-import" | "key-export" | "key-agreement" | "kem" | "encrypt" | "decrypt" | "jwt-sign" | "jwt-verify" | "tls-config" | "cert-parse" | "cert-verify" | "other";
/** The role of an algorithm in an inventory. */
export type CryptoFunction = "signature" | "key_exchange" | "public_key_encryption" | "other";

/** An algorithm as an inventory records it. */
export interface Asset {
  family: string;
  algorithm: string;
  parameters?: string;
  key_bits: number | null;
  function?: CryptoFunction;
}

/** A table from an identifier in code to what it means; `"symmetric"` marks one outside a public-key inventory. */
export type AssetTable = Record<string, Asset | "symmetric">;
/** A standard vocabulary the crypto inventory holds, or a table only this library uses. */
export type Vocabulary = "jwa" | "webcrypto" | "node-key-type" | "curve" | AssetTable;

/**
 * How an API fixes its algorithm, tried in order. `fixed`: the API does. `from`: an identifier
 * in code (`list` when the argument is an allow-list). `fromKey`: the key decides, so its
 * origin (a key generated in code) or a guard on its type is followed. `fromMaker`: the call
 * that made the receiver decides (`createSign("sha256").sign(key)`). In Python,
 * `configuration` means the maker configures the method rather than making its key:
 * symmetric choices carry over too, and the method remains a separate inventory site.
 * `protocol`: an outside
 * protocol fixes it, not this repository's code. `absent`: the library's default, which applies
 * only when the call does not pass any of those arguments (PyJWT `encode` without `algorithm`
 * signs HS256); a passed value that is not in reach does not take it. A rule whose arguments
 * are not the algorithm arguments fills a missing size or curve when the family already matches
 * (`generateKeyPair("RS256")` without `modulusLength` is 2048); it does not choose the family.
 */
export type AlgorithmRule = { fixed: Asset } | { from: Arg; names: Vocabulary; list?: true } | { fromKey: true } | { fromMaker: true; configuration?: true } | { protocol: Asset; why: string } | { absent: Arg[]; default: Asset | "symmetric"; note?: string };

/** A public-key cryptographic operation, or (`scope: "symmetric"`) one explicitly outside it. */
export interface CryptoOp {
  api: Api;
  /** Python only: one of these arguments must be supplied and not known to be None. First matching operation wins. */
  whenArg?: Arg[];
  /** Rust path overload: this positional operand must resolve to the exact crate-relative type (owned or borrowed). */
  rustArgType?: { arg: number; type: string };
  /** This receiver API is a property read or write rather than a call. */
  access?: "property" | "property-write";
  /**
   * Python property-write control values. Keys are qualified, imported constant paths, not
   * the spelling at the write site; values are safe labels for the report.
   * An enum assignment is observed even when its value is unresolved. Flags require a known
   * bitmask: direct replacement, `|=` to set flags, or `&= ~` to clear flags.
   */
  writeValue?: { kind: "enum" | "flags"; names: Record<string, string> };
  operation: CryptoOperation;
  function?: CryptoFunction;
  protocol?: string;
  scope?: "public-key" | "symmetric";
  /** In a Rust receiver fact, an explicit empty list suppresses algorithm inference from nearby crate constants. */
  algorithm?: AlgorithmRule[];
  /** Rust only: read an enum from a request or its fluent setter, not other constants in that statement. */
  rustAlgorithm?: {
    from: { arg: number; fields: string[] } | { setters: string[] };
    enums: string[];
    names: AssetTable;
    /** Symmetric default, only when this fluent expression ends in `.send()` without a setter. */
    defaultOnSend?: "symmetric";
    /** Refine a matched asset with an explicit field in the same request. */
    size?: { field: string; family: string };
    refine?: { field: string; family: string; enums: string[]; names: AssetTable };
  };
  /** A number in code that is the key size (`modulusLength`). */
  keySize?: Arg;
  /** A curve name in code (`namedCurve`). */
  curve?: Arg;
  /** The key argument, for `fromKey`. */
  key?: Arg;
  /** Key provenance of a JS call's result, independent of the operation's algorithm. */
  keyResult?: { from: Arg } | { asymmetric: true; members?: readonly string[] };
  /** Observable failure contract for JS verification: rejection, or a false result the caller must check. */
  verification?: "rejects" | "false";
  /** The data signed or encrypted, for the payload trace. */
  payload?: Arg;
  /** Why the code cannot fix the algorithm, when no rule does. */
  note?: string;
  /**
   * The key is held by a service (a KMS), so a record about it never becomes confirmable.
   * JS records an unresolved algorithm as a marker; Python and Rust can retain exact SDK operations for validation.
   */
  managed?: string;
}

/** A property of a key object whose comparison with a literal fixes the key type (`key.asymmetricKeyType !== "ed25519"`). */
export interface KeyTypeGuard {
  property: string;
  names: Vocabulary;
}

/** A setting that changes a security property. */
export interface ConfigSwitch {
  api: Api;
  arg: Arg;
  concern: "tls-verify" | "tls-version" | "cors" | "cookie-flag" | "csrf" | "jwt-verify" | "headers";
  unsafe: (string | boolean | number | null)[] | "absent";
  note?: string;
}

/**
 * What a Rust crate fixes, for the crypto inventory. `fixed`: the crate implements one algorithm
 * (`asset`). `curve`: one curve, used for ECDSA or ECDH by the module. `multi`: an algorithm
 * constant next to the call decides (`constants`). `tls`: negotiated at connection time. `jwt`: a
 * token algorithm constant decides. `pki`: certificates and keys carry the algorithm.
 */
export interface RustCrate {
  /** The crate as written in a `use` path (`webpki` for rustls-webpki, `aws_lc_rs`). */
  crate: string;
  kind: "fixed" | "curve" | "multi" | "tls" | "jwt" | "pki";
  asset?: Asset;
  /** Regex sources of the crate's algorithm constants, matched on the call's path and statement. */
  constants?: { pattern: string; asset: Asset; note?: string }[];
  /** A regex source of paths in the crate that are hash, MAC, random or other non-public-key APIs. */
  notPublicKey?: string;
  /** This crate inventories only exact crypto facts, not name heuristics on other paths. */
  exactOps?: true;
  note: string;
  /** Traits of the crate whose `sign` / `verify` methods are public-key operations (`Verifier`, `Signer`). */
  traits?: string[];
  /** Builder methods of the crate that set what a TLS connection accepts. */
  tlsMethods?: string[];
  /** Fluent TLS builder steps that preserve the builder's crate but aren't findings themselves. */
  tlsBuilderPassthrough?: string[];
  /** Exact crate-relative struct types and their fields that select TLS key-exchange groups. */
  tlsGroupFields?: Record<string, string>;
  /**
   * Cargo range these facts cover (`>=0.14.11`, `<0.14.11`). Absent: any version. When several facts name one
   * crate, the version in Cargo.lock (else the Cargo.toml requirement) picks.
   */
  versions?: string;
  /**
   * Paths the crate exports, relative to the crate (`prelude::WebauthnBuilder`, `pem::parse_x509_pem`). A
   * `use crate::module::*` binds the names under that module.
   */
  exports?: string[];
  /** Exact crate-relative call paths whose returned tuple slots name specific receiver types. */
  tupleReturns?: Record<string, string[]>;
  /** Exact crate-relative calls and the type they return (the success type when `fallible`). */
  returns?: Record<string, { type: string; fallible?: boolean }>;
  /** Exact crate-relative type and field projections (including numeric tuple-struct fields). */
  fields?: Record<string, Record<string, string>>;
  /** An implementation of this crate-relative trait can choose a cryptographic primitive by associated type. */
  typeSelections?: {
    trait: string;
    item: string;
    operation: CryptoOperation;
    function: CryptoFunction;
    protocol: string;
    /** Exact constructor paths and the crate-relative group types they accept at generic slot zero. */
    groups?: Record<string, Record<string, Asset>>;
  }[];
}

/**
 * Who decides a value a library puts on a request. `client`: the sender. `client-name`: the sender, but
 * the library reduces it to one file name (no separator, never `.` or `..`), so as a path it stays in
 * its folder and can still name any file there. `server`: the library or the application's own
 * configuration, never the sender. `absent`: this configuration does not set it.
 */
export type FieldOwner = "client" | "client-name" | "server" | "absent";

/**
 * A function in a configuration that decides a field: `fn` selects it on the configuring call
 * (`{ arg: 0, option: "filename" }`). It receives the request's file at parameter `file`, whose fields
 * are the table's own, and hands back the value as argument `result` of its parameter `done`
 * (`cb(null, name)`). `otherwise`: the field when the option is absent or not a function.
 */
export interface FieldCallback {
  fn: Arg;
  file: number;
  done: number;
  result: number;
  otherwise: FieldOwner;
}

/**
 * Values a library adds to a framework's request (an upload middleware's `req.file`), and who decides
 * each. `api` makes the middleware (`default`, for `multer(options)`); the fields appear under the
 * request members in `under` (`file`, `files`), one array index or object key deep at most. `fields` is
 * the table with no options; each rule in `options` whose option is present (with `is`: holds a value
 * this library's `is` call made; with `equals`: is that literal) overrides it, later rules last.
 */
export interface RequestFields {
  api: Api;
  under: string[];
  fields: Record<string, FieldOwner>;
  options?: { arg: Arg; is?: Api; equals?: string | boolean; fields: Record<string, FieldOwner | FieldCallback[]>; note?: string }[];
  note?: string;
}

/** What a library model's `security()` returns. Every list may be absent; `none` says why when all are. */
export interface LibrarySecurity {
  library: LibraryId;
  /** Declared types a receiver may have when no call made it in reach: `{ "Pool()": ["Pool"] }`. */
  types?: Record<Api, string[]>;
  /** A call's modeled result receiver. A string is library-relative; Python may explicitly name an external module. */
  results?: Record<Api, Api | { module: string; api: Api }>;
  /** In Python, refine a service factory's result only if this argument is the exact string literal. */
  resultWhen?: Record<Api, { arg: Arg; equals: string }>;
  /** In Python, constructors whose keyword arguments are record fields for nested option selectors. */
  recordTypes?: readonly Api[];
  sinks?: Sink[];
  /**
   * Functions passed to an API that receive a library value: `{ "Kysely().transaction().execute": { param: 0, is: "Kysely()" } }`
   * says the first parameter of the callback is a value like `Kysely()`.
   */
  callbacks?: Record<Api, { param: number; is: Api }>;
  sanitizers?: Sanitizer[];
  checks?: Check[];
  propagators?: Propagator[];
  actions?: SensitiveAction[];
  guards?: GuardApi[];
  crypto?: CryptoOp[];
  keyTypeGuards?: KeyTypeGuard[];
  switches?: ConfigSwitch[];
  /** Values the library puts on a framework's request, and who decides each. */
  requestFields?: RequestFields[];
  /** Exports that are not security-relevant by design (hash, encode, random), so a call to one is not listed as unknown. */
  inert?: Api[];
  /** A Rust crate's crypto facts (`library.ecosystem` is `crates`). */
  rust?: RustCrate;
  none?: string;
}

/** An expression that holds untrusted input. */
export interface SourceHit {
  /** The expression, or a container (a request object's parameter) when `members` is given. */
  node: SgNode;
  kind: SourceKind;
  label: string;
  /**
   * For a container: the properties and methods read from it that hold untrusted input, by
   * dotted path (`query`, `req.query`, `nextUrl.searchParams`). Other reads of it are not sources.
   */
  members?: Record<string, SourceKind>;
}

/** What part of a request an untrusted value is. */
export type SourceKind = "query" | "params" | "body" | "headers" | "cookies" | "form" | "url" | "file" | "search-params" | "request";

/** A function the framework calls from outside, with what runs before it. */
export interface EntryPointHit {
  /** The handler as written. */
  node: SgNode;
  /** The handler's function, in any workspace file, or null when it is not in reach. */
  fn: SgNode | null;
  kind: "http" | "action" | "page" | "rpc" | "middleware";
  /** `GET /users/:id`, `action app/actions.ts#deleteUser`. */
  label: string;
  method?: string;
  path?: string;
  /** Where it is registered. */
  site: SgNode;
  /** What runs before the handler for this request, in order. */
  before: BeforeHit[];
}

/** Something that runs before a handler: a middleware function, or the call that makes one (`passport.authenticate("jwt")`). */
export interface BeforeHit {
  /** The argument as written: a name, an inline function, or a call that makes the middleware. */
  node: SgNode;
  /** The function it evaluates to, in any workspace file, or null (a library's middleware, an unresolved name). */
  fn: SgNode | null;
  label: string;
  scope: "route" | "router" | "app" | "file";
}

/** A call through a framework's own objects that is a sink. */
export interface SinkHit {
  call: SgNode;
  kind: SinkKind;
  args: SgNode[];
  /** `pg.Pool().query`, `express.res.sendFile`. */
  api: string;
  variant?: Sink["variant"];
  library: string;
}

/** A read that identifies the caller. */
export interface CredentialRead {
  node: SgNode;
  what: "authorization-header" | "cookie" | "session" | "user" | "api-key-header" | "token-param";
}

/** A way a function refuses a request. */
export interface Rejection {
  node: SgNode;
  how: "status-401" | "status-403" | "redirect" | "throw" | "next-error" | "not-found";
}

/** What a framework model's `security()` returns: finders over a parsed file. */
export interface FrameworkSecurity {
  framework: LibraryId;
  /** Expressions in this file that hold untrusted input. */
  sources(root: SgNode): SourceHit[];
  /** Functions the framework calls from outside, with what runs before each. */
  entryPoints(root: SgNode): EntryPointHit[];
  /** Calls through the framework's own objects that are sinks. */
  sinks(root: SgNode): SinkHit[];
  /** What a function reads that identifies the caller, and how it can refuse. */
  guardShape(fn: SgNode): { reads: CredentialRead[]; rejects: Rejection[] };
  /** What the framework's own imports do (`hono/jwt`, `next/headers`), as a library's facts: add it to the libraries a file is read against. */
  library?: LibrarySecurity;
  /** Rules for `entryPoints(lang, { rules })`, when file conventions decide. */
  entryPointRules?: EntryPointRule[];
}

/** A place in the target. */
export interface Loc {
  file: string;
  line: number;
}

/** Which lookup produced a piece of evidence. */
export type EvidenceBy = "symbols" | "dataflow" | "callGraph" | "entryPoints" | "types" | "syntax";

/** One line of evidence behind a finding. */
export interface Evidence extends Loc {
  role: "source" | "hop" | "sink" | "entry-point" | "guard" | "action" | "call" | "definition" | "value" | "check";
  note: string;
  by: EvidenceBy;
}

/** One reported result of an audit. */
export interface Finding extends Loc {
  id: string;
  rule: string;
  verdict: string;
  message: string;
  evidence: readonly Evidence[];
  library?: string;
  modeledFor?: string;
}

/** What an audit looked at and what it could not. */
export interface Ledger {
  files: { listed: number; scanned: number; skipped: Record<string, { count: number; sample: string[] }> };
  languages: { covered: string[]; notCovered: { language: string; files: number }[] };
  models: { used: string[]; notModeled: { module: string; files: number; sample: Loc[] }[]; notInApiTable: { api: string; count: number; sample: Loc[] }[] };
  lookups: Record<string, Record<string, number>>;
  limits: string[];
}

/** What every audit returns. */
export interface AuditOutput {
  schema: "security-audit/1";
  audit: string;
  scope: { name: string; unit: string };
  findings: Finding[];
  /** Looked at and not reported, with the reason: sanitized flows, guarded routes. */
  cleared: Finding[];
  /** Could not be decided from code: listed, never dropped. */
  unknown: Finding[];
  coverage: Ledger;
}
