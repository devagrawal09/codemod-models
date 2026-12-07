import type { AuditOutput } from "./assemble.ts";

/**
 * Ports of the PQC prototype's `finalize.mjs`: the `pqc-audit/2` output of one or more runs as
 * upstream-schema findings (Factory-AI/migrate-post-quantum @ 6f636d23), a coverage ledger, a
 * cross-repository header contract, a CycloneDX 1.6 CBOM (a port of upstream `export-cbom.cjs`)
 * and a human report. Verdicts: the workflow proposes; nothing here raises one. A `confirmable`
 * observation becomes `confirmed` only with a review overlay entry; without one it stays
 * `needs_validation` with that as the blocker.
 */

/** A review overlay: judgment a scan does not make (severity, exposure, blast radius), per place. */
export interface Review {
  reviewer: string | null;
  note?: string;
  entries: ({ unit: string; file: string; line: number } & Record<string, any>)[];
}

/** One named run for the multi-run forms. */
export interface Run {
  name: string;
  output: AuditOutput;
}

/** Exact observation of a finalized record, kept outside the upstream finding schema. */
export type FindingSites = Record<string, { kind: "js" | "rust" | "command"; index: number }>;

const FOUND_BY = "codemod-pqc-workflow";
const fp = (...parts: string[]) => parts.join(":").replace(/[^A-Za-z0-9._:/@+-]/g, "-").replace(/^[^A-Za-z0-9]+/, "");
const slug = (text: string | null | undefined) => (text ?? "unknown").replace(/[^A-Za-z0-9]+/g, "-").replace(/^-|-$/g, "");
const QUANTUM = (family: string) => (family === "unknown" || family === "hybrid" ? family : /^(ML-KEM|ML-DSA|SLH-DSA|FN-DSA|LMS-XMSS|NTRU-Prime|HQC|Classic-McEliece|OQS)$/.test(family) ? "post_quantum" : "vulnerable");
const describeResolution = (resolution: any) =>
  resolution.status === "module" ? `${resolution.via} of \`${resolution.imported}\` from "${resolution.module}" at ${resolution.definedAt.file}:${resolution.definedAt.line}` : resolution.status === "local" ? `local ${resolution.declKind} at ${resolution.definedAt.file}:${resolution.definedAt.line}` : `unresolved (${resolution.reason})`;
const isKeyMaterial = (use: any) => use.resolution?.status === "literal";

function tsRecord(scope: any, use: any) {
  const where = `${use.file}:${use.line}`;
  const material = isKeyMaterial(use);
  const forwarded = use.resolution?.via === "forwarded-receiver" ? use.resolution.definedAt : null;
  const description = material
    ? "Asymmetric JWK object literal (key material in code, not an observed import call)"
    : forwarded ? `Resolved local wrapper \`${use.callee}\` forwards this invocation's receiver to ${use.api}`
    : `${use.api} call (callee \`${use.callee ?? "?"}\` resolved by symbols().definition: ${describeResolution(use.resolution)})`;
  const evidence: any[] = [{ kind: "source", ref: use.file, line: use.line, description }];
  if (forwarded) evidence.push({ kind: "source", ref: forwarded.file, line: forwarded.line, description: `Modeled receiver call in the wrapper body: ${use.api}` });
  const keyOrigin = use.operation === "sign" ? use.algorithmSource?.keyOrigin : null;
  if (keyOrigin) evidence.push({ kind: "source", ref: keyOrigin.file, line: keyOrigin.line, description: `Signing key from ${keyOrigin.api}` });
  if (use.algorithmSource?.libraryDefault) evidence.push({ kind: "source", ref: use.file, line: use.line, description: `library default: ${use.algorithmSource.libraryDefault}` });
  const guard = use.algorithmSource.guard;
  if (guard) evidence.push({ kind: "source", ref: guard.at.file, line: guard.at.line, description: `key type ${guard.operator} "${guard.keyType}" on the same key binding (${guard.matchedBy}): the key type is enforced` });
  const trace = use.algorithmSource.trace;
  if (trace && (trace.status === "literal" || trace.status === "dataflow") && trace.hops.length) {
    const literal = trace.hops[trace.hops.length - 1];
    evidence.push({ kind: "source", ref: literal.file, line: literal.line, description: `algorithm value ${JSON.stringify(trace.values[0])} (${trace.status === "literal" ? "literal at the call" : `dataflow: ${trace.hops.map((hop: any) => `${hop.line}:${hop.kind}`).join(" → ")}`})` });
  }
  if (use.proposed === "rejected") return { fingerprint: fp(scope.unit, "rejected", slug(use.api), use.file, String(use.line)), verdict: "rejected", title: `Not cryptography: ${use.callee ?? use.api} at ${where}`, scope, evidence, reason: use.blockers.join("; "), found_by: FOUND_BY };
  const known = use.family !== "unknown";
  const asset = { family: known ? use.family : "unknown", algorithm: use.algorithm ?? "unknown: decided at runtime", ...(use.parameters ? { parameters: use.parameters } : {}), ...(known ? { key_bits: use.key_bits } : {}), function: use.function ?? "other", ...(use.protocol ? { protocol: use.protocol } : {}), quantum_status: QUANTUM(known ? use.family : "unknown") };
  return { fingerprint: fp(scope.unit, material ? "jwk-literal" : asset.function, slug(use.algorithm ?? "unknown"), use.file, String(use.line)), title: `${use.algorithm ?? `${use.api} with an algorithm not shown in code`} at ${where}`, scope, asset, evidence, evidence_level: "code", proposed: use.proposed, blockers: use.blockers, facts: { payload: use.payload, reach: use.reach } };
}

