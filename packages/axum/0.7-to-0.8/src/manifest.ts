// Cargo.toml for 0.8, edited as text so comments and layout stay as written
// (jssg has no TOML grammar). Only dependency tables are touched.
import { semver } from "codemod/deps";
import { cargoMajor, dependencyOn, manifestOf } from "@codemod-models/axum-0.7";

/** Old and new major of each Axum crate that moves with axum 0.8. */
export const BUMPS: Record<string, [string, string]> = {
  axum: ["0.7", "0.8"],
  "axum-core": ["0.4", "0.5"],
  "axum-extra": ["0.9", "0.10"],
  "axum-macros": ["0.4", "0.5"],
};

/** What a crate's code needs from its manifest after the migration. */
export interface ManifestNeeds {
  /** It now imports `axum_extra::extract::Host`. */
  axumExtra: boolean;
  /** It uses axum-extra's `Multipart`, no longer a default feature in 0.10. */
  multipart: boolean;
  /** It now names `async_trait::async_trait`. */
  asyncTrait: boolean;
  /** No Rust file of the crate mentions `async_trait` any more. */
  asyncTraitUnused: boolean;
}

export const NO_NEEDS: ManifestNeeds = { axumExtra: false, multipart: false, asyncTrait: false, asyncTraitUnused: false };

/** Whether a file is in a crate on Axum 0.7 (Cargo.lock's version, else the lowest its requirement accepts). */
export function onAxum07(file: string): boolean {
  const manifest = manifestOf(file);
  const dep = manifest ? dependencyOn(manifest, "axum") : null;
  if (!dep) return false;
  const version = dep.installed ?? (dep.requirement ? semver.minVersion(dep.requirement, { ecosystem: "cargo" }) : null);
  return cargoMajor(version ?? "") === "0.7";
}

const DEP_TABLE = /^(workspace\.)?(target\..+\.)?(dev-|build-)?dependencies$/;
const DEP_ENTRY_TABLE = /^(workspace\.)?(target\..+\.)?(dev-|build-)?dependencies\.([A-Za-z0-9_-]+)$/;

/** `"0.7"`, `"^0.7.4"`, `"=0.7.9"` → the same operator with the new major; null when it isn't the old major. */
export function bumpRequirement(requirement: string, [from, to]: [string, string]): string | null {
  const m = /^([~^=]?\s*)(\d+\.\d+)(\.[\d*]+)?(\.[\d*]+)?$/.exec(requirement.trim());
  if (!m || m[2] !== from) return null;
  return `${m[1]}${to}`;
}

function packageOf(key: string, value: string): string {
  return /\bpackage\s*=\s*"([^"]+)"/.exec(value)?.[1] ?? key;
}

/** One dependency line's value with its version bumped, or null when there is nothing to bump. */
function bumpValue(value: string, bump: [string, string]): string | null {
  const plain = /^"([^"]*)"(.*)$/.exec(value);
  if (plain) {
    const next = bumpRequirement(plain[1], bump);
    return next === null ? null : `"${next}"${plain[2]}`;
  }
  const inline = /(\bversion\s*=\s*")([^"]*)(")/.exec(value);
  if (inline) {
    const next = bumpRequirement(inline[2], bump);
    return next === null ? null : value.replace(inline[0], `${inline[1]}${next}${inline[3]}`);
  }
  return null;
}

