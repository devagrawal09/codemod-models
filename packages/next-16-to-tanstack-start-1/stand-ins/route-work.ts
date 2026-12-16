// Next App Router's streaming HTML can already be committed when server
// work under a boundary rejects. Keep that rejection in the page, without
// changing how redirect() and notFound() reach the router.
import { isNotFound, isRedirect } from "@tanstack/react-router";

export const ROUTE_FAILURE_MESSAGE = "Something went wrong";

export async function recoverRouteWork<T>(work: () => Promise<T>): Promise<
  { ok: true; value: T } | { ok: false }
> {
  try {
    return { ok: true, value: await work() };
  } catch (error) {
    if (isRedirect(error) || isNotFound(error)) throw error;
    // As in a production Next render, log the original server error without
    // putting its message, stack, or database details into the public payload.
    console.error(error);
    return { ok: false };
  }
}

/** Next streams metadata separately; metadata failure need not replace the page. */
export async function recoverMetadata<T>(work: () => Promise<T>): Promise<T | undefined> {
  const result = await recoverRouteWork(work);
  return result.ok ? result.value : undefined;
}