function rustRecord(scope: any, use: any) {
  const probes = Object.entries(use.typeEvidence.probes).map(([key, value]) => `${key} ${value}`).join("; ");
  const semantic = !/syntax fallback|receiver type unresolved/.test(use.typeEvidence.how);
  const evidence = [{ kind: "source", ref: use.file, line: use.line, description: `${use.what} in ${use.inFunction}: ${use.api}; decided by: ${use.typeEvidence.how}${use.typeEvidence.crate ? ` (${use.typeEvidence.type ?? "path"} from crate ${use.typeEvidence.crate})` : ""}. Probes: ${probes || "none"}` }];
  if (use.localCaller) {
    const { target, via, sinks } = use.localCaller;
    evidence.push({ kind: "source", ref: target.file, line: target.line, description: "Resolved local helper definition (one call-graph hop)" });
    for (const hop of via ?? []) evidence.push({ kind: "source", ref: hop.file, line: hop.line, description: `Intermediate call: ${hop.api}` });
    for (const sink of sinks) evidence.push({ kind: "source", ref: sink.file, line: sink.line, description: `${use.operation} ${via?.length ? "at the end of the resolved chain" : "in the helper body"}: ${sink.api}` });
  }
  for (const sink of use.traitSinks ?? []) {
    evidence.push({ kind: "source", ref: sink.file, line: sink.line, description: `Modeled operation in a workspace trait implementation: ${sink.api}` });
  }
  if (use.libraryDefault) evidence.push({ kind: "source", ref: use.file, line: use.line, description: `library default: ${use.libraryDefault}` });
  if (use.proposed === "rejected") return { fingerprint: fp(scope.unit, "rejected", slug(use.api), use.file, String(use.line)), verdict: "rejected", title: `Not cryptography: ${use.what} at ${use.file}:${use.line}`, scope, evidence, reason: use.blockers.join("; "), found_by: FOUND_BY };
  const known = use.family !== "unknown";
  return {
    fingerprint: fp(scope.unit, use.function ?? "other", slug(use.algorithm ?? "unknown"), use.file, String(use.line)),
    title: `${use.algorithm ?? "Public-key crate call with an algorithm not fixed in code"} (${use.operation}) at ${use.file}:${use.line}`,
    scope,
    asset: { family: use.family, algorithm: use.algorithm ?? "unknown: not fixed by this call", ...(use.parameters ? { parameters: use.parameters } : {}), ...(known ? { key_bits: use.key_bits } : {}), function: use.function ?? "other", ...(use.protocol ? { protocol: use.protocol } : {}), quantum_status: QUANTUM(use.family) },
    evidence,
    evidence_level: "code",
    proposed: use.proposed,
    blockers: use.blockers,
    confidenceHint: semantic ? "high" : "medium",
  };
}

