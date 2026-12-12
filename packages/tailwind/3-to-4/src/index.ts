import type { Edit, SgRoot } from "codemod/ast-grep";
import { readFile as readV3, splitUtility } from "@codemod-models/tailwind-3";
import type {
  FileFacts,
  ThemeTokenFact,
  UtilityFact,
} from "@codemod-models/tailwind-3";
import {
  editClassValue,
  formatTheme,
  prependReview,
  stagedReview,
  renderImport,
  replaceStylesheet,
} from "@codemod-models/tailwind-4";
import type { ThemeVariable } from "@codemod-models/tailwind-4";

export const TODO = "TODO(tailwind-3-to-4):";
const namespaces: Record<string, string> = {
  colors: "color",
  spacing: "spacing",
  fontFamily: "font",
  fontSize: "text",
  screens: "breakpoint",
  borderRadius: "radius",
  letterSpacing: "tracking",
  lineHeight: "leading",
  boxShadow: "shadow",
  dropShadow: "drop-shadow",
  blur: "blur",
  transitionTimingFunction: "ease",
};
const renames: Record<string, string> = {
  "shadow-sm": "shadow-xs",
  shadow: "shadow-sm",
  "drop-shadow-sm": "drop-shadow-xs",
  "drop-shadow": "drop-shadow-sm",
  "blur-sm": "blur-xs",
  blur: "blur-sm",
  "backdrop-blur-sm": "backdrop-blur-xs",
  "backdrop-blur": "backdrop-blur-sm",
  "rounded-sm": "rounded-xs",
  rounded: "rounded-sm",
  "outline-none": "outline-hidden",
};
const smallSideRadius = /^rounded-(?:[trblse]|tl|tr|br|bl|ss|se|es|ee)-sm$/;
const legacyVariable = /^([\w-]+)-\[(--[\w-]+)\](\/[\w.-]+)?$/;
const ambiguous =
  /^(?:bg|text|border|divide|ring|placeholder)-opacity-\d+$|^(?:flex-grow|flex-shrink)(?:-|$)|^(?:space-[xy]|divide-[xy])(?:-|$)|^ring$|^border$|^border-(?:[trblse]|[xy])$/;
const attrChangeRe =
  /\b(?:shadow|rounded|blur|ring|outline-none|(?:bg|text|border)-opacity)\b/;
export interface MigrationIssue {
  path: string;
  message: string;
}
export interface FileSummary {
  path: string;
  legacy: boolean;
  trio: boolean;
  stylesheet: boolean;
  plugin: boolean;
  config: boolean;
  configReason: string | null;
  layeredClasses: string[];
  appliedClasses: string[];
  theme: ThemeVariable[];
  tokenCount: number;
  classCount: number;
  pluginCount: number;
  directiveCount: number;
}
export interface MigrationPlan {
  active: boolean;
  stylesheet: string | null;
  theme: ThemeVariable[];
  issues: MigrationIssue[];
}

