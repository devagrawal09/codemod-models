// Lists each file's custom error messages by kind, with where they sit and
// the message when it is a literal: a map of an app's error copy.
import { parse } from "codemod/ast-grep";
import { forEachFile, step } from "codemod/workflow";
import { zod } from "@codemod-models/zod-3";

export default async () => {
  await step("List Zod error messages", forEachFile("src/**/*.{ts,tsx}", (file) => {
    const root = parse(file).root();
    const { findErrorCustomizations } = zod();
    return findErrorCustomizations(root).map((c) => [c.kind, c.owner, c.message]);
  }));
};
