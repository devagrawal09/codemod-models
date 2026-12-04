# Security models: library list

Fetched 2026-12-04 from the registries' public download statistics (only package names were sent):

| Ecosystem | Source | Window |
| --- | --- | --- |
| npm | `api.npmjs.org/downloads/point/last-month/<name>` | last month |
| PyPI | `pypistats.org/api/packages/<name>/recent` | last month |
| crates.io | `crates.io/api/v1/crates/<name>` (`recent_downloads`) | last 90 days |

This file was committed before any evaluation repository was chosen. It is generated: `data/candidates.json`
holds the candidate pools (written from general knowledge of each ecosystem, before any number was fetched),
`data/fetch-usage.mjs` fetched `data/usage.json`, and `data/make-libraries.mjs` wrote this file.

## The rule

1. **Pools.** One candidate pool per ecosystem and concept (`data/candidates.json`). A library may sit in several pools.
2. **Tier 1** is the 10 most-downloaded libraries of each pool (3 for the sanitizer pools). Ties break by name.
   Nothing else decides: not whether a test repository uses a library, and not how easy it is to model.
3. **Platform built-ins** (Node.js, the web platform, the Python and Rust standard libraries) have no download
   count and are always in scope.
4. **Round one models** tier 1 of npm for the concepts its three workflows need: all 10 for `crypto`, `kms`, `sql` and
   `auth` (the concepts that anchor the PQC, injection and auth-reach workflows), the top 5 for `command`, `path`,
   `http-client`, `nosql` and `sensitive-action`, the top 3 of their sanitizer pools, and tier 1 of crates.io `crypto`.
   Round one is JavaScript/TypeScript-heavy on purpose. Python and the rest of Rust are tier-1 lists here and design in
   `DESIGN.md`; no Python library is modeled yet.
5. A tier-1 library with no API of its pool's concept (a rate limiter in `auth`, a type-only crate in `crypto`) still gets
   a model that says so. It is never dropped silently.
6. A library below the cut is not modeled, whatever a test repository uses. A workflow lists an import of an
   unmodeled library as `not modeled`, with the file and line; it never reports it as safe.
7. The list changes only by re-running the fetch and applying this rule again. Every change is a commit to this file.

Known limits of the rule, kept on purpose: download counts rank transitive dependencies (`jwa`, `cross-spawn`,
`glob`) above libraries that applications call directly. Ranking by direct dependents would fit better; see the open
questions in `DESIGN.md`.

## npm

Platform built-ins, always in scope:

- `crypto`: `node:crypto`, `WebCrypto (crypto.subtle)`, `node:tls`, `node:https`
- `sql`: `node:sqlite`
- `command`: `node:child_process`
- `path`: `node:fs`, `node:fs/promises`, `node:path`
- `http-client`: `fetch (global)`, `node:http`, `node:https`
- `html`: `DOM innerHTML/outerHTML/document.write`
- `code-eval`: `eval`, `Function`, `node:vm`
- `deserialize`: `node:v8 deserialize`
- `log`: `console`

### crypto

| # | Library | Downloads | Round one |
| --- | --- | --- | --- |
| 1 | `jose` | 1023.9M | modeled |
| 2 | `google-auth-library` | 616.7M | modeled |
| 3 | `jws` | 560.8M | modeled |
| 4 | `jwa` | 558.4M | modeled |
| 5 | `ecdsa-sig-formatter` | 503.0M | modeled |
| 6 | `jsonwebtoken` | 359.0M | modeled |
| 7 | `node-forge` | 239.0M | modeled |
| 8 | `tweetnacl` | 222.0M | modeled |
| 9 | `@noble/curves` | 215.5M | modeled |
| 10 | `asn1.js` | 153.3M | modeled |

Below the cut (45): `crypto-js` 118.9M, `oauth4webapi` 117.7M, `jwt-decode` 112.8M, `openid-client` 109.8M, `@peculiar/x509` 106.0M, `jwks-rsa` 99.2M, `selfsigned` 98.9M, `sshpk` 96.0M, `ssh2` 94.2M, `pkijs` 82.5M, `elliptic` 73.2M, `web-push` 62.1M, `tuf-js` 61.2M, `sigstore` 60.5M, `@sigstore/verify` 58.6M, `@peculiar/webcrypto` 52.9M, `@simplewebauthn/server` 51.9M, `viem` 43.4M, `@octokit/auth-app` 43.3M, `xml-crypto` 37.7M, `libsodium-wrappers` 32.3M, `node-rsa` 29.2M, `@nestjs/jwt` 27.6M, `passport-jwt` 24.5M, `ethers` 21.4M, `@noble/ed25519` 17.7M, `@solana/web3.js` 15.4M, `secp256k1` 14.8M, `samlify` 14.2M, `jsrsasign` 10.7M, `openpgp` 10.4M, `@node-saml/node-saml` 9.9M, `@noble/post-quantum` 7.4M, `@noble/secp256k1` 7.3M, `pem` 7.2M, `node-jose` 6.1M, `@aws-crypto/client-node` 5.4M, `express-jwt` 4.7M, `age-encryption` 3.3M, `hpke-js` 1.9M, `acme-client` 1.3M, `fido2-lib` 392k, `passport-saml` 340k, `eccrypto` 339k, `paseto` 311k.

No statistics (not on the registry, or the request failed): `@sigstore/sign`.

### kms

| # | Library | Downloads | Round one |
| --- | --- | --- | --- |
| 1 | `@aws-sdk/client-secrets-manager` | 94.5M | modeled |
| 2 | `@aws-sdk/client-kms` | 54.5M | modeled |
| 3 | `aws-sdk` | 46.0M | modeled |
| 4 | `@azure/keyvault-keys` | 34.0M | modeled |
| 5 | `@google-cloud/secret-manager` | 22.9M | modeled |
| 6 | `@azure/keyvault-secrets` | 12.0M | modeled |
| 7 | `@google-cloud/kms` | 9.8M | modeled |
| 8 | `node-vault` | 2.1M | modeled |

### sql

| # | Library | Downloads | Round one |
| --- | --- | --- | --- |
| 1 | `pg` | 442.4M | modeled |
| 2 | `drizzle-orm` | 212.4M | modeled |
| 3 | `postgres` | 166.5M | modeled |
| 4 | `kysely` | 134.9M | modeled |
| 5 | `mysql2` | 108.1M | modeled |
| 6 | `@prisma/client` | 104.9M | modeled |
| 7 | `better-sqlite3` | 73.2M | modeled |
| 8 | `@neondatabase/serverless` | 34.8M | modeled |
| 9 | `tedious` | 34.0M | modeled |
| 10 | `typeorm` | 31.1M | modeled |

