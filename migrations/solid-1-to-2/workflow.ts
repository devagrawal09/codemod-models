// codemod run .
// Migrates every file whose package declares solid-js, before or after the
// version bump. A site a helper can't rewrite safely stays as it was; the
// steps' outputs list each one by file:line:col with the reason.
import { parse } from "codemod/ast-grep";
import { commitChanges, forEachFile, step } from "codemod/workflow";
import { declarationOf, solid as solid1 } from "@codemod-models/solid-1";
import { applyEach } from "./src/apply.ts";
import {
  findDroppedImports,
  migrateBatch,
  migrateClassList,
  migrateDirectiveUse,
  migrateEffect,
  migrateErrorBoundaryFallback,
  migrateImports,
  migrateIndex,
  migrateProduce,
  migrateProvider,
  migrateResource,
  migrateSplitProps,
  migrateStoreSetter,
  removeDroppedImports,
  toTrackedEffect,
  type Change,
} from "./src/index.ts";

const FILES = "**/*.{ts,tsx,js,jsx}";

// Every helper reads Solid 1 names, so imports move last. Helpers that rebuild
// a whole call from its text (effects, batch) run after the ones that edit
// inside such calls (store setters, splitProps reads), each in its own step,
// so their edits never overlap.
export default async function main() {
  await step(
    "Rewrite Solid 1 APIs",
    forEachFile(FILES, (file) => {
      const root = parse(file).root();
      if (!declarationOf(root)) return undefined;
      const s1 = solid1({ checkVersion: false });
      const changes: Change[] = [];
      const notes: string[] = [];
      const flows = s1.findControlFlow(root);
      const states = s1.findState(root);
      const calls = (name: string) => s1.findApiCalls(root, [name]).map((call) => call.node);

      applyEach(flows.filter((flow) => flow.api === "Index"), migrateIndex, changes, notes);
      applyEach(flows.filter((flow) => flow.api === "ErrorBoundary"), migrateErrorBoundaryFallback, changes, notes);
      // Providers of this file's contexts, in whichever file they are.
      applyEach(s1.findContexts(root).flatMap((context) => s1.findProviders(context)), migrateProvider, changes, notes);
      applyEach(s1.findClassLists(root), migrateClassList, changes, notes);
      applyEach(s1.findDirectiveUses(root), migrateDirectiveUse, changes, notes);
      applyEach(calls("produce"), migrateProduce, changes, notes);
      for (const store of states.filter((state) => state.kind === "store")) {
        const writes = s1.usesOfState(store).filter((use) => use.kind === "write");
        applyEach(writes, (write) => migrateStoreSetter(write.node, store), changes, notes);
      }
      applyEach(calls("splitProps"), migrateSplitProps, changes, notes);
      applyEach(states.filter((state) => state.kind === "resource"), migrateResource, changes, notes);

      if (changes.length) commitChanges(changes);
      return notes.length ? notes : undefined;
    }),
  );

  await step(
    "Split effects",
    forEachFile(FILES, (file) => {
      const root = parse(file).root();
      if (!declarationOf(root)) return undefined;
      const changes: Change[] = [];
      const notes: string[] = [];
      // A one-function createEffect keeps its shape as createTrackedEffect;
      // other effects split mechanically only through on().
      const migrateOne = (effect: Parameters<typeof migrateEffect>[0]) =>
        effect.onNode || effect.api !== "createEffect" ? migrateEffect(effect) : toTrackedEffect(effect);
      applyEach(solid1({ checkVersion: false }).findEffects(root), migrateOne, changes, notes);
      if (changes.length) commitChanges(changes);
      return notes.length ? notes : undefined;
    }),
  );

  await step(
    "Inline batch()",
    forEachFile(FILES, (file) => {
      const root = parse(file).root();
      if (!declarationOf(root)) return undefined;
      const changes: Change[] = [];
      const notes: string[] = [];
      const batches = solid1({ checkVersion: false }).findApiCalls(root, ["batch"]).map((call) => call.node);
      applyEach(batches, migrateBatch, changes, notes);
      if (changes.length) commitChanges(changes);
      return notes.length ? notes : undefined;
    }),
  );

  await step(
    "Move modules and rename exports",
    forEachFile(FILES, (file) => {
      const root = parse(file).root();
      if (!declarationOf(root)) return;
      const changes = migrateImports(root);
      if (changes.length) commitChanges(changes);
    }),
  );

  await step(
    "Drop imports Solid 2 removed",
    forEachFile(FILES, (file) => {
      const root = parse(file).root();
      if (!declarationOf(root)) return undefined;
      const changes = removeDroppedImports(root);
      if (changes.length) commitChanges(changes);
      const left = findDroppedImports(root).filter((dropped) => dropped.used);
      return left.length ? left.map((d) => `${file.path}: \`${d.name}\` is still used; ${d.replacement}`) : undefined;
    }),
  );
}
