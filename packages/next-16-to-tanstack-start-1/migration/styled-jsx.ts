// Compile the SWC shapes the target can reach and explain every other style site.
import { parse } from "codemod/ast-grep";
import { files } from "codemod/files";
import { next } from "@codemod-models/next-16";
import type { AppRouterApp, Flag } from "@codemod-models/next-16";
import { mayUseStyledJsx, mdxStyleSites, readStyledJsx } from "@codemod-models/styled-jsx-5";

/** Pair tested together against Next's built-in transform. Do not pick a workspace range. */
export const STYLED_JSX_RUNTIME = { "styled-jsx": "5.1.6" };
export const STYLED_JSX_COMPILER = { "@swc/core": "1.15.47", "@swc/plugin-styled-jsx": "13.19.0" };

interface StyledJsxPlan {
  runtime: boolean;
  usesCompiler: boolean;
  options?: { useLightningcss: boolean };
  flagged: Flag[];
}

const UNKNOWN = {
  macro: "styled-jsx/macro needs babel-plugin-macros, which the migrated build doesn't run; import css from \"styled-jsx/css\"",
  require: "this styled-jsx module form isn't compiled; use a static import of \"styled-jsx/css\" for tagged templates",
  reexport: "styled-jsx/css re-exported: templates tagged through the re-export aren't compiled; import styled-jsx/css where they are written",
  children: "this <style jsx> child isn't a template, a string or a name, which the styled-jsx compiler rejects",
};

function pairConflict(app: AppRouterApp): string | undefined {
  const manifest = (file: string) => JSON.parse(files.read(file)) as Record<string, unknown>;
  const pkg = manifest(app.manifest);
  const pair: Record<string, string> = { ...STYLED_JSX_RUNTIME, ...STYLED_JSX_COMPILER };
  for (const section of ["dependencies", "devDependencies", "peerDependencies", "optionalDependencies"]) {
    const entries = pkg[section] as Record<string, unknown> | undefined;
    for (const [name, version] of Object.entries(pair)) {
      if (entries?.[name] !== undefined &&
          (entries[name] !== version || section === "peerDependencies" || section === "optionalDependencies"))
        return `package.json declares ${name} differently from the tested ${version} compiler/runtime pair`;
    }
  }
  for (const file of new Set([app.manifest, "package.json"])) {
    if (!files.exists(file)) continue;
    const value = manifest(file);
    const selectors = JSON.stringify([value["overrides"], value["resolutions"], value["pnpm"]]);
    if (Object.keys(pair).some(name => selectors.includes(name)))
      return `${file} can override the tested compiler/runtime pair`;
  }
}

export function styledJsxPlan(app: AppRouterApp, sources: readonly string[], separatelyRewritten: ReadonlySet<string>): StyledJsxPlan {
  const out: StyledJsxPlan = { runtime: false, usesCompiler: false, flagged: [] };
  let selection: { settings: ReturnType<ReturnType<typeof next>["getStyledJsxCompiler"]>; conflict?: string } | undefined;
  for (const file of sources) {
    const raw = files.read(file);
    if (!mayUseStyledJsx(raw)) continue;
    if (file.endsWith(".mdx")) {
      for (const line of mdxStyleSites(raw)) out.flagged.push({ file, line,
        why: "styled-jsx is not converted: the compiler plugin doesn't see styled-jsx from .mdx; move these rules to a CSS Module or stylesheet and verify scope" });
      continue;
    }
    const found = readStyledJsx(parse({ text: raw, path: file, language: "tsx" }).root());
    if (!found.usesStyledJsx && !found.ambiguousStyles.length) continue;
    out.runtime ||= found.usesStyledJsx;
    out.usesCompiler ||= found.needsCompiler;
    const settings = selection ??= { settings: next().getStyledJsxCompiler(app), conflict: pairConflict(app) };
    const stop = separatelyRewritten.has(file) ? "the original module is separately rewritten as a document or test"
      : settings.settings.kind !== "swc" ? settings.settings.why
      : settings.conflict
      ?? (found.unknown.some(item => item.why === "children") ? "one styled-jsx tag in this module has children rejected by the compiler" : undefined);
    const flag = (line: number, why: string) => out.flagged.push({ file, line, why });
    const notConverted = (line: number, why: string) => flag(line,
      `styled-jsx is not converted: ${why}; move these rules to a CSS Module or stylesheet and verify scope`);
    for (const block of found.blocks) {
      if (!block.readable && block.scope !== "none") continue;
      if (stop) notConverted(block.line, stop);
      else if (block.scope === "none") notConverted(block.line, "the compiler leaves this tag outside a direct JSX parent");
      else if (settings.settings.kind === "swc")
        out.options = { useLightningcss: settings.settings.useLightningcss };
    }
    for (const line of found.ambiguousStyles)
      notConverted(line, "the style tag has a bare global marker or opaque spread attributes");
    for (const line of found.cssImports) {
      if (stop) notConverted(line, stop);
      else if (settings.settings.kind === "swc") out.options = { useLightningcss: settings.settings.useLightningcss };
    }
    for (const { line, why } of found.unknown) flag(line, UNKNOWN[why]);
    for (const line of new Set([...found.registry, ...found.providers])) flag(line,
      "styled-jsx style registry: useServerInsertedHTML inserts nothing in Start, so the server-rendered HTML doesn't receive the rules this registry collects. Verify style timing and render the collected rules in the document if required");
  }
  if (out.usesCompiler && selection?.settings.kind === "babel")
    out.flagged.push({ file: selection.settings.file, line: selection.settings.line, why: `styled-jsx is not converted: ${selection.settings.why}; compare the emitted scope and keyframes before enabling a transform` });
  return out;
}
