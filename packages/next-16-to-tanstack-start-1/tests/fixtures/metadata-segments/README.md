# Open metadata comparison

Run `node tests/tools/fixture-parity.mjs metadata-segments next` from the
workflow package to check the recorded Next 16.4.6 responses. Omit `next` to
compare a freshly migrated app. On `/gone` the hydrated router retains one
`noindex, nofollow` tag rather than also emitting a separate `noindex`.
Both full lists are pinned: any other change or convergence fails the check.
The probe compares status and
selected HTML head tags (attributes and tags sorted, duplicates retained),
plus the hydrated title and selected tags. It is not a full HTML comparison.

`app/src/app/color/page.tsx` uses a static viewport. To exercise the async
variant, copy the fixture to a new directory under `tests/fixtures`, replace
that file in the copy with `variants/async-viewport.tsx.txt`, and pass the
copy's name to the same command. The source returns the same theme color; the
migrated route awaits the generator in both its loader and its not-found head
callback. This is separate from metadata merging, URL resolution, and title
inheritance.
