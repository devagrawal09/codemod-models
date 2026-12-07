import { forEachFile, step } from "codemod/workflow";
import { scanCrypto } from "../src/index.ts";

/** Runs the candidate scan on the fixture repository and returns one line per candidate. */
export default async function probe() {
  const exclude = [...scanCrypto().secretGlobs, ...scanCrypto().ignoredDirGlobs];
  const scanned = await step(
    "Candidate locations in the fixture",
    forEachFile({ include: ["**/*"], exclude }, (file) => {
      const scan = scanCrypto();
      const result = scan.candidates(file.path, file.text);
      return result.candidates.map((candidate) => `${candidate.file}:${candidate.line} ${candidate.pattern}${candidate.library ? ` ${candidate.ecosystem}/${candidate.library}` : ""}`);
    }),
  );
  return { lines: scanned.outputs.flat().sort(), failures: scanned.failures, secret: [scanCrypto().isSecretFile(".env.local"), scanCrypto().isKeyFile("certs/server.pem"), scanCrypto().isSecretFile("src/keys.ts")] };
}
