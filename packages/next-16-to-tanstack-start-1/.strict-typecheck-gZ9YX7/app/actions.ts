// Generated RPC references. The implementation is never loaded by the browser.
import { createServerFn, createServerOnlyFn } from "@tanstack/react-start";
import { runAction, serverAction } from "../src/start/actions";
import type * as implementation from "./actions.next-action-implementation.server";

const save$action = createServerOnlyFn((async (...args: Parameters<typeof implementation["save"]>) => (await import("./actions.next-action-implementation.server"))["save"](...args)) as typeof implementation["save"]);
const save$fn = createServerFn({ method: "POST" })
  .validator((data: unknown[]) => data)
  .handler(({ data }) => runAction(() => save$action(...(data as Parameters<typeof implementation["save"]>))));
export const save = serverAction<typeof implementation["save"]>(save$fn, 1, save$action);
