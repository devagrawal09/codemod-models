import { docker, type DockerEdit, type ServerRecipe } from "@codemod-models/docker-1";

/** Where Nitro writes a Start app's server build, under the app's directory, and the file that starts it. */
export const NITRO_OUTPUT = ".output";
export const NITRO_SERVER = "server/index.mjs";

/**
 * Rewrites server recipes for Start's Nitro build: the copy becomes one of `<app>/.output`, what
 * only the old output needed goes, and the command starts `.output/server/index.mjs` from the
 * app's directory, where code that reads `process.cwd()` expects to run.
 */
export function nitroServer(recipes: readonly ServerRecipe[], options: { workdirNote?: string; outputNote?: string } = {}): DockerEdit[] {
  const { replace, remove, joinPath, workdirAt } = docker();
  const edits: DockerEdit[] = [];
  for (const recipe of recipes) {
    const { app } = recipe;
    const destination = recipe.output.destination.replace(/\/+$/, "");
    const output = `${destination}/${app}${NITRO_OUTPUT}`;
    const workdir = recipe.workdir?.replace(/\/$/, "");
    const appWorkdir = output.startsWith("/") ? joinPath("/", destination, app)
      : recipe.workdir?.startsWith("/") ? joinPath(workdir!, destination, app) : null;
    const server = appWorkdir ? `${NITRO_OUTPUT}/${NITRO_SERVER}` : `${output.replace(/^\.\//, "")}/${NITRO_SERVER}`;
    const flags = recipe.output.flags.map((flag) => `${flag} `).join("");
    const source = `${recipe.sourcePrefix}${app}${NITRO_OUTPUT}`;
    const copyArgs = /\s/.test(source + output) ? JSON.stringify([source, output]) : `${source} ${output}`;
    edits.push(replace(recipe.output.instruction, `COPY ${flags}${copyArgs}`));
    for (const extra of recipe.extras) edits.push(remove(extra));
    for (const command of recipe.commands) {
      const commandDir = workdirAt(recipe.stage, command.instruction) ?? recipe.workdir;
      const moveToApp = appWorkdir && (!commandDir?.startsWith("/") || appWorkdir !== joinPath(commandDir))
        ? `${options.workdirNote ? `# ${options.workdirNote}\n` : ""}WORKDIR ${appWorkdir}\n` : "";
      const argv = JSON.stringify(["node", server]).replace(/^(\["node",)/, "$1 ");
      const shellPath = /^[\w./-]+$/.test(server) ? server : `'${server.replace(/'/g, `'\\''`)}'`;
      edits.push(replace(command.instruction, command.form === "exec" ? `${moveToApp}${command.keyword} ${argv}` : `${moveToApp}${command.keyword} node ${shellPath}`));
    }
    if (recipe.note) edits.push(replace(recipe.note, `# ${options.outputNote ?? "Copy Start's server build: .output holds the server and the dependencies it traced"}`));
  }
  return edits;
}
