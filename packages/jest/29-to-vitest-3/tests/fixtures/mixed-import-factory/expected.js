// TODO(jest-to-vitest): Default-imported factory needs an explicit Vitest export and Jest ESM intent.
import { jest } from "@jest/globals";
import { read } from "./db";
import db from "./db";
jest.mock("./db", () => ({read: 1, default: 2, __esModule: false}));
