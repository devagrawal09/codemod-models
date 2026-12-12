import { commitChanges, forEachFile, step } from "codemod/workflow";
import { reactRouter } from "../../src/index.ts";

export default async function main() {
  await step("rename", forEachFile({ include: "src/main.tsx", language: "tsx" }, (file) => {
    const rr = reactRouter();
    const [route] = rr.routes(file.path);
    commitChanges(rr.renameRoutePath(route, "/after"));
  }));

  const { outputs } = await step("read", forEachFile({ include: "src/main.tsx", language: "tsx" }, (file) => {
    const rr = reactRouter();
    const [route] = rr.routes(file.path);
    return [route.fullPath, rr.linksTo(route)[0]?.to];
  }));
  return outputs[0] ?? null;
}
