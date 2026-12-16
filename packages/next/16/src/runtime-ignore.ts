import { files } from "codemod/files";
import { Minimatch } from "minimatch";

function trimUnescapedSpaces(line: string): string {
  while (line.endsWith(" ")) {
    let slash = line.length - 2;
    while (line[slash] === "\\") slash--;
    if ((line.length - 2 - slash) % 2) break;
    line = line.slice(0, -1);
  }
  return line;
}

function ignoreRules(text: string) {
  return text.replace(/^\uFEFF/, "").split(/\r?\n/).flatMap(raw => {
    const line = trimUnescapedSpaces(raw);
    if (!line || line.startsWith("#")) return [];
    const ignored = !line.startsWith("!");
    const pattern = ignored ? line : line.slice(1);
    const directory = pattern.endsWith("/");
    const key = directory ? pattern.slice(0, -1) : pattern;
    if (!key || key === "/") return [];
    const glob = key.startsWith("/") ? key.slice(1) : key.includes("/") ? key : `**/${key}`;
    return [{
      ignored, directory,
      matcher: new Minimatch(glob, { dot: true, nonegate: true, nocomment: true, nobrace: true, noext: true, platform: "linux" }),
    }];
  });
}

/** Apply project .gitignore files explicitly, including nested rules, on every engine. */
export function runtimeIgnoredPaths(): (file: string) => boolean {
  const rules = new Map<string, ReturnType<typeof ignoreRules>>();
  const inclusion = new Map<string, boolean>();
  return file => {
    const parts = file.split("/");
    const inherited: { index: number; rules: ReturnType<typeof ignoreRules> }[] = [];
    for (let index = 0; index < parts.length; index++) {
      const dir = parts.slice(0, index).join("/");
      let current = rules.get(dir);
      if (!current) {
        const path = dir ? `${dir}/.gitignore` : ".gitignore";
        current = files.exists(path) ? ignoreRules(files.read(path)) : [];
        rules.set(dir, current);
      }
      inherited.push({ index, rules: current });
      const directory = index < parts.length - 1;
      const path = parts.slice(0, index + 1).join("/") + (directory ? "/" : "");
      let ignored = inclusion.get(path);
      if (ignored === undefined) {
        ignored = false;
        for (const { index: root, rules } of inherited) {
          const relative = parts.slice(root, index + 1).join("/");
          for (const rule of rules)
            if ((!rule.directory || directory) && rule.matcher.match(relative)) ignored = rule.ignored;
        }
        inclusion.set(path, ignored);
      }
      // A nested negation cannot unignore an entry in an excluded parent directory.
      if (ignored) return true;
    }
    return false;
  };
}
