import { acme } from "@codemod-models/acme-5";
import { aiohttp } from "@codemod-models/aiohttp-3";
import { asn1crypto } from "@codemod-models/asn1crypto-1";
import { asyncssh } from "@codemod-models/asyncssh-2";
import { authlib } from "@codemod-models/authlib-1";
import { awsEncryptionSdk } from "@codemod-models/aws-encryption-sdk-4";
import { azureKeyvaultKeysPy } from "@codemod-models/azure-keyvault-keys-py-4";
import { bcrypt } from "@codemod-models/bcrypt-5";
import { boto3 } from "@codemod-models/boto3-1";
import { coincurve } from "@codemod-models/coincurve-21";
import { certvalidator } from "@codemod-models/certvalidator-0.11";
import { cryptography } from "@codemod-models/cryptography-51";
import { simpleJwt } from "@codemod-models/djangorestframework-simplejwt-5";
import { ecdsa } from "@codemod-models/ecdsa-0.19";
import { fido2 } from "@codemod-models/fido2-2";
import { ed25519 } from "@codemod-models/ed25519-1";
import { ethAccount } from "@codemod-models/eth-account-0.14";
import { ethKeys } from "@codemod-models/eth-keys-0.8";
import { googleAuth } from "@codemod-models/google-auth-2";
import { googleCloudKmsPy } from "@codemod-models/google-cloud-kms-py-3";
import { httpx } from "@codemod-models/httpx-0.28";
import { itsdangerous } from "@codemod-models/itsdangerous-2";
import { josepy } from "@codemod-models/josepy-2";
import { jwcrypto } from "@codemod-models/jwcrypto-1";
import { liboqsPython } from "@codemod-models/liboqs-python-0.16";
import { m2crypto } from "@codemod-models/m2crypto-0.51";
import { oauthlib } from "@codemod-models/oauthlib-4";
import { oscrypto } from "@codemod-models/oscrypto-1";
import { paramiko } from "@codemod-models/paramiko-5";
import { passlib } from "@codemod-models/passlib-1";
import { pqcrypto } from "@codemod-models/pqcrypto-1";
import { pycryptodome } from "@codemod-models/pycryptodome-4";
import { pycryptodomex } from "@codemod-models/pycryptodomex-3";
import { pyjwt } from "@codemod-models/pyjwt-2";
import { pgpy } from "@codemod-models/pgpy-0.6";
import { pynacl } from "@codemod-models/pynacl-1";
import { pysaml2 } from "@codemod-models/pysaml2-7";
import { pythonGnupg } from "@codemod-models/python-gnupg-0.5";
import { python3Saml } from "@codemod-models/python3-saml-1";
import { pyopenssl } from "@codemod-models/pyopenssl-26";
import { securesystemslib } from "@codemod-models/securesystemslib-1";
import { signxml } from "@codemod-models/signxml-5";
import { sigstore } from "@codemod-models/sigstore-4";
import { tlsliteNg } from "@codemod-models/tlslite-ng-0.8";
import { tuf } from "@codemod-models/tuf-7";
import { webauthn } from "@codemod-models/webauthn-3";
import { pythonJose } from "@codemod-models/python-jose-3";
import { pythonSsl } from "@codemod-models/python-ssl-3";
import { rsa } from "@codemod-models/rsa-4";
import { requests } from "@codemod-models/requests-2";
import { urllib3 } from "@codemod-models/urllib3-2";
import { websocketClient } from "@codemod-models/websocket-client-1";

/**
 * The Python models: PyPI crypto tiers in score order, then auth, TLS clients and platform facts
 * (docs/security-models/LIBRARIES.md). Factories, not facts: call them inside a step, as the npm
 * and crate lists in workflow.ts are, e.g. `pyModels.flatMap((model) => model().security())`.
 * workflow.ts reads `.py` files against these in the Python pass (`src/python-scan.ts`).
 */
export const pyModels = [
  cryptography, pyjwt, googleAuth, pycryptodome, paramiko, bcrypt, pynacl, pyopenssl, itsdangerous, pythonJose,
  passlib, authlib, rsa, pycryptodomex, oauthlib, ecdsa, asn1crypto, ethAccount, asyncssh, jwcrypto, pythonGnupg, oscrypto, webauthn, ethKeys, acme, coincurve, pgpy, fido2, signxml, python3Saml, sigstore, ed25519, pysaml2, josepy, m2crypto, securesystemslib, liboqsPython, pqcrypto, tuf, certvalidator, tlsliteNg,
  websocketClient, simpleJwt,
  requests, httpx, urllib3, aiohttp,
  pythonSsl,
  googleCloudKmsPy, azureKeyvaultKeysPy, boto3, awsEncryptionSdk,
] as const;
