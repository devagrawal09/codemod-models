// Server actions as TanStack Start server functions. Written by the Next.js to TanStack Start codemod:
// a "use server" module's exports become server functions, and this keeps their call signature
// (positional arguments, usable as onClick and formAction handlers).
import { isRedirect } from "@tanstack/react-router";

export function serverAction<Action extends (...args: never[]) => unknown>(
  fn: (options: { data: unknown[] }) => Promise<unknown>,
  arity: number,
): (...args: Parameters<Action>) => Promise<Awaited<ReturnType<Action>>> {
  return async (...args: Parameters<Action>): Promise<Awaited<ReturnType<Action>>> => {
    try {
      return (await fn({ data: (args as unknown[]).slice(0, arity) })) as Awaited<ReturnType<Action>>;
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