Below the cut (19): `knex` 30.3M, `sql.js` 28.8M, `@libsql/client` 25.4M, `@clickhouse/client` 22.3M, `mssql` 22.1M, `sequelize` 18.3M, `snowflake-sdk` 15.7M, `sqlite3` 12.2M, `@mikro-orm/core` 6.9M, `mysql` 6.5M, `oracledb` 6.4M, `@vercel/postgres` 5.3M, `pg-promise` 4.2M, `@planetscale/database` 3.3M, `slonik` 1.5M, `objection` 1.5M, `duckdb` 1.5M, `bookshelf` 287k, `@databases/pg` 121k.

### nosql

| # | Library | Downloads | Round one |
| --- | --- | --- | --- |
| 1 | `ioredis` | 191.7M | modeled |
| 2 | `mongodb` | 95.3M | modeled |
| 3 | `redis` | 93.1M | modeled |
| 4 | `@aws-sdk/client-dynamodb` | 82.2M | modeled |
| 5 | `@google-cloud/firestore` | 67.1M | modeled |
| 6 | `firebase-admin` | 61.9M | listed |
| 7 | `@aws-sdk/lib-dynamodb` | 43.4M | listed |
| 8 | `mongoose` | 39.4M | listed |
| 9 | `@elastic/elasticsearch` | 13.4M | listed |
| 10 | `neo4j-driver` | 5.7M | listed |

Below the cut (4): `cassandra-driver` 2.0M, `dynamoose` 957k, `nano` 494k, `couchbase` 409k.

### command

| # | Library | Downloads | Round one |
| --- | --- | --- | --- |
| 1 | `cross-spawn` | 1549.2M | modeled |
| 2 | `execa` | 1026.3M | modeled |
| 3 | `tinyexec` | 1025.0M | modeled |
| 4 | `open` | 997.1M | modeled |
| 5 | `foreground-child` | 600.3M | modeled |
| 6 | `simple-git` | 64.3M | listed |
| 7 | `dockerode` | 58.6M | listed |
| 8 | `shelljs` | 50.7M | listed |
| 9 | `spawn-command` | 27.9M | listed |
| 10 | `node-pty` | 26.7M | listed |

Below the cut (10): `npm-run-all` 23.9M, `nano-spawn` 23.3M, `exec-sh` 16.8M, `zx` 12.4M, `shell-exec` 12.2M, `sudo-prompt` 10.6M, `spawn-sync` 7.4M, `cross-spawn-async` 1.4M, `child-process-promise` 838k, `node-cmd` 128k.

### command-sanitizer

| # | Library | Downloads | Round one |
| --- | --- | --- | --- |
| 1 | `shell-quote` | 425.1M | modeled |
| 2 | `shlex` | 4.2M | modeled |
| 3 | `shell-escape` | 3.3M | modeled |

Below the cut (2): `any-shell-escape` 608k, `shescape` 84k.

### path

| # | Library | Downloads | Round one |
| --- | --- | --- | --- |
| 1 | `glob` | 2350.1M | modeled |
| 2 | `fs-extra` | 1325.6M | modeled |
| 3 | `graceful-fs` | 1298.2M | modeled |
| 4 | `send` | 941.5M | modeled |
| 5 | `serve-static` | 921.7M | modeled |
| 6 | `rimraf` | 912.7M | listed |
| 7 | `fast-glob` | 895.8M | listed |
| 8 | `jsonfile` | 817.0M | listed |
| 9 | `make-dir` | 771.6M | listed |
| 10 | `mkdirp` | 730.5M | listed |

Below the cut (22): `write-file-atomic` 605.7M, `tar` 519.5M, `tmp` 490.1M, `globby` 485.6M, `tar-fs` 364.8M, `jszip` 317.4M, `yauzl` 307.5M, `archiver` 305.9M, `memfs` 229.3M, `busboy` 191.5M, `unzipper` 183.1M, `formidable` 151.2M, `adm-zip` 137.1M, `multer` 135.4M, `extract-zip` 117.4M, `del` 62.8M, `serve-handler` 40.4M, `@fastify/static` 38.3M, `decompress` 15.1M, `koa-send` 8.3M, `cpy` 7.9M, `express-fileupload` 3.1M.

### path-sanitizer

| # | Library | Downloads | Round one |
| --- | --- | --- | --- |
| 1 | `is-path-inside` | 382.9M | modeled |
| 2 | `filenamify` | 69.6M | modeled |
| 3 | `path-is-inside` | 66.9M | modeled |

Below the cut (3): `sanitize-filename` 66.6M, `resolve-path` 9.2M, `valid-filename` 814k.

No statistics (not on the registry, or the request failed): `secure-filename`.

### http-client

| # | Library | Downloads | Round one |
| --- | --- | --- | --- |
| 1 | `ws` | 1804.8M | modeled |
| 2 | `undici` | 1490.7M | modeled |
| 3 | `node-fetch` | 1264.2M | modeled |
| 4 | `playwright` | 761.8M | modeled |
| 5 | `axios` | 632.9M | modeled |
| 6 | `follow-redirects` | 627.7M | listed |
| 7 | `@octokit/request` | 229.4M | listed |
| 8 | `got` | 225.5M | listed |
| 9 | `cross-fetch` | 224.9M | listed |
| 10 | `whatwg-fetch` | 174.4M | listed |

Below the cut (21): `make-fetch-happen` 162.1M, `node-fetch-native` 149.1M, `puppeteer-core` 146.8M, `superagent` 143.7M, `http-proxy` 138.9M, `http-proxy-middleware` 131.2M, `ofetch` 120.5M, `needle` 114.8M, `@actions/http-client` 110.0M, `socket.io-client` 95.0M, `puppeteer` 67.2M, `isomorphic-fetch` 63.3M, `request` 59.0M, `ky` 43.5M, `isomorphic-unfetch` 16.4M, `request-promise-native` 13.1M, `phin` 10.7M, `request-promise` 5.5M, `bent` 4.9M, `urllib` 4.2M, `wretch` 1.4M.

