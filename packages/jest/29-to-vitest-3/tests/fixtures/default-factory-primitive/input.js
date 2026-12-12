import { jest } from "@jest/globals";
import db from "./db";
jest.mock("./db", () => "dry");
