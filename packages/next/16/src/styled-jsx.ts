import { files } from "codemod/files";
import { getNextConfig, inApp, type AppRouterApp } from "./app-router.ts";
import { configMembers, configPluginProof, configProofProblem, configRequire, readConfig } from "./config.ts";
import { parseFile, propertyName } from "./syntax.ts";

export type StyledJsxCompiler =
  | { kind: "swc"; useLightningcss: boolean }
  | { kind: "babel" | "disabled" | "unknown"; file: string; line: number; why: string };

// Next finds a Babel config in the project's config directory, not in every source directory.
const BABEL_CONFIGS = [
  ".babelrc", ".babelrc.json", ".babelrc.js", ".babelrc.cjs", ".babelrc.mjs",
  "babel.config.js", "babel.config.json", "babel.config.cjs", "babel.config.mjs",
];

/** Which compiler and styled-jsx settings Next 16 can select, without executing Next config. */
export function getStyledJsxCompiler(app: AppRouterApp): StyledJsxCompiler {
  const babel = BABEL_CONFIGS.map(name => inApp(app, name)).find(file => files.exists(file));
  if (babel) return { kind: "babel", file: babel, line: 1, why: "a Babel config can select Next's Babel compiler, whose styled-jsx transform differs from SWC" };
  const pkg = JSON.parse(files.read(app.manifest)) as { babel?: unknown };
  if (pkg.babel) return { kind: "babel", file: app.manifest, line: 1, why: "package.json declares Babel options; Next's styled-jsx compiler is not established" };
  const config = getNextConfig(app);
  if (!config) return { kind: "swc", useLightningcss: false };
  const unknown = (line: number, why: string): StyledJsxCompiler => ({ kind: "unknown", file: config.file, line, why });
  // A spread *inside* a carried method or array cannot replace the compiler.
  // Never infer this for a top-level, compiler or experimental spread.
  const opaque = config.unknownOptions.find(({ option }) => !option || !["headers", "allowedDevOrigins", "env"].includes(option));
  if (config.kind !== "object" || opaque) {
    return unknown(opaque?.line ?? 1, "cannot establish the Next compiler's styled-jsx settings from this config");
  }
  const root = parseFile(config.file).root();
  const parsed = readConfig(root, config.file);
  if (!parsed) return unknown(1, "cannot read the Next compiler's styled-jsx settings");
  if (config.wrappers.length || config.unknownOptions.length) {
    const plugin = config.file === inApp(app, "next.config.ts") ? configPluginProof(root, app.dir, parsed) : null;
    if (config.wrappers.length && (!plugin?.preservesExperimentalLightningCss || plugin.maySet.has("compiler")))
      return unknown(1, "the config wrapper may change styled-jsx compiler settings");
    const problem = configProofProblem(root, undefined, configRequire(root), Boolean(plugin), plugin);
    if (problem) return unknown(problem.range().start.line + 1, "config effects may change styled-jsx compiler settings");
  }
  const effect = root.children().find(statement => {
    if (!statement.is("expression_statement")) return false;
    const expression = statement.child(0);
    // Remove only the CommonJS export assignment itself, not assignments around it.
    return !expression?.is("assignment_expression") || expression.field("left")?.text() !== "module.exports";
  });
  if (effect) return unknown(effect.range().start.line + 1, "top-level config effects can change the Next compiler's styled-jsx settings");
  const member = (node: typeof parsed.node, name: string) => configMembers(node).reverse().find(item =>
    propertyName(item.field("key") ?? item.field("name") ?? item) === name);
  const compiler = member(parsed.node, "compiler");
  const compilerValue = compiler?.field("value");
  if (compiler && !compilerValue?.is("object")) {
    return unknown(compiler.range().start.line + 1, "the Next compiler options aren't a literal object");
  }
  const own = compilerValue ? member(compilerValue, "styledJsx") : undefined;
  const option = own?.field("value");
  if (own) {
    const line = own.range().start.line + 1;
    if (option?.is("false")) return { kind: "disabled", file: config.file, line, why: "compiler.styledJsx is false in Next config" };
    if (option?.is("true")) return { kind: "swc", useLightningcss: false };
    if (!option?.is("object")) return unknown(line, "compiler.styledJsx isn't a literal boolean or options object");
    const settings = configMembers(option);
    if (settings.some(item => propertyName(item.field("key")) !== "useLightningcss"))
      return unknown(line, "compiler.styledJsx has an unrecognized compiler setting");
    const lightning = member(option, "useLightningcss");
    if (!lightning) return { kind: "swc", useLightningcss: false };
    const value = lightning.field("value");
    if (value?.is("true") || value?.is("false")) return { kind: "swc", useLightningcss: value.is("true") };
    return unknown(line, "compiler.styledJsx.useLightningcss isn't literal");
  }
  const experimental = member(parsed.node, "experimental");
  const experimentalValue = experimental?.field("value");
  if (experimental && !experimentalValue?.is("object"))
    return unknown(experimental.range().start.line + 1, "the Next experimental compiler settings aren't a literal object");
  const lightning = experimentalValue ? member(experimentalValue, "useLightningcss") : undefined;
  const value = lightning?.field("value");
  if (!lightning || value?.is("true") || value?.is("false")) return { kind: "swc", useLightningcss: value?.is("true") ?? false };
  return unknown(lightning.range().start.line + 1, "experimental.useLightningcss isn't literal");
}