### http-client-sanitizer

| # | Library | Downloads | Round one |
| --- | --- | --- | --- |
| 1 | `ipaddr.js` | 923.8M | modeled |
| 2 | `validator` | 155.7M | modeled |
| 3 | `ip` | 37.6M | modeled |

Below the cut (4): `is-ip` 15.9M, `private-ip` 1.8M, `request-filtering-agent` 1.8M, `ssrf-req-filter` 703k.

### html

| # | Library | Downloads | Round one |
| --- | --- | --- | --- |
| 1 | `entities` | 2114.5M | listed |
| 2 | `react-dom` | 1082.4M | listed |
| 3 | `escape-html` | 803.4M | listed |
| 4 | `jsdom` | 698.0M | listed |
| 5 | `marked` | 577.2M | listed |
| 6 | `dompurify` | 448.1M | listed |
| 7 | `html-entities` | 266.4M | listed |
| 8 | `ejs` | 265.0M | listed |
| 9 | `serialize-javascript` | 254.8M | listed |
| 10 | `handlebars` | 245.8M | listed |

Below the cut (19): `he` 242.0M, `markdown-it` 176.5M, `cheerio` 156.2M, `vue` 113.1M, `mustache` 110.4M, `sanitize-html` 80.1M, `jquery` 76.9M, `eta` 48.2M, `lit-html` 43.7M, `isomorphic-dompurify` 36.1M, `xss` 33.2M, `pug` 23.5M, `nunjucks` 21.1M, `lodash.template` 17.9M, `striptags` 8.5M, `showdown` 7.6M, `dot` 4.8M, `express-handlebars` 2.3M, `hbs` 1.5M.

### code-eval

| # | Library | Downloads | Round one |
| --- | --- | --- | --- |
| 1 | `js-yaml` | 1725.7M | listed |
| 2 | `yaml` | 1399.3M | listed |
| 3 | `lodash` | 892.0M | listed |
| 4 | `fast-xml-parser` | 494.1M | listed |
| 5 | `@xmldom/xmldom` | 395.0M | listed |
| 6 | `xml2js` | 277.5M | listed |
| 7 | `static-eval` | 25.3M | listed |
| 8 | `mathjs` | 23.4M | listed |
| 9 | `jsonpath` | 16.7M | listed |
| 10 | `xmldom` | 6.9M | listed |

Below the cut (11): `isolated-vm` 6.8M, `vm2` 5.5M, `serialize-to-js` 3.6M, `libxmljs2` 2.9M, `expr-eval` 2.3M, `libxmljs` 240k, `notevil` 155k, `safe-eval` 129k, `node-serialize` 37k, `cryo` 3k, `funcster` 0k.

### auth

| # | Library | Downloads | Round one |
| --- | --- | --- | --- |
| 1 | `jose` | 1023.9M | modeled |
| 2 | `express-rate-limit` | 429.5M | modeled |
| 3 | `jsonwebtoken` | 359.0M | modeled |
| 4 | `@supabase/supabase-js` | 291.1M | modeled |
| 5 | `basic-auth` | 121.6M | modeled |
| 6 | `better-auth` | 86.7M | modeled |
| 7 | `firebase-admin` | 61.9M | modeled |
| 8 | `@supabase/ssr` | 57.3M | modeled |
| 9 | `passport` | 45.4M | modeled |
| 10 | `next-auth` | 39.7M | modeled |

Below the cut (31): `@auth/core` 31.4M, `express-session` 26.1M, `@nestjs/passport` 25.3M, `@workos-inc/node` 24.7M, `passport-jwt` 24.5M, `@clerk/nextjs` 16.5M, `iron-session` 16.0M, `passport-local` 12.2M, `@casl/ability` 11.8M, `csrf` 6.1M, `@fastify/jwt` 6.1M, `express-basic-auth` 5.8M, `@auth0/nextjs-auth0` 5.6M, `express-jwt` 4.7M, `lucia` 3.6M, `http-auth` 3.3M, `@clerk/express` 2.5M, `cookie-session` 2.5M, `express-oauth2-jwt-bearer` 1.9M, `@okta/jwt-verifier` 1.9M, `csurf` 1.8M, `casbin` 1.2M, `express-openid-connect` 900k, `@fastify/auth` 767k, `keycloak-connect` 648k, `koa-jwt` 528k, `accesscontrol` 496k, `lusca` 475k, `@clerk/clerk-sdk-node` 470k, `connect-ensure-login` 306k, `@kinde-oss/kinde-auth-nextjs` 196k.

### session-cookie

| # | Library | Downloads | Round one |
| --- | --- | --- | --- |
| 1 | `cookie` | 1462.1M | listed |
| 2 | `cookie-signature` | 904.8M | listed |
| 3 | `tough-cookie` | 853.0M | listed |
| 4 | `js-cookie` | 197.2M | listed |
| 5 | `cookie-parser` | 68.9M | listed |
| 6 | `cookies` | 45.1M | listed |
| 7 | `express-session` | 26.1M | listed |
| 8 | `iron-session` | 16.0M | listed |
| 9 | `universal-cookie` | 13.7M | listed |
| 10 | `@hapi/iron` | 10.1M | listed |

Below the cut (4): `connect-redis` 8.8M, `cookie-session` 2.5M, `koa-session` 1.7M, `client-sessions` 139k.

### tls-config

| # | Library | Downloads | Round one |
| --- | --- | --- | --- |
| 1 | `https-proxy-agent` | 1660.2M | listed |
| 2 | `cors` | 551.7M | listed |
| 3 | `express-rate-limit` | 429.5M | listed |
| 4 | `socks-proxy-agent` | 295.3M | listed |
| 5 | `agentkeepalive` | 169.6M | listed |
| 6 | `tunnel` | 152.2M | listed |
| 7 | `helmet` | 101.5M | listed |
| 8 | `@fastify/cors` | 47.2M | listed |
| 9 | `@koa/cors` | 7.9M | listed |
| 10 | `hpp` | 1.4M | listed |

### log

| # | Library | Downloads | Round one |
| --- | --- | --- | --- |
| 1 | `debug` | 4126.1M | listed |
| 2 | `@opentelemetry/api` | 658.3M | listed |
| 3 | `pino` | 345.5M | listed |
| 4 | `consola` | 286.4M | listed |
| 5 | `@sentry/node` | 250.2M | listed |
| 6 | `@sentry/browser` | 234.6M | listed |
| 7 | `winston` | 158.4M | listed |
| 8 | `loglevel` | 144.7M | listed |
| 9 | `npmlog` | 92.0M | listed |
| 10 | `morgan` | 77.7M | listed |

