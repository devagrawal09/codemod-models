# Metadata across route segments

From the workflow package, run `node tests/tools/fixture-parity.mjs
metadata-segments next` to check the expected Next.js output. Omit `next` to
compare the migrated output. Known head-tag differences make the migrated
comparison exit nonzero. A separate control, `variants/async-viewport.tsx.txt`,
shows a build failure when an async viewport is emitted into a sync wrapper.