function commandRecord(scope: any, command: any) {
  const known = command.family !== "unknown";
  return {
    fingerprint: fp(scope.unit, command.function ?? "other", slug(command.algorithm ?? "unknown"), command.file, String(command.line)),
    title: `${command.api} (${command.operation})${command.algorithm ? `: ${command.algorithm}` : ""} at ${command.file}:${command.line}`,
    scope,
    asset: { family: command.family, algorithm: command.algorithm ?? "unknown: not named on the command line", ...(command.parameters ? { parameters: command.parameters } : {}), ...(known ? { key_bits: command.key_bits } : {}), function: command.function ?? "other", quantum_status: QUANTUM(command.family) },
    evidence: [{ kind: "config", ref: command.file, line: command.line, description: `command line: ${command.api} (text match on one line of a build script or CI file; no semantic lookup)` }],
    evidence_level: "code",
    proposed: command.proposed,
    blockers: command.blockers,
    confidenceHint: "medium",
  };
}

function validationPlan(record: any, proposed: string) {
  if (/^KMS/.test(record.asset.protocol ?? "")) return ["Read the KMS key's public metadata (key type, size, rotation) from the KMS or its provisioning code; never export key material", "Then rate severity, exposure and blast radius, and plan the algorithm change with the KMS's post-quantum options"];
  if (proposed === "confirmable") return ["Rate with ALGORITHMS.md severity bands, exposure and blast radius; add a review entry", "Keep evidence_level code unless a read-only live observation is made"];
  if (record.asset.family === "unknown") return ["Find where the key or algorithm is provisioned (configuration, secret store metadata) and record its public algorithm metadata only; never open key material", "Or add an explicit algorithm or key-type check in code and re-run the workflow"];
  return ["Find the key size from public key metadata or provisioning configuration (never the private key) and re-run", "Then rate severity, exposure and blast radius"];
}

/** A deterministic 128-bit hex digest (four FNV-1a passes with different seeds): enough for a stable CBOM serial number. */
function digest(text: string): string {
  let out = "";
  for (const seed of [0x811c9dc5, 0x01000193, 0x9e3779b9, 0x85ebca6b]) {
    let hash = seed >>> 0;
    for (let i = 0; i < text.length; i++) {
      hash ^= text.charCodeAt(i);
      hash = Math.imul(hash, 0x01000193) >>> 0;
    }
    out += hash.toString(16).padStart(8, "0");
  }
  return out;
}

const PRIMITIVE: Record<string, string> = { signature: "signature", key_exchange: "key-agree", public_key_encryption: "pke", encryption_at_rest: "pke", symmetric_encryption: "block-cipher", hash: "hash", mac: "mac", other: "other" };
const CRYPTO_FUNCTIONS: Record<string, string[]> = { signature: ["sign", "verify"], key_exchange: ["keygen"], public_key_encryption: ["encrypt", "decrypt"], encryption_at_rest: ["encrypt", "decrypt"], symmetric_encryption: ["encrypt", "decrypt"], hash: ["digest"], mac: ["tag"], other: ["other"] };
const PQ_LEVELS: [RegExp, number][] = [[/ML-?KEM-?512/i, 1], [/ML-?KEM-?768/i, 3], [/ML-?KEM-?1024/i, 5], [/ML-?DSA-?44/i, 2], [/ML-?DSA-?65/i, 3], [/ML-?DSA-?87/i, 5]];
const primitiveFor = (asset: any) => (asset.family === "ML-KEM" ? "kem" : asset.family === "hybrid" && asset.function === "key_exchange" ? "combiner" : asset.family === "symmetric" && asset.function === "encryption_at_rest" ? "block-cipher" : PRIMITIVE[asset.function] ?? "unknown");
const quantumLevel = (asset: any) => {
  if (asset.quantum_status === "vulnerable") return 0;
  if (asset.family !== "ML-KEM" && asset.family !== "ML-DSA") return undefined;
  return PQ_LEVELS.find(([re]) => re.test(`${asset.algorithm} ${asset.parameters ?? ""}`))?.[1];
};
const cbomSlug = (text: string) => text.toLowerCase().replace(/[^a-z0-9]+/g, "-").replace(/^-|-$/g, "");

/**
 * A CycloneDX 1.6 CBOM from findings: confirmed records only, one component per distinct
 * algorithm with every place it is used. A port of upstream `export-cbom.cjs` (6f636d23) with a
 * deterministic serial number. Evidence a cross-repository join added is left out (`own`).
 */
