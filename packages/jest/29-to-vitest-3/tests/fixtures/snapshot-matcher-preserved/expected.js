import { test, expect } from "vitest";
test("inline", () => expect({ label: "hi" }).toMatchInlineSnapshot());