Below the cut (14): `roarr` 74.5M, `@sentry/nextjs` 73.2M, `dd-trace` 63.2M, `pino-http` 41.3M, `log4js` 38.0M, `bunyan` 24.4M, `signale` 20.8M, `newrelic` 7.7M, `tslog` 7.5M, `@bugsnag/js` 6.9M, `express-winston` 3.0M, `rollbar` 2.8M, `tracer` 193k, `bugsnag` 39k.

### analytics

| # | Library | Downloads | Round one |
| --- | --- | --- | --- |
| 1 | `posthog-js` | 114.8M | listed |
| 2 | `posthog-node` | 96.6M | listed |
| 3 | `@vercel/analytics` | 43.5M | listed |
| 4 | `@datadog/browser-rum` | 39.2M | listed |
| 5 | `@datadog/browser-logs` | 19.9M | listed |
| 6 | `@segment/analytics-node` | 17.6M | listed |
| 7 | `mixpanel-browser` | 16.9M | listed |
| 8 | `@amplitude/analytics-browser` | 16.3M | listed |
| 9 | `@intercom/messenger-js-sdk` | 12.9M | listed |
| 10 | `mixpanel` | 8.6M | listed |

Below the cut (10): `@amplitude/analytics-node` 6.9M, `@fullstory/browser` 5.4M, `logrocket` 5.3M, `react-ga4` 4.0M, `analytics-node` 3.3M, `launchdarkly-node-server-sdk` 2.4M, `@rudderstack/rudder-sdk-node` 1.5M, `@hotjar/browser` 1.1M, `rudder-sdk-js` 384k, `heap-api` 0k.

### sensitive-action

| # | Library | Downloads | Round one |
| --- | --- | --- | --- |
| 1 | `@aws-sdk/client-s3` | 328.9M | modeled |
| 2 | `@anthropic-ai/sdk` | 313.8M | modeled |
| 3 | `openai` | 263.2M | modeled |
| 4 | `nodemailer` | 170.6M | modeled |
| 5 | `stripe` | 147.9M | modeled |
| 6 | `@aws-sdk/client-sts` | 126.6M | listed |
| 7 | `@google-cloud/storage` | 122.8M | listed |
| 8 | `@octokit/rest` | 116.6M | listed |
| 9 | `@slack/web-api` | 86.6M | listed |
| 10 | `@aws-sdk/client-lambda` | 81.7M | listed |

Below the cut (15): `resend` 76.0M, `@azure/storage-blob` 67.5M, `bullmq` 59.8M, `twilio` 41.3M, `@sendgrid/mail` 29.2M, `@aws-sdk/client-iam` 27.3M, `@aws-sdk/client-ses` 26.0M, `kafkajs` 22.6M, `amqplib` 19.0M, `octokit` 17.1M, `bull` 8.9M, `postmark` 7.3M, `mailgun.js` 6.7M, `braintree` 1.0M, `paypal-rest-sdk` 212k.

## PyPI

Platform built-ins, always in scope:

- `crypto`: `ssl`, `hashlib (out of scope marker)`, `hmac (out of scope marker)`
- `sql`: `sqlite3`
- `command`: `subprocess`, `os.system/os.popen/os.exec*`
- `path`: `open`, `os`, `pathlib`, `shutil`, `zipfile`, `tarfile`
- `http-client`: `urllib.request`, `http.client`
- `code-eval`: `eval`, `exec`, `compile`
- `deserialize`: `pickle`, `marshal`, `shelve`
- `log`: `logging`, `print`

### crypto

| # | Library | Downloads | Round one |
| --- | --- | --- | --- |
| 1 | `cryptography` | 1387.0M | listed |
| 2 | `pyjwt` | 762.3M | listed |
| 3 | `google-auth` | 448.2M | listed |
| 4 | `oauthlib` | 265.1M | listed |
| 5 | `itsdangerous` | 216.1M | listed |
| 6 | `rsa` | 188.1M | listed |
| 7 | `pyopenssl` | 180.4M | listed |
| 8 | `bcrypt` | 174.2M | listed |
| 9 | `pynacl` | 169.6M | listed |
| 10 | `authlib` | 161.4M | listed |

Below the cut (32): `asn1crypto` 139.8M, `paramiko` 111.5M, `pycryptodome` 87.3M, `pycryptodomex` 56.4M, `ecdsa` 41.9M, `passlib` 33.2M, `python-jose` 30.4M, `jwcrypto` 19.1M, `oscrypto` 18.5M, `asyncssh` 17.6M, `webauthn` 13.7M, `python-gnupg` 13.3M, `xmlsec` 9.7M, `pgpy` 8.6M, `python3-saml` 7.8M, `eth-keys` 6.6M, `eth-account` 6.5M, `securesystemslib` 4.0M, `signxml` 3.9M, `tuf` 3.8M, `fido2` 3.7M, `sigstore` 3.4M, `coincurve` 3.0M, `josepy` 2.8M, `pysaml2` 2.7M, `acme` 2.6M, `certvalidator` 565k, `pqcrypto` 399k, `m2crypto` 309k, `tlslite-ng` 197k, `liboqs-python` 56k, `ed25519` 52k.

### kms

| # | Library | Downloads | Round one |
| --- | --- | --- | --- |
| 1 | `boto3` | 2429.3M | listed |
| 2 | `google-cloud-secret-manager` | 59.5M | listed |
| 3 | `azure-keyvault-secrets` | 44.3M | listed |
| 4 | `hvac` | 23.0M | listed |
| 5 | `azure-keyvault-keys` | 20.8M | listed |
| 6 | `google-cloud-kms` | 15.5M | listed |
| 7 | `aws-encryption-sdk` | 5.3M | listed |

### sql

| # | Library | Downloads | Round one |
| --- | --- | --- | --- |
| 1 | `pandas` | 722.0M | listed |
| 2 | `sqlalchemy` | 441.7M | listed |
| 3 | `psycopg` | 238.0M | listed |
| 4 | `psycopg2-binary` | 236.7M | listed |
| 5 | `google-cloud-bigquery` | 163.6M | listed |
| 6 | `asyncpg` | 155.2M | listed |
| 7 | `snowflake-connector-python` | 106.1M | listed |
| 8 | `duckdb` | 99.7M | listed |
| 9 | `pymysql` | 84.5M | listed |
| 10 | `aiosqlite` | 82.7M | listed |

