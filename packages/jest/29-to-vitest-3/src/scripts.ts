/** Only rewrite invocations whose shell and Jest arguments we understand. */
export function reviewCommand(command: string): { command: string; coverage: boolean; reason?: string } {
  // Split commands without treating a separator inside quotes as shell syntax.
  // Escaped, quoted, or interpolated Jest arguments aren't rewritten below.
  const segments = command.match(/(?:'[^']*'|"(?:\\.|[^"\\])*"|\\.|[^'";&|\\])+|&&|\|\||[;&|]|./gs) ?? [];
  const mentionsJest = /(?:^|[\s/='"])jest(?=$|[\s/.'"&|;])|@jest\//;
  let coverage = false;
  let output = "";
  const left = (reason: string) => ({ command, coverage: false, reason });
  if (mentionsJest.test(command) && /[\r\n`]|[$]\(/.test(command)) return left("Review Jest invocations with shell expansions or multiple lines.");
  for (const [index, segment] of segments.entries()) {
    const invocation = /^(\s*(?:cross-env\s+)?(?:[A-Za-z_]\w*=[\w./:-]+\s+)*(?:npx\s+|yarn\s+)?)jest(?=\s|$)(.*)$/.exec(segment);
    if (!invocation) {
      if (mentionsJest.test(segment)) return left("Review a Jest reference in a script that cannot be rewritten automatically.");
      output += segment;
      continue;
    }
    if ([segments[index - 1], segments[index + 1]].some((s) => s === "|" || s === "&"))
      return left("Review piped or background Jest invocations.");
    const [, prefix, tail] = invocation;
    const flags = tail.trim().split(/\s+/).filter(Boolean);
    const kept = new Set<string>();
    let watch = false;
    let collects = false;
    for (let i = 0; i < flags.length; i++) {
      const flag = flags[i];
      const bool = /^(--(?:watch(?:All)?|coverage|collectCoverage))(?:=(true|false))?$/.exec(flag);
      if (bool) {
        let value = bool[2];
        if (!value && /^(true|false)$/.test(flags[i + 1] ?? "")) value = flags[++i];
        if (bool[1].startsWith("--watch")) watch = value !== "false";
        else collects = value !== "false";
      } else if (flag === "--runInBand" || flag === "-i") kept.add("--no-file-parallelism");
      else if (flag === "--verbose") kept.add("--reporter=verbose");
      else if (flag !== "--ci" && flag !== "--detectOpenHandles" && flag !== "--forceExit") {
        return left(`Review unsupported Jest script argument ${JSON.stringify(flag)}.`);
      }
    }
    if (collects) {
      coverage = true;
      kept.add("--coverage");
    }
    output += prefix + (watch ? "vitest" : "vitest run") + [...kept].map((s) => ` ${s}`).join("") + tail.match(/\s*$/)![0];
  }
  return { command: output, coverage };
}
