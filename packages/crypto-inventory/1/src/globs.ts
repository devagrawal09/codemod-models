/** Bindings a `use` tree introduces. `use a::b::{C as D, e::F, self}` gives D (a::b::C), F (a::b::e::F) and b (a::b). */
export function useBindings(text: string): { local: string; path: string[]; wildcard?: boolean }[] {
  const out: { local: string; path: string[]; wildcard?: boolean }[] = [];
  const body = text.replace(/\s+/g, " ").replace(/^(pub(\([^)]*\))? )?use /, "").replace(/;$/, "").trim();
  const walk = (source: string, prefix: string[]) => {
    const part = source.trim();
    const brace = part.indexOf("{");
    if (brace >= 0 && part.endsWith("}")) {
      const head = part.slice(0, brace).replace(/::$/, "").trim();
      const pre = [...prefix, ...head.split("::").filter(Boolean)];
      const inner = part.slice(brace + 1, -1);
      let depth = 0;
      let start = 0;
      for (let i = 0; i <= inner.length; i++) {
        const ch = inner[i];
        if (ch === "{") depth++;
        else if (ch === "}") depth--;
        else if ((ch === "," && depth === 0) || i === inner.length) {
          const item = inner.slice(start, i).trim();
          if (item) walk(item, pre);
          start = i + 1;
        }
      }
      return;
    }
    const match = /^(.*?)(?: as ([A-Za-z_]\w*))?$/.exec(part)!;
    const segments = match[1]!.split("::").map((segment) => segment.trim()).filter(Boolean);
    if (!segments.length) return;
    if (segments[segments.length - 1] === "*") {
      out.push({ local: "*", path: [...prefix, ...segments.slice(0, -1)], wildcard: true });
      return;
    }
    if (segments[segments.length - 1] === "self") segments.pop();
    const path = [...prefix, ...segments];
    out.push({ local: match[2] ?? path[path.length - 1]!, path });
  };
  walk(body, []);
  return out;
}

/**
 * Names a glob `use` binds, from the model's exported paths (relative to the crate: `prelude::WebauthnBuilder`).
 * `use webauthn_rs::prelude::*` with export `prelude::WebauthnBuilder` binds `WebauthnBuilder` to
 * `webauthn_rs::prelude::WebauthnBuilder`. A name already bound by a named import is left alone by the caller.
 */
export function namesFromGlob(globPath: readonly string[], exports: readonly string[]): { local: string; path: string[] }[] {
  const crate = globPath[0] ?? "";
  const module = globPath.slice(1).join("::");
  const out: { local: string; path: string[] }[] = [];
  for (const exported of exports) {
    const segments = exported.split("::").filter(Boolean);
    if (!segments.length) continue;
    const under = module === "" || exported === module || exported.startsWith(`${module}::`);
    if (!under || exported === module) continue;
    out.push({ local: segments[segments.length - 1]!, path: [crate, ...segments] });
  }
  return out;
}
