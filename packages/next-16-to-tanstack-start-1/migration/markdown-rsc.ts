// These two verified interop shapes keep CSS wrappers intact for React rendering,
// but expose the original callable to Fumadocs' opt-in Markdown walker. Do not
// strip CSS imports or unwrap through unrelated React wrappers.
export const MARKDOWN_RSC_INTEROP = String.raw`
function markdownRscInterop(plugins: Plugin[]): Plugin[] {
  const publicId = "virtual:next-to-start/rsc-markdown-css";
  const privateId = "\0" + publicId;
  // A single map in the RSC graph. Nothing is added to component props, names,
  // serialized references, or application/global process state.
  const source = [
    "const originals = new WeakMap();",
    "export function remember(wrapper, original) { originals.set(wrapper, original); }",
    "export function originalOf(component) { return originals.get(component) ?? component; }",
  ].join("\n");
  let renderer: string | null = null;
  try {
    renderer = packageFs.realpathSync(fileURLToPath(import.meta.resolve("fumadocs-core/server")));
  } catch { /* A content compiler can be used without the Markdown renderer. */ }

  const tracked = plugins.map(plugin => {
    if (plugin.name !== "rsc:rsc-css-export-transform") return plugin;
    const hook = plugin.transform;
    const original = typeof hook === "function" ? hook : hook?.handler;
    if (!original) return plugin;
    const handler: typeof original = async function (...args) {
      // See the wrapper before the following Vite transform resolves loadCss.
      const result = await original.apply(this, args);
      if (!result) return result;
      const code = typeof result === "string" ? result : result.code;
      // Vite RSC 0.5 emits exactly one local wrap helper for CSS importing
      // modules. Check its complete body before registering any callable.
      // The normal JSX fragment and loadCss invocation remain unchanged.
      if (typeof code !== "string" || !code.includes("function __vite_rsc_wrap_css__(value, name)")) return result;
      const wrapper = /function __vite_rsc_wrap_css__\(value, name\)\s*\{\s*if \(typeof value !== ['"]function['"]\) return value;\s*function __wrapper\(props\)\s*\{\s*return __vite_rsc_react__\.createElement\(\s*__vite_rsc_react__\.Fragment,\s*null,\s*import\.meta\.viteRsc\.loadCss\(\),\s*__vite_rsc_react__\.createElement\(value, props\),?\s*\);\s*\}\s*Object\.defineProperty\(__wrapper, "name", \{ value: name \}\);\s*return __wrapper;\s*\}/g;
      const matches = [...code.matchAll(wrapper)];
      if (matches.length !== 1 || code.includes("__nextToStartRememberMarkdownCss")) {
        this.warn("Markdown CSS wrapper shape could not be proved; Markdown render parity needs verification.");
        return result;
      }
      const match = matches[0];
      if (!match || match.index === undefined) return result;
      const wrapped = match[0].replace("return __wrapper;", "__nextToStartRememberMarkdownCss(__wrapper, value); return __wrapper;");
      return {
        code: code.slice(0, match.index) + wrapped + code.slice(match.index + match[0].length) +
          "\nimport { remember as __nextToStartRememberMarkdownCss } from " + JSON.stringify(publicId) + ";",
        map: typeof result === "string" ? null : result.map,
      };
    };
    return { ...plugin, transform: typeof hook === "function" ? handler : { ...hook, handler } };
  });

  return [...tracked, {
    name: "next-to-start:markdown-rsc-css",
    applyToEnvironment: (environment) => environment.name === "rsc",
    resolveId(id) { return id === publicId ? privateId : null; },
    load(id) { return id === privateId ? source : null; },
    transform: {
      order: "post",
      handler(code, id) {
        if (!renderer || !code.includes("function renderRoute(")) return null;
        try {
          if (packageFs.realpathSync(id.split("?")[0] ?? id) !== renderer) return null;
        } catch { return null; }
        const boundary = /async function optIn\(component, props, target\)\s*\{\s*const frame = \{\s*optedIn: false,\s*target\s*\};\s*try\s*\{\s*const result = await store\.run\(frame, \(\) => component\(props\)\);\s*return frame\.optedIn \? result : NOT_OPTED_IN;/g;
        const matches = [...code.matchAll(boundary)];
        if (matches.length !== 1 || code.includes("__nextToStartOriginalMarkdownCss")) {
          this.warn("Fumadocs's Markdown opt-in boundary could not be proved; Markdown render parity needs verification.");
          return null;
        }
        const match = matches[0];
        if (!match || match.index === undefined) return null;
        const adapted = match[0].replace("() => component(props)", "() => __nextToStartOriginalMarkdownCss(component)(props)");
        return {
          code: code.slice(0, match.index) + adapted + code.slice(match.index + match[0].length) +
            "\nimport { originalOf as __nextToStartOriginalMarkdownCss } from " + JSON.stringify(publicId) + ";",
          map: null,
        };
      },
    },
  }];
}

`;
