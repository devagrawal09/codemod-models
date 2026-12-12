import { parse, type SgRoot } from "codemod/ast-grep";
import { forEachFile, step } from "codemod/workflow";
import {
  readFile,
  splitUtility,
  type Location,
} from "@codemod-models/tailwind-4";

export interface TokenRecord {
  name: string;
  namespace: string;
  location: Location;
}
export interface FileInventory {
  path: string;
  tokens: TokenRecord[];
  utilities: string[];
  variables: string[];
  dynamicClassAttributes: number;
  imports: number;
  pluginReferences: number;
  legacyConfigs: number;
}
export interface Report {
  definitions: number;
  staticUtilities: number;
  unused: TokenRecord[];
  dynamicClassAttributes: number;
  imports: number;
  pluginReferences: number;
  legacyConfigs: number;
}
const utilityNamespaces: Record<string, string[]> = {
  color: [
    "text",
    "bg",
    "border",
    "border-t",
    "border-r",
    "border-b",
    "border-l",
    "border-x",
    "border-y",
    "border-s",
    "border-e",
    "divide",
    "outline",
    "ring",
    "ring-offset",
    "inset-ring",
    "shadow",
    "inset-shadow",
    "accent",
    "caret",
    "decoration",
    "fill",
    "stroke",
    "from",
    "via",
    "to",
    "placeholder",
  ],
  font: ["font"],
  "font-weight": ["font"],
  text: ["text"],
  spacing: [
    "p",
    "px",
    "py",
    "pt",
    "pr",
    "pb",
    "pl",
    "ps",
    "pe",
    "m",
    "mx",
    "my",
    "mt",
    "mr",
    "mb",
    "ml",
    "ms",
    "me",
    "w",
    "h",
    "size",
    "max-w",
    "max-h",
    "min-w",
    "min-h",
    "gap",
    "gap-x",
    "gap-y",
    "space-x",
    "space-y",
    "translate-x",
    "translate-y",
    "top",
    "left",
    "right",
    "bottom",
    "inset",
    "inset-x",
    "inset-y",
    "inset-s",
    "inset-e",
    "start",
    "end",
    "basis",
    "indent",
    ...["m", "p"].flatMap((kind) =>
      ["", "x", "y", "t", "r", "b", "l", "s", "e"].map(
        (side) => "scroll-" + kind + side,
      ),
    ),
  ],
  radius: [
    "rounded",
    "rounded-t",
    "rounded-r",
    "rounded-b",
    "rounded-l",
    "rounded-tl",
    "rounded-tr",
    "rounded-br",
    "rounded-bl",
    "rounded-s",
    "rounded-e",
  ],
  shadow: ["shadow"],
  "drop-shadow": ["drop-shadow"],
  "inset-shadow": ["inset-shadow"],
  tracking: ["tracking"],
  leading: ["leading"],
  breakpoint: [],
  container: ["w", "max-w", "min-w"],
  ease: ["ease"],
  animate: ["animate"],
  blur: ["blur", "backdrop-blur"],
};
export function collectFile(
  root: SgRoot,
  path = root.relativeFilename(),
): FileInventory {
  const f = readFile(root, path);
  const utilityTokens = [
    ...f.classes.flatMap((x) => x.utilities.map((u) => u.raw)),
    ...f.directives
      .filter((d) => d.name === "apply")
      .flatMap((d) => d.argument.split(/\s+/).filter(Boolean)),
  ];
  return {
    path,
    tokens: f.tokens.map((t) => ({
      name: t.name,
      namespace: t.namespace,
      location: t.location,
    })),
    utilities: [...new Set(utilityTokens)],
    variables: [...new Set(f.cssReferences.map((r) => r.variable))],
    dynamicClassAttributes: f.classes.filter((x) => x.value === null).length,
    imports: f.directives.filter(
      (d) => d.name === "import" && /^tailwindcss(?:\/|$)/.test(d.argument),
    ).length,
    pluginReferences: f.plugins.length,
    legacyConfigs: f.config ? 1 : 0,
  };
}
export function findPotentiallyUnused(files: readonly FileInventory[]): Report {
  const definitions = files.flatMap((f) => f.tokens),
    raw = [...new Set(files.flatMap((f) => f.utilities))],
    parsed = raw.map(splitUtility);
  const variables = new Set(files.flatMap((f) => f.variables));
  const values = new Set(
    parsed.map((u) => u.base.replace(/^-/, "").split("/")[0]),
  );
  const variants = new Set(parsed.flatMap((p) => p.variants));
  const unused = definitions
    .filter((t) => {
      if (
        t.name === "*" ||
        t.name === t.namespace ||
        !Object.hasOwn(utilityNamespaces, t.namespace)
      )
        return false;
      if (variables.has("--" + t.namespace + "-" + t.name)) return false;
      if (t.namespace === "text") {
        const companion = /^(.*)--(?:line-height|letter-spacing|font-weight)$/.exec(t.name);
        if (companion && values.has("text-" + companion[1])) return false;
      }
      if (
        t.namespace === "breakpoint" &&
        (variants.has(t.name) || variants.has("max-" + t.name))
      )
        return false;
      if (
        t.namespace === "container" &&
        (variants.has("@" + t.name) || variants.has("@max-" + t.name))
      )
        return false;
      return !utilityNamespaces[t.namespace].some((p) =>
        values.has(p + "-" + t.name),
      );
    })
    .sort((a, b) =>
      a.location.path < b.location.path
        ? -1
        : a.location.path > b.location.path
          ? 1
          : a.location.start - b.location.start,
    );
  const sum = (
    key:
      | "dynamicClassAttributes"
      | "imports"
      | "pluginReferences"
      | "legacyConfigs",
  ) => files.reduce((n, f) => n + f[key], 0);
  return {
    definitions: definitions.length,
    staticUtilities: raw.length,
    unused,
    dynamicClassAttributes: sum("dynamicClassAttributes"),
    imports: sum("imports"),
    pluginReferences: sum("pluginReferences"),
    legacyConfigs: sum("legacyConfigs"),
  };
}

const scope = {
  include: ["**/*.{css,html,jsx,tsx,js,cjs,mjs,ts,cts,mts}"],
  exclude: [
    "**/{node_modules,dist,build,coverage,.next,.git}/**",
    "**/*.min.css",
  ],
};
export default async function main() {
  const data = await step(
    "Read Tailwind 4 facts",
    forEachFile(scope, (file) => {
      const facts = collectFile(parse(file), file.path);
      return facts.tokens.length ||
        facts.utilities.length ||
        facts.variables.length ||
        facts.dynamicClassAttributes ||
        facts.imports ||
        facts.pluginReferences ||
        facts.legacyConfigs
        ? facts
        : undefined;
    }),
  );
  if (data.failures.length)
    throw new Error(
      "Tailwind inventory was incomplete: " + JSON.stringify(data.failures),
    );
  const files = JSON.parse(JSON.stringify(data.outputs)) as FileInventory[];
  return await step("Report potentially unused tokens", () => {
    const report = findPotentiallyUnused(files);
    console.log("TAILWIND_UNUSED_TOKENS " + JSON.stringify(report));
    return report;
  });
}
