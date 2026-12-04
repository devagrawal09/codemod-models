// The server links the root's stylesheets (`import css from "./globals.css?url"`) by the file names its own
// build gives them. Tailwind adds the class names it finds in the modules each environment compiles, so the
// server's copy of a stylesheet differs from the browser's and gets a name the client build never writes:
// the page links a stylesheet that 404s. The client builds before the server, so the server takes its names.
// Written by the Next.js to TanStack Start codemod; vite.config uses it.
import type { Plugin } from "vite";

interface Output {
  type: string;
  fileName: string;
  originalFileNames?: readonly string[];
  code?: string;
}

export function clientStylesheetNames(): Plugin {
  const clientNames = new Map<string, string>();
  return {
    name: "next-to-start:client-stylesheet-names",
    sharedDuringBuild: true,
    generateBundle: {
      order: "pre",
      handler(_options, bundle) {
        const outputs = Object.values(bundle) as Output[];
        const stylesheets = outputs.filter((file) => file.type === "asset" && file.fileName.endsWith(".css"));
        if (this.environment.name === "client") {
          for (const sheet of stylesheets) for (const source of sheet.originalFileNames ?? []) clientNames.set(source, sheet.fileName);
          return;
        }
        const renames = stylesheets.flatMap((sheet) => {
          const client = (sheet.originalFileNames ?? []).map((source) => clientNames.get(source)).find(Boolean);
          return client && client !== sheet.fileName ? [[sheet.fileName, client] as const] : [];
        });
        for (const chunk of outputs) {
          if (chunk.type !== "chunk" || chunk.code === undefined) continue;
          for (const [server, client] of renames) chunk.code = chunk.code.replaceAll(server, client);
        }
      },
    },
  };
}