Below the cut (20): `psycopg2` 62.8M, `redshift-connector` 57.8M, `django` 52.7M, `peewee` 41.1M, `pymssql` 38.1M, `clickhouse-connect` 34.0M, `pyodbc` 30.7M, `sqlmodel` 29.4M, `mysql-connector-python` 25.0M, `oracledb` 20.8M, `trino` 16.6M, `mysqlclient` 13.7M, `clickhouse-driver` 12.6M, `aiomysql` 10.5M, `pyhive` 5.7M, `cx-oracle` 3.2M, `pony` 970k, `tortoise-orm` 692k, `databases` 674k, `records` 364k.

### nosql

| # | Library | Downloads | Round one |
| --- | --- | --- | --- |
| 1 | `boto3` | 2429.3M | listed |
| 2 | `redis` | 260.5M | listed |
| 3 | `pymongo` | 76.7M | listed |
| 4 | `google-cloud-firestore` | 36.9M | listed |
| 5 | `elasticsearch` | 36.0M | listed |
| 6 | `neo4j` | 15.3M | listed |
| 7 | `motor` | 9.5M | listed |
| 8 | `cassandra-driver` | 2.4M | listed |
| 9 | `mongoengine` | 1.8M | listed |
| 10 | `couchbase` | 469k | listed |

### command

| # | Library | Downloads | Round one |
| --- | --- | --- | --- |
| 1 | `psutil` | 415.0M | listed |
| 2 | `docker` | 157.2M | listed |
| 3 | `gitpython` | 144.1M | listed |
| 4 | `ptyprocess` | 142.9M | listed |
| 5 | `pexpect` | 136.7M | listed |
| 6 | `paramiko` | 111.5M | listed |
| 7 | `invoke` | 75.2M | listed |
| 8 | `plumbum` | 9.0M | listed |
| 9 | `fabric` | 8.1M | listed |
| 10 | `sh` | 6.9M | listed |

Below the cut (4): `ansible-runner` 1.7M, `sarge` 231k, `delegator-py` 77k, `envoy` 30k.

### command-sanitizer

| # | Library | Downloads | Round one |
| --- | --- | --- | --- |
| 1 | `shellescape` | 1.3M | listed |

### path

| # | Library | Downloads | Round one |
| --- | --- | --- | --- |
| 1 | `boto3` | 2429.3M | listed |
| 2 | `starlette` | 740.8M | listed |
| 3 | `fsspec` | 593.1M | listed |
| 4 | `werkzeug` | 250.2M | listed |
| 5 | `flask` | 179.1M | listed |
| 6 | `aiofiles` | 137.9M | listed |
| 7 | `smart-open` | 61.2M | listed |
| 8 | `django` | 52.7M | listed |
| 9 | `send2trash` | 36.6M | listed |
| 10 | `pathvalidate` | 18.7M | listed |

Below the cut (4): `py7zr` 11.9M, `rarfile` 3.0M, `patool` 944k, `pyunpack` 171k.

### path-sanitizer

| # | Library | Downloads | Round one |
| --- | --- | --- | --- |
| 1 | `werkzeug` | 250.2M | listed |
| 2 | `pathvalidate` | 18.7M | listed |
| 3 | `sanitize-filename` | 302k | listed |

### http-client

| # | Library | Downloads | Round one |
| --- | --- | --- | --- |
| 1 | `urllib3` | 1595.4M | listed |
| 2 | `requests` | 1490.3M | listed |
| 3 | `httpx` | 864.3M | listed |
| 4 | `httpcore` | 844.6M | listed |
| 5 | `aiohttp` | 570.1M | listed |
| 6 | `websockets` | 564.3M | listed |
| 7 | `beautifulsoup4` | 328.9M | listed |
| 8 | `requests-toolbelt` | 225.3M | listed |
| 9 | `websocket-client` | 178.3M | listed |
| 10 | `playwright` | 143.4M | listed |

Below the cut (9): `httplib2` 127.7M, `tornado` 127.0M, `selenium` 27.9M, `pycurl` 5.1M, `requests-futures` 4.2M, `scrapy` 2.9M, `grequests` 272k, `treq` 210k, `mechanize` 203k.

### http-client-sanitizer

| # | Library | Downloads | Round one |
| --- | --- | --- | --- |
| 1 | `validators` | 26.0M | listed |
| 2 | `ipaddress` | 3.3M | listed |
| 3 | `advocate` | 175k | listed |

No statistics (not on the registry, or the request failed): `ssrf-protect`.

### html

| # | Library | Downloads | Round one |
| --- | --- | --- | --- |
| 1 | `markupsafe` | 853.3M | listed |
| 2 | `jinja2` | 709.4M | listed |
| 3 | `lxml` | 442.7M | listed |
| 4 | `mako` | 248.0M | listed |
| 5 | `flask` | 179.1M | listed |
| 6 | `tornado` | 127.0M | listed |
| 7 | `markdown` | 125.8M | listed |
| 8 | `bleach` | 74.6M | listed |
| 9 | `mistune` | 74.4M | listed |
| 10 | `django` | 52.7M | listed |

Below the cut (4): `nh3` 45.9M, `html-sanitizer` 605k, `chameleon` 235k, `genshi` 200k.

### code-eval

| # | Library | Downloads | Round one |
| --- | --- | --- | --- |
| 1 | `pyyaml` | 1365.4M | listed |
| 2 | `numpy` | 1163.9M | listed |
| 3 | `jinja2` | 709.4M | listed |
| 4 | `lxml` | 442.7M | listed |
| 5 | `defusedxml` | 307.9M | listed |
| 6 | `cloudpickle` | 237.8M | listed |
| 7 | `joblib` | 214.3M | listed |
| 8 | `ruamel-yaml` | 184.8M | listed |
| 9 | `sympy` | 181.4M | listed |
| 10 | `dill` | 155.3M | listed |

Below the cut (6): `xmltodict` 118.0M, `torch` 55.3M, `jsonpickle` 16.9M, `numexpr` 14.2M, `simpleeval` 12.0M, `asteval` 7.7M.

### auth

