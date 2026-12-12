# Gaps

- The model records statically spelled `lodash`, `lodash-es`, subpaths and `lodash.<method>` loads.
  Computed or escaped module specifiers, package-manager aliases and re-export chains are not resolved.
- Calls are tracked for top-level default-only imports and single untyped `const` requires; comments
  or extra clauses keep the load in the inventory but make it opaque. Root `_.method`, namespace, named
  imports, destructuring, direct `require` calls used as callees, and Lodash chains are not traced.
- Use accounting is deliberately conservative: a same-spelled shadow or non-call use blocks the binding,
  and `eval`, `with`, an escaped identifier or a parse error blocks the file. No inference of runtime
  types or resolved binding identity beyond these syntactic cases.
