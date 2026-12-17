// Keep this separate from all app imports: Node must run it before evaluating
// the built entry's dependency graph. The working directory is the app's, just
// as for next start; an isolated deployment can supply its own files or env.
import { readFileSync, statSync } from "node:fs";
import { join } from "node:path";

/*
 * Parsing/expansion adapted from dotenv 16.3.1 and dotenv-expand 10.0.0
 * (as bundled by @next/env 16.2.0).
 * Copyright (c) 2015, Scott Motte (dotenv)
 * Copyright (c) 2016, Scott Motte (dotenv-expand)
 * All rights reserved.
 *
 * Redistribution and use in source and binary forms, with or without
 * modification, are permitted provided that the following conditions are met:
 *
 * Redistributions of source code must retain the above copyright notice, this
 * list of conditions and the following disclaimer.
 *
 * Redistributions in binary form must reproduce the above copyright notice,
 * this list of conditions and the following disclaimer in the documentation
 * and/or other materials provided with the distribution.
 *
 * THIS SOFTWARE IS PROVIDED BY THE COPYRIGHT HOLDERS AND CONTRIBUTORS "AS IS"
 * AND ANY EXPRESS OR IMPLIED WARRANTIES, INCLUDING, BUT NOT LIMITED TO, THE
 * IMPLIED WARRANTIES OF MERCHANTABILITY AND FITNESS FOR A PARTICULAR PURPOSE ARE
 * DISCLAIMED. IN NO EVENT SHALL THE COPYRIGHT HOLDER OR CONTRIBUTORS BE LIABLE
 * FOR ANY DIRECT, INDIRECT, INCIDENTAL, SPECIAL, EXEMPLARY, OR CONSEQUENTIAL
 * DAMAGES (INCLUDING, BUT NOT LIMITED TO, PROCUREMENT OF SUBSTITUTE GOODS OR
 * SERVICES; LOSS OF USE, DATA, OR PROFITS; OR BUSINESS INTERRUPTION) HOWEVER
 * CAUSED AND ON ANY THEORY OF LIABILITY, WHETHER IN CONTRACT, STRICT LIABILITY,
 * OR TORT (INCLUDING NEGLIGENCE OR OTHERWISE) ARISING IN ANY WAY OUT OF THE USE
 * OF THIS SOFTWARE, EVEN IF ADVISED OF THE POSSIBILITY OF SUCH DAMAGE.
 */

function parseEnv(contents) {
  const parsed = Object.create(null);
  const line = /^\s*(?:export\s+)?([\w.-]+)(?:\s*=\s*?|:\s+?)(\s*'(?:\\'|[^'])*'|\s*"(?:\\"|[^"])*"|\s*`(?:\\`|[^`])*`|[^#\r\n]+)?\s*(?:#.*)?$/gm;
  for (const [, key, raw = ""] of contents.replace(/\r\n?/g, "\n").matchAll(line)) {
    const value = raw.trim();
    const unquoted = value.replace(/^(['"`])([\s\S]*)\1$/gm, "$2");
    parsed[key] = value.startsWith('"') ? unquoted.replace(/\\n/g, "\n").replace(/\\r/g, "\r") : unquoted;
  }
  return parsed;
}

function interpolate(value, env, parsed) {
  // The pinned expander works right to left, then unescapes dollars once.
  const last = [...value.matchAll(/(?<!\\)\$/g)].at(-1);
  const match = last && value.slice(last.index).match(/(?<!\\)\${?(\w+)(?::-([^}\\]*))?}?/);
  if (!match) return value;
  const [reference, key, fallback] = match;
  return interpolate(value.replace(reference, env[key] || fallback || parsed[key] || ""), env, parsed);
}

export function loadEnvFiles(dir, development = false) {
  const mode = process.env.NODE_ENV === "test" ? "test" : development ? "development" : "production";
  const env = Object.create(null);
  for (const [key, value] of Object.entries(process.env)) env[key] = value;
  for (const file of [`.env.${mode}.local`, ...(mode === "test" ? [] : [".env.local"]), `.env.${mode}`, ".env"]) {
    const path = join(dir, file);
    try {
      const stat = statSync(path);
      if (!stat.isFile() && !stat.isFIFO()) continue;
      const parsed = parseEnv(readFileSync(path, "utf8"));
      for (const key of Object.keys(parsed)) {
        parsed[key] = interpolate(env[key] ?? parsed[key], env, parsed).replace(/\\\$/g, "$");
      }
      // Publish the whole expanded file to the lookup scope only after expansion.
      // Do not re-expand or overwrite values already published to process.env.
      Object.assign(env, parsed);
      for (const [key, value] of Object.entries(parsed)) process.env[key] ??= value;
    } catch (error) {
      if (error.code !== "ENOENT") console.error(`Failed to load env from ${path}`, error);
    }
  }
}

export function loadRuntimeEnv(development = false) {
  process.env.NODE_ENV ||= development ? "development" : "production";
  loadEnvFiles(process.cwd(), development);
  process.env.NEXT_RUNTIME ??= "nodejs";
}
