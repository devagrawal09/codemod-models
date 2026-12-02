import { test } from "node:test";
import assert from "node:assert/strict";
import { readFileSync } from "node:fs";
import { fileURLToPath } from "node:url";

import { output, run } from "./harness.ts";

// The example's step body, run through the harness so it resolves the model from src/.
const example = readFileSync(fileURLToPath(new URL("../examples/zod-3.ts", import.meta.url)), "utf8");
const body = /= zod\(\);\n([\s\S]*?)\n  \}\)\);\n\};/.exec(example)![1];

test("the Zod 3 example lists each error message's kind, owner and text", async () => {
  const r = await run(body, {
    "src/user.ts": `import { z } from "zod";
export const User = z.object({
  name: z.string({ required_error: "Name is required" }).min(2, "Too short"),
  email: z.string().email({ message: "Not an email" }),
}, { errorMap: () => ({ message: "Invalid user" }) });
`,
  });
  assert.deepEqual(output(r), [
    ["required_error", "string", "Name is required"],
    ["message", "min", "Too short"],
    ["message", "email", "Not an email"],
    ["errorMap", "object", null],
  ]);
});
