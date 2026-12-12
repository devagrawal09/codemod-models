import { jest } from "@jest/globals";
const db = require("./db");
jest.mock("./db", () => ({ x: 1 }));
