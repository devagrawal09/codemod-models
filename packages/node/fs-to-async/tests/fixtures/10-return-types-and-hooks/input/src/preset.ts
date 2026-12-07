import fs from "node:fs";

function countFiles(dir: string): number {
  return fs.readdirSync(dir).length;
}

export const preset = {
  hooks: {
    "build:prepare"(dir: string): void {
      console.log(countFiles(dir));
    },
  },
};