export function cbomOf(findings: any[], options: { name: string; asOf: string; own?: (record: any) => any[] }) {
  const confirmed = findings.filter((record) => record.verdict === "confirmed");
  const components = new Map<string, any>();
  for (const record of confirmed) {
    const { asset } = record;
    const key = [asset.family, asset.algorithm, asset.parameters || "", asset.function].join("|");
    let component = components.get(key);
    if (!component) {
      const algorithmProperties: Record<string, unknown> = { primitive: primitiveFor(asset), cryptoFunctions: CRYPTO_FUNCTIONS[asset.function] ?? ["unknown"] };
      if (asset.parameters) algorithmProperties.parameterSetIdentifier = asset.parameters;
      const level = quantumLevel(asset);
      if (level !== undefined) algorithmProperties.nistQuantumSecurityLevel = level;
      component = { type: "cryptographic-asset", "bom-ref": `crypto/algorithm/${cbomSlug(key)}`, name: asset.algorithm, cryptoProperties: { assetType: "algorithm", algorithmProperties }, evidence: { occurrences: [] }, properties: [{ name: "migrate-post-quantum:family", value: asset.family }, { name: "migrate-post-quantum:quantum-status", value: asset.quantum_status }] };
      components.set(key, component);
    }
    for (const item of options.own ? options.own(record) : record.evidence) {
      const prefix = record.scope.kind === "repository" && !item.repository ? record.scope.name : item.repository;
      const location = item.kind === "source" || item.kind === "config" ? [prefix, item.ref].filter(Boolean).join(":") : item.ref;
      component.evidence.occurrences.push({ location, ...(item.line ? { line: item.line } : {}), additionalContext: `${record.fingerprint}: ${item.description}` });
    }
    component.properties.push({ name: "migrate-post-quantum:fingerprint", value: record.fingerprint }, { name: `migrate-post-quantum:severity:${record.fingerprint}`, value: record.severity?.level });
    component.properties.push({ name: `migrate-post-quantum:evidence-level:${record.fingerprint}`, value: record.evidence_level });
    if (record.blast_radius) component.properties.push({ name: `migrate-post-quantum:blast-radius:${record.fingerprint}`, value: record.blast_radius.reach });
    if (asset.protocol) component.properties.push({ name: `migrate-post-quantum:protocol:${record.fingerprint}`, value: asset.protocol });
  }
  const hex = digest(JSON.stringify(findings));
  return {
    bomFormat: "CycloneDX",
    specVersion: "1.6",
    serialNumber: `urn:uuid:${hex.slice(0, 8)}-${hex.slice(8, 12)}-5${hex.slice(13, 16)}-8${hex.slice(17, 20)}-${hex.slice(20, 32)}`,
    version: 1,
    metadata: {
      timestamp: `${options.asOf}T00:00:00Z`,
      tools: { components: [{ type: "application", name: "migrate-post-quantum" }] },
      component: { type: "application", "bom-ref": "audited-system", name: options.name },
      properties: [
        { name: "migrate-post-quantum:confirmed-records", value: String(confirmed.length) },
        { name: "migrate-post-quantum:omitted-unconfirmed-records", value: String(findings.length - confirmed.length) },
      ],
    },
    components: [...components.values()].sort((a, b) => (a["bom-ref"] < b["bom-ref"] ? -1 : 1)),
  };
}

