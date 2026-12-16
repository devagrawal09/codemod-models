// next/constants: the phase names a next.config function is called with. Written by the Next.js to
// TanStack Start codemod; app.config.ts calls a config function with the phase it runs in.
export const PHASE_EXPORT = "phase-export";
export const PHASE_PRODUCTION_BUILD = "phase-production-build";
export const PHASE_PRODUCTION_SERVER = "phase-production-server";
export const PHASE_DEVELOPMENT_SERVER = "phase-development-server";
export const PHASE_TEST = "phase-test";
export const PHASE_INFO = "phase-info";

// On globalThis: Vite bundles vite.config.ts with its own copy of this module, while app.config.ts
// may load through another (the dev server's module graph); one process, one phase.
const PHASE = Symbol.for("next-to-start.phase");
type WithPhase = typeof globalThis & { [PHASE]?: string };

/**
 * Records the phase for currentPhase(): vite.config.ts calls it from Vite's config callback, with
 * Vite's command (`build` is Next.js's production build, `serve` its dev server, `serve` for
 * `vite preview` its production server), before it imports app.config.ts.
 */
export function setPhase(phase: string): void {
  (globalThis as WithPhase)[PHASE] = phase;
}

/** Vite's command as the phase Next.js would load next.config in. */
export function phaseOfViteCommand(command: "build" | "serve", isPreview = false): string {
  if (command === "build") return PHASE_PRODUCTION_BUILD;
  return isPreview ? PHASE_PRODUCTION_SERVER : PHASE_DEVELOPMENT_SERVER;
}

/**
 * The phase Next.js would call next.config with here: the one vite.config.ts recorded from Vite's
 * command, else (the built server, `node .output/server/index.mjs`) the production server, or the
 * dev server outside production.
 */
export function currentPhase(): string {
  const recorded = (globalThis as WithPhase)[PHASE];
  if (recorded) return recorded;
  return process.env["NODE_ENV"] === "production" ? PHASE_PRODUCTION_SERVER : PHASE_DEVELOPMENT_SERVER;
}
