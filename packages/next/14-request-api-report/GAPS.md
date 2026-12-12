# jssg gaps hit by the Next.js 14 request API report

None of its own: it only calls `@codemod-models/next-14`, whose gaps are in its GAPS.md. The one that shows here is the missing step-scoped cache: each `forEachFile` callback resolves its file's app again.
