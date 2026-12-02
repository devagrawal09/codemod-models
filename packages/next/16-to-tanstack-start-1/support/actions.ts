// Server actions as TanStack Start server functions. Written by the Next.js to TanStack Start codemod:
// a "use server" module's exports become server functions, and this keeps their call signature
// (positional arguments, usable as onClick and formAction handlers). An action that called
// revalidatePath(), revalidateTag(), updateTag() or refresh() makes the page re-run its loaders, as
// Next.js re-renders the page after such an action.
import { isRedirect, type AnyRouter } from "@tanstack/react-router";

import { wasRevalidated } from "./next/cache";

export interface ActionResult<Value = unknown> {
  value: Value;
  revalidated: boolean;
}

let actionRouter: AnyRouter | undefined;

/** The browser's router, which an action invalidates when it revalidated. */
export function setActionRouter(router: AnyRouter): void {
  if (typeof window !== "undefined") actionRouter = router;
}

/** Runs an action's body on the server and notes whether it revalidated. */
export async function runAction<Value>(body: () => Value): Promise<ActionResult<Awaited<Value>>> {
  const value = await body();
  return { value, revalidated: wasRevalidated() };
}

export function serverAction<Action extends (...args: never[]) => unknown>(
  fn: (options: { data: unknown[] }) => Promise<ActionResult>,
  arity: number,
): (...args: Parameters<Action>) => Promise<Awaited<ReturnType<Action>>> {
  return async (...args: Parameters<Action>): Promise<Awaited<ReturnType<Action>>> => {
    try {
      const { value, revalidated } = await fn({ data: (args as unknown[]).slice(0, arity) });
      if (revalidated) await actionRouter?.invalidate();
      return value as Awaited<ReturnType<Action>>;
    } catch (error) {
      // Next.js follows a redirect() from an action; a server function call outside a loader doesn't.
      if (isRedirect(error) && typeof window !== "undefined") {
        const options = error.options as { href?: string; to?: string };
        window.location.assign(options.href ?? options.to ?? "/");
        return new Promise<never>(() => undefined);
      }
      throw error;
    }
  };
}
