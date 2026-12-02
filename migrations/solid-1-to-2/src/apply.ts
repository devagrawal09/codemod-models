import type { Change } from "./migrate.ts";

/**
 * Runs `helper` on each item and gathers its changes; a helper that throws
 * (a site it can't rewrite safely) leaves that site as it is, and its message
 * goes to `notes`.
 */
export function applyEach<T>(items: readonly T[], helper: (item: T) => Change[], changes: Change[], notes: string[]): void {
  for (const item of items) {
    try {
      changes.push(...helper(item));
    } catch (error) {
      notes.push(error instanceof Error ? error.message : String(error));
    }
  }
}
