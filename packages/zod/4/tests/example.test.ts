import { test } from "node:test";
import assert from "node:assert/strict";
import { readFileSync } from "node:fs";
import { fileURLToPath } from "node:url";

import { changes, output, run } from "./harness.ts";

// The example's step body, run through the harness so it resolves the model from src/.
const example = readFileSync(fileURLToPath(new URL("../examples/zod-4.ts", import.meta.url)), "utf8");
const body = /= zod\(\);\n([\s\S]*?)\n  \}\)\);\n\};/.exec(example)![1];

const files = {
  "src/user.ts": `import { z } from "zod/v4";
export const User = z.object({ email: z.string().email({ message: "Not an email" }) }).strict();
export const Admin = User.passthrough();
`,
};

test("the Zod 4 example rewrites root imports and fixable deprecated APIs", async () => {
  assert.deepEqual(changes(await run(body, files)), {
    "src/user.ts": `import { z } from "zod";
export const User = z.strictObject({ email: z.email({ error: "Not an email" }) });
export const Admin = User.passthrough();
`,
  });
});

test("the Zod 4 example returns the deprecated uses it leaves", async () => {
  assert.deepEqual(output(await run(body, files)), [".passthrough(): it isn't called directly on a z.object() call"]);
});
