/**
 * no-model-cycles: the graph search. Pure, so the workflow body can run it
 * on step results.
 */
import type { Finding } from "./common.ts";

/** An import edge between two packages: from which file and line, and how it was found. */
export interface PackageEdge {
  from: string;
  to: string;
  file: string;
  line: number;
  via: "import" | "package.json";
}

/** Every cycle once: Tarjan's components, then one shortest loop through each. */
export function cycles(edges: readonly PackageEdge[]): Finding[] {
  const out = new Map<string, PackageEdge[]>();
  for (const e of edges) out.set(e.from, [...(out.get(e.from) ?? []), e]);
  const index = new Map<string, number>();
  const low = new Map<string, number>();
  const stack: string[] = [];
  const onStack = new Set<string>();
  const components: string[][] = [];
  let next = 0;
  const visit = (v: string) => {
    index.set(v, next);
    low.set(v, next++);
    stack.push(v);
    onStack.add(v);
    for (const e of out.get(v) ?? []) {
      if (!index.has(e.to)) {
        visit(e.to);
        low.set(v, Math.min(low.get(v)!, low.get(e.to)!));
      } else if (onStack.has(e.to)) low.set(v, Math.min(low.get(v)!, index.get(e.to)!));
    }
    if (low.get(v) === index.get(v)) {
      const component: string[] = [];
      let w: string;
      do {
        w = stack.pop()!;
        onStack.delete(w);
        component.push(w);
      } while (w !== v);
      if (component.length > 1) components.push(component.sort());
    }
  };
  for (const v of [...new Set(edges.map((e) => e.from))].sort()) if (!index.has(v)) visit(v);

  const findings: Finding[] = [];
  for (const component of components) {
    const inside = new Set(component);
    const start = component[0]!;
    const prev = new Map<string, PackageEdge>();
    const queue = [start];
    let closing: PackageEdge | null = null;
    while (queue.length && !closing) {
      const v = queue.shift()!;
      for (const e of out.get(v) ?? []) {
        if (!inside.has(e.to)) continue;
        if (e.to === start) {
          closing = e;
          break;
        }
        if (!prev.has(e.to)) {
          prev.set(e.to, e);
          queue.push(e.to);
        }
      }
    }
    if (!closing) continue;
    const path: PackageEdge[] = [closing];
    for (let v = closing.from; v !== start; v = prev.get(v)!.from) path.unshift(prev.get(v)!);
    const route = [start, ...path.map((e) => e.to)].join(" → ");
    const vias = [...new Set(path.map((e) => e.via))].join(" + ");
    findings.push({ file: closing.file, line: closing.line, rule: "no-model-cycles", message: `import cycle (${vias}): ${route}` });
  }
  return findings;
}