| # | Library | Downloads | Round one |
| --- | --- | --- | --- |
| 1 | `pyjwt` | 762.3M | listed |
| 2 | `starlette` | 740.8M | listed |
| 3 | `fastapi` | 568.1M | listed |
| 4 | `authlib` | 161.4M | listed |
| 5 | `tornado` | 127.0M | listed |
| 6 | `django` | 52.7M | listed |
| 7 | `python-jose` | 30.4M | listed |
| 8 | `djangorestframework` | 30.3M | listed |
| 9 | `flask-login` | 18.7M | listed |
| 10 | `flask-wtf` | 9.3M | listed |

Below the cut (15): `djangorestframework-simplejwt` 8.3M, `django-allauth` 7.1M, `social-auth-app-django` 5.3M, `flask-jwt-extended` 5.0M, `python-keycloak` 4.1M, `casbin` 4.0M, `pyramid` 1.5M, `fastapi-users` 1.4M, `flask-httpauth` 1.4M, `django-guardian` 1.1M, `django-rest-knox` 936k, `okta-jwt-verifier` 461k, `flask-principal` 350k, `flask-security-too` 333k, `oso` 17k.

### session-cookie

| # | Library | Downloads | Round one |
| --- | --- | --- | --- |
| 1 | `starlette` | 740.8M | listed |
| 2 | `itsdangerous` | 216.1M | listed |
| 3 | `flask` | 179.1M | listed |
| 4 | `django` | 52.7M | listed |
| 5 | `flask-session` | 4.9M | listed |
| 6 | `starsessions` | 509k | listed |
| 7 | `beaker` | 252k | listed |
| 8 | `aiohttp-session` | 163k | listed |

### tls-config

| # | Library | Downloads | Round one |
| --- | --- | --- | --- |
| 1 | `urllib3` | 1595.4M | listed |
| 2 | `requests` | 1490.3M | listed |
| 3 | `httpx` | 864.3M | listed |
| 4 | `starlette` | 740.8M | listed |
| 5 | `aiohttp` | 570.1M | listed |
| 6 | `fastapi` | 568.1M | listed |
| 7 | `flask-cors` | 53.7M | listed |
| 8 | `django-cors-headers` | 23.3M | listed |
| 9 | `django-csp` | 4.9M | listed |
| 10 | `secure` | 2.0M | listed |

Below the cut (1): `flask-talisman` 1.7M.

### log

| # | Library | Downloads | Round one |
| --- | --- | --- | --- |
| 1 | `opentelemetry-api` | 758.0M | listed |
| 2 | `rich` | 605.5M | listed |
| 3 | `sentry-sdk` | 154.9M | listed |
| 4 | `structlog` | 134.1M | listed |
| 5 | `python-json-logger` | 105.6M | listed |
| 6 | `loguru` | 94.6M | listed |
| 7 | `colorlog` | 48.7M | listed |
| 8 | `ddtrace` | 46.9M | listed |
| 9 | `newrelic` | 4.3M | listed |
| 10 | `logbook` | 3.4M | listed |

Below the cut (3): `rollbar` 962k, `bugsnag` 667k, `eliot` 60k.

### analytics

| # | Library | Downloads | Round one |
| --- | --- | --- | --- |
| 1 | `datadog` | 56.8M | listed |
| 2 | `posthog` | 50.1M | listed |
| 3 | `launchdarkly-server-sdk` | 12.4M | listed |
| 4 | `amplitude-analytics` | 10.8M | listed |
| 5 | `statsd` | 9.1M | listed |
| 6 | `mixpanel` | 7.8M | listed |
| 7 | `segment-analytics-python` | 4.7M | listed |
| 8 | `rudder-sdk-python` | 594k | listed |

### sensitive-action

| # | Library | Downloads | Round one |
| --- | --- | --- | --- |
| 1 | `boto3` | 2429.3M | listed |
| 2 | `openai` | 398.2M | listed |
| 3 | `anthropic` | 217.2M | listed |
| 4 | `google-cloud-storage` | 167.3M | listed |
| 5 | `azure-storage-blob` | 111.9M | listed |
| 6 | `slack-sdk` | 94.9M | listed |
| 7 | `kombu` | 58.5M | listed |
| 8 | `celery` | 55.5M | listed |
| 9 | `django` | 52.7M | listed |
| 10 | `stripe` | 52.5M | listed |

Below the cut (13): `confluent-kafka` 47.3M, `pygithub` 44.4M, `twilio` 25.2M, `sendgrid` 24.2M, `kafka-python` 18.4M, `resend` 15.0M, `pika` 14.8M, `braintree` 2.2M, `paypalrestsdk` 1.3M, `flask-mail` 1.3M, `postmarker` 1.2M, `yagmail` 235k, `mailgun` 196k.

## crates.io

Platform built-ins, always in scope:

- `command`: `std::process`
- `path`: `std::fs`, `std::path`
- `log`: `println!/eprintln!`

### crypto

| # | Library | Downloads | Round one |
| --- | --- | --- | --- |
| 1 | `rustls` | 322.0M | modeled |
| 2 | `rustls-webpki` | 312.6M | modeled |
| 3 | `tokio-rustls` | 275.3M | modeled |
| 4 | `ring` | 265.5M | modeled |
| 5 | `hyper-rustls` | 257.1M | modeled |
| 6 | `signature` | 183.0M | modeled |
| 7 | `spki` | 172.6M | modeled |
| 8 | `pkcs8` | 157.0M | modeled |
| 9 | `aws-lc-rs` | 139.5M | modeled |
| 10 | `curve25519-dalek` | 122.5M | modeled |

