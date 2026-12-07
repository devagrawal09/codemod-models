# Security models: library list (round two)

Downloads were fetched 2026-12-04 and direct dependents 2026-12-04, from public registry APIs (only package names were sent):

| Ecosystem | Downloads | Direct dependents |
| --- | --- | --- |
| npm | `api.npmjs.org/downloads/point/last-month/<name>` | `registry.npmjs.org/-/v1/search`, the `dependents` of the exact match: packages on the registry that declare it |
| PyPI | `pypistats.org/api/packages/<name>/recent` (last month) | `api.deps.dev/v3alpha`, `directDependentCount` of the package's default version. PyPI has no dependents API, so this counts dependents of one version only |
| crates.io | `crates.io/api/v1/crates/<name>` (`recent_downloads`, 90 days) | `crates.io/api/v1/crates/<name>/reverse_dependencies` (`meta.total`): crates that declare it, any version |

This file was committed before any round-two evaluation repository was chosen. It is generated: `data/candidates.json`
holds the candidate pools (unchanged from round one), `data/usage.json` and `data/dependents.json` hold the numbers,
and `data/make-libraries.mjs` wrote this file and `data/tiers.json`. Round one's list (downloads only) is this file at
commit `cd07954`; `tiers.json` also holds it, and each pool below says what changed.

## The rule

1. **Pools.** One candidate pool per ecosystem and concept (`data/candidates.json`). A library may sit in several pools.
2. **Two ranks per pool.** Each library is ranked in its pool by downloads and by direct dependents (1 is the most;
   equal numbers share a rank; a library with no dependents count ranks as zero dependents).
3. **Score** = (2 × dependents rank + 1 × downloads rank) / 3. Lower is better. Direct dependents count
   twice as much as downloads, because downloads also count every transitive install. Ties break by dependents rank,
   then by name.
4. **Tier 1** is the 10 best scores of each pool (3 for the sanitizer pools). Nothing else decides: not whether a test
   repository uses a library, and not how easy it is to model.
5. **Platform built-ins** have no counts and are always in scope.
6. **Round two models** tier 1 of npm for the concepts its three workflows need: all 10 for `crypto`, `kms`, `sql`, `auth`
   and `nosql`; the top 5 for `command`, `path`, `http-client`, `sensitive-action`, `session-cookie`, `tls-config` and `log`
   (the last three because their middleware runs before routes, so an auth audit must know it is not a guard); the top 3 of
   the sanitizer pools; and tier 1 of crates.io `crypto`. For 2.1's Python pass, tier 1 and tier 2 of PyPI `crypto`
   are modeled too, plus the first four PyPI `tls-config` clients for 2.1 (not blind). The PyPI and crates.io `kms`
   pools below also model SDKs that expose asymmetric operations; generic secret storage remains out of scope.
7. A tier-1 library with no API of its pool's concept still gets a model that says so.
8. A library below the cut is not modeled, whatever a test repository uses. A workflow lists an import of one as
   `not modeled`; it never reports it as safe. Models written in round one for libraries that left the cut stay in
   the repository and are no longer imported by a workflow.
9. The list changes only by re-running the fetches and applying this rule again. Every change is a commit to this file.
10. **Exceptions.** Dev may approve a model for a library below the cut. Each one is listed under "Dev-approved
    exceptions" at the end, with the reason. It does not move the cut, and every score that depends on it is marked
    as not blind.
11. **Tier 2 (2.1 PQC).** Dev raised the tiers for Codemod 2.1, whose scope is the PQC audit: the npm, PyPI and crates.io
    `crypto` pools get a tier 2, a list Dev wrote (rule 9 does not produce it). npm tier 2 is the libraries below the cut
    in score order from `elliptic` to `jsrsasign`, skipping some (each pool says which). crates.io tier 2 is the crates
    the audit miss classification named (`rcgen`, already tier 1, `rsa`, `opaque-ke`, `webauthn-rs`, `russh`), the
    RustCrypto post-quantum crates `ml-kem` and `ml-dsa`, the next crates below the cut, and `wasefire` (not in the pool; OpenSK, added after that classification). Dev raised it after round
    two was scored and after reading that classification (63% of PQC misses had no library model), so a score that
    depends on a tier-2 model is not blind. Each pool lists tier 2 with what is modeled now. The Rust crypto
    section also lists unranked PQC transport coverage additions; the same not-blind rule applies to them.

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

| # | Library | Dependents (rank) | Downloads (rank) | Score | Round two |
| --- | --- | --- | --- | --- | --- |
| 1 | `jsonwebtoken` | 37k (1) | 359.0M (6) | 2.67 | modeled |
| 2 | `jose` | 8k (5) | 1023.9M (1) | 3.67 | modeled |
| 3 | `crypto-js` | 13k (4) | 118.9M (11) | 6.33 | modeled |
| 4 | `tweetnacl` | 4k (8) | 222.0M (8) | 8.00 | modeled |
| 5 | `google-auth-library` | 3k (11) | 616.7M (2) | 8.00 | modeled |
| 6 | `jwt-decode` | 6k (7) | 112.8M (13) | 9.00 | modeled |
| 7 | `@noble/curves` | 4k (9) | 215.5M (9) | 9.00 | modeled |
| 8 | `node-forge` | 4k (10) | 239.0M (7) | 9.00 | modeled |
| 9 | `viem` | 17k (3) | 43.4M (28) | 11.33 | modeled |
| 10 | `ethers` | 17k (2) | 21.4M (35) | 13.00 | modeled |

Against round one: entered `crypto-js`, `jwt-decode`, `viem`, `ethers`; left `jws`, `jwa`, `ecdsa-sig-formatter`, `asn1.js`.

Below the cut (45): `elliptic` 15.0, `ssh2` 15.0, `jwks-rsa` 16.0, `@solana/web3.js` 16.3, `openid-client` 16.7, `selfsigned` 19.0, `passport-jwt` 20.7, `asn1.js` 20.7, `jws` 22.3, `secp256k1` 22.7, `@noble/ed25519` 23.3, `@nestjs/jwt` 23.7, `web-push` 24.0, `sshpk` 24.0, `node-rsa` 24.7, `libsodium-wrappers` 25.7, `oauth4webapi` 27.3, `@simplewebauthn/server` 27.7, `@peculiar/x509` 29.0, `ecdsa-sig-formatter` 29.0, `xml-crypto` 29.3, `jwa` 29.3, `express-jwt` 30.7, `@noble/secp256k1` 30.7, `pkijs` 31.3, `@noble/post-quantum` 34.3, `openpgp` 34.3, `@peculiar/webcrypto` 34.7, `@octokit/auth-app` 36.3, `node-jose` 37.3, `pem` 37.7, `jsrsasign` 38.7, `sigstore` 38.7, `@sigstore/verify` 41.7, `tuf-js` 42.3, `samlify` 44.3, `age-encryption` 45.0, `acme-client` 46.3, `@node-saml/node-saml` 46.7, `@aws-crypto/client-node` 47.7, `eccrypto` 48.0, `passport-saml` 51.7, `fido2-lib` 53.3, `hpke-js` 53.3, `paseto` 53.7.

Tier 2 (rule 11, Codemod 2.1 PQC):