/** Findings, ledger, header contract, CBOM and report of one or more runs. JSON. */
export function finalize(runs: readonly Run[], options: { review?: Review; asOf?: string } = {}) {
  const review: Review = options.review ?? { reviewer: null, entries: [] };
  const asOf = options.asOf ?? "2026-12-04";
  const pending: any[] = [];
  const sites: FindingSites = Object.create(null);
  const perRun: { name: string; out: any; scope: any; operationRecords: any[] }[] = [];
  for (const { name, output } of runs) {
    const out = output as any;
    const scope = { kind: "repository", name: out.scope.name, unit: out.scope.unit };
    const live = output.observations.uses.filter((use) => use.proposed !== "out_of_scope");
    // A literal is its own finding, not an operation or the call that made a key.
    const at = new Map(live.filter((use) => !isKeyMaterial(use)).map((use) => [`${use.file}:${use.line}`, use]));
    const isPart = (use: typeof live[number]) => {
      if (!/\(\)\.[A-Za-z]+$/.test(use.api) || !use.algorithmSource.keyOrigin) return false;
      const origin = at.get(`${use.algorithmSource.keyOrigin.file}:${use.algorithmSource.keyOrigin.line}`);
      if (!origin || origin === use) return false;
      // Importing a key does not account for a signature made with it. Keep
      // the signing site (and its reach) as its own finding.
      if (use.operation === "sign" && origin.operation === "key-import") return false;
      // Serializing a key is a separate use of the key. In particular, an
      // asymmetric import doesn't account for a later export of that key.
      return use.operation !== "key-export" || origin.operation === "key-export";
    };
    const sources: { record: any; site: FindingSites[string]; material?: boolean }[] = [];
    out.observations.uses.forEach((use: any, index: number) => {
      if (use.proposed !== "out_of_scope" && !isPart(use)) sources.push({ record: tsRecord(scope, use), site: { kind: "js", index }, material: isKeyMaterial(use) });
    });
    out.observations.rustUses.forEach((use: any, index: number) => {
      if (use.proposed !== "out_of_scope") sources.push({ record: rustRecord(scope, use), site: { kind: "rust", index } });
    });
    (out.observations.commands ?? []).forEach((command: any, index: number) => {
      sources.push({ record: commandRecord(scope, command), site: { kind: "command", index } });
    });
    const records = sources.map(({ record }) => record);
    const operationRecords = sources.filter(({ material }) => !material).map(({ record }) => record);
    for (const use of live.filter(isPart)) {
      const origin = use.algorithmSource.keyOrigin!;
      const record = operationRecords.find((item: any) => item.evidence[0].ref === origin.file && item.evidence[0].line === origin.line);
      record?.evidence.push({ kind: "source", ref: use.file, line: use.line, description: `${use.api} (${use.operation}) on the value made at ${origin.file}:${origin.line}` });
    }
    const seen = new Map<string, number>();
    for (const { record, site } of sources) {
      const n = (seen.get(record.fingerprint) ?? 0) + 1;
      seen.set(record.fingerprint, n);
      if (n > 1) record.fingerprint = `${record.fingerprint}:${n}`;
      sites[record.fingerprint] = site;
    }
    pending.push(...records);
    perRun.push({ name, out, scope, operationRecords });
  }

  const contract: any[] = [];
  const joinEvidence = new Set<any>();
  const headerSides = perRun.flatMap(({ name, out }) => out.headers.map((header: any) => ({ run: name, ...header })));
  const byHeader = new Map<string, any[]>();
  for (const side of headerSides) if (side.header) byHeader.set(side.header, [...(byHeader.get(side.header) ?? []), side]);
  for (const side of headerSides.filter((item: any) => !item.header && item.constant)) {
    const declaration = headerSides.find((item: any) => item.run === side.run && item.role === "declare" && item.constant === side.constant);
    if (declaration) byHeader.set(declaration.header, [...(byHeader.get(declaration.header) ?? []), { ...side, header: declaration.header, joinedBy: "constant name (no definition edge)" }]);
  }
  const recordAt = (run: string, file: string, line: number) => perRun.find((item) => item.name === run)?.operationRecords.find((record: any) => record.evidence[0].ref === file && record.evidence[0].line === line);
  for (const [header, sides] of byHeader) {
    const emits = sides.filter((side) => side.role === "emit");
    const reads = sides.filter((side) => side.role === "read");
    if (!emits.length || !reads.length) continue;
    const declared = /-(ed25519|ed448|rsa|ecdsa|p256|mldsa\d*|ml-dsa-\d+)$/i.exec(header)?.[1]?.toLowerCase() ?? null;
    for (const emit of emits)
      for (const read of reads) {
        const signers = (emit.link?.signers ?? []).map((signer: any) => ({ ...signer, record: recordAt(emit.run, signer.file, signer.line)?.fingerprint ?? null }));
        const verifiers = (read.link?.verifiers ?? []).map((verifier: any) => ({ ...verifier, record: recordAt(read.run, verifier.file, verifier.line)?.fingerprint ?? null }));
        const algorithms = [...signers.map((signer: any) => recordAt(emit.run, signer.file, signer.line)?.asset?.algorithm), ...verifiers.map((verifier: any) => recordAt(read.run, verifier.file, verifier.line)?.asset?.algorithm)];
        const agree = declared !== null && algorithms.length > 0 && algorithms.every((algorithm) => (algorithm ?? "").toLowerCase() === declared);
        contract.push({
          header,
          declaredAlgorithm: declared,
          joinedOn: "exact header string + algorithm declared by the header name; no HTTP call graph is assumed between the repositories",
          emitter: { run: emit.run, file: emit.file, line: emit.line, constantDeclaredAt: emit.declaredAt ?? null, link: emit.link?.how, linkStatus: emit.link?.status, signers },
          reader: { run: read.run, file: read.file, line: read.line, joinedBy: read.joinedBy ?? "header string", definition: read.definition?.status, link: read.link?.how, linkStatus: read.link?.status, verifiers },
          algorithmsAgree: agree,
          algorithms,
        });
        for (const signer of signers)
          for (const verifier of verifiers) {
            const a = pending.find((record) => record.fingerprint === signer.record);
            const b = pending.find((record) => record.fingerprint === verifier.record);
            if (!a || !b) continue;
            a.related = [...new Set([...(a.related ?? []), b.fingerprint])];
            b.related = [...new Set([...(b.related ?? []), a.fingerprint])];
            const has = (record: any, repository: string, file: string, line: number) => record.evidence.some((item: any) => joinEvidence.has(item) && item.repository === repository && item.ref === file && item.line === line);
            if (!has(a, b.scope.name, verifier.file, verifier.line)) {
              const item = { kind: "source", repository: b.scope.name, ref: verifier.file, line: verifier.line, description: `verified by ${b.scope.name} after reading header ${header} (offline join on the header string)` };
              joinEvidence.add(item);
              a.evidence.push(item);
            }
            if (!has(b, a.scope.name, signer.file, signer.line)) {
              const item = { kind: "source", repository: a.scope.name, ref: signer.file, line: signer.line, description: `signed by ${a.scope.name} and sent as header ${header} (offline join on the header string)` };
              joinEvidence.add(item);
              b.evidence.push(item);
            }
          }
      }
  }

  const reviewFor = (record: any) => review.entries.find((entry) => entry.unit === record.scope.unit && entry.file === record.evidence[0].ref && entry.line === record.evidence[0].line);
  const findings = pending.map((record) => {
    if (record.verdict === "rejected") return record;
    const { proposed, blockers, facts, confidenceHint, ...base } = record;
    const entry = reviewFor(record);
    if (proposed === "confirmable" && entry) {
      return {
        ...base,
        ...(entry.title ? { title: entry.title } : {}),
        verdict: "confirmed",
        asset: { ...base.asset, ...(entry.asset ?? {}) },
        ...(entry.description ? { description: entry.description } : {}),
        ...(entry.on_by_default !== undefined ? { on_by_default: entry.on_by_default } : {}),
        blast_radius: entry.blast_radius,
        exposure: entry.exposure,
        control: entry.control,
        severity: entry.severity,
        migration: entry.migration,
        remediation_status: "open",
        confidence: entry.confidence ?? confidenceHint ?? "high",
        found_by: FOUND_BY,
        ...(review.reviewer ? { verified_by: review.reviewer } : {}),
      };
    }
    const why = [...blockers];
    if (proposed === "confirmable") why.push("severity, exposure and blast radius are not rated: a deterministic scan does not make that judgment, and no review entry covers this record");
    return { ...base, verdict: "needs_validation", blockers: why.length ? why : ["not established from code"], validation_plan: validationPlan(base, proposed), found_by: FOUND_BY };
  });
  findings.sort((a, b) => (a.fingerprint < b.fingerprint ? -1 : 1));

  const ledger: any[] = [];
  for (const { out, scope } of perRun) {
    const explained = new Set<string>();
    const add = (item: { file: string; line: number }) => explained.add(`${item.file}:${item.line}`);
    out.observations.uses.forEach(add);
    out.observations.rustUses.forEach(add);
    (out.observations.commands ?? []).forEach(add);
    out.headers.forEach(add);
    out.observations.rustImports.forEach(add);
    const unclassified = out.inventory.candidates.filter((candidate: any) => !explained.has(`${candidate.file}:${candidate.line}`));
    const graphMisses = Object.entries(out.coverage.graph as Record<string, Record<string, number>>).flatMap(([lookup, counts]) => Object.entries(counts).filter(([status]) => /unresolved|no-edge|undefined|error|not-run|none|by-syntax/.test(status)).map(([status, n]) => `${lookup}: ${n} × ${status}`));
    const groupByFile = (items: any[], label: string) => [...items.reduce((map: Map<string, any[]>, item: any) => map.set(item.file, [...(map.get(item.file) ?? []), item]), new Map<string, any[]>())].map(([file, list]) => `${label} in ${file}: ${list.map((item: any) => `${item.line} (${item.name ?? item.value})`).join(", ")}`);
    const failures = Object.entries(out.coverage.failures as Record<string, { path: string; error: string }[]>).flatMap(([language, list]) => list.map((failure) => `scan failed (${language}) for ${failure.path}: ${String(failure.error).slice(0, 160)}`));
    const skippedFiles = Object.entries(out.coverage.files?.skipped ?? {}).map(([reason, entry]: [string, any]) => `${entry.count} file(s) skipped: ${reason} (${Object.entries(entry.byExtension as Record<string, number>).sort((a, b) => b[1] - a[1]).slice(0, 8).map(([extension, n]) => `${n} .${extension}`).join(", ")})`);
    const notCovered = (out.coverage.notCovered ?? []).map((language: any) => `${language.language}: ${language.semantics}; ${language.files} file(s) read, ${language.candidates} candidate(s) in ${language.filesWithCandidates} file(s)`);
    const models = out.coverage.models ?? { notModeled: [], notInApiTable: [] };
    const unresolved = [
      ...failures,
      ...notCovered.map((item: string) => `language not covered: ${item}`),
      ...groupByFile(out.observations.lookalikes ?? [], "lookalike call(s) not resolved (name matches, receiver or callee unknown; not reported as findings)"),
      ...groupByFile(out.observations.markers ?? [], "public-key algorithm identifier(s) outside a classified call"),
      ...skippedFiles,
      ...unclassified.map((candidate: any) => `candidate ${candidate.pattern} at ${candidate.file}:${candidate.line} not classified (regex candidate only; config and prose are not parsed by this workflow)`),
      ...graphMisses.map((miss) => `semantic lookup miss: ${miss}`),
      ...models.notInApiTable.map((entry: any) => `call into a modeled library that no fact covers: ${entry.api} (${entry.count}×, e.g. ${entry.sample[0].file}:${entry.sample[0].line})`),
      ...out.inventory.secretFilesNotOpened.map((secret: any) => `${secret.file}: ${secret.reason}, not opened`),
      ...out.coverage.notRun.map((item: string) => `not run: ${item}`),
    ];
    ledger.push({
      coverage_id: scope.unit,
      kind: "repository",
      area: "product",
      name: scope.name,
      status: unresolved.length ? "partial" : "covered",
      agent_id: FOUND_BY,
      starting_points: [...out.params.include.map((glob: string) => `inventory: ${glob}`), ...out.params.ts.map((glob: string) => `typescript: ${glob}`), ...out.params.js.map((glob: string) => `javascript: ${glob}`), ...out.params.rust.map((glob: string) => `rust: ${glob}`)],
      companions: [],
      reviewed: [...new Set([...out.inventory.candidates.map((candidate: any) => candidate.file), ...out.observations.uses.map((use: any) => use.file), ...out.observations.rustUses.map((use: any) => use.file)])].sort(),
      checks: [
        { method: "scanner", description: `${out.scanner}: ${out.coverage.filesScanned} file(s)`, result: `${out.inventory.candidates.length} candidate location(s) in ${out.coverage.candidateFiles} file(s)` },
        { method: "source", description: "Codemod workflow lookups: symbols, dataflow, callGraph, entryPoints (TS/JS); symbols, types, callGraph (Rust)", result: Object.entries(out.coverage.graph as Record<string, Record<string, number>>).map(([lookup, counts]) => `${lookup}: ${Object.entries(counts).map(([status, n]) => `${n} ${status}`).join(", ") || "none"}`).join("; ") },
      ],
      result_fingerprints: findings.filter((finding) => finding.scope.unit === scope.unit).map((finding) => finding.fingerprint),
      unresolved,
    });
  }
  for (const [coverage_id, kind, area, name] of [
    ["system/build-and-release", "system", "build_and_release", "Build and release"],
    ["system/cloud-infrastructure", "system", "cloud_infrastructure", "Cloud infrastructure"],
    ["system/corporate-systems", "system", "corporate_systems", "Corporate systems"],
    ["vendor/all", "vendor", "vendors", "Vendors"],
  ] as const) {
    ledger.push({ coverage_id, kind, area, name, status: "out_of_scope", agent_id: null, starting_points: [], companions: [], reviewed: [], checks: [], result_fingerprints: [], unresolved: ["Out of scope: this workflow audits repository code only (no live systems, no infrastructure, no vendors)"] });
  }
  ledger.sort((a, b) => (a.coverage_id < b.coverage_id ? -1 : 1));

  const systemName = perRun.map((run) => run.scope.name).join(" + ");
  const cbom = cbomOf(findings, { name: systemName, asOf, own: (record) => record.evidence.filter((item: any) => !joinEvidence.has(item)) });

  const lines: string[] = [];
  const label = (finding: any) => (finding.verdict === "confirmed" ? "Code only" : finding.verdict === "needs_validation" ? "Unchecked" : "Rejected");
  lines.push(`# Public-key inventory: ${systemName}`, "");
  lines.push(`Audit-only run of a Codemod workflow based on Factory-AI/migrate-post-quantum @ 6f636d23 (MIT). Code and configuration in the repository only: nothing was observed on a running system, no key material was read, and this is not a certification. "Code only" means read in source; it does not say what is deployed.`, "");
  lines.push(`As of ${asOf}. Review overlay: ${review.reviewer ? `${review.reviewer} (${review.note ?? ""})` : "none"}.`, "");
  lines.push("## Findings", "", "| Verdict | Evidence | Algorithm | Function | Key bits | Where | Severity |", "|---|---|---|---|---|---|---|");
  for (const finding of findings) lines.push(`| ${finding.verdict} | ${label(finding)} | ${finding.asset?.algorithm ?? "-"} | ${finding.asset?.function ?? "-"} | ${finding.asset?.key_bits ?? "-"} | ${finding.scope.name}: ${finding.evidence[0].ref}:${finding.evidence[0].line} | ${finding.severity ? finding.severity.level : "-"} |`);
  lines.push("");
  if (contract.length) {
    lines.push("## Cross-repository contract (offline join)", "");
    for (const item of contract) {
      lines.push(`- Header \`${item.header}\`, algorithm declared by its name: **${item.declaredAlgorithm ?? "none"}**. Algorithms found: ${item.algorithms.join(", ")}. Agree: **${item.algorithmsAgree ? "yes" : "no"}**.`);
      lines.push(`  - Emitted at ${item.emitter.run} ${item.emitter.file}:${item.emitter.line}; signer link ${item.emitter.linkStatus} by ${item.emitter.link}: ${item.emitter.signers.map((signer: any) => `${signer.file}:${signer.line}`).join(", ")}`);
      lines.push(`  - Read at ${item.reader.run} ${item.reader.file}:${item.reader.line} (matched by ${item.reader.joinedBy}; definition: ${item.reader.definition}); verifier link ${item.reader.linkStatus} by ${item.reader.link}: ${item.reader.verifiers.map((verifier: any) => `${verifier.file}:${verifier.line}`).join(", ")}`);
    }
    lines.push("");
  }
  lines.push("## Needs validation", "");
  for (const finding of findings.filter((item) => item.verdict === "needs_validation")) lines.push(`- ${finding.scope.name} ${finding.evidence[0].ref}:${finding.evidence[0].line} — ${finding.title}. Missing: ${finding.blockers.join("; ")}. Check: ${finding.validation_plan[0]}`);
  lines.push("", "## Rejected candidates", "");
  for (const finding of findings.filter((item) => item.verdict === "rejected")) lines.push(`- ${finding.scope.name} ${finding.evidence[0].ref}:${finding.evidence[0].line} — ${finding.reason}`);
  lines.push("", "## What the semantic lookups did", "");
  for (const { out, scope } of perRun) {
    lines.push(`### ${scope.name}`, "", "| Lookup | Result |", "|---|---|");
    for (const [lookup, counts] of Object.entries(out.coverage.graph as Record<string, Record<string, number>>)) lines.push(`| ${lookup} | ${Object.entries(counts).map(([status, n]) => `${n} × ${status}`).join(", ") || "not used"} |`);
    const models = out.coverage.models;
    if (models) lines.push("", `Models used: ${models.used.join(", ") || "none"}. Imports no model covers: ${models.notModeled.length}. Calls into a modeled library that no fact covers: ${models.notInApiTable.length}.`);
    lines.push("", `Not run: ${out.coverage.notRun.join("; ")}. Skipped languages: ${out.coverage.languagesSkipped.join(", ") || "none"}.`, "");
  }
  lines.push("## Coverage", "");
  for (const unit of ledger) lines.push(`- \`${unit.coverage_id}\` ${unit.status}${unit.unresolved.length ? `: ${unit.unresolved.length} unresolved item(s)` : ""}`);
  lines.push("");

  return JSON.parse(JSON.stringify({ findings, sites, ledger, contract, cbom, report: lines.join("\n") })) as { findings: any[]; sites: FindingSites; ledger: any[]; contract: any[]; cbom: ReturnType<typeof cbomOf>; report: string };
}