/** axum-extra's value with the `multipart` feature added, unless it has it or turns default features off. */
function withMultipart(value: string): string {
  if (/default-features\s*=\s*false/.test(value) || /"multipart"/.test(value)) return value;
  const plain = /^"([^"]*)"(.*)$/.exec(value);
  if (plain) return `{ version = "${plain[1]}", features = ["multipart"] }${plain[2]}`;
  const features = /(\bfeatures\s*=\s*\[)([^\]]*)\]/.exec(value);
  if (features) {
    const items = features[2].trim().replace(/,\s*$/, "");
    return value.replace(features[0], `${features[1]}${items ? `${items}, ` : ""}"multipart"]`);
  }
  return value.replace(/\s*}(\s*(#.*)?)$/, `, features = ["multipart"] }$1`);
}

interface Line {
  text: string;
  /** The table it is in (`dependencies`, `workspace.dependencies`...). */
  table: string;
}

function linesOf(text: string): Line[] {
  let table = "";
  return text.split("\n").map((line) => {
    const header = /^\s*\[([^\[\]]+)\]\s*(#.*)?$/.exec(line);
    if (header) table = header[1].trim();
    return { text: line, table };
  });
}

/**
 * A manifest for 0.8: Axum crates bumped to their 0.8-era majors, axum-extra
 * and async-trait added or removed as the code now needs. Null when nothing
 * changes.
 */
export function migrateManifest(text: string, needs: ManifestNeeds = NO_NEEDS): string | null {
  const lines = linesOf(text);
  const out: string[] = [];
  let axumLine = -1;
  let hasExtra = false;
  let hasAsyncTrait = false;
  let dropping = false;
  for (const { text: line, table } of lines) {
    const entryTable = DEP_ENTRY_TABLE.exec(table);
    const isHeader = /^\s*\[/.test(line);
    if (isHeader) dropping = false;
    // `[dependencies.async-trait]` tables go whole when the crate no longer uses it.
    if (isHeader && entryTable && entryTable[4] === "async-trait" && needs.asyncTraitUnused && !table.startsWith("workspace.") && !entryTable[3]) {
      dropping = true;
      continue;
    }
    if (dropping) {
      if (line.trim() === "" || /^\s*[A-Za-z0-9_-]+\s*=/.test(line) || /^\s*#/.test(line)) continue;
    }
    if (entryTable) {
      const name = entryTable[4];
      if (name === "axum-extra") hasExtra = true;
      if (name === "async-trait") hasAsyncTrait = true;
      const version = /^(\s*version\s*=\s*)(".*)$/.exec(line);
      if (version && BUMPS[name]) {
        const next = bumpValue(version[2], BUMPS[name]);
        out.push(next ? version[1] + next : line);
        continue;
      }
      if (name === "axum-extra" && needs.multipart && /^\s*features\s*=/.test(line) && !line.includes('"multipart"')) {
        out.push(line.replace(/\[([^\]]*)\]/, (_, items: string) => `[${items.trim() ? `${items.trim().replace(/,\s*$/, "")}, ` : ""}"multipart"]`));
        continue;
      }
      out.push(line);
      continue;
    }
    const entry = DEP_TABLE.test(table) ? /^(\s*)([A-Za-z0-9_-]+)(\.workspace)?(\s*=\s*)(.*)$/.exec(line) : null;
    if (!entry) {
      out.push(line);
      continue;
    }
    const [, indent, key, dotted, eq, value] = entry;
    const pkg = dotted ? key : packageOf(key, value);
    const isWorkspaceTable = table.startsWith("workspace.");
    const isRuntime = !/(dev|build)-dependencies$/.test(table);
    if (pkg === "axum-extra") hasExtra = true;
    if (pkg === "async-trait") {
      hasAsyncTrait = true;
      if (needs.asyncTraitUnused && !isWorkspaceTable && isRuntime) continue;
    }
    let next = dotted ? null : BUMPS[pkg] ? bumpValue(value, BUMPS[pkg]) : null;
    if (pkg === "axum-extra" && needs.multipart && !dotted && !/workspace\s*=\s*true/.test(value)) next = withMultipart(next ?? value);
    out.push(next !== null && next !== value ? `${indent}${key}${eq}${next}` : line);
    if (pkg === "axum" && !isWorkspaceTable && isRuntime) axumLine = out.length - 1;
  }
  const added: string[] = [];
  if (needs.axumExtra && !hasExtra) added.push(`axum-extra = "0.10"`);
  if (needs.asyncTrait && !hasAsyncTrait) added.push(`async-trait = "0.1"`);
  if (added.length && axumLine >= 0) {
    const indent = /^\s*/.exec(out[axumLine])![0];
    out.splice(axumLine + 1, 0, ...added.map((a) => indent + a));
  }
  const result = out.join("\n");
  return result === text ? null : result;
}
