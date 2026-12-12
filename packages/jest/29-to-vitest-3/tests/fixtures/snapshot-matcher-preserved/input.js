import { test, expect } from "@jest/globals";
test("inline", () => expect({ label: "hi" }).toMatchInlineSnapshot());
