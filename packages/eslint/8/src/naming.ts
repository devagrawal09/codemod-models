// ESLint 8's legacy names: how `extends`, `plugins`, `parser` and rule ids name npm packages.

/** `react` -> `eslint-plugin-react`, `@scope` -> `@scope/eslint-plugin`, `@scope/x` -> `@scope/eslint-plugin-x` (ESLint's normalizePackageName). */
export function normalizePackageName(name: string, prefix: "eslint-plugin" | "eslint-config"): string {
  let n = name.replace(/\\/g, "/");
  if (n.startsWith("@")) {
    const scoped = new RegExp(`^(@[^/]+)(?:/(?:${prefix})?)?$`);
    if (scoped.test(n)) return n.replace(scoped, `$1/${prefix}`);
    if (!new RegExp(`^@[^/]+/${prefix}`).test(n)) n = n.replace(/^@([^/]+)\/(.*)$/, `@$1/${prefix}-$2`);
  } else if (!n.startsWith(`${prefix}-`)) n = `${prefix}-${n}`;
  return n;
}

/** `eslint-plugin-react` -> `react`, `@scope/eslint-plugin` -> `@scope`, `@scope/eslint-plugin-x` -> `@scope/x` (ESLint's getShorthandName). */
export function shorthandName(name: string, prefix: "eslint-plugin" | "eslint-config"): string {
  if (name.startsWith("@")) {
    const m = new RegExp(`^(@[^/]+)/${prefix}$`).exec(name);
    if (m) return m[1];
    const s = new RegExp(`^(@[^/]+)/${prefix}-(.+)$`).exec(name);
    return s ? `${s[1]}/${s[2]}` : name;
  }
  return name.startsWith(`${prefix}-`) ? name.slice(prefix.length + 1) : name;
}

/** The npm package of a module id with a subpath: `eslint-config-airbnb/hooks` -> `eslint-config-airbnb`. */
export function packageOf(id: string): string {
  const parts = id.split("/");
  return id.startsWith("@") ? parts.slice(0, 2).join("/") : parts[0];
}

export function isPath(name: string): boolean {
  return /^(?:\.{1,2}(?:[/\\]|$)|[/\\]|[A-Za-z]:[/\\])/.test(name);
}

/** One `extends` entry, named. */
export interface ExtendsRef {
  /** As written. */
  name: string;
  /** `eslint` (`eslint:recommended`, `eslint:all`), `plugin` (`plugin:react/recommended`), `shareable` (`standard`, `@scope/config`) or `path` (`./base.js`). */
  kind: "eslint" | "plugin" | "shareable" | "path";
  /** The npm package that holds it; null for `eslint:` and paths. */
  package: string | null;
  /** The plugin's short name (`react`, `@typescript-eslint`), for `plugin:` entries. */
  plugin: string | null;
  /** The config's name: `recommended` for `eslint:recommended` and `plugin:react/recommended`; the subpath of a shareable config (`hooks` for `airbnb/hooks`). */
  config: string | null;
}

export function readExtends(name: string): ExtendsRef {
  if (name.startsWith("eslint:")) return { name, kind: "eslint", package: null, plugin: null, config: name.slice("eslint:".length) };
  if (name.startsWith("plugin:")) {
    const rest = name.slice("plugin:".length);
    const slash = rest.lastIndexOf("/");
    const plugin = slash < 0 ? rest : rest.slice(0, slash);
    return { name, kind: "plugin", package: normalizePackageName(plugin, "eslint-plugin"), plugin: shorthandName(normalizePackageName(plugin, "eslint-plugin"), "eslint-plugin"), config: slash < 0 ? null : rest.slice(slash + 1) };
  }
  if (isPath(name)) return { name, kind: "path", package: null, plugin: null, config: null };
  const id = normalizePackageName(name, "eslint-config");
  const pkg = packageOf(id);
  return { name, kind: "shareable", package: pkg, plugin: null, config: id.length > pkg.length ? id.slice(pkg.length + 1) : null };
}

/** One `plugins` entry, named. */
export interface PluginRef {
  /** As written. */
  name: string;
  /** The prefix its rules use: `react` in `react/jsx-key`. */
  id: string;
  package: string;
}

export function readPlugin(name: string): PluginRef {
  const pkg = normalizePackageName(name, "eslint-plugin");
  return { name, id: shorthandName(pkg, "eslint-plugin"), package: pkg };
}

/** The `parser` option, named. */
export interface ParserRef {
  name: string;
  /** `espree` (ESLint's own), `package` or `path`. */
  kind: "espree" | "package" | "path";
  package: string | null;
}

export function readParser(name: string): ParserRef {
  if (name === "espree") return { name, kind: "espree", package: "espree" };
  if (isPath(name)) return { name, kind: "path", package: null };
  return { name, kind: "package", package: packageOf(name) };
}

/** The plugin prefix of a rule id: `react` for `react/jsx-key`, `@scope` for `@scope/rule`, `@scope/x` for `@scope/x/rule`; null for core rules. */
export function rulePlugin(rule: string): string | null {
  const slash = rule.lastIndexOf("/");
  return slash < 0 ? null : rule.slice(0, slash);
}
