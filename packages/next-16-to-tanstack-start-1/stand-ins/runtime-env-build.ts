import { existsSync, readFileSync, writeFileSync } from "node:fs";
import { join } from "node:path";
import type { Plugin } from "vite";

const bootstrapFile = "_next-to-start-env.mjs";

/** A separate first import, not an inline banner: ESM evaluates imports before the entry body. */
export function runtimeEnvBuild(): Plugin {
  return {
    name: "next-to-start:runtime-env",
    apply: "build",
    applyToEnvironment: (environment) => environment.name === "nitro",
    banner(chunk) {
      return chunk.fileName === "index.mjs" && chunk.isEntry ? `import "./${bootstrapFile}";` : "";
    },
    writeBundle(output) {
      // Nitro owns its output graph; this is a sibling of the entry rather than a Vite public asset.
      if (!output.dir || !existsSync(join(output.dir, "index.mjs"))) return;
      const source = readFileSync(new URL("./runtime-env-bootstrap.mjs", import.meta.url), "utf8");
      writeFileSync(join(output.dir, bootstrapFile), source + "\nloadRuntimeEnv();\n");
    },
  };
}
