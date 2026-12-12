import { jest } from "@jest/globals";
import db from "./db";
jest.mock("./db", () => ({__esModule: true, default: "dry"}));
