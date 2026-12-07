import type { AlgorithmRule, LibrarySecurity } from "@codemod-models/security-facts-1";

/** `createKey("RSA")` / `generate("RSA")` with no size. EC has no working default. */
const RSA_2048: AlgorithmRule = {
  absent: [1],
  default: { family: "RSA", algorithm: "RSA key pair", key_bits: 2048, function: "other" },
  note: "kty RSA and no size: 2048 bits (lib/jwk/rsakey.js:259-277 passes bits: size to node-forge, which uses 2048: node-forge 1.4.4 lib/rsa.js:950-951). Not applied when kty is absent or not RSA; EC with no curve throws (eckey.js:263-266, deps/ecc/index.js:45-49)",
};

const SECURITY: LibrarySecurity = {
  library: {
    name: "node-jose",
    ecosystem: "npm",
    modules: [
      "node-jose"
    ],
    modeledFor: "2.x"
  },
  types: {
    "JWK.asKey()": [
      "Key"
    ],
    "JWK.createKeyStore()": [
      "KeyStore"
    ],
    "JWS.createVerify()": [
      "Verifier"
    ],
    "JWE.createDecrypt()": [
      "Decryptor"
    ]
  },
  crypto: [
    {
      api: "JWK.createKey",
      operation: "keygen",
      function: "other",
      algorithm: [
        {
          from: 0,
          names: {
            RSA: {
              family: "RSA",
              algorithm: "RSA key pair",
              key_bits: null,
              function: "other"
            },
            EC: {
              family: "ECDSA",
              algorithm: "EC key pair",
              key_bits: null,
              function: "other"
            },
            oct: "symmetric"
          }
        },
        RSA_2048
      ],
      keySize: 1,
      curve: 1,
      note: "the kty is not a literal in reach. EC has no working default: the documented P-256 (keystore.js:226-233) is not applied and an absent curve throws 'unsupported named curve' (eckey.js:263-266, deps/ecc/index.js:45-49); oct is symmetric"
    },
    {
      api: "JWK.createKeyStore().generate",
      operation: "keygen",
      function: "other",
      algorithm: [
        {
          from: 0,
          names: {
            RSA: {
              family: "RSA",
              algorithm: "RSA key pair",
              key_bits: null,
              function: "other"
            },
            EC: {
              family: "ECDSA",
              algorithm: "EC key pair",
              key_bits: null,
              function: "other"
            },
            oct: "symmetric"
          }
        },
        RSA_2048
      ],
      keySize: 1,
      curve: 1,
      note: "the kty is not a literal in reach. EC has no working default: the documented P-256 (keystore.js:226-233) is not applied and an absent curve throws 'unsupported named curve' (eckey.js:263-266, deps/ecc/index.js:45-49); oct is symmetric"
    },
    {
      api: "JWK.asKey",
      operation: "key-import",
      function: "other",
      algorithm: [
        {
          from: {
            arg: 0,
            option: "kty"
          },
          names: {
            RSA: {
              family: "RSA",
              algorithm: "RSA key pair",
              key_bits: null,
              function: "other"
            },
            EC: {
              family: "ECDSA",
              algorithm: "EC key pair",
              key_bits: null,
              function: "other"
            },
            oct: "symmetric"
          }
        }
      ],
      note: "a PEM, DER or JWK whose kty is not in code: the key material decides"
    },
    {
      api: "JWK.createKeyStore().add",
      operation: "key-import",
      function: "other",
      algorithm: [
        {
          from: {
            arg: 0,
            option: "kty"
          },
          names: {
            RSA: {
              family: "RSA",
              algorithm: "RSA key pair",
              key_bits: null,
              function: "other"
            },
            EC: {
              family: "ECDSA",
              algorithm: "EC key pair",
              key_bits: null,
              function: "other"
            },
            oct: "symmetric"
          }
        }
      ],
      note: "a PEM, DER or JWK whose kty is not in code: the key material decides"
    },
    {
      api: "JWK.asKeyStore",
      operation: "key-import",
      function: "signature",
      protocol: "JWKS",
      note: "the key set is data: its key types and sizes are not in code"
    },
    {
      api: "JWK.createKey().toPEM",
      operation: "key-export",
      function: "other",
      algorithm: [
        {
          fromMaker: true
        }
      ],
      note: "the key decides the algorithm"
    },
    {
      api: "JWK.asKey().toPEM",
      operation: "key-export",
      function: "other",
      algorithm: [
        {
          fromMaker: true
        }
      ],
      note: "the key decides the algorithm"
    },
    {
      api: "JWS.createSign",
      operation: "jwt-sign",
      function: "signature",
      protocol: "JWS",
      algorithm: [
        {
          from: {
            arg: 0,
            option: [
              "fields",
              "alg"
            ]
          },
          names: "jwa"
        },
        {
          from: {
            arg: 1,
            option: [
              "header",
              "alg"
            ]
          },
          names: "jwa"
        },
        {
          fromKey: true
        }
      ],
      key: 1,
      note: "no fields.alg or signatory header.alg: the key's first signing algorithm is used (lib/jws/sign.js:307-308): RS256 for an RSA key (rsakey.js:17-24), ES256/ES384/ES512 by curve for EC (eckey.js:17-21), HS256 for oct; the `alg` of @types/node-jose SignOptions is not read by sign.js"
    },
    {
      api: "JWS.createVerify",
      operation: "jwt-verify",
      function: "signature",
      protocol: "JWS",
      algorithm: [
        {
          from: {
            arg: 1,
            option: "algorithms"
          },
          names: "jwa",
          list: true
        },
        {
          fromKey: true
        }
      ],
      key: 0,
      note: "no algorithms option: every algorithm the key supports is accepted (algorithms '*', lib/jws/verify.js:14-17)"
    },
    {
      api: "JWS.createVerify().verify",
      operation: "jwt-verify",
      function: "signature",
      protocol: "JWS",
      algorithm: [
        {
          from: {
            arg: 1,
            option: "algorithms"
          },
          names: "jwa",
          list: true
        },
        {
          fromMaker: true
        }
      ],
      note: "no algorithms option: every algorithm the key supports is accepted (algorithms '*', lib/jws/verify.js:14-17)"
    },
    {
      api: "canYouSee",
      operation: "jwt-verify",
      function: "signature",
      protocol: "JWS",
      algorithm: [
        {
          from: {
            arg: 1,
            option: "algorithms"
          },
          names: "jwa",
          list: true
        },
        {
          fromKey: true
        }
      ],
      key: 0,
      note: "JWS.createVerify under another name (lib/index.js:33); no algorithms option: every algorithm the key supports is accepted (algorithms '*', lib/jws/verify.js:14-17)"
    },
    {
      api: "JWE.createEncrypt",
      operation: "encrypt",
      function: "public_key_encryption",
      protocol: "JWE",
      algorithm: [
        {
          from: {
            arg: 0,
            option: [
              "fields",
              "alg"
            ]
          },
          names: "jwa"
        },
        {
          from: {
            arg: 1,
            option: [
              "header",
              "alg"
            ]
          },
          names: "jwa"
        },
        {
          fromKey: true
        }
      ],
      key: 1,
      note: "no fields.alg or recipient header.alg: the key's first wrapping algorithm is used (lib/jwe/encrypt.js:616-618): RSA-OAEP for an RSA key (rsakey.js:25-29), ECDH-ES for EC (eckey.js:22-27), A*KW for oct; content encryption is A128CBC-HS256 unless contentAlg (lib/jwe/defaults.js:31-36)"
    },
    {
      api: "JWE.createDecrypt",
      operation: "decrypt",
      function: "public_key_encryption",
      protocol: "JWE",
      algorithm: [
        {
          from: {
            arg: 1,
            option: "algorithms"
          },
          names: "jwa",
          list: true
        },
        {
          fromKey: true
        }
      ],
      key: 0,
      note: "no algorithms option: every algorithm the key supports is accepted (algorithms '*', lib/jwe/decrypt.js:14-16)"
    },
    {
      api: "JWE.createDecrypt().decrypt",
      operation: "decrypt",
      function: "public_key_encryption",
      protocol: "JWE",
      algorithm: [
        {
          from: {
            arg: 1,
            option: "algorithms"
          },
          names: "jwa",
          list: true
        },
        {
          fromMaker: true
        }
      ],
      note: "no algorithms option: every algorithm the key supports is accepted (algorithms '*', lib/jwe/decrypt.js:14-16)"
    },
    {
      api: "JWA.sign",
      operation: "sign",
      function: "signature",
      algorithm: [
        {
          from: 0,
          names: "jwa"
        }
      ],
      note: "the alg argument is not a literal in reach"
    },
    {
      api: "JWA.verify",
      operation: "verify",
      function: "signature",
      algorithm: [
        {
          from: 0,
          names: "jwa"
        }
      ],
      note: "the alg argument is not a literal in reach"
    },
    {
      api: "JWA.encrypt",
      operation: "encrypt",
      function: "public_key_encryption",
      algorithm: [
        {
          from: 0,
          names: "jwa"
        }
      ],
      note: "the alg argument is not a literal in reach (content algorithms such as A256GCM are symmetric)"
    },
    {
      api: "JWA.decrypt",
      operation: "decrypt",
      function: "public_key_encryption",
      algorithm: [
        {
          from: 0,
          names: "jwa"
        }
      ],
      note: "the alg argument is not a literal in reach (content algorithms such as A256GCM are symmetric)"
    },
    {
      api: "JWA.digest",
      operation: "other",
      scope: "symmetric"
    },
    {
      api: "JWA.derive",
      operation: "other",
      scope: "symmetric",
      note: "key derivation (HKDF, PBKDF2, Concat KDF)"
    },
    {
      api: "util.randomBytes",
      operation: "other",
      scope: "symmetric"
    },
    {
      api: "parse",
      operation: "other",
      scope: "symmetric",
      note: "parses a JOSE object without verifying or decrypting it"
    },
    {
      api: "parse.compact",
      operation: "other",
      scope: "symmetric",
      note: "parses a JOSE object without verifying or decrypting it"
    },
    {
      api: "parse.json",
      operation: "other",
      scope: "symmetric",
      note: "parses a JOSE object without verifying or decrypting it"
    }
  ],
  inert: [
    "JWK.isKey",
    "JWK.isKeyStore",
    "JWK.createKeyStore",
    "util.asBuffer",
    "util.base64url.encode",
    "util.base64url.decode",
    "util.utf8.encode",
    "util.utf8.decode"
  ]
};

/**
 * node-jose. `JWK.createKey(kty, size, props)` makes an RSA or EC key (oct is symmetric); `JWS.createSign(opts, key)` and
 * `JWE.createEncrypt(opts, key)` take `alg` from `opts.fields` or the signatory's `header`, else the key's first algorithm;
 * `createVerify` / `createDecrypt` accept every algorithm unless `algorithms` lists them.
 */
export function nodeJose() {
  return {
    /** The library's security facts. */
    security: (): LibrarySecurity[] => [SECURITY],
  };
}

export default nodeJose;
