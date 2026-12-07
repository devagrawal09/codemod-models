// Tier-2 PyPI and an absent default, without the engine. The classifier is src/python.ts;
// the report is the same assemble / finalize / buildReport path the workflow writes.
import assert from "node:assert/strict";
import { readFileSync } from "node:fs";
import { test } from "node:test";
import { ecdsa } from "../../ecdsa/0.19/src/index.ts";
import { assemble } from "../../crypto-inventory/1/src/assemble.ts";
import { finalize } from "../../crypto-inventory/1/src/formats.ts";
import { rsa } from "../../rsa/4/src/index.ts";
import { buildReport, reviewOverlay } from "../src/report.ts";
import { auditSource, liveUses } from "../src/python.ts";

const source = readFileSync(new URL("fixtures/tier2/src/use.py", import.meta.url), "utf8");
const libraries = [...rsa().security(), ...ecdsa().security()];

test("a PyPI tier-2 call and an omitted-argument default are findings in the audit report", () => {
  const scan = auditSource("use.py", source, libraries);
  const rows = liveUses(scan).map((use) => `${use.api} ${use.proposed} ${use.family}/${use.algorithm}/${use.key_bits}`);
  assert.ok(rows.some((row) => row.startsWith("rsa.newkeys") && row.includes("RSA")), rows.join("\n"));
  const omitted = liveUses(scan).find((use) => use.api.includes("SigningKey.generate"));
  assert.ok(omitted, rows.join("\n"));
  assert.equal(omitted!.family, "ECDSA");
  assert.equal(omitted!.key_bits, 192);
  assert.match(omitted!.algorithmSource.how, /library default|NIST192p|P-192/);

  const out = assemble({
    scanner: "test",
    scope: { kind: "repository", name: "tier2", unit: "repo/tier2" },
    params: { include: ["**/*"], ts: [], tsx: [], js: [], rust: [], walk: ["."] },
    listing: { all: ["use.py"], found: [] },
    text: { outputs: [{ file: "use.py", candidates: [], suppressed: 0, commands: [] }], failures: [] },
    typescript: { outputs: [], failures: [] },
    tsx: { outputs: [], failures: [] },
    javascript: { outputs: [], failures: [] },
    rust: { outputs: [], failures: [] },
    ignoredDir: /$^/,
    secretOrKey: () => false,
    notCovered: {},
    notRead: {},
    notRun: [],
  });
  out.observations.uses.push(...(liveUses(scan) as never[]));
  const review = { source: null, data: null, error: null };
  const overlay = reviewOverlay(review, out.scope.unit);
  const done = finalize([{ name: out.scope.name, output: out }], { review: overlay });
  const built = buildReport({ output: out, done, review, overlay, asOf: null });
  const findings = built.view.filter((finding) => finding.file === "use.py");
  assert.ok(findings.some((finding) => finding.api.includes("rsa.newkeys") && finding.asset.family === "RSA"));
  const generated = findings.find((finding) => finding.api.includes("SigningKey.generate"));
  assert.ok(generated);
  assert.equal(generated!.asset.key_bits, 192);
  assert.ok(generated!.blockers.some((blocker) => /library default/i.test(blocker)));
  const json = JSON.parse(built.files["pqc-report/findings.json"]!);
  assert.ok(json.findings.some((finding: { file: string; api: string }) => finding.file === "use.py" && finding.api.includes("rsa.newkeys")));
  assert.ok(json.findings.some((finding: { file: string; api: string }) => finding.file === "use.py" && finding.api.includes("SigningKey.generate")));
});
