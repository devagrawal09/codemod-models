/** The entry point each Zustand export these helpers name is imported from. */
export const MODULE_OF = {
  create: "zustand",
  useStore: "zustand",
  createStore: "zustand/vanilla",
  shallow: "zustand/shallow",
  useShallow: "zustand/shallow",
  createWithEqualityFn: "zustand/traditional",
  useStoreWithEqualityFn: "zustand/traditional",
} as const;
