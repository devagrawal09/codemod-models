// TODO(jest-to-vitest): Mock factory closes over external bindings or calls code; review vi.hoisted/importOriginal.
import { jest } from "@jest/globals";
import { read } from "./db";
const result = "loaded";
jest.mock("./db", () => ({read: () => result}));
