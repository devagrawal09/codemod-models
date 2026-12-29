export const earlyRedirectConfig = {
  basePath: "/library",
  async headers() {
    return [
      // Match both spellings: the invariant is about keeping already matched headers,
      // not whether a specific matcher decodes the path before or after matching.
      { source: "/:leaf(folio|%66olio)", headers: [{ key: "x-collection", value: "folio" }] },
      {
        source: "/:leaf(folio|%66olio)",
        has: [{ type: "header" as const, key: "x-canary-label", value: "green" }],
        headers: [{ key: "x-label-match", value: "green-only" }],
      },
      { source: "/different", headers: [{ key: "x-other-collection", value: "must-not-leak" }] },
    ];
  },
};

export const earlyRedirectCases = [
  ["/library/folio/?edition=2", "green", "/library/folio?edition=2", "folio", "green-only"],
  ["/library/%66olio/?edition=2", "green", "/library/folio?edition=2", "folio", "green-only"],
  ["/library/%66olio/?edition=2", "purple", "/library/folio?edition=2", "folio", null],
  ["/library/%6dissing/?edition=2", "green", "/library/missing?edition=2", null, null],
] as const;
