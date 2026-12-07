import { readFileSync } from "node:fs";
import type { CryptoOp, LibrarySecurity } from "@codemod-models/security-facts-1";

/** A JSON file of this package's tests. */
export const json = (name: string): any => JSON.parse(readFileSync(new URL(name, import.meta.url), "utf8"));

/** The library's public surface, as `docs/security-models/verification/py-surface.py` reads it from the published wheel. */
export interface Surface {
  package: string;
  names: string[];
  methods: Record<string, string[]>;
  bases?: Record<string, string[]>;
}

/** A lookup of the crypto facts by Api that fails on a missing one. */
export function opsByApi(facts: LibrarySecurity): (api: string) => CryptoOp {
  const byApi = new Map((facts.crypto ?? []).map((op) => [op.api, op]));
  return (api) => {
    const op = byApi.get(api);
    if (!op) throw new Error(`no fact for ${api}`);
    return op;
  };
}

/**
 * Api paths, declared-type keys and inert names that the surface does not have. The head of a path
 * (before the first `()`) must be a name of the package; each member after a `()` must be a member
 * of the class the head names when it is a class, else of some class of the package.
 */
export function checkSurface(facts: LibrarySecurity, surface: Surface): string[] {
  const names = new Set(surface.names);
  const anyMember = new Set(Object.values(surface.methods).flat());
  const membersOf = (cls: string, seen = new Set<string>()): string[] | undefined => {
    if (seen.has(cls)) return [];
    seen.add(cls);
    const own = surface.methods[cls];
    const inherited = (surface.bases?.[cls] ?? []).flatMap((base) => membersOf(base, seen) ?? []);
    return own || inherited.length ? [...(own ?? []), ...inherited] : undefined;
  };
  const problems: string[] = [];
  const check = (api: string, where: string) => {
    const [head, ...rest] = api.split("()");
    // a class's own member reached on the class (`Fernet.generate_key`, a classmethod of a Rust-bound class)
    const parent = head!.slice(0, head!.lastIndexOf("."));
    const ownMember = names.has(parent) && (membersOf(parent.split(".").pop()!) ?? []).includes(head!.split(".").pop()!);
    if (!names.has(head!) && !ownMember) return problems.push(`${where} ${api}: ${head} is not in the package`);
    const cls = head!.split(".").pop()!;
    rest.forEach((segment, i) => {
      if (!segment) return;
      const member = segment.replace(/^\./, "");
      const own = i === 0 ? membersOf(cls) : undefined;
      if (own ? !own.includes(member) : !anyMember.has(member)) problems.push(`${where} ${api}: ${member} is not a member${own ? ` of ${cls}` : ""}`);
    });
  };
  for (const op of facts.crypto ?? []) check(op.api, "crypto");
  for (const key of Object.keys(facts.types ?? {})) check(key, "types");
  for (const [api, receiver] of Object.entries(facts.results ?? {})) {
    check(api, "result call");
    check(receiver, "result receiver");
  }
  for (const name of facts.inert ?? []) check(name, "inert");
  for (const guard of facts.guards ?? []) check(guard.api, "guards");
  for (const sw of facts.switches ?? []) check(sw.api, "switches");
  for (const sink of facts.sinks ?? []) check(sink.api, "sinks");
  return problems;
}
