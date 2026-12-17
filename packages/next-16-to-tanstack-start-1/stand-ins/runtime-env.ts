// Nitro dev still runs this as a plugin. The built entry imports the same loader
// before all of its dependencies, so they can read env at module evaluation time.
import { loadRuntimeEnv } from "./runtime-env-bootstrap.mjs";

if (import.meta.env?.DEV) loadRuntimeEnv(true);

export default function runtimeEnv() {}
