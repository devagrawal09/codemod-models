/** A Flight reference to an existing, client-callable Start server function. */
export const ACTION_REFERENCE_PREFIX = "next-to-start:";
export const ACTION_REFERENCE_EXPORT = "invoke";
const ID = /^[A-Za-z0-9_-]+$/;

export function actionReferenceId(id: string, arity: number): string | undefined {
  if (!ID.test(id)) return undefined;
  return `${ACTION_REFERENCE_PREFIX}${arity}:${id}`;
}

export function readActionReferenceId(reference: string) {
  const suffix = `#${ACTION_REFERENCE_EXPORT}`;
  if (!reference.startsWith(ACTION_REFERENCE_PREFIX) || !reference.endsWith(suffix)) return null;
  const [, arity, id] = /^(\d+|Infinity):([A-Za-z0-9_-]+)$/.exec(reference.slice(ACTION_REFERENCE_PREFIX.length, -suffix.length)) ?? [];
  return id ? { arity: Number(arity), id } : null;
}
