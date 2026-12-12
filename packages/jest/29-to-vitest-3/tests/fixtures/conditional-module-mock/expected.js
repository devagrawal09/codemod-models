// TODO(jest-to-vitest): Nested or conditional Jest module mocks must be reviewed for Vitest hoisting.
import { jest } from "@jest/globals";
import { x } from "./db";
if (process.env.CONDITION) jest.mock("./db", () => ({ x: 1 }));
