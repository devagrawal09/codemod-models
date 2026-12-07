# reach-cases fixture

Written for this package (not from upstream). Each `jwt.sign` is reached a different way. Nothing here
runs and there are no keys.

| Place | Case | Expected reach |
|---|---|---|
| src/tokens.js `issueToken` | called by the Express handler of `GET /token` in src/app.js | `entry-point`, chain `http GET /token` → handler → `issueToken` |
| src/tokens.js `legacyToken` | nothing calls it, not exported | `no-callers` |
| src/tokens.js `bootToken` | signed at module load | `top-level` |
