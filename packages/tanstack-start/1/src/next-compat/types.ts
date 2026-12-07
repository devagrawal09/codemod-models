import type { SgNode } from "codemod/ast-grep";

/** The Next.js app being moved, as the Next.js model's `appRouterApp()` gives it. Paths are relative to the target. */
export interface NextApp {
  dir: string;
  manifest: string;
  configFile: string | null;
  appDir: string;
  hasSrc: boolean;
}

/** What a page, layout, boundary or route handler module exports, as the Next.js model's `routeModules()` reads it. */
export interface RouteModuleFacts {
  file: string;
  client: boolean;
  component: {
    kind: "function" | "reexport" | "none";
    props: string[] | null;
    takesProps: boolean;
    reexportFrom: string | null;
    async: boolean;
    returnsNothing: boolean;
  };
  metadata: "none" | "value" | "function";
  viewport: "none" | "value" | "function";
  guards: boolean;
  handlers: { method: string; arity: number | null }[];
  hasDefault: boolean;
}

/** A value as one step hands it to the next: JSON, deeply read-only. */
export type FromStep<T> = T extends readonly (infer U)[] ? readonly FromStep<U>[] : T extends object ? { readonly [K in keyof T]: FromStep<T[K]> } : T;

/** Something left for a person, with its file and, where there is one, its line. */
export interface Flag {
  file: string;
  line?: number;
  why: string;
}

export interface FontOptions {
  weight?: string | string[];
  style?: string | string[];
  variable?: string;
  fallback?: string[];
  display?: string;
  subsets?: string[];
  axes?: string[];
  preload?: boolean;
  adjustFontFallback?: boolean | string;
  src?: string | { path: string; weight?: string; style?: string }[];
  declarations?: { prop: string; value: string }[];
  family?: string;
}

export interface FontCall {
  file: string;
  family: string | null;
  options: FontOptions;
  sources?: { path: string; weight?: string; style?: string }[];
  kind: "google" | "local" | "geist";
}

export interface FontScan {
  calls: FontCall[];
  googleExports: string[];
  flagged: Flag[];
}

export interface MetadataFile {
  name: "robots" | "sitemap" | "manifest";
  file: string;
  path: string;
  contentType: string;
  perId: boolean;
  async: boolean;
}

export interface ImageFile {
  name: string;
  key: string;
  file: string;
  dirs: string[];
  perId: boolean;
}

export interface ServerActionExport {
  name: string;
  node: SgNode;
  valueText: string;
  arity: number;
}

export interface InlinedRead {
  module: string;
  text: string;
  file: string;
  sync: boolean;
  response?: boolean;
}

/**
 * The readers the emitters call while they write. The Next.js model has every one of them:
 * pass `next()`. They are named here so this model reads Next.js apps without importing that one.
 */
export interface NextReader {
  routeModules(): (file: string) => RouteModuleFacts;
  parallelSlots(layoutFile: string): string[];
  metadataFiles(app: NextApp): MetadataFile[];
  imageFiles(app: NextApp): ImageFile[];
  directiveOf(root: SgNode): { node: SgNode; value: string } | null;
  serverActionExports(root: SgNode): ServerActionExport[];
  isInstrumentationFile(app: NextApp, path: string): boolean;
  nextConfig(app: NextApp): { node: SgNode; wrappers: string[] } | null;
  proxyFile(app: NextApp): string | null;
  postcssTailwind(app: NextApp): string | null;
  tracedAssetReads(app: NextApp): { inlined: InlinedRead[]; flagged: Flag[] };
  packagesImportingNext(app: NextApp, nextPeers?: readonly string[]): string[];
  serverExternalPackages(): string[];
  ownPackages(): string[];
}
