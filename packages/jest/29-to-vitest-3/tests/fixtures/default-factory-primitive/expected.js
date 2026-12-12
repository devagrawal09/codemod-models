// TODO(jest-to-vitest): Vitest mock factories must return an explicit export object; check the default export.
import { jest } from "@jest/globals";
import db from "./db";
jest.mock("./db", () => "dry");