Below the cut (54): `sec1` 105.6M, `elliptic-curve` 105.3M, `ecdsa` 102.1M, `ed25519` 101.3M, `ed25519-dalek` 100.8M, `openssl` 95.4M, `rustls-pemfile` 93.3M, `p256` 90.4M, `x509-parser` 84.7M, `jsonwebtoken` 84.6M, `rsa` 81.8M, `pkcs1` 80.9M, `native-tls` 78.7M, `rcgen` 72.7M, `tokio-native-tls` 65.8M, `aws-sigv4` 60.0M, `p384` 51.3M, `x25519-dalek` 42.2M, `x509-cert` 34.9M, `secp256k1` 29.8M, `k256` 28.1M, `oauth2` 21.6M, `p521` 18.7M, `hpke` 15.2M, `ml-kem` 13.8M, `minisign-verify` 12.9M, `ssh-key` 10.6M, `webpki` 9.9M, `crypto_box` 7.6M, `snow` 7.1M, `ed25519-compact` 7.1M, `openidconnect` 6.7M, `russh` 5.8M, `jwt` 5.4M, `age` 5.1M, `ml-dsa` 4.9M, `webauthn-rs` 4.2M, `libp2p-identity` 4.0M, `dsa` 3.8M, `pgp` 2.6M, `minisign` 2.2M, `orion` 1.9M, `boring` 1.6M, `jwt-simple` 1.6M, `libsodium-sys` 1.1M, `tough` 1.1M, `sodiumoxide` 1.1M, `josekit` 810k, `biscuit` 604k, `sigstore` 421k, `sequoia-openpgp` 392k, `dryoc` 126k, `frank_jwt` 35k, `pqcrypto` 27k.

### kms

| # | Library | Downloads | Round one |
| --- | --- | --- | --- |
| 1 | `aws-sdk-kms` | 12.8M | listed |
| 2 | `aws-sdk-secretsmanager` | 10.7M | listed |
| 3 | `vaultrs` | 3.8M | listed |
| 4 | `azure_security_keyvault_keys` | 1.1M | listed |
| 5 | `google-cloud-kms` | 239k | listed |
| 6 | `azure_security_keyvault` | 72k | listed |

### sql

| # | Library | Downloads | Round one |
| --- | --- | --- | --- |
| 1 | `rusqlite` | 75.0M | listed |
| 2 | `sqlx` | 66.1M | listed |
| 3 | `tokio-postgres` | 31.9M | listed |
| 4 | `diesel` | 14.2M | listed |
| 5 | `deadpool-postgres` | 10.0M | listed |
| 6 | `sea-query` | 8.1M | listed |
| 7 | `postgres` | 6.9M | listed |
| 8 | `sea-orm` | 6.8M | listed |
| 9 | `clickhouse` | 6.5M | listed |
| 10 | `refinery` | 4.1M | listed |

Below the cut (10): `duckdb` 3.2M, `mysql_async` 2.2M, `bb8-postgres` 2.2M, `tiberius` 1.3M, `oracle` 1.1M, `mysql` 1.0M, `libsql` 858k, `r2d2_postgres` 505k, `sqlite` 364k, `cornucopia` 108k.

### nosql

| # | Library | Downloads | Round one |
| --- | --- | --- | --- |
| 1 | `redis` | 41.1M | listed |
| 2 | `rocksdb` | 8.6M | listed |
| 3 | `aws-sdk-dynamodb` | 8.5M | listed |
| 4 | `mongodb` | 5.3M | listed |
| 5 | `scylla` | 4.2M | listed |
| 6 | `fred` | 3.7M | listed |
| 7 | `sled` | 3.6M | listed |
| 8 | `elasticsearch` | 2.8M | listed |
| 9 | `neo4rs` | 438k | listed |

### command

| # | Library | Downloads | Round one |
| --- | --- | --- | --- |
| 1 | `tokio` | 349.2M | listed |
| 2 | `which` | 94.2M | listed |
| 3 | `shell-words` | 52.9M | listed |
| 4 | `async-process` | 49.9M | listed |
| 5 | `bollard` | 25.2M | listed |
| 6 | `assert_cmd` | 22.5M | listed |
| 7 | `portable-pty` | 20.3M | listed |
| 8 | `git2` | 20.2M | listed |
| 9 | `duct` | 9.7M | listed |
| 10 | `xshell` | 3.8M | listed |

Below the cut (5): `subprocess` 3.0M, `command-group` 1.6M, `cmd_lib` 510k, `run_script` 358k, `execute` 166k.

### command-sanitizer

| # | Library | Downloads | Round one |
| --- | --- | --- | --- |
| 1 | `shlex` | 421.1M | listed |
| 2 | `shell-words` | 52.9M | listed |
| 3 | `shell-escape` | 7.8M | listed |

Below the cut (1): `shell-quote` 1.8M.

### path

| # | Library | Downloads | Round one |
| --- | --- | --- | --- |
| 1 | `tokio` | 349.2M | listed |
| 2 | `tempfile` | 289.8M | listed |
| 3 | `flate2` | 271.1M | listed |
| 4 | `tower-http` | 256.1M | listed |
| 5 | `walkdir` | 236.8M | listed |
| 6 | `glob` | 194.0M | listed |
| 7 | `fs_extra` | 137.5M | listed |
| 8 | `zip` | 119.2M | listed |
| 9 | `camino` | 97.4M | listed |
| 10 | `tar` | 91.9M | listed |

Below the cut (11): `ignore` 61.7M, `fs-err` 43.6M, `include_dir` 24.4M, `rust-embed` 23.9M, `cap-std` 20.6M, `async-fs` 20.4M, `async-std` 12.0M, `remove_dir_all` 11.9M, `path-clean` 9.8M, `actix-files` 1.8M, `sevenz-rust` 332k.

### path-sanitizer

| # | Library | Downloads | Round one |
| --- | --- | --- | --- |
| 1 | `pathdiff` | 53.9M | listed |
| 2 | `cap-std` | 20.6M | listed |
| 3 | `path-clean` | 9.8M | listed |

Below the cut (4): `path-absolutize` 5.3M, `sanitize-filename` 3.5M, `soft-canonicalize` 115k, `safe-path` 96k.

### http-client

| # | Library | Downloads | Round one |
| --- | --- | --- | --- |
| 1 | `hyper` | 325.5M | listed |
| 2 | `reqwest` | 301.3M | listed |
| 3 | `hyper-util` | 252.3M | listed |
| 4 | `tungstenite` | 147.9M | listed |
| 5 | `tokio-tungstenite` | 133.5M | listed |
| 6 | `ureq` | 101.1M | listed |
| 7 | `reqwest-middleware` | 27.2M | listed |
| 8 | `attohttpc` | 8.3M | listed |
| 9 | `curl` | 6.7M | listed |
| 10 | `octocrab` | 3.6M | listed |

Below the cut (8): `minreq` 1.6M, `isahc` 1.3M, `awc` 1.2M, `headless_chrome` 647k, `fantoccini` 616k, `surf` 438k, `http-req` 101k, `chttp` 2k.

### http-client-sanitizer

