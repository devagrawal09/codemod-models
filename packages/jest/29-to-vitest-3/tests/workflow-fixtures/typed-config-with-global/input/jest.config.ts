import { type JestConfigWithTsJest } from "ts-jest";
const jestConfig: JestConfigWithTsJest = { preset:"ts-jest/presets/default-esm", coverageProvider:"v8" };
export default jestConfig;
