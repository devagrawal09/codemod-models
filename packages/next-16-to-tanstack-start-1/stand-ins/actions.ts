// Server actions as TanStack Start server functions. Written by the Next.js to TanStack Start codemod:
// a "use server" module's exports become server functions, and this keeps their call signature
// (positional arguments, usable as onClick and formAction handlers). An action that wrote cookies,
// immediately revalidated data or called refresh() makes the page re-run its loaders, as Next.js does.
import { isRedirect, type AnyRouter } from "@tanstack/react-router";

import { installActionCallback, registerActionReference } from "./action-references";
import { encodeActionArgs } from "./action-args";
import { wasRevalidated } from "./next/cache";
import { refreshVisiblePage } from "./shallow-history";

export { ACTION_ARGS_FIELD, decodeActionArgs, encodeActionArgs } from "./action-args";

export interface ActionResult<Value = unknown> {
  value: Value;
  revalidated: boolean;
}

let actionRouter: AnyRouter | undefined;

/** The browser's router, which refreshes the visible page when an action revalidated. */
export function setActionRouter(router: AnyRouter): void {
  if (typeof window !== "undefined") {
    actionRouter = router;
    installActionCallback();
  }
}

/**
 * What an action's server function returns, as its type says. Start checks a server function's return type
 * for serializability and rejects any unknown in it (an AI SDK message's metadata, say: TS2345 in the app's
 * typecheck); Next.js doesn't type-check an action's value. The transport doesn't carry the value's type
 * (never passes Start's check); serverAction() gives the caller the action's own return type. At runtime the
 * value is serialized as before.
 */
export type ActionTransport = ActionResult<never>;

/** Runs an action's body on the server and notes whether it revalidated. */
export async function runAction<Value>(body: () => Value): Promise<ActionTransport> {
  const value = await body();
  const result: ActionResult = { value, revalidated: wasRevalidated() };
  return result as ActionTransport;
}

/**
 * The action as the app calls it. Called outside a Start request (a unit test, a script), it runs its body
 * directly, as a Next.js action called from server code does: the server function can't run there.
 */
/** The ids of the server functions serverAction() made actions of: the request checks refuse these unless a page includes them. */
const actionIds = ((globalThis as { __nextToStartActionIds?: Set<string> }).__nextToStartActionIds ??= new Set<string>());

export function serverAction<Action extends (...args: never[]) => unknown>(
  fn: ((options: { data: unknown[] | FormData }) => Promise<ActionResult>) & { serverFnMeta?: { id: string } },
  arity: number,
  body?: Action,
): Action {
  const invoke = async (...args: Parameters<Action>): Promise<Awaited<ReturnType<Action>>> => {
    try {
      const { value, revalidated } = await fn({ data: encodeActionArgs((args as unknown[]).slice(0, arity)) });
      if (revalidated && actionRouter) await refreshVisiblePage(actionRouter);
      return value as Awaited<ReturnType<Action>>;
    } catch (error) {
      // Start throws this before running any of the function, when there's no request around the call.
      if (body && error instanceof Error && error.message.startsWith("No Start context found")) return (await body(...args)) as Awaited<ReturnType<Action>>;
      // Next.js follows a redirect() from an action; a server function call outside a loader doesn't.
      if (isRedirect(error) && typeof window !== "undefined") {
        const options = error.options as { href?: string; publicHref?: string; to?: string; reloadDocument?: boolean };
        const href = options.href ?? options.to ?? "/";
        // Reload even a preloaded page: the action or proxy may have changed authentication.
        // Explicit document redirects from page checks already name the full public URL.
        if (actionRouter && !options.reloadDocument && href.startsWith("/") && !href.startsWith("//")) {
          const mount = actionRouter.basepath.replace(/^\/+|\/+$/g, "");
          const publicHref = options.publicHref ?? (mount ? `/${mount}${href}` : href);
          await actionRouter.navigate({ href: publicHref, reloadDocument: true });
        } else window.location.assign(href);
        return new Promise<never>(() => undefined);
      }
      throw error;
    }
  };
  // The request checks (src/start/next/request.ts) know a server action by this mark, not by its source.
  if (fn.serverFnMeta?.id) actionIds.add(fn.serverFnMeta.id);
  // Next requires action exports to be async. The transport round trip doesn't
  // change their type, including relationships between generic input and output.
  return registerActionReference(invoke, fn.serverFnMeta?.id, arity) as unknown as Action;
}
