import { shell } from "codemod/workflow";
/** Formatter calls. */
export function format(kind: string, bin: string) {
  switch (kind) {
    case "biome":
      return shell`${bin} format --write .`;
    default:
      return [
        shell`prettier --write .`,
        shell`eslint src --fix`,
        shell`ruff format .`,
        shell`eslint src`,
        shell`cargo test`,
      ];
  }
}
