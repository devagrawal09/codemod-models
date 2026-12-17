// Keep this separate from all app imports: Node must run it before evaluating
// the built entry's dependency graph. The working directory is the app's, just
// as for next start; an isolated deployment can supply its own files or env.
import { existsSync } from "node:fs";

export function loadRuntimeEnv(development = false) {
  process.env.NODE_ENV ||= development ? "development" : "production";
  const mode = process.env.NODE_ENV === "test" ? "test" : development ? "development" : "production";
  for (const file of [`.env.${mode}.local`, ...(mode === "test" ? [] : [".env.local"]), `.env.${mode}`, ".env"]) {
    if (existsSync(file)) process.loadEnvFile(file);
  }
  process.env.NEXT_RUNTIME ??= "nodejs";
}
