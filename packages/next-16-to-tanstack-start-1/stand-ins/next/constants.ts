// next/constants: the phase names a next.config function is called with. Written by the Next.js to
// TanStack Start codemod; app.config.ts calls a config function with the phase it runs in.
export const PHASE_EXPORT = "phase-export";
export const PHASE_PRODUCTION_BUILD = "phase-production-build";
export const PHASE_PRODUCTION_SERVER = "phase-production-server";
export const PHASE_DEVELOPMENT_SERVER = "phase-development-server";
export const PHASE_TEST = "phase-test";
export const PHASE_INFO = "phase-info";

/**
 * The phase Next.js would call next.config with here: `vite build` is the production build
 * (PHASE_PRODUCTION_BUILD, as `next build` loads it), another Vite command the dev server, and
 * the built server (`node .output/server/index.mjs`) the production server.
 */
export function currentPhase(): string {
  const [, script = "", ...args] = process.argv;
  if (/[\\/]vite([\\/]|\.[cm]?js$|$)/.test(script)) {
    return args.includes("build") ? PHASE_PRODUCTION_BUILD : PHASE_DEVELOPMENT_SERVER;
  }
  return process.env.NODE_ENV === "production" ? PHASE_PRODUCTION_SERVER : PHASE_DEVELOPMENT_SERVER;
}
