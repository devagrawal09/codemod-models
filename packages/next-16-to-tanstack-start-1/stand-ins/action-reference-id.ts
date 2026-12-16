/** A Flight reference to an existing, client-callable Start server function. */
export const ACTION_REFERENCE_PREFIX = "next-to-start:";
const ID = /^[A-Za-z0-9_-]+$/;

export function actionReferenceId(id: string, arity: number): string | undefined {
  if (!ID.test(id)) return undefined;
  return `${ACTION_REFERENCE_PREFIX}${arity}:${id}`;
}

export function readActionReferenceId(reference: string) {
  if (!reference.startsWith(ACTION_REFERENCE_PREFIX)) return null;
  const match = /^(\d+|Infinity):([A-Za-z0-9_-]+)$/.exec(reference.slice(ACTION_REFERENCE_PREFIX.length));
  if (!match) return null;
  return { arity: Number(match[1]), id: match[2]! };
}
