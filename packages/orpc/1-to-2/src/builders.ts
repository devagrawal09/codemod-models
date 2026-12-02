import { freshName, replace } from "codemod/ast-edit";
import type { SgNode } from "codemod/ast-grep";
import { orpc as orpc1 } from "@codemod-models/orpc-1";
import {
  addImport, argumentsOf, empty, isFunction, localName, note, propertyNamed, removeSpecifier, sideEffectImport, unwrap, type Migration,
} from "./syntax.ts";

const EDITED = new Set(["route", "prefix", "tag", "concat", "mapInput", "use", "callable", "actionable", "$route", "$meta", "$input"]);

const SIDE_EFFECTS: Record<string, { module: string; package: string }> = {
  callable: { module: "@orpc/server/extensions/callable", package: "@orpc/server" },
  actionable: { module: "@orpc/next/extensions/actionable", package: "@orpc/next" },
};

/**
 * Moves builder calls oRPC 2 renamed or replaced, on procedures, routers,
 * contracts and middlewares:
 *
 * - `.route(r)` → `.meta(openapi(r))`, `.prefix(p)` → `.meta(openapi.prefix(p))`,
 *   `.tag(a, b)` → `.meta(openapi({ tags: [a, b] }))`, importing `openapi` from `@orpc/openapi`
 * - a middleware's `.concat(m)` → `.use(m)` and `.mapInput(f)` → `.adaptInput(f)`
 * - `.use(m, f)` and `.concat(m, f)` → `.use(m.adaptInput(f))`
 * - `.callable()` and `.actionable()` keep working through their extension imports
 * - `lazy(() => import(...))` → `os.lazy(...)`
 *
 * Reports `$route`, `$meta` and `$input`, and a route whose `tags` an earlier
 * route of the same chain also sets (oRPC 1 replaced them, oRPC 2 appends).
 */
export function migrateBuilders(root: SgNode): Migration {
  const out = empty();
  const model = orpc1({ checkVersion: false });
  let openapi: string | null = null;
  const openapiName = (node: SgNode): string => {
    if (openapi) return openapi;
    const { name, edit } = addImport(node, { from: "@orpc/openapi", name: "openapi" });
    if (edit) out.changes.push(edit);
    out.packages.push("@orpc/openapi");
    return (openapi = name);
  };

  for (const call of root.findAll({ rule: { kind: "call_expression", has: { field: "function", kind: "member_expression" } } })) {
    const member = call.field("function")!;
    const property = member.field("property")!;
    const method = property.text();
    if (!EDITED.has(method)) continue;
    const chain = model.chainOf(call);
    const step = chain?.steps.at(-1);
    if (!chain || !step?.node.equals(call)) continue;
    const args = argumentsOf(call);
    const argList = call.field("arguments")!;

    switch (method) {
      case "route": {
        if (!args[0]) break;
        const earlier = chain.steps.slice(0, -1).filter((s) => s.method === "tag" || (s.method === "route" && propertyNamed(s.argNodes[0] ? unwrap(s.argNodes[0]) : null, "tags")));
        if (propertyNamed(unwrap(args[0]), "tags") && earlier.length) {
          out.manual.push(note(call, "an earlier route of this procedure also sets tags; oRPC 1 kept only these, oRPC 2 appends them to the earlier ones"));
        }
        out.changes.push(replace(property, "meta"), replace(args[0], `${openapiName(call)}(${args[0].text()})`));
        break;
      }
      case "prefix":
        if (!args[0]) break;
        out.changes.push(replace(property, "meta"), replace(argList, `(${openapiName(call)}.prefix(${args[0].text()}))`));
        break;
      case "tag":
        out.changes.push(replace(property, "meta"), replace(argList, `(${openapiName(call)}({ tags: [${args.map((a) => a.text()).join(", ")}] }))`));
        break;
      case "mapInput":
        out.changes.push(replace(property, "adaptInput"));
        break;
      case "concat":
      case "use": {
        if (method === "concat") out.changes.push(replace(property, "use"));
        if (args.length < 2) break;
        const [middleware, map] = args as [SgNode, SgNode];
        if (isFunction(middleware) || !["identifier", "member_expression", "call_expression"].includes(String(unwrap(middleware).kind()))) {
          out.manual.push(note(call, `.${method}(middleware, mapInput): oRPC 2 takes one middleware; wrap this one with os.middleware(...) and call .adaptInput(mapInput) on it`));
          break;
        }
        out.changes.push(replace(argList, `(${middleware.text()}.adaptInput(${map.text()}))`));
        break;
      }
      case "callable":
      case "actionable": {
        const extension = SIDE_EFFECTS[method]!;
        const edit = sideEffectImport(root, extension.module);
        if (edit) out.changes.push(edit);
        out.packages.push(extension.package);
        break;
      }
      default:
        out.manual.push(note(call, `.${method}() is gone in oRPC 2; ${method === "$route" ? "set the route with .meta(openapi({...})) on the builder instead" : method === "$meta" ? "declare the meta type with defineMeta() instead" : "give the input schema to .input() instead"}`));
    }
  }

  for (const sub of [migrateLazy(root, model)]) {
    out.changes.push(...sub.changes);
    out.manual.push(...sub.manual);
  }
  return out;
}

/** `lazy(loader)` from `@orpc/server` → `os.lazy(loader)`, reusing the file's `os` import or turning the `lazy` import into one. */
function migrateLazy(root: SgNode, model: ReturnType<typeof orpc1>): Migration {
  const out = empty();
  const uses = model.findApiUses(root).filter((u) => u.api === "lazy" && u.module === "@orpc/server");
  if (!uses.length) return out;
  const statements = root.findAll({ rule: { kind: "import_statement" } });
  const specifiers = statements.flatMap((s) => s.findAll({ rule: { kind: "import_specifier" } }));
  const fromServer = (s: SgNode) => s.parent()?.parent()?.parent()?.field("source")?.text().slice(1, -1) === "@orpc/server";
  const osSpecifier = specifiers.find((s) => fromServer(s) && s.field("name")?.text() === "os");
  const lazySpecifier = specifiers.find((s) => fromServer(s) && s.field("name")?.text() === "lazy");
  let os: string;
  if (osSpecifier) {
    os = localName(osSpecifier);
    if (lazySpecifier) out.changes.push(removeSpecifier(lazySpecifier));
  } else {
    os = freshName(root, "os");
    if (lazySpecifier) out.changes.push(replace(lazySpecifier, os));
  }
  for (const use of uses) {
    if (use.node.kind() === "member_expression") out.manual.push(note(use.node, "lazy() is os.lazy() in oRPC 2"));
    else out.changes.push(replace(use.node, `${os}.lazy`));
  }
  return out;
}
