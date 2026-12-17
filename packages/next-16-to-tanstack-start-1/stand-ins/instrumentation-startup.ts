// A fulfilled Nitro `ready` means the plugin finished, not that register()
// succeeded. The plugin records a failure without rejecting Nitro's gate.
const outcomes = new WeakMap<object, { error?: Error }>();

export function instrumentationStartup(app: object): { error?: Error } {
  let outcome = outcomes.get(app);
  if (!outcome) {
    outcome = {};
    outcomes.set(app, outcome);
  }
  return outcome;
}
