# Legacy Node URL report

Run `codemod run .` from this package to list legacy `url.parse` uses by file
and line. `reportFile(root)` exposes the same rows to other workflows.
It identifies the binding form, whether the input is static, the query/host
options and how the result is used. It also lists references that escape
or aren't safely attributable as calls. It doesn't print the URL input
itself, assess which calls can migrate, or edit anything.

The report uses only [`node-24`](../24) facts, with the same scope limits.