export function convertToken(token: ThemeTokenFact): ThemeVariable | null {
  const prefix = namespaces[token.namespace];
  if (
    !prefix ||
    !/^[a-z0-9](?:[a-z0-9-]*[a-z0-9])?$/.test(token.name) ||
    token.value === null
  )
    return null;
  if (
    ["boxShadow", "dropShadow", "blur", "borderRadius"].includes(
      token.namespace,
    ) &&
    ["DEFAULT", "sm", "xs"].includes(token.name)
  )
    return null;
  let value: string;
  if (Array.isArray(token.value)) {
    if (
      prefix !== "font" ||
      token.value.some((s) => !s.trim() || !/^[-\w ]+$/u.test(s))
    )
      return null;
    value = token.value
      .map((x) => (x.includes(" ") ? JSON.stringify(x) : x))
      .join(", ");
  } else value = token.value.trim();
  const simpleLength =
    /^(?:0|(?:\d+(?:\.\d+)?|\.\d+)(?:px|rem|em|%|vw|vh|ch))$/;
  if (
    ["spacing", "text", "radius", "breakpoint"].includes(prefix) &&
    !simpleLength.test(value)
  )
    return null;
  if (
    prefix === "color" &&
    !/^(?:#[a-f\d]{3,8}|[a-z]+|(?:rgb|rgba|hsl|hsla|oklch|oklab|color|var)\([^;{}\n]+\))$/i.test(
      value,
    )
  )
    return null;
  if (prefix === "font" && !/^[-\w ,'" ]+$/.test(value)) return null;
  if (!value || /[;{}<>=\n\r\\]|\/\*|!\s*important/i.test(value)) return null;
  return { variable: "--" + prefix + "-" + token.name, value };
}
export function summarize(
  root: SgRoot,
  path = root.relativeFilename(),
): FileSummary {
  const f = readV3(root, path),
    cfg = f.config,
    tail = f.directives.filter((x) => x.name === "tailwind");
  const isCss = root.root().kind() === "stylesheet";
  const first = tail.find((x) => x.topLevel);
  const prior = first
    ? root
        .root()
        .children()
        .filter(
          (x) => x.isNamed() && x.range().start.index < first.location.start,
        )
    : [];
  const between =
    tail.length === 3
      ? root
          .root()
          .children()
          .filter(
            (x) =>
              x.isNamed() &&
              x.range().start.index >= tail[0].location.start &&
              x.range().end.index <= tail[2].location.end,
          )
      : [];
  const trio =
    between.every(
      (n) =>
        n.kind() === "comment" ||
        tail.some((t) => n.range().start.index === t.location.start),
    ) &&
    tail.length === 3 &&
    tail.every(
      (x, i) =>
        x.topLevel &&
        x.argument === ["base", "components", "utilities"][i] &&
        /^@tailwind\s+\w+;$/s.test(x.node.text()),
    ) &&
    prior.every(
      (n) =>
        n.kind() === "comment" ||
        n.kind() === "import_statement" ||
        n.text().startsWith("@charset "),
    ) &&
    !f.directives.some(
      (x) =>
        x.name === "theme" ||
        x.name === "config" ||
        (x.name === "import" &&
          (/^tailwindcss(?:\/|$)/.test(x.argument) ||
            (!!first && x.location.start > first.location.start))),
    );
  const theme: ThemeVariable[] = [];
  const layeredClasses = new Set<string>();
  const appliedClasses = new Set<string>();
  for (const directive of f.directives) {
    if (directive.name === "apply")
      for (const candidate of directive.argument.split(/\s+/).filter(Boolean)) {
        appliedClasses.add(candidate);
        appliedClasses.add(splitUtility(candidate).base);
      }
    if (
      directive.name === "layer" &&
      /^(components|utilities)$/.test(directive.argument)
    )
      for (const selector of directive.node.findAll({
        rule: { kind: "class_selector" },
      })) {
        const name = selector.text().slice(1).replace(
          /\\(?:([a-f\d]{1,6})\s?|([^\n\r\f]))/gi,
          (_, hex: string | undefined, escaped: string) => {
            if (!hex) return escaped;
            const cp = Number.parseInt(hex, 16);
            return cp > 0 && cp <= 0x10ffff ? String.fromCodePoint(cp) : "\ufffd";
          },
        );
        layeredClasses.add(name);
      }
  }
  let configReason: string | null = null;
  if (cfg) {
    if (!cfg.complete || cfg.themeMode === "unsupported" || cfg.dynamicContent)
      configReason =
        "Dynamic config, unsupported theme modes, or custom content rules need manual migration.";
    else if (f.plugins.length)
      configReason =
        "Legacy plugins need manual review: use @plugin/@config where supported; check the v4 implementation.";
    else if (
      cfg.options.some((x) => !["content", "theme", "plugins"].includes(x))
    )
      configReason =
        "Review unsupported config options such as darkMode, presets, prefix, or safelist before upgrading.";
    else
      for (const token of f.tokens) {
        const v = convertToken(token);
        if (v) {
          theme.push(v);
          // Scalar v3 sizes never set line-height. Clear the v4 default
          // companion so the new font size doesn't inherit it.
          if (
            token.namespace === "fontSize" &&
            /^(?:xs|sm|base|lg|xl|[2-9]xl)$/.test(token.name)
          )
            theme.push({
              variable: v.variable + "--line-height",
              value: "initial",
            });
        } else
          configReason =
            "One or more theme.extend tokens cannot safely map to CSS variables.";
      }
    if (new Set(theme.map((x) => x.variable)).size !== theme.length)
      configReason = "Some legacy keys map to the same CSS token.";
  }
  return {
    path,
    legacy: tail.length > 0,
    trio,
    stylesheet: isCss,
    plugin:
      f.plugins.length > 0 || f.directives.some((d) => d.name === "plugin"),
    config: !!cfg,
    configReason,
    layeredClasses: [...layeredClasses],
    appliedClasses: [...appliedClasses],
    theme,
    tokenCount: f.tokens.length,
    classCount: f.classes.length,
    pluginCount:
      f.plugins.length + f.directives.filter((d) => d.name === "plugin").length,
    directiveCount: f.directives.filter((d) => d.name === "tailwind").length,
  };
}

export function createPlan(facts: readonly FileSummary[]): MigrationPlan {
  const sheets = facts.filter((x) => x.legacy),
    configs = facts.filter((x) => x.config),
    issues: MigrationIssue[] = [];
  const owner = sheets.length === 1 && sheets[0].trio ? sheets[0] : undefined;
  if (!sheets.length) {
    if (!facts.some((f) => f.stylesheet))
      for (const c of configs)
        if (c.configReason)
          issues.push({ path: c.path, message: c.configReason });
    return { active: false, stylesheet: null, theme: [], issues };
  }
  for (const c of configs)
    if (c.configReason) issues.push({ path: c.path, message: c.configReason });
  if (!owner)
    for (const s of sheets)
      issues.push({
        path: s.path,
        message:
          "Choose a single stylesheet with complete top-level base/components/utilities directives before merging @import.",
      });
  if (configs.length > 1 || configs.some((c) => c.path.includes("/")))
    for (const c of configs)
      issues.push({
        path: c.path,
        message:
          "Review project/monorepo stylesheet ownership and Tailwind config before migrating.",
      });
  if (facts.some((x) => x.plugin && x.stylesheet)) {
    for (const f of facts.filter((x) => x.plugin && x.stylesheet))
      issues.push({
        path: f.path,
        message:
          "Review CSS plugin declarations before consolidating Tailwind directives.",
      });
  }
  const layeredClasses = new Set(facts.flatMap((f) => f.layeredClasses));
  for (const f of facts) {
    if (f.appliedClasses.some((name) => layeredClasses.has(name)))
      issues.push({
        path: f.path,
        message:
          "Review @apply of custom layer classes: register these as @utility or replace the @apply before upgrading.",
      });
  }
  if (!owner || issues.length)
    return { active: false, stylesheet: null, theme: [], issues };
  const configured = configs[0];
  if (configured)
    issues.push({
      path: configured.path,
      message:
        "Config retained. Review v4 source discovery/@source, the PostCSS or Vite integration, and remove config only after verifying the build.",
    });
  return {
    active: true,
    stylesheet: owner.path,
    theme: configured?.theme ?? [],
    issues,
  };
}
export function renameUtility(token: UtilityFact): string | null {
  const variable = legacyVariable.exec(token.base);
  const replacement = Object.hasOwn(renames, token.base)
    ? renames[token.base]
    : smallSideRadius.test(token.base)
      ? token.base.replace(/-sm$/, "-xs")
      : variable
        ? `${variable[1]}-(${variable[2]})${variable[3] ?? ""}`
        : null;
  if (
    !replacement ||
    token.variants.some((v) => !/^[-a-zA-Z0-9]+(?:\/[-a-zA-Z0-9]+)?$/.test(v))
  )
    return null;
  return (
    (token.variants.length ? token.variants.join(":") + ":" : "") +
    replacement +
    (token.important ? "!" : "")
  );
}
function cssEdit(
  root: SgRoot,
  f: FileFacts,
  theme: ThemeVariable[],
  messages: string[],
): Edit {
  const text = root.root().text(),
    startIndex = root.root().range().start.index;
  const offset = (index: number) => {
    let bytes = startIndex,
      units = 0;
    for (const ch of text) {
      if (bytes >= index) break;
      const c = ch.codePointAt(0)!;
      bytes += c < 128 ? 1 : c < 2048 ? 2 : c < 65536 ? 3 : 4;
      units += ch.length;
    }
    return units;
  };
  const legacy = f.directives.filter((d) => d.name === "tailwind");
  const eol = text.includes("\r\n") ? "\r\n" : "\n";
  const replacement = [
    renderImport(),
    formatTheme(theme),
    ...messages.map((x) => "/* " + TODO + " " + x + " */"),
  ]
    .filter(Boolean)
    .join(eol + eol)
    .replace(/(?<!\r)\n/g, eol);
  let next = text;
  for (let i = legacy.length - 1; i >= 0; i--) {
    const { start, end } = legacy[i].location;
    let a = offset(start),
      b = offset(end);
    if (i > 0) {
      const lineStart = text.lastIndexOf("\n", a - 1) + 1,
        nextLine = text.indexOf("\n", b);
      if (
        /^[ \t]*$/.test(text.slice(lineStart, a)) &&
        /^[ \t\r]*$/.test(text.slice(b, nextLine < 0 ? text.length : nextLine))
      ) {
        a = lineStart;
        b = nextLine < 0 ? text.length : nextLine + 1;
      }
    }
    next = next.slice(0, a) + (i === 0 ? replacement : "") + next.slice(b);
  }
  return replaceStylesheet(root, next);
}
export function planEdits(
  root: SgRoot,
  path: string,
  plan: MigrationPlan,
): Edit[] {
  const facts = readV3(root, path),
    edits: Edit[] = [],
    source = root.root().text();
  const messages = plan.issues
    .filter((x) => x.path === path)
    .map((x) => x.message);
  const notes = new Set(messages);
  const syntax = path.endsWith(".css")
    ? "css"
    : path.endsWith(".html")
      ? "html"
      : "js";
  if (!plan.active) {
    if (messages.length) {
      const e = prependReview(root, TODO + " " + Messages(messages), syntax);
      if (e) edits.push(e);
    }
    return edits;
  }
  if (
    facts.directives.some(
      (d) => d.name === "apply" && attrChangeRe.test(d.node.text()),
    )
  )
    notes.add("Review changed utilities inside @apply manually.");
  for (const cls of facts.classes) {
    if (cls.value === null) {
      if (attrChangeRe.test(cls.node.text()))
        notes.add("Review computed class expressions for renamed utilities.");
      continue;
    }
    for (const u of cls.utilities) {
      if (
        ambiguous.test(u.base) ||
        u.variants.length > 1 ||
        ((Object.hasOwn(renames, u.base) ||
          smallSideRadius.test(u.base) ||
          /-\[--/.test(u.base)) &&
          renameUtility(u) === null)
      )
        notes.add(
          "Review changed defaults, stacked variants, or unsupported utility forms.",
        );
    }
  }
  if (
    path === plan.stylesheet &&
    facts.directives.some((d) => d.name === "tailwind")
  ) {
    edits.push(cssEdit(root, facts, plan.theme, [...notes]));
    return edits;
  }
  for (const cls of facts.classes) {
    if (cls.value === null) continue;
    const value = cls.value.replace(/\S+/g, (t) => {
      const u = cls.utilities.find((x) => x.raw === t);
      return u && u.variants.length <= 1 ? (renameUtility(u) ?? t) : t;
    });
    const e = editClassValue(cls.node, cls.value, value);
    if (e) edits.push(e);
  }
  if (notes.size && !source.includes(TODO) && !source.startsWith("#!")) {
    const e = stagedReview(
      root,
      edits,
      TODO + " " + Messages([...notes]),
      syntax,
    );
    return e ? [e] : edits;
  }
  return edits;
}
function Messages(notes: string[]): string {
  return [...new Set(notes)].join(" ");
}
