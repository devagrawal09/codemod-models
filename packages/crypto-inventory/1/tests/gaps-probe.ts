import { parse } from "codemod/ast-grep";
import { files } from "codemod/files";
import { forEachFile, step } from "codemod/workflow";
import { mlKem } from "@codemod-models/ml-kem-0.3";
import { opaqueKe } from "@codemod-models/opaque-ke-4";
import { rcgen } from "@codemod-models/rcgen-0.14";
import { rsa } from "@codemod-models/rsa-0.10";
import { russh } from "@codemod-models/russh-0.66";
import { securityFacts } from "@codemod-models/security-facts-1";
import { simplewebauthnServer } from "@codemod-models/simplewebauthn-server-14";
import { webauthnRs } from "@codemod-models/webauthn-rs-0.6";
import { x509Parser } from "@codemod-models/x509-parser-0.18";
import { cryptoInventory } from "../src/index.ts";

/** Classifies the gap fixtures: Rust method, glob, and bare calls, plus a WebAuthn allow-list. */
export default async function probe() {
  const crates = [...mlKem().security(), ...rsa().security(), ...opaqueKe().security(), ...webauthnRs().security(), ...x509Parser().security(), ...russh().security(), ...rcgen().security()];
  const rust = await step(
    "Rust gap fixtures",
    forEachFile({ include: ["src/**/*.rs"], language: "rust" }, async (file) => {
      const inventory = cryptoInventory();
      const read = (path: string): string | null => {
        try {
          return files.exists(path) ? files.read(path) : null;
        } catch {
          return null;
        }
      };
      const versions = inventory.crateVersions(file.path, read);
      const scan = await inventory.scanRust(parse(file).root(), crates, [], versions);
      if (!scan) return [];
      return [
        ...scan.uses.map((use) => `${use.file}:${use.line} ${use.api} ${use.operation} ${use.proposed} ${use.family}/${use.algorithm}/${use.key_bits}`),
        ...scan.imports.map((item) => `${item.file}:${item.line} import ${item.crate}`),
      ];
    }),
  );
  const js = await step(
    "Allow-list fixture",
    forEachFile({ include: ["src/**/*.ts"], language: "typescript" }, async (file) => {
      const inventory = cryptoInventory();
      const facts = securityFacts();
      const ctx = facts.context(simplewebauthnServer().security(), "typescript");
      const scan = await inventory.scan(parse(file).root(), ctx, { reach: false });
      if (!scan) return [];
      return scan.uses.map((use) => `${use.file}:${use.line} ${use.api} ${use.proposed} ${use.family}/${use.algorithm} [${(use.algorithmSource.trace?.values ?? []).join(",")}]`);
    }),
  );
  return { lines: [...rust.outputs, ...js.outputs].flat().sort(), failures: [...rust.failures, ...js.failures] };
}
