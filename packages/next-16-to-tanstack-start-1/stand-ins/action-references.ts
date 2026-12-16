// Vite supplies the RSC/browser implementations in their own environments.
// Unit tests and the Node SSR renderer don't register or call Flight actions.
export function registerActionReference<T>(action: T, _id: string | undefined, _arity: number): T {
  return action;
}

export function installActionCallback(): void {}
