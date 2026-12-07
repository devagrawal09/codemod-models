import { acme } from "@codemod-models/acme-5";
import { asyncssh } from "@codemod-models/asyncssh-2";
import { authlib } from "@codemod-models/authlib-1";
import { bcrypt } from "@codemod-models/bcrypt-5";
import { coincurve } from "@codemod-models/coincurve-21";
import { cryptography } from "@codemod-models/cryptography-51";
import { ecdsa } from "@codemod-models/ecdsa-0.19";
import { fido2 } from "@codemod-models/fido2-2";
import { ed25519 } from "@codemod-models/ed25519-1";
import { ethKeys } from "@codemod-models/eth-keys-0.8";
import { googleAuth } from "@codemod-models/google-auth-2";
import { itsdangerous } from "@codemod-models/itsdangerous-2";
import { josepy } from "@codemod-models/josepy-2";
import { jwcrypto } from "@codemod-models/jwcrypto-1";
import { liboqsPython } from "@codemod-models/liboqs-python-0.16";
import { m2crypto } from "@codemod-models/m2crypto-0.51";
import { oauthlib } from "@codemod-models/oauthlib-4";
import { paramiko } from "@codemod-models/paramiko-5";
import { passlib } from "@codemod-models/passlib-1";
import { pqcrypto } from "@codemod-models/pqcrypto-1";
import { pycryptodome } from "@codemod-models/pycryptodome-4";
import { pycryptodomex } from "@codemod-models/pycryptodomex-3";
import { pyjwt } from "@codemod-models/pyjwt-2";
import { pgpy } from "@codemod-models/pgpy-0.6";
import { pynacl } from "@codemod-models/pynacl-1";
import { pythonGnupg } from "@codemod-models/python-gnupg-0.5";
import { pyopenssl } from "@codemod-models/pyopenssl-26";
import { signxml } from "@codemod-models/signxml-5";
import { tlsliteNg } from "@codemod-models/tlslite-ng-0.8";
import { webauthn } from "@codemod-models/webauthn-3";
import { pythonJose } from "@codemod-models/python-jose-3";
import { rsa } from "@codemod-models/rsa-4";

/**
 * The PyPI `crypto` models for the Python pass the 2.1 port adds: tier 1 in score order, then
 * the tier-2 models (docs/security-models/LIBRARIES.md). Factories, not facts: call them inside
 * a step, as the npm and crate lists in workflow.ts are, e.g.
 * `pyModels.flatMap((model) => model().security())`.
 * workflow.ts does not read Python files yet; until it does, .py files stay "not covered".
 */
export const pyModels = [
  cryptography, pyjwt, googleAuth, pycryptodome, paramiko, bcrypt, pynacl, pyopenssl, itsdangerous, pythonJose,
  passlib, authlib, rsa, pycryptodomex, oauthlib, ecdsa, asyncssh, jwcrypto, pythonGnupg, webauthn, ethKeys, acme, coincurve, pgpy, fido2, signxml, ed25519, josepy, m2crypto, liboqsPython, pqcrypto, tlsliteNg,
] as const;
