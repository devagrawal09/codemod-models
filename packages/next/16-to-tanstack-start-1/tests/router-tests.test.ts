import { test } from "node:test";
import assert from "node:assert/strict";

import { migrate, outputOf } from "./harness.ts";

const FILE = "app/items/__tests__/filters.test.tsx";

const BROWSER_ROUTER = `import { fireEvent, render as mount, screen } from "@testing-library/react";
import { AppRouterContext as RouterContext } from "next/dist/shared/lib/app-router-context.shared-runtime";
import {
  PathnameContext,
  SearchParamsContext,
} from "next/dist/shared/lib/hooks-client-context.shared-runtime";
import { expect, it } from "vitest";

import { Filters } from "../filters";

function renderFilters(query = "") {
  window.history.replaceState(null, "", \`/items?\${query}\`);
  return mount(
    <RouterContext.Provider
      value={{
        bfcacheId: "test",
        push: (href) => window.history.pushState(null, "", href),
        replace: (href) => window.history.replaceState(null, "", href),
        back: () => {},
        forward: () => {},
        refresh: () => {},
        prefetch: () => {},
      }}
    >
      <PathnameContext.Provider value="/items">
        <SearchParamsContext.Provider value={new URLSearchParams(window.location.search)}>
          <Filters pageSize={10} />
        </SearchParamsContext.Provider>
      </PathnameContext.Provider>
    </RouterContext.Provider>,
  );
}

it("keeps the query in the URL", async () => {
  renderFilters("q=a");
  fireEvent.click(screen.getByRole("button"));
  expect(new URLSearchParams(window.location.search).get("q")).toBe("b");
});

it("reads the result", () => {
  expect(renderFilters().container).toBeTruthy();
});
`;

test("a test that mounts Next.js's router contexts renders under a loaded browser-history router, its callers awaiting it", async () => {
  const out = await migrate({ [FILE]: BROWSER_ROUTER });
  assert.equal(
    out[FILE],
    `import { fireEvent, render as mount, screen } from "@testing-library/react";
import { expect, it } from "vitest";

import { Filters } from "../filters";
import { nextRouterTestUi } from "../../../src/start/next/test-router";

async function renderFilters(query = "") {
  window.history.replaceState(null, "", \`/items?\${query}\`);
  return mount(
    await nextRouterTestUi({ pathname: "/items", search: new URLSearchParams(window.location.search), history: "browser" }, <Filters pageSize={10} />),
  );
}

it("keeps the query in the URL", async () => {
  await renderFilters("q=a");
  fireEvent.click(screen.getByRole("button"));
  expect(new URLSearchParams(window.location.search).get("q")).toBe("b");
});

it("reads the result", async () => {
  expect((await renderFilters()).container).toBeTruthy();
});
`,
  );
  assert.match(out["src/start/next/test-router.tsx"]!, /export async function nextRouterTestUi\(/);
  assert.match(out["src/start/next/test-router.tsx"]!, /await router\.load\(\);/);
});

test("a pathname context alone, from a namespace import, renders under a memory-history router at that path", async () => {
  const out = await migrate({
    "app/docs/crumbs.test.tsx": `import { render, screen } from "@testing-library/react";
import * as hooks from "next/dist/shared/lib/hooks-client-context.shared-runtime";
import { expect, test } from "vitest";
import { Crumbs } from "./crumbs";

test("shows the path", async () => {
  render(
    <hooks.PathnameContext.Provider value={"/docs/intro"}>
      <Crumbs />
      <Crumbs compact />
    </hooks.PathnameContext.Provider>,
  );
  expect(await screen.findByText("intro")).toBeTruthy();
});
`,
  });
  assert.equal(
    out["app/docs/crumbs.test.tsx"],
    `import { render, screen } from "@testing-library/react";
import { expect, test } from "vitest";
import { Crumbs } from "./crumbs";
import { nextRouterTestUi } from "../../src/start/next/test-router";

test("shows the path", async () => {
  render(
    await nextRouterTestUi({ pathname: "/docs/intro", history: "memory" }, <>
      <Crumbs />
      <Crumbs compact />
    </>),
  );
  expect(await screen.findByText("intro")).toBeTruthy();
});
`,
  );
});

const flagOf = async (text: string) => {
  const out = await migrate({ [FILE]: text });
  const { flagged } = await outputOf({ [FILE]: text });
  return { changed: FILE in out || "src/start/next/test-router.tsx" in out, flags: flagged.filter((f) => f.file === FILE) };
};

test("a router mock the test checks is flagged and the file left as it is", async () => {
  const { changed, flags } = await flagOf(
    BROWSER_ROUTER.replace("push: (href) => window.history.pushState(null, \"\", href),", "push,").replace("function renderFilters", "const push = vi.fn();\nfunction renderFilters"),
  );
  assert.equal(changed, false);
  assert.deepEqual(
    flags.map((f) => [f.line, f.why.replace(/^.*: /, "")]),
    [[18, "the router's push isn't `(href) => window.history.pushState(state, \"\", href)`; a mock the test checks needs a hand-written router"]],
  );
});

test("a render inside a describe() body is flagged, as describe can't be async", async () => {
  const { changed, flags } = await flagOf(`import { render } from "@testing-library/react";
import { PathnameContext } from "next/dist/shared/lib/hooks-client-context.shared-runtime";
import { describe } from "vitest";

describe("page", () => {
  render(<PathnameContext.Provider value="/">x</PathnameContext.Provider>);
});
`);
  assert.equal(changed, false);
  assert.deepEqual(
    flags.map((f) => f.line),
    [5],
  );
});

test("a context read other than through a provider is flagged", async () => {
  const { changed, flags } = await flagOf(`import { renderHook } from "@testing-library/react";
import { useContext } from "react";
import { AppRouterContext } from "next/dist/shared/lib/app-router-context.shared-runtime";

renderHook(() => useContext(AppRouterContext));
`);
  assert.equal(changed, false);
  assert.deepEqual(
    flags.map((f) => f.line),
    [5],
  );
});
