// cosign and signing actions in workflow files, without the engine.
import assert from "node:assert/strict";
import { createRequire } from "node:module";
import { readFileSync } from "node:fs";
import { test } from "node:test";
import { assemble } from "../../crypto-inventory/1/src/assemble.ts";
import { finalize } from "../../crypto-inventory/1/src/formats.ts";
import { commandUses, withoutReplacedCommands } from "../src/commands.ts";
import { mergeObservations } from "../src/embedded-scripts.ts";
import { buildReport, reviewOverlay } from "../src/report.ts";

const require = createRequire(import.meta.url);
const { validateFindings } = require("./upstream-6f636d23/validate-findings.cjs");

const source = (name: string) => readFileSync(new URL(`fixtures/signing/${name}`, import.meta.url), "utf8");
const at = (file: string, text: string) => commandUses(file, text).map((use) => `${use.line} ${use.tool} ${use.operation} ${use.family}/${use.algorithm}/${use.key_bits} ${use.proposed}`);

test("workflow run steps and uses:: keyless cosign is ECDSA P-256, a key stays unknown, an attest action stays unknown", () => {
  const docker = ".github/workflows/docker.yml";
  const text = source(docker);
  assert.deepEqual(at(docker, text), [
    "12 cosign sign ECDSA/ECDSA P-256/256 confirmable",
    "15 cosign sign unknown/null/null needs_validation",
    "18 cosign sign ECDSA/ECDSA P-256/256 confirmable",
    "21 cosign sign ECDSA/ECDSA P-384/384 confirmable",
    "27 cosign sign ECDSA/ECDSA P-256/256 confirmable",
    "30 github-action sign unknown/null/null needs_validation",
    "35 github-action sign unknown/null/null needs_validation",
    "39 cosign sign ECDSA/ECDSA P-256/256 confirmable",
  ]);
  const uses = commandUses(docker, text);
  assert.equal(uses.find((use) => use.line === 6), undefined, "cosign-installer is not a signing step");
  assert.equal(uses.find((use) => use.line === 24), undefined, "cosign verify is not a signing step");
  assert.match(uses.find((use) => use.line === 15)?.blockers[0] ?? "", /--key/);
  assert.equal(uses.every((use) => use.evidence_level === "command"), true);
  assert.deepEqual(at(".github/workflows/build.yml", source(".github/workflows/build.yml")), ["6 github-action sign unknown/null/null needs_validation"]);
  const attest = commandUses(".github/workflows/build.yml", source(".github/workflows/build.yml"))[0]!;
  assert.equal(attest.api, "uses: actions/attest");
  assert.match(attest.blockers[0] ?? "", /not fixed in this repository/);
});

test("Docker reusable workflows report possible signing only on their own job inputs", () => {
  const text = [
    "jobs:",
    "  conditional:",
    "    uses: docker/github-builder/.github/workflows/build.yml@v1",
    "    with:",
    "      output: image",
    "      push: ${{ github.ref == 'refs/heads/main' }}",
    "      sign: ${{ github.ref == 'refs/heads/main' && 'auto' || 'false' }}",
    "  upload:",
    "    with:",
    "      artifact-upload: true",
    "      output: local",
    "    uses: 'docker/github-builder/.github/workflows/bake.yml@v1' # default auto",
    "  opted_in:",
    "    uses: docker/github-builder/.github/workflows/bake.yml@v1",
    "    with:",
    "      output: local",
    "      sign: 'true'",
    "  disabled:",
    "    uses: docker/github-builder/.github/workflows/build.yml@v1",
    "    with:",
    "      output: image",
    "      push: true",
    "      sign: false",
    "  no_publish:",
    "    uses: docker/github-builder/.github/workflows/build.yml@v1",
    "    with:",
    "      output: image",
    "      push: ${{ false }}",
    "      sign: auto",
    "  lookalike:",
    "    uses: example/other/.github/workflows/build.yml@v1",
    "    with:",
    "      script: |",
    "        uses: docker/github-builder/.github/workflows/build.yml@v1",
    "        sign: true",
    "      sign: true",
  ].join("\n");
  const file = ".github/workflows/build.yml";
  assert.deepEqual(at(file, text), [7, 12, 17].map((line) => `${line} github-action sign unknown/null/null needs_validation`));
  assert.deepEqual(commandUses("fixtures/example.yaml", text), []);
});

test("a signing finding has the same shape as a shell finding, and the generic scan is not reported twice", () => {
  const file = ".github/workflows/docker.yml";
  const commands = commandUses(file, source(file)).filter((use) => use.line === 12);
  const generic = withoutReplacedCommands([{ file, commands: [{ tool: "cosign", api: "cosign sign" }, { tool: "cosign", api: "cosign verify" }, { tool: "github-action", api: "uses: actions/attest" }, { tool: "gpg", api: "gpg --sign" }] }]);
  assert.deepEqual(generic[0]!.commands.map((command) => command.api), ["cosign verify", "gpg --sign"]);
  const output = assemble({
    scanner: "test",
    scope: { kind: "repository", name: "app", unit: "repo/app" },
    params: { include: ["**/*"], ts: [], tsx: [], js: [], rust: [], walk: ["."] },
    listing: { all: [file], found: [] },
    text: { outputs: [{ file, candidates: [], suppressed: 0, commands: [] }], failures: [] },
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
  mergeObservations(output, { uses: [], commands });
  const overlay = reviewOverlay({ source: null, data: null, error: null }, output.scope.unit);
  const done = finalize([{ name: "app", output }], { review: overlay });
  const built = buildReport({ output, done, review: { source: null, data: null, error: null }, overlay, asOf: null });
  const finding = built.view.find((item) => item.file === file);
  assert.ok(finding);
  assert.equal(finding!.evidence_level, "command");
  assert.equal(finding!.kind, "command");
  assert.equal(finding!.asset.family, "ECDSA");
  assert.equal(finding!.asset.algorithm, "ECDSA P-256");
  assert.equal(finding!.asset.key_bits, 256);
  assert.equal(finding!.reach.status, "not-computed");
  const cbom = JSON.parse(built.files["pqc-report/cbom.json"]!);
  const component = cbom.components.find((item: { name: string }) => item.name.includes("ECDSA"));
  assert.equal(component.properties.find((property: { name: string }) => property.name === "pqc-audit:evidence_level").value, "command");
  assert.deepEqual(validateFindings(done.findings, "findings", { checkRelated: true }), []);
});
