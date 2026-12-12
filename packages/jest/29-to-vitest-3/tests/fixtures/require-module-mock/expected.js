// TODO(jest-to-vitest): Review CommonJS require(), exports, or file globals before introducing Vitest imports.
import { jest } from "@jest/globals";
const db = require("./db");
jest.mock("./db", () => ({ x: 1 }));
