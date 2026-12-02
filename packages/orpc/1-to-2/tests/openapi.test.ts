import { test } from "node:test";
import assert from "node:assert/strict";
import { app, migrate } from "./helpers.ts";

const file = (generate: string) => app({ "src/a.ts": `import { OpenAPIGenerator } from '@orpc/openapi'
const generator = new OpenAPIGenerator({ schemaConverters: [converter] })
export const spec = await generator.generate(router${generate})
` });

test("schemaConverters becomes converters", async () => {
  const { text } = await migrate(file(""), "migrateOpenAPIGenerator");
  assert.match(text!, /new OpenAPIGenerator\(\{ converters: \[converter\] \}\)/);
});

test("generate() without options keeps oRPC 1's OpenAPI version", async () => {
  const { text } = await migrate(file(""), "migrateOpenAPIGenerator");
  assert.match(text!, /generator\.generate\(router, \{ version: '3\.1\.1' \}\)/);
});

test("document fields move under base", async () => {
  const { text } = await migrate(file(`, { info: { title: 'Shop', version: '1.0.0' }, servers: [{ url: '/api' }] }`), "migrateOpenAPIGenerator");
  assert.match(text!, /generate\(router, \{ version: '3\.1\.1', base: \{ info: \{ title: 'Shop', version: '1\.0\.0' \}, servers: \[\{ url: '\/api' \}\] \} \}\)/);
});

test("multiline options stay multiline", async () => {
  const { text } = await migrate(file(`, {
  info: { title: 'Shop', version: '1.0.0' },
  exclude: (procedure, path) => path[0] === 'internal',
}`), "migrateOpenAPIGenerator");
  assert.match(text!, /generate\(router, \{\n  version: '3\.1\.1',\n  base: \{\n    info: \{ title: 'Shop', version: '1\.0\.0' \},\n  \},\n  filter: \(contract, path\) => !\(\(procedure, path\) => path\[0\] === 'internal'\)\(contract, path\),\n\}\)/);
});

test("a filter over { contract, path } takes them as arguments", async () => {
  const { text } = await migrate(file(`, { filter: ({ path }) => path[0] !== 'internal' }`), "migrateOpenAPIGenerator");
  assert.match(text!, /filter: \(contract, path\) => path\[0\] !== 'internal'/);
});

test("customErrorResponseBodySchema falls back to oRPC 2's default", async () => {
  const { text } = await migrate(file(`, { customErrorResponseBodySchema: (errors, status) => custom(errors, status) }`), "migrateOpenAPIGenerator");
  assert.match(text!, /errorResponseBodySchema: \(definedErrors, status, defaultSchema\) => \(\(errors, status\) => custom\(errors, status\)\)\(definedErrors, status\) \?\? defaultSchema\(\)/);
});

test("commonSchemas is kept and reported", async () => {
  const { text, manual } = await migrate(file(`, { commonSchemas: { User: { schema: user } } }`), "migrateOpenAPIGenerator");
  assert.match(text!, /commonSchemas: \{ User: \{ schema: user \} \}/);
  assert.match(manual[0]!, /base\.components\.schemas/);
});

test("the generator documents oRPC 1's error statuses", async () => {
  const { text } = await migrate(file(""), "migrateOpenAPIGenerator", "src/a.ts", `, { OUT_OF_STOCK: 500 }`);
  assert.match(text!, /import \{ OpenAPIGenerator, COMMON_ERROR_STATUSES \} from '@orpc\/openapi'|import \{ COMMON_ERROR_STATUSES/);
  assert.match(text!, /\{ version: '3\.1\.1', errorStatuses: \{ \.\.\.COMMON_ERROR_STATUSES, OUT_OF_STOCK: 500 \} \}/);
});
