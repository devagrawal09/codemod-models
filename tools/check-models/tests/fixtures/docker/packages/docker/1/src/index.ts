import { next } from "@codemod-models/next-16";
import { stage } from "@codemod-models/docker-1/stages";
/** Builds a Dockerfile. */
export function dockerfile(output: string, start: string) {
  const copy = "COPY . .";
  const base = "FROM node:22-alpine";
  const built = "COPY --from=build /app/.next/standalone ./";
  const run = `CMD ["node", "server.js"]`;
  const preset = `NITRO_PRESET=${output}`;
  return [copy, base, built, run, preset, start, next, stage].join("\n");
}
