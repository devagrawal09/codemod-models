# `@codemod-models/date-fns-3`

Read date-fns 3 function calls and build date-fns imports and expressions. This
model does not load date-fns and has no knowledge of Moment or other versions.

```ts
import { findCalls, formatOf, dateFnsImports } from "@codemod-models/date-fns-3";

// import { format as pretty } from "date-fns/format";
// pretty(now, "uuuu-MM-dd", { locale });
for (const call of findCalls(root)) {
  const format = formatOf(call);
  if (format) console.log(format.literalPattern, format.options?.text());
  // "uuuu-MM-dd", "{ locale }"
}

const df = dateFnsImports(root.text(), { form: "esm" });
df.formatOr("new Date()", "uuuu-MM-dd", "Invalid date");
// ((__formatDate) => __dfIsValid(__formatDate) ?
//   __dfFormat(__formatDate, "uuuu-MM-dd") : "Invalid date")(new Date())
df.statement();
// import { format as __dfFormat, isValid as __dfIsValid } from "date-fns";
```

- `findBindings(root)` reads runtime named imports, namespace imports,
  const `require` namespaces and destructured const requires, from the root
  module or a v3 function subpath such as `date-fns/format`.
- `findCalls(root, bindings?)` returns recognized calls in source order with
  the imported API name, the args and an optional-call marker. `formatOf(call)`
  returns date, pattern and options nodes plus the literal pattern when known.
- `dateFnsImports(source, { form: "esm" | "cjs", quote? })` gives a per-file
  builder. `invoke(api, ...args)` emits a call; `formatOr(date, pattern,
  invalid)` evaluates the date expression once and avoids `format`'s throw on
  an invalid date; `statement()` emits one import/require of the requested
  functions with fresh aliases. The builder returns text; callers own edits.

See the [format inventory](../3-format-inventory) for a read-only consumer.
