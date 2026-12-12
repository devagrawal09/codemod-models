// codemod run . : lists, per ESLint 9 flat config, the rules a later config
// object sets again for the same files (the earlier setting never applies;
// a later severity-only setting keeps earlier options, so that isn't counted),
// and the rules turned "off" that nothing before them enables (a rule only
// runs when a config turns it on). Spreads, references such as
// js.configs.recommended and calls may enable anything, so an "off" after one
// isn't counted. Edits nothing. Built only on @codemod-models/eslint-9.
import { forEachFile, step } from "codemod/workflow";
import { parse } from "codemod/ast-grep";
import { eslint } from "@codemod-models/eslint-9";

interface Setting {
  line: number;
  severity: string | null;
  value: string;
  /** Options after the severity (a later severity-only setting keeps them). */
  options: boolean;
}

export default async function main() {
  const { outputs } = await step(
    "Find redundant rule settings",
    forEachFile({ include: ["**/eslint.config.{js,mjs,cjs,ts,mts,cts}"], exclude: ["**/node_modules/**", "**/dist/**", "**/build/**"] }, (file) => {
      const es = eslint();
      try {
        es.projectOf(file.path);
      } catch {
        return undefined; // not in an ESLint 9 package
      }
      const root = parse(file, { language: /\.[cm]?ts$/.test(file.path) ? "typescript" : "tsx" }).root();
      const config = es.readConfig(root);
      if (config.unreadable) return { file: file.path, unreadable: config.unreadable, overridden: [], deadOffs: [] };
      const seen = new Map<string, (Setting & { scope: string })[]>();
      const overridden: { rule: string; line: number; by: number; same: boolean }[] = [];
      const deadOffs: { rule: string; line: number }[] = [];
      let opaque = false;
      for (const el of config.elements) {
        const o = el.object;
        if (!o) {
          opaque = true;
          continue;
        }
        const scope = o.files === null && o.entries.some((e) => e.key === "files") ? null : JSON.stringify([o.files, o.ignores]);
        for (const r of o.rules) {
          const line = r.pair.range().start.line + 1;
          const before = seen.get(r.rule) ?? [];
          const options = r.options.length > 0 || (r.value === undefined && r.valueNode.kind() === "array");
          const setting = { line, severity: r.severity, value: r.valueNode.text(), options, scope: scope ?? `?${line}` };
          for (const b of before) if (b.scope === setting.scope && (options || !b.options)) overridden.push({ rule: r.rule, line: b.line, by: line, same: b.value.replace(/\s+/g, "") === setting.value.replace(/\s+/g, "") });
          if (r.severity === "off" && !opaque && !before.some((b) => b.severity !== "off")) deadOffs.push({ rule: r.rule, line });
          seen.set(r.rule, [...before, setting]);
        }
        if (o.rulesOpaque || o.opaque) opaque = true;
      }
      return overridden.length || deadOffs.length ? { file: file.path, unreadable: null, overridden, deadOffs } : undefined;
    }),
  );
  return { files: outputs };
}
