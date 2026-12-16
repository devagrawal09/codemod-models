import { registerServerReference } from "@vitejs/plugin-rsc/rsc";
import { ACTION_REFERENCE_EXPORT, actionReferenceId } from "./action-reference-id";

export function registerActionReference<T>(action: T, id: string | undefined, arity: number): T {
  if (typeof action !== "function" || id === undefined) return action;
  const reference = actionReferenceId(id, arity);
  return reference ? registerServerReference(action, reference, ACTION_REFERENCE_EXPORT) : action;
}

export function installActionCallback(): void {}
