import { jest } from "@jest/globals";
import { read } from "./db";
const result = "loaded";
jest.mock("./db", () => ({read: () => result}));
