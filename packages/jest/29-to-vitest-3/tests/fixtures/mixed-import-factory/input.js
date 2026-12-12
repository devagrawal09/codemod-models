import { jest } from "@jest/globals";
import { read } from "./db";
import db from "./db";
jest.mock("./db", () => ({read: 1, default: 2, __esModule: false}));