| # | Library | Downloads | Round one |
| --- | --- | --- | --- |
| 1 | `url` | 304.8M | listed |
| 2 | `ipnet` | 242.7M | listed |
| 3 | `ipnetwork` | 24.0M | listed |

Below the cut (1): `addr` 2.3M.

### html

| # | Library | Downloads | Round one |
| --- | --- | --- | --- |
| 1 | `pulldown-cmark` | 84.0M | listed |
| 2 | `askama` | 20.0M | listed |
| 3 | `handlebars` | 19.8M | listed |
| 4 | `minijinja` | 18.3M | listed |
| 5 | `html-escape` | 17.1M | listed |
| 6 | `ammonia` | 9.3M | listed |
| 7 | `tera` | 8.3M | listed |
| 8 | `htmlescape` | 7.4M | listed |
| 9 | `comrak` | 4.0M | listed |
| 10 | `maud` | 3.1M | listed |

Below the cut (6): `v_htmlescape` 3.0M, `leptos` 2.3M, `yew` 484k, `sailfish` 122k, `horrorshow` 46k, `markup` 13k.

### code-eval

| # | Library | Downloads | Round one |
| --- | --- | --- | --- |
| 1 | `serde_json` | 492.6M | listed |
| 2 | `quick-xml` | 205.6M | listed |
| 3 | `libloading` | 183.1M | listed |
| 4 | `serde_yaml` | 103.1M | listed |
| 5 | `ciborium` | 95.8M | listed |
| 6 | `bincode` | 90.3M | listed |
| 7 | `roxmltree` | 52.8M | listed |
| 8 | `postcard` | 50.7M | listed |
| 9 | `xml-rs` | 36.2M | listed |
| 10 | `rmp-serde` | 35.6M | listed |

Below the cut (6): `ron` 25.7M, `wasmtime` 14.6M, `rhai` 5.3M, `mlua` 3.3M, `serde-pickle` 2.7M, `rlua` 39k.

### auth

| # | Library | Downloads | Round one |
| --- | --- | --- | --- |
| 1 | `tower-http` | 256.1M | listed |
| 2 | `jsonwebtoken` | 84.6M | listed |
| 3 | `cookie` | 81.8M | listed |
| 4 | `password-hash` | 54.6M | listed |
| 5 | `argon2` | 36.7M | listed |
| 6 | `oauth2` | 21.6M | listed |
| 7 | `axum-extra` | 17.8M | listed |
| 8 | `bcrypt` | 9.6M | listed |
| 9 | `openidconnect` | 6.7M | listed |
| 10 | `tower-cookies` | 2.3M | listed |

Below the cut (14): `rocket` 2.3M, `biscuit-auth` 2.0M, `tower-sessions` 1.7M, `casbin` 1.4M, `axum-login` 780k, `jwt-authorizer` 780k, `actix-web-httpauth` 647k, `actix-session` 422k, `axum-auth` 309k, `actix-identity` 201k, `axum-jwt-auth` 119k, `oso` 89k, `actix-web-grants` 84k, `axum_session_auth` 27k.

### session-cookie

| # | Library | Downloads | Round one |
| --- | --- | --- | --- |
| 1 | `cookie` | 81.8M | listed |
| 2 | `axum-extra` | 17.8M | listed |
| 3 | `tower-cookies` | 2.3M | listed |
| 4 | `tower-sessions` | 1.7M | listed |
| 5 | `actix-session` | 422k | listed |
| 6 | `async-session` | 277k | listed |
| 7 | `axum-sessions` | 10k | listed |

### tls-config

| # | Library | Downloads | Round one |
| --- | --- | --- | --- |
| 1 | `rustls` | 322.0M | listed |
| 2 | `reqwest` | 301.3M | listed |
| 3 | `tokio-rustls` | 275.3M | listed |
| 4 | `hyper-rustls` | 257.1M | listed |
| 5 | `tower-http` | 256.1M | listed |
| 6 | `openssl` | 95.4M | listed |
| 7 | `native-tls` | 78.7M | listed |
| 8 | `hyper-tls` | 74.0M | listed |
| 9 | `actix-cors` | 4.8M | listed |
| 10 | `rocket_cors` | 104k | listed |

### log

| # | Library | Downloads | Round one |
| --- | --- | --- | --- |
| 1 | `log` | 447.8M | listed |
| 2 | `tracing` | 315.7M | listed |
| 3 | `tracing-subscriber` | 220.5M | listed |
| 4 | `env_logger` | 108.0M | listed |
| 5 | `defmt` | 103.8M | listed |
| 6 | `opentelemetry` | 101.0M | listed |
| 7 | `sentry` | 21.8M | listed |
| 8 | `fern` | 12.6M | listed |
| 9 | `slog` | 9.9M | listed |
| 10 | `flexi_logger` | 5.7M | listed |

Below the cut (4): `simplelog` 4.6M, `pretty_env_logger` 3.0M, `log4rs` 2.5M, `femme` 547k.

### analytics

| # | Library | Downloads | Round one |
| --- | --- | --- | --- |
| 1 | `metrics` | 34.0M | listed |
| 2 | `cadence` | 10.0M | listed |
| 3 | `posthog-rs` | 2.0M | listed |
| 4 | `dogstatsd` | 1.0M | listed |
| 5 | `segment` | 280k | listed |
| 6 | `statsd` | 16k | listed |
| 7 | `amplitude` | 0k | listed |
| 8 | `mixpanel` | 0k | listed |

### sensitive-action

| # | Library | Downloads | Round one |
| --- | --- | --- | --- |
| 1 | `aws-sdk-sts` | 54.1M | listed |
| 2 | `aws-sdk-s3` | 36.6M | listed |
| 3 | `google-cloud-storage` | 13.6M | listed |
| 4 | `rdkafka` | 11.0M | listed |
| 5 | `lettre` | 10.5M | listed |
| 6 | `async-openai` | 4.0M | listed |
| 7 | `octocrab` | 3.6M | listed |
| 8 | `aws-sdk-lambda` | 2.9M | listed |
| 9 | `lapin` | 2.6M | listed |
| 10 | `aws-sdk-iam` | 2.1M | listed |

Below the cut (6): `azure_storage_blobs` 2.1M, `async-stripe` 931k, `aws-sdk-ses` 356k, `sendgrid` 147k, `twilio` 74k, `stripe-rust` 0k.
