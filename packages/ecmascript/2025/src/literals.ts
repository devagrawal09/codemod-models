import type { SgNode } from "codemod/ast-grep";

const CONTROL_ESCAPES: Readonly<Record<string, string>> = { b: "\b", f: "\f", n: "\n", r: "\r", t: "\t", v: "\v" };

/** The cooked JS value of a quoted string or no-substitution template. Never evaluate target code. */
export function stringValue(node: SgNode | null | undefined): string | null {
  const kind = node?.kind();
  if (!node || (kind !== "string" && kind !== "template_string")) return null;
  const text = node.text();
  const quote = text[0];
  const template = kind === "template_string";
  if (text.length < 2 || text.at(-1) !== quote || (template ? quote !== "`" : quote !== "'" && quote !== '"'))
    return null;
  const raw = text.slice(1, -1);
  let value = "";
  for (let i = 0; i < raw.length; i++) {
    const char = raw[i]!;
    if (char === quote || (template && char === "$" && raw[i + 1] === "{")) return null;
    if (char === "\r" || char === "\n") {
      if (!template) return null;
      if (char === "\r" && raw[i + 1] === "\n") i++;
      value += "\n";
      continue;
    }
    if (char !== "\\") {
      value += char;
      continue;
    }
    const escape = raw[++i];
    if (escape === undefined) return null;
    if (escape === "\r" && raw[i + 1] === "\n") i++;
    if (/^[\r\n\u2028\u2029]$/.test(escape)) continue;
    if (escape === "u" && raw[i + 1] === "{") {
      const end = raw.indexOf("}", i + 2);
      if (end === -1) return null;
      const digits = raw.slice(i + 2, end);
      if (!/^[\da-f]+$/i.test(digits)) return null;
      const point = Number.parseInt(digits, 16);
      if (point > 0x10ffff) return null;
      value += String.fromCodePoint(point);
      i = end;
    } else if (escape === "x" || escape === "u") {
      const width = escape === "x" ? 2 : 4;
      const digits = raw.slice(i + 1, i + 1 + width);
      if (digits.length !== width || !/^[\da-f]+$/i.test(digits)) return null;
      value += String.fromCharCode(Number.parseInt(digits, 16));
      i += width;
    } else if (escape === "0" && !/^\d$/.test(raw[i + 1] ?? "")) {
      value += "\0";
    } else if (/^\d$/.test(escape)) {
      // Legacy octal and non-octal decimal escapes are only legal in sloppy strings.
      // Where legal, their cooked value is independent of context; templates never allow them.
      if (template) return null;
      if (escape === "8" || escape === "9") value += escape;
      else {
        const digits = raw.slice(i).match(escape <= "3" ? /^[0-7]{1,3}/ : /^[0-7]{1,2}/)![0];
        value += String.fromCharCode(Number.parseInt(digits, 8));
        i += digits.length - 1;
      }
    } else {
      value += CONTROL_ESCAPES[escape] ?? escape;
    }
  }
  return value;
}

/** JS identifier spelling is not its name: `con\u0066ig` names `config`. */
export function identifierName(node: SgNode | null | undefined): string | null {
  if (!node) return null;
  if (!["identifier", "property_identifier", "shorthand_property_identifier", "shorthand_property_identifier_pattern",
    "type_identifier", "statement_identifier"].includes(String(node.kind()))) return null;
  const value = node.text().replace(/\\u(?:\{([\da-fA-F]+)\}|([\da-fA-F]{4}))/g, (raw, wide, narrow) => {
    const point = Number.parseInt(wide ?? narrow, 16);
    return point <= 0x10ffff ? String.fromCodePoint(point) : raw;
  });
  return value.includes("\\") ? null : value;
}

/** A literal property name, including quoted names and computed names with a literal key. */
export function propertyName(node: SgNode | null | undefined): string | null {
  if (!node) return null;
  if (node.kind() === "default") return "default";
  if (node.kind() === "computed_property_name") {
    const key = node.children().find(child => child.isNamed() && child.kind() !== "comment");
    return key?.kind() === "identifier" ? null : propertyName(key);
  }
  if (node.kind() === "string" || node.kind() === "template_string") return stringValue(node);
  if (node.kind() === "number") {
    const value = numberValue(node);
    return value === undefined ? null : String(value);
  }
  return identifierName(node);
}

/** The same property name for `obj.a`, `obj["a"]` and `obj["\x61"]`. */
export function accessedProperty(node: SgNode | null | undefined): string | null {
  if (node?.kind() === "member_expression") return propertyName(node.field("property"));
  if (node?.kind() !== "subscript_expression") return null;
  const index = node.field("index");
  return index?.kind() === "identifier" ? null : propertyName(index);
}

/** A JS numeric literal, not a bigint. Legacy octal is not decimal where it is legal. */
export function numberValue(node: SgNode): number | undefined {
  const raw = node.text().replace(/_/g, "");
  const value = /^0[0-7]+$/.test(raw) ? Number.parseInt(raw, 8) : Number(raw);
  return Number.isNaN(value) ? undefined : value;
}
