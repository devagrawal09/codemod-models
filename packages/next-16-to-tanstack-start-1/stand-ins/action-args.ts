// A server action's arguments on the wire. Written by the Next.js to TanStack Start codemod. Start sends a FormData
// as multipart only when it is a server function's whole input; a server action's call can have one among other
// arguments (a form's submission after .bind() values, or useActionState's previous state). This sends such a call
// as that FormData, Files and all, with the other arguments in one reserved field, and rebuilds the argument list
// on the server. No imports: src/start/actions.ts and the action facades use it in every environment.

/**
 * The FormData field the other arguments of a call travel in when one argument is a FormData (a form's
 * submission). Start sends a FormData as multipart only when it is the whole input; inside an argument list
 * it would be serialized as a plain object (and a File not at all), so the action's formData.get() failed.
 */
export const ACTION_ARGS_FIELD = "$next-to-start:action-args";

const TAG = "$nextToStart";

/**
 * A value as JSON that keeps what React's encodeReply keeps for a server action's arguments beside its FormData
 * (useActionState's previous state, .bind() values): undefined, NaN, ±Infinity, -0, BigInt, Date, Map, Set, nested.
 * An object that has the tag key itself is escaped. A function or a symbol can't be sent, as under Next.js.
 */
function encodeValue(value: unknown): unknown {
  if (value === undefined) return { [TAG]: "undefined" };
  if (typeof value === "number") return Number.isFinite(value) && !Object.is(value, -0) ? value : { [TAG]: "number", v: Object.is(value, -0) ? "-0" : String(value) };
  if (typeof value === "bigint") return { [TAG]: "bigint", v: value.toString() };
  if (typeof value === "function" || typeof value === "symbol") throw new Error(`A ${typeof value} can't be passed to a server action`);
  if (value === null || typeof value !== "object") return value;
  if (value instanceof Date) return { [TAG]: "date", v: Number.isNaN(value.getTime()) ? null : value.toISOString() };
  if (value instanceof Map) return { [TAG]: "map", v: [...value].map(([key, item]) => [encodeValue(key), encodeValue(item)]) };
  if (value instanceof Set) return { [TAG]: "set", v: [...value].map(encodeValue) };
  if (Array.isArray(value)) return value.map(encodeValue);
  const out: Record<string, unknown> = {};
  for (const [key, item] of Object.entries(value)) out[key] = encodeValue(item);
  return Object.hasOwn(value, TAG) ? { [TAG]: "object", v: out } : out;
}

/** The value encodeValue encoded. Objects are built as plain records: a crafted `__proto__` stays an own key. */
function decodeValue(value: unknown): unknown {
  if (value === null || typeof value !== "object") return value;
  if (Array.isArray(value)) return value.map(decodeValue);
  const record = value as Record<string, unknown>;
  const plain = () => {
    const out: Record<string, unknown> = {};
    for (const [key, item] of Object.entries(record["v"] !== undefined && record[TAG] === "object" ? (record["v"] as Record<string, unknown>) : record))
      Object.defineProperty(out, key, { value: decodeValue(item), enumerable: true, writable: true, configurable: true });
    return out;
  };
  switch (Object.hasOwn(record, TAG) ? record[TAG] : null) {
    case null:
      return plain();
    case "undefined":
      return undefined;
    case "number":
      return record["v"] === "-0" ? -0 : Number(record["v"]);
    case "bigint":
      return BigInt(String(record["v"]));
    case "date":
      return new Date(typeof record["v"] === "string" ? record["v"] : Number.NaN);
    case "map":
      return new Map((Array.isArray(record["v"]) ? record["v"] : []).map((entry) => (Array.isArray(entry) ? [decodeValue(entry[0]), decodeValue(entry[1])] : [undefined, undefined])) as [unknown, unknown][]);
    case "set":
      return new Set((Array.isArray(record["v"]) ? record["v"] : []).map(decodeValue));
    case "object":
      return plain();
    default:
      throw new Error("Invalid server action arguments");
  }
}

/**
 * The input a call sends: the arguments, or, when one is a FormData (a form's submission, a formAction, a bound
 * or useActionState action's), that FormData as it is, Files included, with the other arguments and its position
 * in ACTION_ARGS_FIELD. Start sends a FormData as multipart only when it is the whole input.
 */
export function encodeActionArgs(args: readonly unknown[]): unknown[] | FormData {
  const isForm = (value: unknown) => typeof FormData !== "undefined" && value instanceof FormData;
  const at = args.findIndex(isForm);
  if (at < 0 || args.some((value, index) => index !== at && isForm(value))) return [...args];
  const form = new FormData();
  for (const [name, value] of (args[at] as FormData).entries()) form.append(name, value);
  form.append(ACTION_ARGS_FIELD, JSON.stringify({ at, args: args.map((value, index) => (index === at ? null : encodeValue(value))) }));
  return form;
}

/** The arguments an action is called with, from what encodeActionArgs sent. A FormData posted without them is the one argument. */
export function decodeActionArgs(data: unknown): unknown[] {
  if (typeof FormData !== "undefined" && data instanceof FormData) {
    const raw = data.get(ACTION_ARGS_FIELD);
    const form = new FormData();
    for (const [name, value] of data.entries()) if (name !== ACTION_ARGS_FIELD) form.append(name, value);
    if (typeof raw !== "string") return [form];
    const parsed = JSON.parse(raw) as { at?: unknown; args?: unknown };
    if (!Array.isArray(parsed.args) || typeof parsed.at !== "number" || !Number.isInteger(parsed.at) || parsed.at < 0 || parsed.at >= parsed.args.length)
      throw new Error("Invalid server action arguments");
    const args = parsed.args.map(decodeValue);
    args[parsed.at] = form;
    return args;
  }
  return Array.isArray(data) ? data : [data];
}
