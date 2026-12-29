// Next 16.4.6 loadConfig: find-up of CONFIG_FILES, then a separate unsupported-file pass.
export const CONFIG_NAMES = ["next.config.js", "next.config.mjs", "next.config.ts", "next.config.mts"] as const;
export const UNSUPPORTED_CONFIG_NAMES = ["next.config.cjs", "next.config.cts", "next.config.json", "next.config.jsx", "next.config.tsx"] as const;