| Library | Pool rank | Score | 2.1 |
| --- | --- | --- | --- |
| `elliptic` | 11 | 15.00 | modeled: `elliptic-6` (6.6.1) |
| `ssh2` | 12 | 15.00 | modeled: `ssh2-1` (1.17.0; no post-quantum kex in its defaults) |
| `jwks-rsa` | 13 | 16.00 | modeled: `jwks-rsa-3` (3.2.2), `jwks-rsa-4` (4.1.0) |
| `openid-client` | 15 | 16.67 | modeled: `openid-client-6` (6.9.1; 5.x not modeled) |
| `selfsigned` | 16 | 19.00 | modeled: `selfsigned-2` (2.4.1; RSA 1024 default), `selfsigned-5` (5.5.0; RSA 2048 default) |
| `jws` | 19 | 22.33 | modeled: `jws-4` (round one, verified for 2.1 against 4.0.1) |
| `secp256k1` | 20 | 22.67 | modeled: `secp256k1-4` (4.0.5), `secp256k1-5` (5.0.2) |
| `@noble/ed25519` | 21 | 23.33 | modeled: `noble-ed25519-3` (3.2.0) |
| `@nestjs/jwt` | 22 | 23.67 | modeled: `nestjs-jwt-11` (11.0.2), `nestjs-jwt-12` (12.0.5) |
| `web-push` | 23 | 24.00 | modeled: `web-push-3` (3.6.7), `web-push-4` (4.0.0) |
| `sshpk` | 24 | 24.00 | modeled: `sshpk-1` (1.18.0) |
| `node-rsa` | 25 | 24.67 | modeled: `node-rsa-1` (1.1.1), `node-rsa-2` (2.1.0) |
| `libsodium-wrappers` | 26 | 25.67 | modeled: `libsodium-wrappers-0.7` (0.7.16), `libsodium-wrappers-0.8` (0.8.4; ML-KEM-768 and X-Wing KEMs, PQ-safe) |
| `@simplewebauthn/server` | 28 | 27.67 | modeled: `simplewebauthn-server-13` (13.3.3), `simplewebauthn-server-14` (14.1.0; ML-DSA-44 first when supported) |
| `@peculiar/x509` | 29 | 29.00 | modeled: `peculiar-x509-1` (1.14.3), `peculiar-x509-3` (3.1.0; ML-DSA and SLH-DSA) |
| `xml-crypto` | 31 | 29.33 | modeled: `xml-crypto-6` (6.4.0) |
| `node-jose` | 40 | 37.33 | modeled: `node-jose-2` (2.2.0) |
| `openpgp` | 37 | 34.33 | modeled: `openpgp-6` (6.3.3; 5.x not modeled) |
| `jsrsasign` | 42 | 38.67 | modeled: `jsrsasign-11` (11.1.5) |
| `@noble/post-quantum` | 36 | 34.33 | modeled: `noble-post-quantum-0.5` (0.5.4), `noble-post-quantum-0.7` (0.7.1): ML-KEM, ML-DSA, SLH-DSA, FN-DSA and ML-KEM hybrids, all PQ-safe |
| `@solana/web3.js` | 14 | 16.33 | modeled: `solana-web3.js-3` (3.2.1; Ed25519, 32-byte seed) |
| `passport-jwt` | 17 | 20.67 | modeled: `passport-jwt-4` (4.0.1; `algorithms` option, else jsonwebtoken's key-type list) |
| `oauth4webapi` | 27 | 27.33 | modeled: `oauth4webapi-3` (3.8.9; ID token fallback RS256, RSA keygen 2048) |
| `express-jwt` | 33 | 30.67 | modeled: `express-jwt-8` (8.5.1; `algorithms` required, no default) |
| `@workos-inc/authkit-nextjs` | not in the pool | n/a | modeled: `authkit-nextjs-4` (4.6.4 verification allow-list; `withAuth` unseals and reads claims, not JWT verification, also checked in 4.3.0) |

Below the cut, between the first and the last tier-2 library, and not in Dev's list: `asn1.js`, `ecdsa-sig-formatter`, `jwa`, `@noble/secp256k1`, `pkijs`, `@peculiar/webcrypto`, `@octokit/auth-app`, `pem`.

### kms

| # | Library | Dependents (rank) | Downloads (rank) | Score | Round two |
| --- | --- | --- | --- | --- | --- |
| 1 | `aws-sdk` | 15k (1) | 46.0M (3) | 1.67 | modeled |
| 2 | `@aws-sdk/client-secrets-manager` | 2k (2) | 94.5M (1) | 1.67 | modeled |
| 3 | `@aws-sdk/client-kms` | 535 (3) | 54.5M (2) | 2.67 | modeled |
| 4 | `@google-cloud/secret-manager` | 531 (4) | 22.9M (5) | 4.33 | modeled |
| 5 | `@azure/keyvault-secrets` | 317 (5) | 12.0M (6) | 5.33 | modeled |
| 6 | `node-vault` | 232 (6) | 2.1M (8) | 6.67 | modeled |
| 7 | `@azure/keyvault-keys` | 67 (8) | 34.0M (4) | 6.67 | modeled |
| 8 | `@google-cloud/kms` | 180 (7) | 9.8M (7) | 7.00 | modeled |

Against round one: the same libraries.

### sql

| # | Library | Dependents (rank) | Downloads (rank) | Score | Round two |
| --- | --- | --- | --- | --- | --- |
| 1 | `pg` | 17k (1) | 442.4M (1) | 1.00 | modeled |
| 2 | `better-sqlite3` | 11k (2) | 73.2M (7) | 3.67 | modeled |
| 3 | `mysql2` | 8k (4) | 108.1M (5) | 4.33 | modeled |
| 4 | `drizzle-orm` | 4k (9) | 212.4M (2) | 6.67 | modeled |
| 5 | `typeorm` | 5k (6) | 31.1M (10) | 7.33 | modeled |
| 6 | `mysql` | 8k (3) | 6.5M (20) | 8.67 | modeled |
| 7 | `sequelize` | 7k (5) | 18.3M (16) | 8.67 | modeled |
| 8 | `@prisma/client` | 3k (10) | 104.9M (6) | 8.67 | modeled |
| 9 | `knex` | 5k (8) | 30.3M (11) | 9.00 | modeled |
| 10 | `postgres` | 2k (12) | 166.5M (3) | 9.00 | modeled |

Against round one: entered `mysql`, `sequelize`, `knex`; left `kysely`, `@neondatabase/serverless`, `tedious`.

Below the cut (19): `sqlite3` 10.7, `kysely` 10.7, `mssql` 12.3, `sql.js` 12.7, `tedious` 13.0, `@libsql/client` 15.0, `@neondatabase/serverless` 18.0, `@clickhouse/client` 18.7, `pg-promise` 19.0, `oracledb` 19.0, `@mikro-orm/core` 21.0, `objection` 21.3, `snowflake-sdk` 21.7, `bookshelf` 22.7, `slonik` 25.0, `@planetscale/database` 26.0, `@vercel/postgres` 26.0, `duckdb` 26.3, `@databases/pg` 29.0.

### nosql

| # | Library | Dependents (rank) | Downloads (rank) | Score | Round two |
| --- | --- | --- | --- | --- | --- |
| 1 | `mongodb` | 15k (2) | 95.3M (2) | 2.00 | modeled |
| 2 | `redis` | 11k (3) | 93.1M (3) | 3.00 | modeled |
| 3 | `ioredis` | 9k (4) | 191.7M (1) | 3.00 | modeled |
| 4 | `mongoose` | 21k (1) | 39.4M (8) | 3.33 | modeled |
| 5 | `firebase-admin` | 4k (5) | 61.9M (6) | 5.33 | modeled |
| 6 | `@aws-sdk/client-dynamodb` | 2k (6) | 82.2M (4) | 5.33 | modeled |
| 7 | `@aws-sdk/lib-dynamodb` | 2k (7) | 43.4M (7) | 7.00 | modeled |
| 8 | `@elastic/elasticsearch` | 1k (8) | 13.4M (9) | 8.33 | modeled |
| 9 | `@google-cloud/firestore` | 623 (10) | 67.1M (5) | 8.33 | modeled |
| 10 | `neo4j-driver` | 654 (9) | 5.7M (10) | 9.33 | modeled |

Against round one: the same libraries.

Below the cut (4): `nano` 11.7, `cassandra-driver` 11.7, `couchbase` 13.3, `dynamoose` 13.3.

### command

| # | Library | Dependents (rank) | Downloads (rank) | Score | Round two |
| --- | --- | --- | --- | --- | --- |
| 1 | `execa` | 21k (1) | 1026.3M (2) | 1.33 | modeled |
| 2 | `open` | 19k (2) | 997.1M (4) | 2.67 | modeled |
| 3 | `cross-spawn` | 12k (4) | 1549.2M (1) | 3.00 | modeled |
| 4 | `shelljs` | 18k (3) | 50.7M (8) | 4.67 | modeled |
| 5 | `simple-git` | 9k (5) | 64.3M (6) | 5.33 | modeled |
| 6 | `node-pty` | 3k (6) | 26.7M (10) | 7.33 | listed |
| 7 | `dockerode` | 2k (8) | 58.6M (7) | 7.67 | listed |
| 8 | `npm-run-all` | 2k (7) | 23.9M (11) | 8.33 | listed |
| 9 | `foreground-child` | 727 (11) | 600.3M (5) | 9.00 | listed |
| 10 | `tinyexec` | 525 (14) | 1025.0M (3) | 10.33 | listed |

Against round one: entered `npm-run-all`; left `spawn-command`.

Below the cut (10): `zx` 10.7, `child-process-promise` 13.0, `sudo-prompt` 13.3, `exec-sh` 14.3, `node-cmd` 15.3, `spawn-command` 15.7, `nano-spawn` 16.0, `cross-spawn-async` 16.7, `spawn-sync` 17.0, `shell-exec` 18.3.

### command-sanitizer

| # | Library | Dependents (rank) | Downloads (rank) | Score | Round two |
| --- | --- | --- | --- | --- | --- |
| 1 | `shell-quote` | 2k (1) | 425.1M (1) | 1.00 | modeled |
| 2 | `shell-escape` | 289 (2) | 3.3M (3) | 2.33 | modeled |
| 3 | `shlex` | 52 (3) | 4.2M (2) | 2.67 | modeled |

Against round one: the same libraries.

Below the cut (2): `any-shell-escape` 4.0, `shescape` 5.0.

### path

| # | Library | Dependents (rank) | Downloads (rank) | Score | Round two |
| --- | --- | --- | --- | --- | --- |
| 1 | `fs-extra` | 83k (1) | 1325.6M (2) | 1.33 | modeled |
| 2 | `glob` | 42k (2) | 2350.1M (1) | 1.67 | modeled |
| 3 | `rimraf` | 22k (4) | 912.7M (6) | 4.67 | modeled |
| 4 | `mkdirp` | 24k (3) | 730.5M (10) | 5.33 | modeled |
| 5 | `fast-glob` | 12k (5) | 895.8M (7) | 5.67 | modeled |
| 6 | `globby` | 9k (6) | 485.6M (14) | 8.67 | listed |
| 7 | `tar` | 8k (7) | 519.5M (12) | 8.67 | listed |
| 8 | `graceful-fs` | 5k (14) | 1298.2M (3) | 10.33 | listed |
| 9 | `jszip` | 8k (8) | 317.4M (16) | 10.67 | listed |
| 10 | `tmp` | 6k (11) | 490.1M (13) | 11.67 | listed |

Against round one: entered `globby`, `tar`, `jszip`, `tmp`; left `send`, `serve-static`, `jsonfile`, `make-dir`.

Below the cut (22): `serve-static` 11.7, `archiver` 12.0, `jsonfile` 13.3, `send` 14.0, `make-dir` 14.3, `multer` 14.7, `adm-zip` 15.7, `del` 17.3, `yauzl` 17.7, `write-file-atomic` 18.3, `unzipper` 20.3, `extract-zip` 22.3, `tar-fs` 22.3, `formidable` 22.7, `busboy` 22.7, `memfs` 25.7, `@fastify/static` 26.0, `decompress` 27.7, `express-fileupload` 29.3, `serve-handler` 29.7, `koa-send` 30.0, `cpy` 31.7.

### path-sanitizer

| # | Library | Dependents (rank) | Downloads (rank) | Score | Round two |
| --- | --- | --- | --- | --- | --- |
| 1 | `is-path-inside` | 1k (2) | 382.9M (1) | 1.67 | modeled |
| 2 | `sanitize-filename` | 1k (1) | 66.6M (4) | 2.00 | modeled |
| 3 | `filenamify` | 514 (3) | 69.6M (2) | 2.67 | modeled |

Against round one: entered `sanitize-filename`; left `path-is-inside`.

Below the cut (3): `path-is-inside` 3.7, `valid-filename` 5.3, `resolve-path` 5.7.

### http-client

| # | Library | Dependents (rank) | Downloads (rank) | Score | Round two |
| --- | --- | --- | --- | --- | --- |
| 1 | `axios` | 180k (1) | 632.9M (5) | 2.33 | modeled |
| 2 | `node-fetch` | 45k (3) | 1264.2M (3) | 3.00 | modeled |
| 3 | `ws` | 42k (4) | 1804.8M (1) | 3.00 | modeled |
| 4 | `undici` | 10k (8) | 1490.7M (2) | 6.00 | modeled |
| 5 | `superagent` | 10k (6) | 143.7M (14) | 8.67 | modeled |
| 6 | `got` | 9k (9) | 225.5M (8) | 8.67 | listed |
| 7 | `request` | 51k (2) | 59.0M (23) | 9.00 | listed |
| 8 | `socket.io-client` | 12k (5) | 95.0M (20) | 10.00 | listed |
| 9 | `whatwg-fetch` | 7k (10) | 174.4M (10) | 10.00 | listed |
| 10 | `playwright` | 6k (13) | 761.8M (4) | 10.00 | listed |

Against round one: entered `superagent`, `request`, `socket.io-client`; left `follow-redirects`, `@octokit/request`, `cross-fetch`.

Below the cut (21): `puppeteer` 11.7, `cross-fetch` 12.3, `follow-redirects` 14.7, `isomorphic-fetch` 15.3, `http-proxy-middleware` 15.3, `http-proxy` 16.3, `puppeteer-core` 16.3, `request-promise` 16.7, `request-promise-native` 19.3, `ofetch` 20.3, `make-fetch-happen` 20.3, `@octokit/request` 21.0, `needle` 21.3, `isomorphic-unfetch` 21.7, `ky` 22.0, `node-fetch-native` 22.0, `urllib` 26.0, `bent` 27.0, `@actions/http-client` 27.0, `phin` 28.3, `wretch` 30.3.

### http-client-sanitizer

| # | Library | Dependents (rank) | Downloads (rank) | Score | Round two |
| --- | --- | --- | --- | --- | --- |
| 1 | `validator` | 7k (1) | 155.7M (2) | 1.33 | modeled |
| 2 | `ip` | 3k (2) | 37.6M (3) | 2.33 | modeled |
| 3 | `ipaddr.js` | 2k (3) | 923.8M (1) | 2.33 | modeled |

Against round one: the same libraries.

Below the cut (4): `is-ip` 4.0, `private-ip` 5.0, `request-filtering-agent` 6.0, `ssrf-req-filter` 7.0.

### html

| # | Library | Dependents (rank) | Downloads (rank) | Score | Round two |
| --- | --- | --- | --- | --- | --- |
| 1 | `react-dom` | 172k (1) | 1082.4M (2) | 1.33 | listed |
| 2 | `marked` | 16k (6) | 577.2M (5) | 5.67 | listed |
| 3 | `vue` | 85k (2) | 113.1M (14) | 6.00 | listed |
| 4 | `handlebars` | 17k (5) | 245.8M (10) | 6.67 | listed |
| 5 | `jsdom` | 10k (8) | 698.0M (4) | 6.67 | listed |
| 6 | `cheerio` | 22k (4) | 156.2M (13) | 7.00 | listed |
| 7 | `ejs` | 16k (7) | 265.0M (8) | 7.33 | listed |
| 8 | `jquery` | 22k (3) | 76.9M (17) | 7.67 | listed |
| 9 | `dompurify` | 6k (10) | 448.1M (6) | 8.67 | listed |
| 10 | `escape-html` | 3k (13) | 803.4M (3) | 9.67 | listed |

Against round one: entered `vue`, `cheerio`, `jquery`; left `entities`, `html-entities`, `serialize-javascript`.

Below the cut (19): `markdown-it` 10.0, `mustache` 12.3, `entities` 13.0, `html-entities` 13.7, `he` 14.3, `serialize-javascript` 15.0, `pug` 15.3, `sanitize-html` 15.3, `nunjucks` 17.0, `lit-html` 19.7, `xss` 21.0, `showdown` 23.3, `lodash.template` 23.3, `isomorphic-dompurify` 24.0, `striptags` 24.3, `eta` 25.3, `express-handlebars` 26.0, `dot` 27.0, `hbs` 28.3.

### code-eval

| # | Library | Dependents (rank) | Downloads (rank) | Score | Round two |
| --- | --- | --- | --- | --- | --- |
| 1 | `lodash` | 198k (1) | 892.0M (3) | 1.67 | listed |
| 2 | `yaml` | 31k (2) | 1399.3M (2) | 2.00 | listed |
| 3 | `js-yaml` | 30k (3) | 1725.7M (1) | 2.33 | listed |
| 4 | `xml2js` | 11k (4) | 277.5M (6) | 4.67 | listed |
| 5 | `fast-xml-parser` | 6k (5) | 494.1M (4) | 4.67 | listed |
| 6 | `mathjs` | 3k (6) | 23.4M (8) | 6.67 | listed |
| 7 | `@xmldom/xmldom` | 2k (8) | 395.0M (5) | 7.00 | listed |
| 8 | `xmldom` | 2k (7) | 6.9M (10) | 8.00 | listed |
| 9 | `jsonpath` | 1k (9) | 16.7M (9) | 9.00 | listed |
| 10 | `vm2` | 896 (10) | 5.5M (12) | 10.67 | listed |

Against round one: entered `vm2`; left `static-eval`.

Below the cut (11): `static-eval` 11.7, `isolated-vm` 12.3, `libxmljs` 12.7, `expr-eval` 13.0, `libxmljs2` 15.3, `serialize-to-js` 15.7, `safe-eval` 16.0, `notevil` 17.7, `node-serialize` 19.0, `cryo` 20.0, `funcster` 21.0.

### auth

| # | Library | Dependents (rank) | Downloads (rank) | Score | Round two |
| --- | --- | --- | --- | --- | --- |
| 1 | `jsonwebtoken` | 37k (1) | 359.0M (3) | 1.67 | modeled |
| 2 | `jose` | 8k (3) | 1023.9M (1) | 2.33 | modeled (JWK thumbprints are hashes, not key exports) |
| 3 | `passport` | 7k (4) | 45.4M (9) | 5.67 | modeled |
| 4 | `@supabase/supabase-js` | 3k (7) | 291.1M (4) | 6.00 | modeled |
| 5 | `express-rate-limit` | 3k (8) | 429.5M (2) | 6.00 | modeled |
| 6 | `firebase-admin` | 4k (6) | 61.9M (7) | 6.33 | modeled |
| 7 | `express-session` | 5k (5) | 26.1M (12) | 7.33 | modeled |
| 8 | `basic-auth` | 1k (11) | 121.6M (5) | 9.00 | modeled |
| 9 | `cookie-session` | 11k (2) | 2.5M (28) | 10.67 | modeled |
| 10 | `better-auth` | 980 (14) | 86.7M (6) | 11.33 | modeled |

Against round one: entered `express-session`, `cookie-session`; left `@supabase/ssr`, `next-auth`.

Below the cut (31): `passport-jwt` 11.7, `passport-local` 12.0, `@nestjs/passport` 12.3, `next-auth` 13.3, `@supabase/ssr` 16.0, `express-jwt` 16.7, `@casl/ability` 17.0, `express-basic-auth` 18.7, `csrf` 20.7, `@auth/core` 21.0, `csurf` 22.3, `http-auth` 23.3, `@fastify/jwt` 23.7, `iron-session` 24.3, `koa-jwt` 24.7, `@clerk/nextjs` 25.3, `@workos-inc/node` 26.7, `connect-ensure-login` 28.7, `lusca` 28.7, `casbin` 28.7, `@okta/jwt-verifier` 30.7, `lucia` 31.0, `accesscontrol` 31.7, `express-openid-connect` 31.7, `@auth0/nextjs-auth0` 31.7, `express-oauth2-jwt-bearer` 34.3, `@clerk/express` 34.3, `@fastify/auth` 34.7, `keycloak-connect` 38.3, `@clerk/clerk-sdk-node` 39.0, `@kinde-oss/kinde-auth-nextjs` 41.0.

### session-cookie

| # | Library | Dependents (rank) | Downloads (rank) | Score | Round two |
| --- | --- | --- | --- | --- | --- |
| 1 | `cookie-parser` | 10k (2) | 68.9M (5) | 3.00 | modeled |
| 2 | `js-cookie` | 10k (3) | 197.2M (4) | 3.33 | modeled |
| 3 | `cookie` | 5k (5) | 1462.1M (1) | 3.67 | modeled |
| 4 | `cookie-session` | 11k (1) | 2.5M (12) | 4.67 | modeled |
| 5 | `express-session` | 5k (4) | 26.1M (7) | 5.00 | modeled |
| 6 | `tough-cookie` | 4k (6) | 853.0M (3) | 5.00 | listed |
| 7 | `cookie-signature` | 1k (7) | 904.8M (2) | 5.33 | listed |
| 8 | `universal-cookie` | 1k (8) | 13.7M (9) | 8.33 | listed |
| 9 | `cookies` | 726 (10) | 45.1M (6) | 8.67 | listed |
| 10 | `connect-redis` | 1k (9) | 8.8M (11) | 9.67 | listed |

Against round one: entered `cookie-session`, `connect-redis`; left `iron-session`, `@hapi/iron`.

Below the cut (4): `iron-session` 10.7, `koa-session` 11.7, `@hapi/iron` 12.7, `client-sessions` 13.3.

### tls-config

| # | Library | Dependents (rank) | Downloads (rank) | Score | Round two |
| --- | --- | --- | --- | --- | --- |
| 1 | `cors` | 25k (1) | 551.7M (2) | 1.33 | modeled |
| 2 | `https-proxy-agent` | 6k (3) | 1660.2M (1) | 2.33 | modeled |
| 3 | `helmet` | 7k (2) | 101.5M (7) | 3.67 | modeled |
| 4 | `express-rate-limit` | 3k (4) | 429.5M (3) | 3.67 | modeled |
| 5 | `socks-proxy-agent` | 1k (6) | 295.3M (4) | 5.33 | modeled |
| 6 | `@fastify/cors` | 2k (5) | 47.2M (8) | 6.00 | listed |
| 7 | `agentkeepalive` | 1k (7) | 169.6M (5) | 6.33 | listed |
| 8 | `tunnel` | 455 (9) | 152.2M (6) | 8.00 | listed |
| 9 | `@koa/cors` | 1k (8) | 7.9M (9) | 8.33 | listed |
| 10 | `hpp` | 238 (10) | 1.4M (10) | 10.00 | listed |

Against round one: the same libraries.

### log

| # | Library | Dependents (rank) | Downloads (rank) | Score | Round two |
| --- | --- | --- | --- | --- | --- |
| 1 | `debug` | 57k (1) | 4126.1M (1) | 1.00 | modeled |
| 2 | `pino` | 13k (3) | 345.5M (3) | 3.00 | modeled |
| 3 | `winston` | 28k (2) | 158.4M (7) | 3.67 | modeled |
| 4 | `@opentelemetry/api` | 6k (5) | 658.3M (2) | 4.00 | modeled |
| 5 | `morgan` | 10k (4) | 77.7M (10) | 6.00 | modeled |
| 6 | `consola` | 5k (8) | 286.4M (4) | 6.67 | listed |
| 7 | `npmlog` | 5k (6) | 92.0M (9) | 7.00 | listed |
| 8 | `@sentry/node` | 3k (10) | 250.2M (5) | 8.33 | listed |
| 9 | `bunyan` | 5k (7) | 24.4M (16) | 10.00 | listed |
| 10 | `loglevel` | 3k (11) | 144.7M (8) | 10.00 | listed |

Against round one: entered `bunyan`; left `@sentry/browser`.

Below the cut (14): `@sentry/browser` 10.0, `log4js` 11.0, `signale` 14.3, `newrelic` 15.3, `pino-http` 15.3, `dd-trace` 15.7, `tslog` 16.3, `roarr` 18.3, `express-winston` 19.0, `@sentry/nextjs` 19.3, `tracer` 20.3, `rollbar` 20.7, `@bugsnag/js` 20.7, `bugsnag` 24.0.

### analytics

| # | Library | Dependents (rank) | Downloads (rank) | Score | Round two |
| --- | --- | --- | --- | --- | --- |
| 1 | `posthog-node` | 941 (1) | 96.6M (2) | 1.33 | listed |
| 2 | `posthog-js` | 409 (3) | 114.8M (1) | 2.33 | listed |
| 3 | `mixpanel-browser` | 450 (2) | 16.9M (7) | 3.67 | listed |
| 4 | `@vercel/analytics` | 366 (5) | 43.5M (3) | 4.33 | listed |
| 5 | `mixpanel` | 277 (6) | 8.6M (10) | 7.33 | listed |
| 6 | `analytics-node` | 384 (4) | 3.3M (15) | 7.67 | listed |
| 7 | `@datadog/browser-logs` | 184 (9) | 19.9M (5) | 7.67 | listed |
| 8 | `@datadog/browser-rum` | 178 (10) | 39.2M (4) | 8.00 | listed |
| 9 | `logrocket` | 193 (7) | 5.3M (13) | 9.00 | listed |
| 10 | `@segment/analytics-node` | 150 (11) | 17.6M (6) | 9.33 | listed |

Against round one: entered `analytics-node`, `logrocket`; left `@amplitude/analytics-browser`, `@intercom/messenger-js-sdk`.

Below the cut (10): `react-ga4` 10.0, `@amplitude/analytics-browser` 10.7, `@amplitude/analytics-node` 12.3, `@fullstory/browser` 13.3, `@intercom/messenger-js-sdk` 13.7, `@rudderstack/rudder-sdk-node` 15.7, `@hotjar/browser` 17.3, `launchdarkly-node-server-sdk` 17.3, `rudder-sdk-js` 19.0, `heap-api` 20.0.

### sensitive-action

| # | Library | Dependents (rank) | Downloads (rank) | Score | Round two |
| --- | --- | --- | --- | --- | --- |
| 1 | `openai` | 13k (1) | 263.2M (3) | 1.67 | modeled |
| 2 | `nodemailer` | 11k (2) | 170.6M (4) | 2.67 | modeled |
| 3 | `@anthropic-ai/sdk` | 9k (3) | 313.8M (2) | 2.67 | modeled |
| 4 | `@aws-sdk/client-s3` | 8k (4) | 328.9M (1) | 3.00 | modeled |
| 5 | `stripe` | 3k (7) | 147.9M (5) | 6.33 | modeled |
| 6 | `@octokit/rest` | 4k (6) | 116.6M (8) | 6.67 | listed |
| 7 | `@google-cloud/storage` | 2k (8) | 122.8M (7) | 7.67 | listed |
| 8 | `amqplib` | 5k (5) | 19.0M (19) | 9.67 | listed |
| 9 | `twilio` | 2k (10) | 41.3M (14) | 11.33 | listed |
| 10 | `@aws-sdk/client-lambda` | 1k (12) | 81.7M (10) | 11.33 | listed |

Against round one: entered `amqplib`, `twilio`; left `@aws-sdk/client-sts`, `@slack/web-api`.

Below the cut (15): `@slack/web-api` 11.7, `kafkajs` 12.0, `@aws-sdk/client-sts` 12.0, `@sendgrid/mail` 12.3, `bullmq` 13.7, `@azure/storage-blob` 14.7, `resend` 17.0, `bull` 18.3, `@aws-sdk/client-ses` 18.3, `octokit` 18.7, `@aws-sdk/client-iam` 19.3, `mailgun.js` 22.3, `postmark` 22.7, `braintree` 24.0, `paypal-rest-sdk` 25.0.

## PyPI

Platform built-ins, always in scope:

- `crypto`: `ssl` (modeled: `python-ssl-3`, TLS context construction, identity, cipher list, version bounds and protocol-disable flag edits), `hashlib (out of scope marker)`, `hmac (out of scope marker)`
- `sql`: `sqlite3`
- `command`: `subprocess` (modeled narrowly by `crypto-cli-1`: direct `ssh-keygen` and `openssl genpkey` argv at imported CPython launchers; no shell strings or dynamic commands), `os.system/os.popen/os.exec*`
- `path`: `open`, `os`, `pathlib`, `shutil`, `zipfile`, `tarfile`
- `http-client`: `urllib.request`, `http.client`
- `code-eval`: `eval`, `exec`, `compile`
- `deserialize`: `pickle`, `marshal`, `shelve`
- `log`: `logging`, `print`

### crypto

| # | Library | Dependents (rank) | Downloads (rank) | Score | Round two |
| --- | --- | --- | --- | --- | --- |
| 1 | `cryptography` | 13k (1) | 1387.0M (1) | 1.00 | modeled: `cryptography-51` (51.0.1; numbers construction, `public_numbers` / `private_numbers`, certificate `public_bytes` and public-key extraction from certificates and CSRs) |
| 2 | `pyjwt` | 6k (2) | 762.3M (2) | 2.00 | modeled |
| 3 | `google-auth` | 2k (5) | 448.2M (3) | 4.33 | modeled |
| 4 | `pycryptodome` | 3k (3) | 87.3M (13) | 6.33 | modeled |
| 5 | `paramiko` | 2k (4) | 111.5M (12) | 6.67 | modeled: `paramiko-5` (5.1.0; RSA, ECDSA, Ed25519, agent keys) |
| 6 | `bcrypt` | 1k (7) | 174.2M (8) | 7.33 | modeled |
| 7 | `pynacl` | 1k (8) | 169.6M (9) | 8.33 | modeled |
| 8 | `pyopenssl` | 1k (10) | 180.4M (7) | 9.00 | modeled |
| 9 | `itsdangerous` | 952 (11) | 216.1M (5) | 9.00 | modeled |
| 10 | `python-jose` | 1k (6) | 30.4M (17) | 9.67 | modeled |

Against round one: entered `pycryptodome`, `paramiko`, `python-jose`; left `oauthlib`, `rsa`, `authlib`.

Below the cut (32): `passlib` 11.3, `authlib` 12.0, `rsa` 12.0, `pycryptodomex` 12.7, `oauthlib` 12.7, `ecdsa` 15.7, `asn1crypto` 16.3, `eth-account` 18.3, `asyncssh` 18.7, `python-gnupg` 20.7, `jwcrypto` 20.7, `oscrypto` 23.0, `webauthn` 23.7, `eth-keys` 24.7, `acme` 26.0, `coincurve` 26.3, `pgpy` 28.0, `fido2` 28.3, `signxml` 28.3, `python3-saml` 29.7, `sigstore` 30.7, `xmlsec` 31.7, `ed25519` 33.3, `pysaml2` 33.7, `josepy` 34.0, `m2crypto` 35.7, `securesystemslib` 36.0, `liboqs-python` 37.7, `pqcrypto` 38.0, `tuf` 38.0, `certvalidator` 38.3, `tlslite-ng` 40.7.

Tier 2 (rule 11, Codemod 2.1 PQC; the same raise as npm and crates.io `crypto` on `dev/crypto-models-tier2`):

| Library | Pool rank | Score | 2.1 |
| --- | --- | --- | --- |
| `passlib` | 11 | 11.33 | modeled: `passlib-1` (1.9.6; password hashing, no public-key API) |
| `authlib` | 12 | 12.00 | modeled: `authlib-1` (1.9.11; RSA 2048, EC P-256, OKP Ed25519; client JWT HS256/RS256) |
| `rsa` | 13 | 12.00 | modeled: `rsa-4` (4.9.1; nbits required, exponent 65537, PKCS#1 v1.5) |
| `pycryptodomex` | 14 | 12.67 | modeled: `pycryptodomex-3` (3.24.2; Cryptodome alias of the pycryptodome API, no ML-KEM) |
| `oauthlib` | 15 | 12.67 | modeled: `oauthlib-4` (4.0.1; Client defaults to HMAC-SHA1; JWT helpers are RS256) |
| `ecdsa` | 16 | 15.67 | modeled: `ecdsa-0.19` (0.19.2; generate defaults to NIST192p and SHA-1) |
| `asn1crypto` | 17 | 16.33 | modeled: `asn1crypto-1` (1.5.1; ASN.1 parsing, no public-key operation) |
| `eth-account` | 18 | 18.33 | modeled: `eth-account-0.14` (0.14.0; secp256k1) |
| `asyncssh` | 19 | 18.67 | modeled: `asyncssh-2` (2.24.2; default kex prefers mlkem768x25519-sha256; ssh-rsa keygen 2048) |
| `jwcrypto` | 21 | 20.67 | modeled: `jwcrypto-1` (1.6.3; RSA 2048 and EC P-256 defaults; ML-DSA-44/65/87) |
| `python-gnupg` | 21 | 20.67 | modeled: `python-gnupg-0.5` (0.5.7; gen_key_input defaults to RSA 2048) |
| `oscrypto` | 22 | 23.00 | modeled: `oscrypto-1` (1.3.0; no default key size; OAEP is SHA-1; TLSSession allows TLS 1.0) |
| `webauthn` | 23 | 23.67 | modeled: `webauthn-3` (3.0.1; registration defaults to EdDSA, ES256, RS256; ML-DSA not default) |
| `eth-keys` | 24 | 24.67 | modeled: `eth-keys-0.8` (0.8.0; secp256k1) |
| `acme` | 25 | 26.00 | modeled: `acme-5` (5.10.0; ClientNetwork and DNS validation default to RS256) |
| `coincurve` | 26 | 26.33 | modeled: `coincurve-21` (21.0.0; secp256k1) |
| `pgpy` | 27 | 28.00 | modeled: `pgpy-0.6` (0.6.0; new requires algorithm and size; sign hash SHA256; encrypt session cipher TripleDES) |
| `fido2` | 28 | 28.33 | modeled: `fido2-2` (2.2.1; Fido2Server offers ES256 first, plus ML-DSA when cryptography has it) |
| `signxml` | 29 | 28.33 | modeled: `signxml-5` (5.4.0; XMLSigner defaults to RSA-SHA256; ML-DSA opt-in) |
| `python3-saml` | 30 | 29.70 | modeled: `python3-saml-1` (1.16.0; signing defaults to RSA-SHA256; missing SigAlg is RSA-SHA1; fingerprint SHA-1) |
| `sigstore` | 31 | 30.67 | modeled: `sigstore-4` (4.6.0; sign_artifact is ECDSA P-256 SHA-256) |
| `ed25519` | 33 | 33.33 | modeled: `ed25519-1` (1.5; Ed25519 only) |
| `pysaml2` | 34 | 33.70 | modeled: `pysaml2-7` (7.5.5; signature and digest default to RSA-SHA1 and SHA-1; encrypt TripleDES) |
| `josepy` | 35 | 34.00 | modeled: `josepy-2` (2.3.0; JWS alg required; no post-quantum alg) |
| `m2crypto` | 36 | 35.67 | modeled: `m2crypto-0.51` (0.51.0; RSA.sign defaults to SHA-256; gen_key size required) |
| `securesystemslib` | 37 | 36.00 | modeled: `securesystemslib-1` (1.6.0; RSA 3072 PSS, ECDSA P-256, ML-DSA-65 defaults) |
| `liboqs-python` | 38 | 37.67 | modeled: `liboqs-python-0.16` (0.16.0.2; every mechanism is post-quantum) |
| `pqcrypto` | 39 | 38.00 | modeled: `pqcrypto-1` (1.0.0; ML-KEM, ML-DSA, SLH-DSA, Classic McEliece, NTRU-Prime, HQC) |
| `tuf` | 40 | 38.00 | modeled: `tuf-7` (7.0.1; Metadata.sign uses a securesystemslib Signer) |
| `certvalidator` | 41 | 38.33 | modeled: `certvalidator-0.11` (0.11.1; chain validation, algorithm from the certificate) |
| `tlslite-ng` | 42 | 40.67 | modeled: `tlslite-ng-0.8` (0.8.2; TLS 1.0 floor; defaultCurve secp256r1; ML-KEM hybrids when kyber_py is installed) |

Below the cut, not modeled: `xmlsec`. `xmlsec` 1.3.18 sdist has no library source (C extension; tests only).

### kms

| # | Library | Dependents (rank) | Downloads (rank) | Score | Round two |
| --- | --- | --- | --- | --- | --- |
| 1 | `hvac` | 223 (1) | 23.0M (4) | 2.00 | listed: generic secret storage excluded from this KMS pass; the separate `vault-ssh-1` model covers Vault SSH CA |
| 2 | `google-cloud-secret-manager` | 214 (2) | 59.5M (2) | 2.00 | listed: secret storage, not asymmetric key operations |
| 3 | `azure-keyvault-secrets` | 180 (3) | 44.3M (3) | 3.00 | listed: secret storage, not asymmetric key operations |
| 4 | `google-cloud-kms` | 31 (4) | 15.5M (6) | 4.67 | modeled: `google-cloud-kms-py-3` (3.19.0; asymmetric key specs, signing, decryption, public-key retrieval and decapsulation) |
| 5 | `azure-keyvault-keys` | 11 (5) | 20.8M (5) | 5.00 | modeled: `azure-keyvault-keys-py-4` (4.12.0; RSA/EC key creation, signing and verification, RSA encryption and wrapping) |
| 6 | `boto3` | n/a (7) | 2429.3M (1) | 5.00 | modeled: `boto3-1` (1.44.20 with botocore 1.44.20; only the KMS client, including ML-DSA/ML-KEM key specs) |
| 7 | `aws-encryption-sdk` | 10 (6) | 5.3M (7) | 6.33 | modeled: `aws-encryption-sdk-4` (4.0.7; RSA wrapping in raw master-key providers; RSA keyrings from optional MPL 1.11.3) |

Against round one: the same libraries.

### sql

| # | Library | Dependents (rank) | Downloads (rank) | Score | Round two |
| --- | --- | --- | --- | --- | --- |
| 1 | `pandas` | 58k (1) | 722.0M (1) | 1.00 | listed |
| 2 | `sqlalchemy` | 11k (2) | 441.7M (2) | 2.00 | listed |
| 3 | `psycopg2-binary` | 3k (4) | 236.7M (4) | 4.00 | listed |
| 4 | `django` | 10k (3) | 52.7M (13) | 6.33 | listed |
| 5 | `psycopg` | 2k (8) | 238.0M (3) | 6.33 | listed |
| 6 | `aiosqlite` | 3k (5) | 82.7M (10) | 6.67 | listed |
| 7 | `duckdb` | 2k (6) | 99.7M (8) | 6.67 | listed |
| 8 | `pymysql` | 2k (7) | 84.5M (9) | 7.67 | listed |
| 9 | `asyncpg` | 1k (10) | 155.2M (6) | 8.67 | listed |
| 10 | `psycopg2` | 2k (9) | 62.8M (11) | 9.67 | listed |

Against round one: entered `django`, `psycopg2`; left `google-cloud-bigquery`, `snowflake-connector-python`.

Below the cut (20): `google-cloud-bigquery` 11.0, `sqlmodel` 13.3, `mysql-connector-python` 14.3, `pyodbc` 14.3, `snowflake-connector-python` 14.3, `peewee` 14.7, `pymssql` 17.7, `mysqlclient` 18.0, `aiomysql` 19.3, `clickhouse-connect` 19.3, `oracledb` 21.3, `cx-oracle` 22.0, `redshift-connector` 23.3, `clickhouse-driver` 23.7, `tortoise-orm` 24.7, `pyhive` 25.0, `trino` 25.0, `pony` 25.7, `databases` 28.3, `records` 30.0.

### nosql

| # | Library | Dependents (rank) | Downloads (rank) | Score | Round two |
| --- | --- | --- | --- | --- | --- |
| 1 | `redis` | 4k (1) | 260.5M (2) | 1.33 | listed |
| 2 | `pymongo` | 3k (2) | 76.7M (3) | 2.33 | listed |
| 3 | `neo4j` | 455 (3) | 15.3M (6) | 4.00 | listed |
| 4 | `motor` | 447 (4) | 9.5M (7) | 5.00 | listed |
| 5 | `elasticsearch` | 430 (5) | 36.0M (5) | 5.00 | listed |
| 6 | `google-cloud-firestore` | 156 (7) | 36.9M (4) | 6.00 | listed |
| 7 | `mongoengine` | 159 (6) | 1.8M (9) | 7.00 | listed |
| 8 | `boto3` | n/a (10) | 2429.3M (1) | 7.00 | listed |
| 9 | `cassandra-driver` | 92 (8) | 2.4M (8) | 8.00 | listed |
| 10 | `couchbase` | 33 (9) | 469k (10) | 9.33 | listed |

Against round one: the same libraries.

### command

| # | Library | Dependents (rank) | Downloads (rank) | Score | Round two |
| --- | --- | --- | --- | --- | --- |
| 1 | `psutil` | 11k (1) | 415.0M (1) | 1.00 | listed |
| 2 | `gitpython` | 5k (2) | 144.1M (3) | 2.33 | listed |
| 3 | `docker` | 2k (3) | 157.2M (2) | 2.67 | listed |
| 4 | `paramiko` | 2k (4) | 111.5M (6) | 4.67 | listed |
| 5 | `pexpect` | 901 (5) | 136.7M (5) | 5.00 | listed |
| 6 | `ptyprocess` | 426 (6) | 142.9M (4) | 5.33 | listed |
| 7 | `sh` | 319 (7) | 6.9M (10) | 8.00 | listed |
| 8 | `fabric` | 294 (8) | 8.1M (9) | 8.33 | listed |
| 9 | `invoke` | 176 (9) | 75.2M (7) | 8.33 | listed |
| 10 | `plumbum` | 142 (10) | 9.0M (8) | 9.33 | listed |

Against round one: the same libraries.

Below the cut (4): `ansible-runner` 11.0, `delegator-py` 12.3, `sarge` 12.7, `envoy` 14.0.

### command-sanitizer

| # | Library | Dependents (rank) | Downloads (rank) | Score | Round two |
| --- | --- | --- | --- | --- | --- |
| 1 | `shellescape` | 38 (1) | 1.3M (1) | 1.00 | listed |

Against round one: the same libraries.

### path

| # | Library | Dependents (rank) | Downloads (rank) | Score | Round two |
| --- | --- | --- | --- | --- | --- |
| 1 | `flask` | 8k (2) | 179.1M (5) | 3.00 | listed |
| 2 | `django` | 10k (1) | 52.7M (8) | 3.33 | listed |
| 3 | `starlette` | 3k (4) | 740.8M (2) | 3.33 | listed |
| 4 | `aiofiles` | 4k (3) | 137.9M (6) | 4.00 | listed |
| 5 | `fsspec` | 1k (5) | 593.1M (3) | 4.33 | listed |
| 6 | `werkzeug` | 1k (6) | 250.2M (4) | 5.33 | listed |
| 7 | `pathvalidate` | 334 (7) | 18.7M (10) | 8.00 | listed |
| 8 | `py7zr` | 272 (8) | 11.9M (11) | 9.00 | listed |
| 9 | `send2trash` | 251 (9) | 36.6M (9) | 9.00 | listed |
| 10 | `smart-open` | 192 (10) | 61.2M (7) | 9.00 | listed |

Against round one: entered `py7zr`; left `boto3`.

Below the cut (4): `boto3` 9.7, `rarfile` 11.3, `patool` 12.3, `pyunpack` 13.3.

### path-sanitizer

| # | Library | Dependents (rank) | Downloads (rank) | Score | Round two |
| --- | --- | --- | --- | --- | --- |
| 1 | `werkzeug` | 1k (1) | 250.2M (1) | 1.00 | listed |
| 2 | `pathvalidate` | 334 (2) | 18.7M (2) | 2.00 | listed |
| 3 | `sanitize-filename` | 13 (3) | 302k (3) | 3.00 | listed |

Against round one: the same libraries.

### http-client

| # | Library | Dependents (rank) | Downloads (rank) | Score | Round two |
| --- | --- | --- | --- | --- | --- |
| 1 | `requests` | 93k (1) | 1490.3M (2) | 1.33 | listed |
| 2 | `httpx` | 46k (2) | 864.3M (3) | 2.33 | listed |
| 3 | `aiohttp` | 16k (3) | 570.1M (5) | 3.67 | listed |
| 4 | `urllib3` | 9k (5) | 1595.4M (1) | 3.67 | listed |
| 5 | `beautifulsoup4` | 13k (4) | 328.9M (7) | 5.00 | listed |
| 6 | `websockets` | 6k (6) | 564.3M (6) | 6.00 | listed |
| 7 | `playwright` | 3k (8) | 143.4M (10) | 8.67 | listed |
| 8 | `selenium` | 3k (7) | 27.9M (13) | 9.00 | listed |
| 9 | `websocket-client` | 2k (9) | 178.3M (9) | 9.00 | modeled: `websocket-client-1` (1.9.2; `websocket` TLS client settings, verification defaults, and caller-provided contexts) |
| 10 | `requests-toolbelt` | 2k (10) | 225.3M (8) | 9.33 | listed |

Against round one: entered `selenium`; left `httpcore`.

Below the cut (9): `httpcore` 9.3, `tornado` 11.3, `httplib2` 13.0, `scrapy` 14.0, `pycurl` 14.7, `requests-futures` 15.7, `grequests` 17.0, `mechanize` 18.3, `treq` 18.7.

### http-client-sanitizer

| # | Library | Dependents (rank) | Downloads (rank) | Score | Round two |
| --- | --- | --- | --- | --- | --- |
| 1 | `validators` | 858 (1) | 26.0M (1) | 1.00 | listed |
| 2 | `ipaddress` | 266 (2) | 3.3M (2) | 2.00 | listed |
| 3 | `advocate` | 4 (3) | 175k (3) | 3.00 | listed |

Against round one: the same libraries.

### html

| # | Library | Dependents (rank) | Downloads (rank) | Score | Round two |
| --- | --- | --- | --- | --- | --- |
| 1 | `jinja2` | 17k (1) | 709.4M (2) | 1.33 | listed |
| 2 | `lxml` | 9k (3) | 442.7M (3) | 3.00 | listed |
| 3 | `flask` | 8k (4) | 179.1M (5) | 4.33 | listed |
| 4 | `django` | 10k (2) | 52.7M (10) | 4.67 | listed |
| 5 | `markupsafe` | 874 (7) | 853.3M (1) | 5.00 | listed |
| 6 | `markdown` | 3k (5) | 125.8M (7) | 5.67 | listed |
| 7 | `tornado` | 1k (6) | 127.0M (6) | 6.00 | listed |
| 8 | `mako` | 511 (8) | 248.0M (4) | 6.67 | listed |
| 9 | `mistune` | 474 (9) | 74.4M (9) | 9.00 | listed |
| 10 | `bleach` | 416 (10) | 74.6M (8) | 9.33 | listed |

Against round one: the same libraries.

Below the cut (4): `nh3` 11.0, `chameleon` 12.3, `genshi` 13.3, `html-sanitizer` 13.3.

### code-eval

| # | Library | Dependents (rank) | Downloads (rank) | Score | Round two |
| --- | --- | --- | --- | --- | --- |
| 1 | `numpy` | 108k (1) | 1163.9M (2) | 1.33 | listed |
| 2 | `pyyaml` | 53k (2) | 1365.4M (1) | 1.67 | listed |
| 3 | `jinja2` | 17k (4) | 709.4M (3) | 3.67 | listed |
| 4 | `lxml` | 9k (5) | 442.7M (4) | 4.67 | listed |
| 5 | `torch` | 19k (3) | 55.3M (12) | 6.00 | listed |
| 6 | `joblib` | 5k (6) | 214.3M (7) | 6.33 | listed |
| 7 | `sympy` | 3k (7) | 181.4M (9) | 7.67 | listed |
| 8 | `defusedxml` | 2k (9) | 307.9M (5) | 7.67 | listed |
| 9 | `ruamel-yaml` | 3k (8) | 184.8M (8) | 8.00 | listed |
| 10 | `dill` | 2k (10) | 155.3M (10) | 10.00 | listed |

Against round one: entered `torch`; left `cloudpickle`.

Below the cut (6): `cloudpickle` 10.0, `xmltodict` 11.0, `jsonpickle` 13.0, `numexpr` 14.0, `simpleeval` 15.0, `asteval` 16.0.

### auth

| # | Library | Dependents (rank) | Downloads (rank) | Score | Round two |
| --- | --- | --- | --- | --- | --- |
| 1 | `pyjwt` | 6k (2) | 762.3M (1) | 1.67 | modeled: `pyjwt-2` (2.15.1; JWT signing, verification and JWK loading) |
| 2 | `django` | 10k (1) | 52.7M (6) | 2.67 | listed |
| 3 | `starlette` | 3k (3) | 740.8M (2) | 2.67 | listed |
| 4 | `tornado` | 1k (5) | 127.0M (5) | 5.00 | listed |
| 5 | `djangorestframework` | 2k (4) | 30.3M (8) | 5.33 | listed |
| 6 | `authlib` | 761 (7) | 161.4M (4) | 6.00 | modeled: `authlib-1` (1.9.11; JOSE headers, JWS/JWT, JWE and key import) |
| 7 | `python-jose` | 1k (6) | 30.4M (7) | 6.33 | modeled: `python-jose-3` (3.5.0; JWS/JWT, JWE and JWK construction) |
| 8 | `flask-login` | 373 (8) | 18.7M (9) | 8.33 | listed |
| 9 | `flask-wtf` | 344 (9) | 9.3M (10) | 9.33 | listed |
| 10 | `djangorestframework-simplejwt` | 226 (11) | 8.3M (11) | 11.00 | modeled: `djangorestframework-simplejwt-5` (5.5.1; explicit TokenBackend algorithms, signing, verification and key loading) |

Against round one: entered `djangorestframework-simplejwt`; left `fastapi`.

Below the cut (15): `django-allauth` 12.0, `pyramid` 12.3, `python-keycloak` 13.7, `flask-jwt-extended` 14.7, `flask-httpauth` 15.7, `casbin` 16.0, `social-auth-app-django` 16.3, `fastapi-users` 17.3, `fastapi` 17.7, `django-guardian` 20.0, `flask-principal` 20.3, `django-rest-knox` 21.0, `okta-jwt-verifier` 22.0, `flask-security-too` 23.3, `oso` 24.3.

### session-cookie

| # | Library | Dependents (rank) | Downloads (rank) | Score | Round two |
| --- | --- | --- | --- | --- | --- |
| 1 | `django` | 10k (1) | 52.7M (4) | 2.00 | listed |
| 2 | `flask` | 8k (2) | 179.1M (3) | 2.33 | listed |
| 3 | `starlette` | 3k (3) | 740.8M (1) | 2.33 | listed |
| 4 | `itsdangerous` | 952 (4) | 216.1M (2) | 3.33 | listed |
| 5 | `flask-session` | 120 (5) | 4.9M (5) | 5.00 | listed |
| 6 | `beaker` | 41 (6) | 252k (7) | 6.33 | listed |
| 7 | `aiohttp-session` | 34 (7) | 163k (8) | 7.33 | listed |
| 8 | `starsessions` | 11 (8) | 509k (6) | 7.33 | listed |

Against round one: the same libraries.

### tls-config

| # | Library | Dependents (rank) | Downloads (rank) | Score | Round two |
| --- | --- | --- | --- | --- | --- |
| 1 | `requests` | 93k (1) | 1490.3M (2) | 1.33 | modeled in 2.1 (2.32.5) |
| 2 | `httpx` | 46k (2) | 864.3M (3) | 2.33 | modeled in 2.1 (0.28.1) |
| 3 | `urllib3` | 9k (4) | 1595.4M (1) | 3.00 | modeled in 2.1 (2.6.3) |
| 4 | `aiohttp` | 16k (3) | 570.1M (5) | 3.67 | modeled in 2.1 (3.13.3) |
| 5 | `starlette` | 3k (5) | 740.8M (4) | 4.67 | listed |
| 6 | `flask-cors` | 1k (6) | 53.7M (7) | 6.33 | listed |
| 7 | `django-cors-headers` | 201 (7) | 23.3M (8) | 7.33 | listed |
| 8 | `flask-talisman` | 45 (8) | 1.7M (11) | 9.00 | listed |
| 9 | `django-csp` | 19 (9) | 4.9M (9) | 9.00 | listed |
| 10 | `fastapi` | n/a (11) | 568.1M (6) | 9.33 | listed |

Against round one: entered `flask-talisman`; left `secure`.

Below the cut (1): `secure` 10.0.

### log

| # | Library | Dependents (rank) | Downloads (rank) | Score | Round two |
| --- | --- | --- | --- | --- | --- |
| 1 | `rich` | 32k (1) | 605.5M (2) | 1.33 | listed |
| 2 | `opentelemetry-api` | 2k (4) | 758.0M (1) | 3.00 | listed |
| 3 | `loguru` | 9k (2) | 94.6M (6) | 3.33 | listed |
| 4 | `structlog` | 3k (3) | 134.1M (4) | 3.33 | listed |
| 5 | `sentry-sdk` | 896 (6) | 154.9M (3) | 5.00 | listed |
| 6 | `colorlog` | 1k (5) | 48.7M (7) | 5.67 | listed |
| 7 | `python-json-logger` | 549 (7) | 105.6M (5) | 6.33 | listed |
| 8 | `logbook` | 121 (8) | 3.4M (10) | 8.67 | listed |
| 9 | `ddtrace` | 51 (9) | 46.9M (8) | 8.67 | listed |
| 10 | `eliot` | 39 (10) | 60k (13) | 11.00 | listed |

Against round one: entered `eliot`; left `newrelic`.

Below the cut (3): `rollbar` 11.0, `newrelic` 11.7, `bugsnag` 12.0.

### analytics

| # | Library | Dependents (rank) | Downloads (rank) | Score | Round two |
| --- | --- | --- | --- | --- | --- |
| 1 | `datadog` | 63 (3) | 56.8M (1) | 2.33 | listed |
| 2 | `segment-analytics-python` | 92 (1) | 4.7M (7) | 3.00 | listed |
| 3 | `statsd` | 65 (2) | 9.1M (5) | 3.00 | listed |
| 4 | `mixpanel` | 37 (4) | 7.8M (6) | 4.67 | listed |
| 5 | `amplitude-analytics` | 13 (5) | 10.8M (4) | 4.67 | listed |
| 6 | `launchdarkly-server-sdk` | 9 (6) | 12.4M (3) | 5.00 | listed |
| 7 | `posthog` | n/a (8) | 50.1M (2) | 6.00 | listed |
| 8 | `rudder-sdk-python` | 8 (7) | 594k (8) | 7.33 | listed |

Against round one: the same libraries.

### sensitive-action

| # | Library | Dependents (rank) | Downloads (rank) | Score | Round two |
| --- | --- | --- | --- | --- | --- |
| 1 | `django` | 10k (1) | 52.7M (9) | 3.67 | listed |
| 2 | `celery` | 1k (2) | 55.5M (8) | 4.00 | listed |
| 3 | `google-cloud-storage` | 913 (4) | 167.3M (4) | 4.00 | listed |
| 4 | `azure-storage-blob` | 611 (6) | 111.9M (5) | 5.67 | listed |
| 5 | `pygithub` | 1k (3) | 44.4M (12) | 6.00 | listed |
| 6 | `slack-sdk` | 485 (7) | 94.9M (6) | 6.67 | listed |
| 7 | `pika` | 641 (5) | 14.8M (17) | 9.00 | listed |
| 8 | `confluent-kafka` | 383 (8) | 47.3M (11) | 9.00 | listed |
| 9 | `stripe` | 209 (10) | 52.5M (10) | 10.00 | listed |
| 10 | `kombu` | 146 (12) | 58.5M (7) | 10.33 | listed |

Against round one: entered `pygithub`, `pika`, `confluent-kafka`; left `boto3`, `openai`, `anthropic`.

Below the cut (13): `kafka-python` 11.0, `twilio` 11.7, `sendgrid` 13.3, `boto3` 13.7, `openai` 14.0, `anthropic` 14.3, `flask-mail` 15.3, `paypalrestsdk` 17.0, `yagmail` 17.3, `braintree` 17.3, `resend` 18.7, `postmarker` 19.0, `mailgun` 20.3.

## crates.io

Platform built-ins, always in scope:

- `command`: `std::process`
- `path`: `std::fs`, `std::path`
- `log`: `println!/eprintln!`

### crypto

| # | Library | Dependents (rank) | Downloads (rank) | Score | Round two |
| --- | --- | --- | --- | --- | --- |
| 1 | `rustls` | 7k (1) | 322.0M (1) | 1.00 | modeled (including concrete WebPKI verifier setup, certificate-chain and handshake-signature verification, re-exported `CertificateDer` PEM iterators, and AWS-LC signing-key import) |
| 2 | `tokio-rustls` | 3k (3) | 275.3M (3) | 3.00 | modeled |
| 3 | `ring` | 2k (5) | 265.5M (4) | 4.67 | modeled |
| 4 | `ed25519-dalek` | 4k (2) | 100.8M (15) | 6.33 | modeled |
| 5 | `hyper-rustls` | 1k (9) | 257.1M (5) | 7.67 | modeled |
| 6 | `openssl` | 2k (7) | 95.4M (16) | 10.00 | modeled: `openssl-0.10` (public-key APIs and typed TLS context, connector, and acceptor builders, including inherited policy setters) |
| 7 | `rcgen` | 3k (4) | 72.7M (24) | 10.67 | modeled |
| 8 | `jsonwebtoken` | 2k (6) | 84.6M (20) | 10.67 | modeled: `jsonwebtoken-crate-11` (11.1.0) and `jsonwebtoken-crate-12` (12.0.0): signing, verification and key imports; `decode_header` inventories header inspection, not verification |
| 9 | `p256` | 1k (8) | 90.4M (18) | 11.33 | modeled: `p256-0.14` (ECDSA, ECDH, and SEC1 public-key export) |
| 10 | `rustls-pemfile` | 1k (9) | 93.3M (17) | 11.67 | modeled |

Unranked PQC transport coverage additions (do not change the Tier 1/2 ranks; gains from these models are not blind):

| Crate | Model | Scope |
| --- | --- | --- |
| `tonic` | `tonic-0.14` | gRPC client/server TLS and root policy, not PEM storage or generic transport |
| `quinn` | `quinn-0.11` | QUIC crypto config and rustls adapters, not socket or QUIC tuning |
| `wtransport` | `wtransport-0.7` | WebTransport trust policy and custom crypto config, not bare builders |
| `ed25519-compact` | `ed25519-compact-1` | Ed25519 KeyPair generation/raw import, secret-to-public conversion, signing and verification; no blind keys or X25519 |

Against round one: entered `ed25519-dalek`, `openssl`, `rcgen`, `jsonwebtoken`, `p256`, `rustls-pemfile`; left `rustls-webpki`, `signature`, `spki`, `pkcs8`, `aws-lc-rs`, `curve25519-dalek`.

Below the cut (54): `curve25519-dalek` 14.0, `rsa` 14.3, `aws-lc-rs` 14.3, `x509-parser` 15.0, `signature` 16.0, `rustls-webpki` 16.7, `native-tls` 17.0, `x25519-dalek` 17.3, `pkcs8` 17.3, `k256` 20.3, `p384` 21.7, `secp256k1` 22.0, `x509-cert` 23.0, `ecdsa` 23.0, `spki` 23.0, `elliptic-curve` 23.3, `tokio-native-tls` 25.7, `oauth2` 26.0, `age` 31.7, `aws-sigv4` 32.0, `russh` 32.3, `ssh-key` 32.3, `ml-kem` 33.0, `sec1` 33.0, `p521` 33.7, `webpki` 36.7, `ml-dsa` 37.3, `snow` 38.0, `ed25519` 38.0, `openidconnect` 39.3, `minisign-verify` 39.3, `crypto_box` 41.0, `hpke` 41.3, `pkcs1` 41.3, `libp2p-identity` 42.7, `sodiumoxide` 45.0, `pgp` 45.3, `ed25519-compact` 46.3, `webauthn-rs` 47.0, `minisign` 49.0, `jwt` 50.0, `sequoia-openpgp` 51.0, `boring` 52.3, `dsa` 53.7, `jwt-simple` 54.0, `josekit` 55.3, `libsodium-sys` 56.3, `orion` 57.3, `biscuit` 58.3, `sigstore` 58.7, `tough` 60.0, `dryoc` 61.3, `frank_jwt` 63.0, `pqcrypto` 63.3.

Tier 2 (rule 11, Codemod 2.1 PQC):

| Library | Pool rank | Score | 2.1 |
| --- | --- | --- | --- |
| `rcgen` | 7 | 10.67 | modeled: `rcgen-0.14` (tier 1; versioned P-256/P-384 default, PKCS#8 and SPKI serialization, typed generated signing key, issuer and CSR operations) |
| `rsa` | 12 | 14.33 | modeled: `rsa-0.10` (0.10.0; 0.9 read too; 3072-bit Generate default in 0.10) |
| `opaque-ke` | not in the pool | n/a | modeled: `opaque-ke-4` (4.0.1 / 4.1.0-pre.2; suite-dependent operation facts include authenticated login and registration public-key deserialization) |
| `webauthn-rs` | 49 | 47.00 | modeled: `webauthn-rs-0.6` (0.6.2; ES256, ES384, RS256 allowed by default; passkey start/finish methods are facts) |
| `opensk` | not in the pool | n/a | modeled: `opensk-0.1` (0.1.0 path crate; public credential-key and COSE key boundaries; no assumed provider or family for a dynamic algorithm tag) |
| `pem` | not in the pool | n/a | modeled: `pem-3` (3.0.5; `parse` is key or certificate material when the tag says so) |
| `russh` | 31 | 32.33 | modeled: `russh-0.66` (0.65.4/0.66.1, also `russh_keys`; mlkem768x25519 first in the default kex; SSH key import/export, certificate auth, and CA signing through the `ssh-key` builder re-export) |
| `ml-kem` | 33 | 33.00 | modeled: `ml-kem-0.3` (0.3.4; PQ-safe) |
| `ml-dsa` | 37 | 37.33 | modeled: `ml-dsa-0.1` (0.1.2; PQ-safe) |
| `curve25519-dalek` | 11 | 14.00 | modeled: `curve25519-dalek-4` (round one, verified for 2.1 against 4.1.3 and 5.1.0) |
| `aws-lc-rs` | 13 | 14.33 | modeled: `aws-lc-rs-1` (round one, verified for 2.1 against 1.19.0; adds ML-DSA) |
| `x509-parser` | 14 | 15.00 | modeled: `x509-parser-0.18` (0.18.1) |
| `native-tls` | 17 | 17.00 | modeled: `native-tls-0.2` (0.2.18) |
| `x25519-dalek` | 18 | 17.33 | modeled: `x25519-dalek-3` (3.0.0) |
| `k256` | 20 | 20.33 | modeled: `k256-0.14` (0.14.0) |
| `p384` | 21 | 21.67 | modeled: `p384-0.14` (0.14.0) |
| `wasefire` | not in the pool | n/a | modeled: `wasefire-0.8` (0.8.1; ECDH public-key derivation and export also checked against the firmware's 0.9.0-git pin. Includes `wasefire-applet-api` 0.9.0 and `wasefire-board-api` 0.10.0, which the facade calls and does not re-export). Applet key import/export and ECDH agreement via `wasefire::crypto`. No curve default |
| `x509-cert` | 23 | 23.00 | modeled: `x509-cert-0.3` (0.3.1; the caller-supplied signer decides, no default alg) |
| `ecdsa` | 24 | 23.00 | modeled: `ecdsa-0.17` (0.17.0; curve is a type parameter, no default) |
| `elliptic-curve` | 26 | 23.33 | modeled: `elliptic-curve-0.14` (0.14.3; no concrete curve) |
| `tokio-native-tls` | 27 | 25.67 | modeled: `tokio-native-tls-0.3` (0.3.1; wraps native-tls, sets no cipher or certificate) |
| `oauth2` | 28 | 26.00 | modeled: `oauth2-5` (5.0.0; no public-key crypto, PKCE SHA-256) |
| `openidconnect` | 40 | 39.33 | modeled: `openidconnect-4` (4.1.0; ID-token and signed UserInfo JWT verification; default ID-token allow-list RS256; header and signing-key queries are not verification) |
| `lettre` | not in the pool | n/a | modeled: `lettre-0.11` (0.11.25; `relay` configures implicit TLS, `starttls_relay` requires STARTTLS; TLS min 1.2 via native-tls, DKIM caller-picked) |
| `ldap3` | not in the pool | n/a | modeled: `ldap3-0.12` (0.12.1; sync and async TLS/StartTLS entry points, native-tls connector and rustls config, verification on for crate-built defaults) |
| `webrtc` | not in the pool | n/a | modeled: `webrtc-0.21` (0.21.1–0.21.3; DTLS certificate/key generation, import, export and signing; typed connection and DTLS policy builders) |
| `reqwest` | not in the crypto pool | n/a | modeled: `reqwest-0.13` (async TLS policy and client identity PEM import) |
| `poem` | not in the crypto pool | n/a | modeled: `poem-3` (Rustls listener certificate and private-key configuration) |
| `rustls-pki-types` | not in the crypto pool | n/a | modeled: `rustls-pki-types-1` (1.16.0; decodes PEM certificate blocks, not verification) |
| `rustls-native-certs` | not in the crypto pool | n/a | modeled: `rustls-native-certs-0.8` (loads trust certificates; does not install roots or verify peers) |
| `rustls-webpki` | below the round-two cut | n/a | modeled: `rustls-webpki-0.103` (`webpki` in Rust paths; `EndEntityCert` message-signature verification, distinct from certification-path validation) |

Below the cut, between the first and the last tier-2 library, and not in Dev's list: `signature`, `pkcs8`, `secp256k1`, `spki`, `age`, `aws-sigv4`, `ssh-key` (targets call `to_openssh` on `russh::keys`, which re-exports ssh-key; russh is `russh-0.66`), `sec1`, `p521`, `webpki`, `snow`, `ed25519`, `minisign-verify`, `crypto_box`, `hpke`, `pkcs1`, `libp2p-identity`, `sodiumoxide`, `pgp`, `ed25519-compact`.

### kms

| # | Library | Dependents (rank) | Downloads (rank) | Score | Round two |
| --- | --- | --- | --- | --- | --- |
| 1 | `aws-sdk-secretsmanager` | 105 (1) | 10.7M (2) | 1.33 | listed: secret storage, not asymmetric key operations |
| 2 | `aws-sdk-kms` | 102 (2) | 12.8M (1) | 1.67 | modeled: `aws-sdk-kms-1` (1.134.0; fluent asymmetric key specs, sign/verify, public-key retrieval, RSA encryption and ML-KEM) |
| 3 | `vaultrs` | 41 (3) | 3.8M (3) | 3.00 | modeled: `vaultrs-0.8` (0.8.0; remote Vault Transit, PKI and SSH CA; reqwest TLS builder and environment defaults) |
| 4 | `azure_security_keyvault` | 10 (4) | 72k (6) | 4.67 | listed |
| 5 | `google-cloud-kms` | 8 (5) | 239k (5) | 5.00 | modeled: `google-cloud-kms-crate-0.6` (0.6.0; key version templates, signing, public-key retrieval and raw gRPC asymmetric decryption) |
| 6 | `azure_security_keyvault_keys` | 7 (6) | 1.1M (4) | 5.33 | modeled: `azure-security-keyvault-keys-1` (1.0.1; RSA/EC key creation, sign/verify, RSA encryption and wrapping) |

Against round one: the same libraries.

### sql

| # | Library | Dependents (rank) | Downloads (rank) | Score | Round two |
| --- | --- | --- | --- | --- | --- |
| 1 | `rusqlite` | 7k (1) | 75.0M (1) | 1.00 | listed |
| 2 | `sqlx` | 5k (2) | 66.1M (2) | 2.00 | listed |
| 3 | `tokio-postgres` | 968 (3) | 31.9M (3) | 3.00 | listed |
| 4 | `diesel` | 705 (4) | 14.2M (4) | 4.00 | listed |
| 5 | `sea-orm` | 586 (5) | 6.8M (8) | 6.00 | listed |
| 6 | `postgres` | 508 (6) | 6.9M (7) | 6.33 | listed |
| 7 | `deadpool-postgres` | 251 (8) | 10.0M (5) | 7.00 | listed |
| 8 | `duckdb` | 304 (7) | 3.2M (11) | 8.33 | listed |
| 9 | `sea-query` | 176 (10) | 8.1M (6) | 8.67 | listed |
| 10 | `mysql` | 191 (9) | 1.0M (16) | 11.33 | listed |

Against round one: entered `duckdb`, `mysql`; left `clickhouse`, `refinery`.

Below the cut (10): `mysql_async` 11.3, `clickhouse` 13.0, `tiberius` 13.3, `libsql` 13.7, `refinery` 14.0, `sqlite` 15.7, `bb8-postgres` 16.3, `r2d2_postgres` 17.3, `oracle` 17.7, `cornucopia` 20.0.

### nosql

| # | Library | Dependents (rank) | Downloads (rank) | Score | Round two |
| --- | --- | --- | --- | --- | --- |
| 1 | `redis` | 2k (1) | 41.1M (1) | 1.00 | listed |
| 2 | `mongodb` | 435 (3) | 5.3M (4) | 3.33 | listed |
| 3 | `rocksdb` | 374 (4) | 8.6M (2) | 3.33 | listed |
| 4 | `sled` | 530 (2) | 3.6M (7) | 3.67 | listed |
| 5 | `aws-sdk-dynamodb` | 168 (5) | 8.5M (3) | 4.33 | listed |
| 6 | `scylla` | 86 (6) | 4.2M (5) | 5.67 | listed |
| 7 | `fred` | 82 (7) | 3.7M (6) | 6.67 | listed |
| 8 | `neo4rs` | 75 (8) | 438k (9) | 8.33 | listed |
| 9 | `elasticsearch` | 50 (9) | 2.8M (8) | 8.67 | listed |

Against round one: the same libraries.

### command

| # | Library | Dependents (rank) | Downloads (rank) | Score | Round two |
| --- | --- | --- | --- | --- | --- |
| 1 | `tokio` | 87k (1) | 349.2M (1) | 1.00 | listed |
| 2 | `which` | 2k (3) | 94.2M (2) | 2.67 | listed |
| 3 | `assert_cmd` | 6k (2) | 22.5M (6) | 3.33 | listed |
| 4 | `shell-words` | 939 (5) | 52.9M (3) | 4.33 | listed |
| 5 | `git2` | 2k (4) | 20.2M (8) | 5.33 | listed |
| 6 | `portable-pty` | 839 (6) | 20.3M (7) | 6.33 | listed |
| 7 | `bollard` | 369 (7) | 25.2M (5) | 6.33 | listed |
| 8 | `async-process` | 122 (10) | 49.9M (4) | 8.00 | listed |
| 9 | `duct` | 270 (8) | 9.7M (9) | 8.33 | listed |
| 10 | `subprocess` | 169 (9) | 3.0M (11) | 9.67 | listed |

Against round one: entered `subprocess`; left `xshell`.

Below the cut (5): `command-group` 11.3, `xshell` 11.3, `cmd_lib` 13.0, `execute` 14.3, `run_script` 14.7.

### command-sanitizer

| # | Library | Dependents (rank) | Downloads (rank) | Score | Round two |
| --- | --- | --- | --- | --- | --- |
| 1 | `shell-words` | 939 (1) | 52.9M (2) | 1.33 | listed |
| 2 | `shlex` | 873 (2) | 421.1M (1) | 1.67 | listed |
| 3 | `shell-escape` | 181 (3) | 7.8M (3) | 3.00 | listed |

Against round one: the same libraries.

Below the cut (1): `shell-quote` 4.0.

### path

| # | Library | Dependents (rank) | Downloads (rank) | Score | Round two |
| --- | --- | --- | --- | --- | --- |
| 1 | `tokio` | 87k (1) | 349.2M (1) | 1.00 | listed |
| 2 | `tempfile` | 44k (2) | 289.8M (2) | 2.00 | listed |
| 3 | `flate2` | 9k (3) | 271.1M (3) | 3.00 | listed |
| 4 | `walkdir` | 7k (4) | 236.8M (5) | 4.33 | listed |
| 5 | `zip` | 5k (5) | 119.2M (8) | 6.00 | listed |
| 6 | `glob` | 4k (6) | 194.0M (6) | 6.00 | listed |
| 7 | `tower-http` | 4k (8) | 256.1M (4) | 6.67 | listed |
| 8 | `tar` | 4k (7) | 91.9M (10) | 8.00 | listed |
| 9 | `ignore` | 3k (9) | 61.7M (11) | 9.67 | listed |
| 10 | `camino` | 1k (12) | 97.4M (9) | 11.00 | listed |

Against round one: entered `ignore`; left `fs_extra`.

Below the cut (11): `fs_extra` 11.7, `rust-embed` 12.0, `async-std` 12.3, `include_dir` 13.0, `fs-err` 14.0, `cap-std` 15.7, `actix-files` 18.0, `async-fs` 18.0, `path-clean` 18.3, `remove_dir_all` 19.3, `sevenz-rust` 21.0.

### path-sanitizer

| # | Library | Dependents (rank) | Downloads (rank) | Score | Round two |
| --- | --- | --- | --- | --- | --- |
| 1 | `pathdiff` | 681 (1) | 53.9M (1) | 1.00 | listed |
| 2 | `cap-std` | 398 (2) | 20.6M (2) | 2.00 | listed |
| 3 | `path-clean` | 244 (3) | 9.8M (3) | 3.00 | listed |

Against round one: the same libraries.

Below the cut (4): `path-absolutize` 4.0, `sanitize-filename` 5.0, `soft-canonicalize` 6.0, `safe-path` 7.0.

### http-client

| # | Library | Dependents (rank) | Downloads (rank) | Score | Round two |
| --- | --- | --- | --- | --- | --- |
| 1 | `reqwest` | 34k (1) | 301.3M (2) | 1.33 | modeled for PQC TLS settings and identity import; general HTTP operations remain listed |
| 2 | `hyper` | 6k (2) | 325.5M (1) | 1.67 | listed |
| 3 | `ureq` | 6k (3) | 101.1M (6) | 4.00 | listed |
| 4 | `tokio-tungstenite` | 4k (4) | 133.5M (5) | 4.33 | listed |
| 5 | `hyper-util` | 4k (5) | 252.3M (3) | 4.33 | listed |
| 6 | `tungstenite` | 840 (6) | 147.9M (4) | 5.33 | listed |
| 7 | `reqwest-middleware` | 598 (7) | 27.2M (7) | 7.00 | listed |
| 8 | `curl` | 317 (8) | 6.7M (9) | 8.33 | listed |
| 9 | `octocrab` | 293 (9) | 3.6M (10) | 9.33 | listed |
| 10 | `minreq` | 159 (11) | 1.6M (11) | 11.00 | listed |

Against round one: entered `minreq`; left `attohttpc`.

Below the cut (8): `surf` 12.0, `isahc` 12.0, `attohttpc` 12.7, `headless_chrome` 13.3, `awc` 13.7, `fantoccini` 15.7, `http-req` 17.0, `chttp` 18.0.

### http-client-sanitizer

| # | Library | Dependents (rank) | Downloads (rank) | Score | Round two |
| --- | --- | --- | --- | --- | --- |
| 1 | `url` | 19k (1) | 304.8M (1) | 1.00 | listed |
| 2 | `ipnet` | 910 (2) | 242.7M (2) | 2.00 | listed |
| 3 | `ipnetwork` | 292 (3) | 24.0M (3) | 3.00 | listed |

Against round one: the same libraries.

Below the cut (1): `addr` 4.0.

### html

| # | Library | Dependents (rank) | Downloads (rank) | Score | Round two |
| --- | --- | --- | --- | --- | --- |
| 1 | `pulldown-cmark` | 2k (1) | 84.0M (1) | 1.00 | listed |
| 2 | `minijinja` | 909 (2) | 18.3M (4) | 2.67 | listed |
| 3 | `handlebars` | 840 (4) | 19.8M (3) | 3.67 | listed |
| 4 | `tera` | 894 (3) | 8.3M (7) | 4.33 | listed |
| 5 | `askama` | 580 (6) | 20.0M (2) | 4.67 | listed |
| 6 | `html-escape` | 492 (7) | 17.1M (5) | 6.33 | listed |
| 7 | `leptos` | 738 (5) | 2.3M (12) | 7.33 | listed |
| 8 | `comrak` | 353 (8) | 4.0M (9) | 8.33 | listed |
| 9 | `ammonia` | 192 (11) | 9.3M (6) | 9.33 | listed |
| 10 | `maud` | 259 (10) | 3.1M (10) | 10.00 | listed |

Against round one: entered `leptos`; left `htmlescape`.

Below the cut (6): `yew` 10.3, `htmlescape` 10.7, `v_htmlescape` 12.3, `sailfish` 14.0, `horrorshow` 15.0, `markup` 16.0.

### code-eval

| # | Library | Dependents (rank) | Downloads (rank) | Score | Round two |
| --- | --- | --- | --- | --- | --- |
| 1 | `serde_json` | 130k (1) | 492.6M (1) | 1.00 | listed |
| 2 | `serde_yaml` | 8k (2) | 103.1M (4) | 2.67 | listed |
| 3 | `quick-xml` | 3k (4) | 205.6M (2) | 3.33 | listed |
| 4 | `bincode` | 6k (3) | 90.3M (6) | 4.00 | listed |
| 5 | `libloading` | 2k (6) | 183.1M (3) | 5.00 | listed |
| 6 | `postcard` | 2k (5) | 50.7M (8) | 6.00 | listed |
| 7 | `roxmltree` | 1k (8) | 52.8M (7) | 7.67 | listed |
| 8 | `rmp-serde` | 2k (7) | 35.6M (10) | 8.00 | listed |
| 9 | `ciborium` | 1k (10) | 95.8M (5) | 8.33 | listed |
| 10 | `ron` | 1k (9) | 25.7M (11) | 9.67 | listed |

Against round one: entered `ron`; left `xml-rs`.

Below the cut (6): `wasmtime` 11.3, `xml-rs` 12.3, `mlua` 12.7, `rhai` 13.0, `serde-pickle` 15.0, `rlua` 16.0.

### auth

| # | Library | Dependents (rank) | Downloads (rank) | Score | Round two |
| --- | --- | --- | --- | --- | --- |
| 1 | `tower-http` | 4k (1) | 256.1M (1) | 1.00 | listed |
| 2 | `jsonwebtoken` | 2k (2) | 84.6M (2) | 2.00 | modeled for PQC in the crypto pool above |
| 3 | `argon2` | 2k (3) | 36.7M (5) | 3.67 | listed |
| 4 | `cookie` | 519 (5) | 81.8M (3) | 4.33 | listed |
| 5 | `rocket` | 637 (4) | 2.3M (11) | 6.33 | listed |
| 6 | `axum-extra` | 486 (6) | 17.8M (7) | 6.33 | listed |
| 7 | `oauth2` | 409 (7) | 21.6M (6) | 6.67 | listed |
| 8 | `bcrypt` | 369 (8) | 9.6M (8) | 8.00 | listed |
| 9 | `password-hash` | 112 (10) | 54.6M (4) | 8.00 | listed |
| 10 | `openidconnect` | 146 (9) | 6.7M (9) | 9.00 | listed |

Against round one: entered `rocket`; left `tower-cookies`.

Below the cut (14): `tower-sessions` 11.7, `biscuit-auth` 13.3, `tower-cookies` 13.3, `actix-session` 14.0, `actix-web-httpauth` 14.3, `casbin` 15.3, `axum-login` 16.3, `actix-identity` 18.0, `axum-auth` 19.0, `jwt-authorizer` 19.3, `axum_session_auth` 21.3, `axum-jwt-auth` 21.7, `actix-web-grants` 22.3, `oso` 23.3.

### session-cookie

| # | Library | Dependents (rank) | Downloads (rank) | Score | Round two |
| --- | --- | --- | --- | --- | --- |
| 1 | `cookie` | 519 (1) | 81.8M (1) | 1.00 | listed |
| 2 | `axum-extra` | 486 (2) | 17.8M (2) | 2.00 | listed |
| 3 | `tower-sessions` | 103 (3) | 1.7M (4) | 3.33 | listed |
| 4 | `actix-session` | 67 (4) | 422k (5) | 4.33 | listed |
| 5 | `tower-cookies` | 48 (5) | 2.3M (3) | 4.33 | listed |
| 6 | `async-session` | 20 (6) | 277k (6) | 6.00 | listed |
| 7 | `axum-sessions` | 2 (7) | 10k (7) | 7.00 | listed |

Against round one: the same libraries.

### tls-config

| # | Library | Dependents (rank) | Downloads (rank) | Score | Round two |
| --- | --- | --- | --- | --- | --- |
| 1 | `reqwest` | 34k (1) | 301.3M (2) | 1.33 | modeled for PQC TLS settings and identity import; general HTTP operations remain listed |
| 2 | `rustls` | 7k (2) | 322.0M (1) | 1.67 | listed |
| 3 | `tower-http` | 4k (3) | 256.1M (5) | 3.67 | listed |
| 4 | `tokio-rustls` | 3k (4) | 275.3M (3) | 3.67 | listed |
| 5 | `openssl` | 2k (5) | 95.4M (6) | 5.33 | listed |
| 6 | `hyper-rustls` | 1k (6) | 257.1M (4) | 5.33 | listed |
| 7 | `native-tls` | 896 (7) | 78.7M (7) | 7.00 | listed |
| 8 | `hyper-tls` | 477 (8) | 74.0M (8) | 8.00 | listed |
| 9 | `actix-cors` | 214 (9) | 4.8M (9) | 9.00 | listed |
| 10 | `rocket_cors` | 14 (10) | 104k (10) | 10.00 | listed |

Against round one: the same libraries.

### log

| # | Library | Dependents (rank) | Downloads (rank) | Score | Round two |
| --- | --- | --- | --- | --- | --- |
| 1 | `tracing` | 51k (1) | 315.7M (2) | 1.33 | listed |
| 2 | `log` | 33k (2) | 447.8M (1) | 1.67 | listed |
| 3 | `tracing-subscriber` | 22k (3) | 220.5M (3) | 3.00 | listed |
| 4 | `env_logger` | 12k (4) | 108.0M (4) | 4.00 | listed |
| 5 | `opentelemetry` | 2k (5) | 101.0M (6) | 5.33 | listed |
| 6 | `defmt` | 1k (6) | 103.8M (5) | 5.67 | listed |
| 7 | `pretty_env_logger` | 1k (7) | 3.0M (12) | 8.67 | listed |
| 8 | `fern` | 482 (9) | 12.6M (8) | 8.67 | listed |
| 9 | `simplelog` | 728 (8) | 4.6M (11) | 9.00 | listed |
| 10 | `slog` | 437 (10) | 9.9M (9) | 9.67 | listed |

Against round one: entered `pretty_env_logger`, `simplelog`; left `sentry`, `flexi_logger`.

Below the cut (4): `sentry` 11.0, `flexi_logger` 11.3, `log4rs` 11.7, `femme` 14.0.

### analytics

| # | Library | Dependents (rank) | Downloads (rank) | Score | Round two |
| --- | --- | --- | --- | --- | --- |
| 1 | `metrics` | 1k (1) | 34.0M (1) | 1.00 | listed |
| 2 | `cadence` | 28 (2) | 10.0M (2) | 2.00 | listed |
| 3 | `posthog-rs` | 9 (3) | 2.0M (3) | 3.00 | listed |
| 4 | `dogstatsd` | 5 (4) | 1.0M (4) | 4.00 | listed |
| 5 | `statsd` | 4 (5) | 16k (6) | 5.33 | listed |
| 6 | `segment` | 0 (6) | 280k (5) | 5.67 | listed |
| 7 | `amplitude` | 0 (6) | 402 (7) | 6.33 | listed |
| 8 | `mixpanel` | 0 (6) | 5 (8) | 6.67 | listed |

Against round one: the same libraries.

### sensitive-action

| # | Library | Dependents (rank) | Downloads (rank) | Score | Round two |
| --- | --- | --- | --- | --- | --- |
| 1 | `aws-sdk-s3` | 678 (1) | 36.6M (2) | 1.33 | listed |
| 2 | `lettre` | 559 (2) | 10.5M (5) | 3.00 | listed |
| 3 | `rdkafka` | 337 (3) | 11.0M (4) | 3.33 | listed |
| 4 | `octocrab` | 293 (4) | 3.6M (7) | 5.00 | listed |
| 5 | `aws-sdk-sts` | 121 (7) | 54.1M (1) | 5.00 | listed |
| 6 | `async-openai` | 285 (5) | 4.0M (6) | 5.33 | listed |
| 7 | `google-cloud-storage` | 62 (8) | 13.6M (3) | 6.33 | listed |
| 8 | `lapin` | 222 (6) | 2.6M (9) | 7.00 | listed |
| 9 | `aws-sdk-lambda` | 54 (9) | 2.9M (8) | 8.67 | listed |
| 10 | `aws-sdk-iam` | 38 (10) | 2.1M (10) | 10.00 | listed |

Against round one: the same libraries.

Below the cut (6): `azure_storage_blobs` 11.0, `async-stripe` 12.0, `sendgrid` 13.3, `twilio` 14.3, `aws-sdk-ses` 14.3, `stripe-rust` 16.0.

## Framework continuation models

These describe middleware execution, not crypto APIs; they do not change the library ranks.

| Framework | API covered | Model |
| --- | --- | --- |
| `koa` 2.x/3.x | Ordered `app.use` middleware | `koa-3` |
| `koa-router` 14.x, `@koa/router` 15.x | Same-route verb middleware in registration order | `koa-3` |

## Dev-approved exceptions

Below the cut, modeled because Dev approved it (rule 10). Scores that depend on one are not blind.

| Ecosystem | Pool | Library | Score | Model | Approved | Reason | Note |
| --- | --- | --- | --- | --- | --- | --- | --- |
| npm | `path` | `multer` | 14.7 | `multer-2` (2.5.0) | 2026-12-04 | nexus-terminal review: upload names misread | results on nexus-terminal's upload flows after this model are not blind |
| Vault REST / PyPI | `crypto` | Vault SSH CA / `hvac` | — | `vault-ssh-1` | round 7 follow-up | Versioned SSH CA remote key generation | Exact route and JSON flag (or the typed SDK operation); no generic HTTP or Vault write classification. |


[notes] 1 new note: 1 on T-364. Read with task.notes({ task: "T-364" }).
