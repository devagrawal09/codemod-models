import { vi } from "vitest";
import db from "./db";
vi.mock("./db", () => ({__esModule: true, default: "dry"}));
