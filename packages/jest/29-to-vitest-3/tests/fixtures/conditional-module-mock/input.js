import { jest } from "@jest/globals";
import { x } from "./db";
if (process.env.CONDITION) jest.mock("./db", () => ({ x: 1 }));
