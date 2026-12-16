import assert from "node:assert/strict";
import { test } from "node:test";
import { actionReferenceId, readActionReferenceId } from "../stand-ins/action-reference-id.ts";
import { actionReferenceEnvironments } from "../stand-ins/dev-server.ts";
import { migrate } from "./harness.ts";

test("Flight references retain the existing Start RPC id and positional arity", () => {
  assert.deepEqual(readActionReferenceId(`${actionReferenceId("some-generated_id", 2)}#invoke`), { id: "some-generated_id", arity: 2 });
  assert.deepEqual(readActionReferenceId(`${actionReferenceId("some-id", Infinity)}#invoke`), { id: "some-id", arity: Infinity });
  assert.equal(actionReferenceId("../endpoint", 1), undefined);
  assert.equal(readActionReferenceId("next-to-start:1:../endpoint"), null);
  assert.equal(readActionReferenceId("foreign-action#export"), null);
});

test("the migrated action bridge uses environment-specific Flight APIs, not an SSR import", async () => {
  const file = "/fixture/src/start/action-references.ts";
  const plugin = actionReferenceEnvironments(file);
  const transform = plugin.transform as (this: unknown, code: string, id: string) => string | null;
  assert.match(transform.call({ environment: { name: "rsc", config: {} } }, "", file)!, /action-references\.rsc/);
  assert.match(transform.call({ environment: { name: "client", config: { consumer: "client" } } }, "", file)!, /action-references\.browser/);
  assert.equal(transform.call({ environment: { name: "ssr", config: {} } }, "", file), null);

  const out = await migrate({
    "app/actions.ts": `"use server"; export async function increment(value: number, step: number) { return value + step; }`,
  });
  assert.match(out["vite.config.ts"]!, /actionReferenceEnvironments\(fileURLToPath/);
  assert.match(out["src/start/actions.ts"]!, /registerActionReference\(invoke, fn\.serverFnMeta\?\.id, arity\)/);
  assert.match(out["src/start/action-references.browser.ts"]!, /createClientRpc\(target\.id\)/);
});
