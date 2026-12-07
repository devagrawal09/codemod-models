import type { LibrarySecurity } from "@codemod-models/security-facts-1";

const SECURITY: LibrarySecurity = {
  library: {
    name: "jsrsasign",
    ecosystem: "npm",
    modules: [
      "jsrsasign"
    ],
    modeledFor: "11.x"
  },
  types: {
    "RSAKey()": [
      "RSAKey"
    ],
    "X509()": [
      "X509"
    ]
  },
  crypto: [
    {
      api: "ECDSA",
      operation: "other",
      function: "signature",
      algorithm: [
        {
          fixed: {
            family: "ECDSA",
            algorithm: "ECDSA",
            key_bits: null,
            function: "signature"
          }
        },
        {
          absent: [{ arg: 0, option: "curve" }],
          default: { family: "ECDSA", algorithm: "ECDSA P-256", parameters: "P-256", key_bits: 256, function: "signature" },
          note: "no curve option: KJUR.crypto.ECDSA uses secp256r1 (P-256) (jsrsasign.js:237)"
        }
      ],
      curve: {
        arg: 0,
        option: "curve"
      },
      note: "no curve option: KJUR.crypto.ECDSA uses secp256r1 (P-256) by default (jsrsasign.js:237: `var g=\"secp256r1\"`, `if(this.curveName===undefined){this.curveName=g}`)"
    },
    {
      api: "ECDSA().generateKeyPairHex",
      operation: "keygen",
      function: "other",
      algorithm: [
        {
          fromMaker: true
        }
      ],
      note: "no curve option: KJUR.crypto.ECDSA uses secp256r1 (P-256) by default (jsrsasign.js:237: `var g=\"secp256r1\"`, `if(this.curveName===undefined){this.curveName=g}`)"
    },
    {
      api: "ECDSA().signHex",
      operation: "sign",
      function: "signature",
      algorithm: [
        {
          fromMaker: true
        }
      ],
      note: "no curve option: KJUR.crypto.ECDSA uses secp256r1 (P-256) by default (jsrsasign.js:237: `var g=\"secp256r1\"`, `if(this.curveName===undefined){this.curveName=g}`)"
    },
    {
      api: "ECDSA().signWithMessageHash",
      operation: "sign",
      function: "signature",
      algorithm: [
        {
          fromMaker: true
        }
      ],
      note: "no curve option: KJUR.crypto.ECDSA uses secp256r1 (P-256) by default (jsrsasign.js:237: `var g=\"secp256r1\"`, `if(this.curveName===undefined){this.curveName=g}`)"
    },
    {
      api: "ECDSA().verifyHex",
      operation: "verify",
      function: "signature",
      algorithm: [
        {
          fromMaker: true
        }
      ],
      note: "no curve option: KJUR.crypto.ECDSA uses secp256r1 (P-256) by default (jsrsasign.js:237: `var g=\"secp256r1\"`, `if(this.curveName===undefined){this.curveName=g}`)"
    },
    {
      api: "ECDSA().verifyWithMessageHash",
      operation: "verify",
      function: "signature",
      algorithm: [
        {
          fromMaker: true
        }
      ],
      note: "no curve option: KJUR.crypto.ECDSA uses secp256r1 (P-256) by default (jsrsasign.js:237: `var g=\"secp256r1\"`, `if(this.curveName===undefined){this.curveName=g}`)"
    },
    {
      api: "KEYUTIL.generateKeypair",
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
            }
          }
        }
      ],
      keySize: 1,
      curve: 1,
      note: "the algorithm argument is not a literal in reach. Defaults: \"EC\" without a curve is secp256r1 (generateKeypair builds KJUR.crypto.ECDSA({curve}), jsrsasign.js:240, whose default is secp256r1, jsrsasign.js:237); \"RSA\" has no default size (RSAGenerate uses the bit length as given, jsrsasign.js:217); the public exponent is fixed at 0x10001"
    },
    {
      api: "KEYUTIL.getKey",
      operation: "key-import",
      function: "other",
      note: "the PEM, hex or JWK passed in decides the algorithm"
    },
    {
      api: "KEYUTIL.getPEM",
      operation: "key-export",
      function: "other",
      algorithm: [
        {
          fromKey: true
        }
      ],
      key: 0,
      note: "the key passed in decides the algorithm"
    },
    {
      api: "KEYUTIL.getJWK",
      operation: "key-export",
      function: "other",
      algorithm: [
        {
          fromKey: true
        }
      ],
      key: 0,
      note: "the key passed in decides the algorithm"
    },
    {
      api: "KEYUTIL.getJWKFromKey",
      operation: "key-export",
      function: "other",
      algorithm: [
        {
          fromKey: true
        }
      ],
      key: 0,
      note: "the key passed in decides the algorithm"
    },
    {
      api: "RSAKey",
      operation: "other",
      function: "other",
      algorithm: [
        {
          fixed: {
            family: "RSA",
            algorithm: "RSA key",
            key_bits: null,
            function: "other"
          }
        }
      ],
      note: "an RSA key object; its size comes from generate() or the key read into it"
    },
    {
      api: "RSAKey().generate",
      operation: "keygen",
      function: "other",
      algorithm: [
        {
          fixed: {
            family: "RSA",
            algorithm: "RSA key pair",
            key_bits: null,
            function: "other"
          }
        }
      ],
      keySize: 0,
      note: "RSAKey.prototype.generate(bits, exponentHex) (jsrsasign.js:217); no default size"
    },
    {
      api: "RSAKey().readPrivateKeyFromPEMString",
      operation: "key-import",
      function: "other",
      algorithm: [
        {
          fixed: {
            family: "RSA",
            algorithm: "RSA key",
            key_bits: null,
            function: "other"
          }
        }
      ],
      note: "the PEM decides the key size"
    },
    {
      api: "RSAKey().sign",
      operation: "sign",
      algorithm: [
        {
          fixed: {
            family: "RSA",
            algorithm: "RSASSA-PKCS1-v1_5",
            key_bits: null,
            function: "signature"
          }
        }
      ],
      note: "the key decides the size"
    },
    {
      api: "RSAKey().signPSS",
      operation: "sign",
      algorithm: [
        {
          fixed: {
            family: "RSA",
            algorithm: "RSASSA-PSS",
            key_bits: null,
            function: "signature"
          }
        }
      ],
      note: "the key decides the size"
    },
    {
      api: "RSAKey().verify",
      operation: "verify",
      algorithm: [
        {
          fixed: {
            family: "RSA",
            algorithm: "RSASSA-PKCS1-v1_5",
            key_bits: null,
            function: "signature"
          }
        }
      ],
      note: "the key decides the size"
    },
    {
      api: "RSAKey().verifyPSS",
      operation: "verify",
      algorithm: [
        {
          fixed: {
            family: "RSA",
            algorithm: "RSASSA-PSS",
            key_bits: null,
            function: "signature"
          }
        }
      ],
      note: "the key decides the size"
    },
    {
      api: "X509",
      operation: "cert-parse",
      function: "other",
      protocol: "X.509",
      note: "the certificate's key and signature algorithm are data, not code"
    },
    {
      api: "X509().readCertPEM",
      operation: "cert-parse",
      function: "other",
      protocol: "X.509",
      note: "the certificate's key and signature algorithm are data, not code"
    },
    {
      api: "X509().readCertHex",
      operation: "cert-parse",
      function: "other",
      protocol: "X.509",
      note: "the certificate's key and signature algorithm are data, not code"
    },
    {
      api: "X509().getPublicKey",
      operation: "key-import",
      function: "other",
      protocol: "X.509",
      note: "the certificate decides the key algorithm"
    },
    {
      api: "X509().verifySignature",
      operation: "cert-verify",
      function: "signature",
      protocol: "X.509",
      note: "the certificate's signature algorithm field and the issuer key decide (jsrsasign.js:243)"
    },
    {
      api: "X509.getPublicKeyFromCertPEM",
      operation: "key-import",
      function: "other",
      protocol: "X.509",
      note: "the certificate decides the key algorithm"
    },
    {
      api: "X509.getPublicKeyFromCertHex",
      operation: "key-import",
      function: "other",
      protocol: "X.509",
      note: "the certificate decides the key algorithm"
    },
    {
      api: "KJUR.crypto.Signature",
      operation: "other",
      function: "signature",
      algorithm: [
        {
          from: {
            arg: 0,
            option: "alg"
          },
          names: {
            MD5withRSA: {
              family: "RSA",
              algorithm: "RSASSA-PKCS1-v1_5 with MD5",
              key_bits: null,
              function: "signature"
            },
            MD5withRSAandMGF1: {
              family: "RSA",
              algorithm: "RSASSA-PSS with MD5",
              key_bits: null,
              function: "signature"
            },
            MD5withECDSA: {
              family: "ECDSA",
              algorithm: "ECDSA with MD5",
              key_bits: null,
              function: "signature"
            },
            MD5withDSA: {
              family: "DSA",
              algorithm: "DSA with MD5",
              key_bits: null,
              function: "signature"
            },
            SHA1withRSA: {
              family: "RSA",
              algorithm: "RSASSA-PKCS1-v1_5 with SHA-1",
              key_bits: null,
              function: "signature"
            },
            SHA1withRSAandMGF1: {
              family: "RSA",
              algorithm: "RSASSA-PSS with SHA-1",
              key_bits: null,
              function: "signature"
            },
            SHA1withECDSA: {
              family: "ECDSA",
              algorithm: "ECDSA with SHA-1",
              key_bits: null,
              function: "signature"
            },
            SHA1withDSA: {
              family: "DSA",
              algorithm: "DSA with SHA-1",
              key_bits: null,
              function: "signature"
            },
            SHA224withRSA: {
              family: "RSA",
              algorithm: "RSASSA-PKCS1-v1_5 with SHA-224",
              key_bits: null,
              function: "signature"
            },
            SHA224withRSAandMGF1: {
              family: "RSA",
              algorithm: "RSASSA-PSS with SHA-224",
              key_bits: null,
              function: "signature"
            },
            SHA224withECDSA: {
              family: "ECDSA",
              algorithm: "ECDSA with SHA-224",
              key_bits: null,
              function: "signature"
            },
            SHA224withDSA: {
              family: "DSA",
              algorithm: "DSA with SHA-224",
              key_bits: null,
              function: "signature"
            },
            SHA256withRSA: {
              family: "RSA",
              algorithm: "RSASSA-PKCS1-v1_5 with SHA-256",
              key_bits: null,
              function: "signature"
            },
            SHA256withRSAandMGF1: {
              family: "RSA",
              algorithm: "RSASSA-PSS with SHA-256",
              key_bits: null,
              function: "signature"
            },
            SHA256withECDSA: {
              family: "ECDSA",
              algorithm: "ECDSA with SHA-256",
              key_bits: null,
              function: "signature"
            },
            SHA256withDSA: {
              family: "DSA",
              algorithm: "DSA with SHA-256",
              key_bits: null,
              function: "signature"
            },
            SHA384withRSA: {
              family: "RSA",
              algorithm: "RSASSA-PKCS1-v1_5 with SHA-384",
              key_bits: null,
              function: "signature"
            },
            SHA384withRSAandMGF1: {
              family: "RSA",
              algorithm: "RSASSA-PSS with SHA-384",
              key_bits: null,
              function: "signature"
            },
            SHA384withECDSA: {
              family: "ECDSA",
              algorithm: "ECDSA with SHA-384",
              key_bits: null,
              function: "signature"
            },
            SHA384withDSA: {
              family: "DSA",
              algorithm: "DSA with SHA-384",
              key_bits: null,
              function: "signature"
            },
            SHA512withRSA: {
              family: "RSA",
              algorithm: "RSASSA-PKCS1-v1_5 with SHA-512",
              key_bits: null,
              function: "signature"
            },
            SHA512withRSAandMGF1: {
              family: "RSA",
              algorithm: "RSASSA-PSS with SHA-512",
              key_bits: null,
              function: "signature"
            },
            SHA512withECDSA: {
              family: "ECDSA",
              algorithm: "ECDSA with SHA-512",
              key_bits: null,
              function: "signature"
            },
            SHA512withDSA: {
              family: "DSA",
              algorithm: "DSA with SHA-512",
              key_bits: null,
              function: "signature"
            },
            RIPEMD160withRSA: {
              family: "RSA",
              algorithm: "RSASSA-PKCS1-v1_5 with RIPEMD-160",
              key_bits: null,
              function: "signature"
            },
            RIPEMD160withRSAandMGF1: {
              family: "RSA",
              algorithm: "RSASSA-PSS with RIPEMD-160",
              key_bits: null,
              function: "signature"
            },
            RIPEMD160withECDSA: {
              family: "ECDSA",
              algorithm: "ECDSA with RIPEMD-160",
              key_bits: null,
              function: "signature"
            },
            RIPEMD160withDSA: {
              family: "DSA",
              algorithm: "DSA with RIPEMD-160",
              key_bits: null,
              function: "signature"
            },
            HmacSHA1: "symmetric",
            HmacSHA224: "symmetric",
            HmacSHA256: "symmetric",
            HmacSHA384: "symmetric",
            HmacSHA512: "symmetric",
            HmacMD5: "symmetric",
            HmacRIPEMD160: "symmetric"
          }
        }
      ],
      note: "no alg option: the Signature object needs one (`{ alg: \"SHA256withRSA\" }`); `setAlgAndProvider` is not read"
    },
    {
      api: "crypto.Signature",
      operation: "other",
      function: "signature",
      algorithm: [
        {
          from: {
            arg: 0,
            option: "alg"
          },
          names: {
            MD5withRSA: {
              family: "RSA",
              algorithm: "RSASSA-PKCS1-v1_5 with MD5",
              key_bits: null,
              function: "signature"
            },
            MD5withRSAandMGF1: {
              family: "RSA",
              algorithm: "RSASSA-PSS with MD5",
              key_bits: null,
              function: "signature"
            },
            MD5withECDSA: {
              family: "ECDSA",
              algorithm: "ECDSA with MD5",
              key_bits: null,
              function: "signature"
            },
            MD5withDSA: {
              family: "DSA",
              algorithm: "DSA with MD5",
              key_bits: null,
              function: "signature"
            },
            SHA1withRSA: {
              family: "RSA",
              algorithm: "RSASSA-PKCS1-v1_5 with SHA-1",
              key_bits: null,
              function: "signature"
            },
            SHA1withRSAandMGF1: {
              family: "RSA",
              algorithm: "RSASSA-PSS with SHA-1",
              key_bits: null,
              function: "signature"
            },
            SHA1withECDSA: {
              family: "ECDSA",
              algorithm: "ECDSA with SHA-1",
              key_bits: null,
              function: "signature"
            },
            SHA1withDSA: {
              family: "DSA",
              algorithm: "DSA with SHA-1",
              key_bits: null,
              function: "signature"
            },
            SHA224withRSA: {
              family: "RSA",
              algorithm: "RSASSA-PKCS1-v1_5 with SHA-224",
              key_bits: null,
              function: "signature"
            },
            SHA224withRSAandMGF1: {
              family: "RSA",
              algorithm: "RSASSA-PSS with SHA-224",
              key_bits: null,
              function: "signature"
            },
            SHA224withECDSA: {
              family: "ECDSA",
              algorithm: "ECDSA with SHA-224",
              key_bits: null,
              function: "signature"
            },
            SHA224withDSA: {
              family: "DSA",
              algorithm: "DSA with SHA-224",
              key_bits: null,
              function: "signature"
            },
            SHA256withRSA: {
              family: "RSA",
              algorithm: "RSASSA-PKCS1-v1_5 with SHA-256",
              key_bits: null,
              function: "signature"
            },
            SHA256withRSAandMGF1: {
              family: "RSA",
              algorithm: "RSASSA-PSS with SHA-256",
              key_bits: null,
              function: "signature"
            },
            SHA256withECDSA: {
              family: "ECDSA",
              algorithm: "ECDSA with SHA-256",
              key_bits: null,
              function: "signature"
            },
            SHA256withDSA: {
              family: "DSA",
              algorithm: "DSA with SHA-256",
              key_bits: null,
              function: "signature"
            },
            SHA384withRSA: {
              family: "RSA",
              algorithm: "RSASSA-PKCS1-v1_5 with SHA-384",
              key_bits: null,
              function: "signature"
            },
            SHA384withRSAandMGF1: {
              family: "RSA",
              algorithm: "RSASSA-PSS with SHA-384",
              key_bits: null,
              function: "signature"
            },
            SHA384withECDSA: {
              family: "ECDSA",
              algorithm: "ECDSA with SHA-384",
              key_bits: null,
              function: "signature"
            },
            SHA384withDSA: {
              family: "DSA",
              algorithm: "DSA with SHA-384",
              key_bits: null,
              function: "signature"
            },
            SHA512withRSA: {
              family: "RSA",
              algorithm: "RSASSA-PKCS1-v1_5 with SHA-512",
              key_bits: null,
              function: "signature"
            },
            SHA512withRSAandMGF1: {
              family: "RSA",
              algorithm: "RSASSA-PSS with SHA-512",
              key_bits: null,
              function: "signature"
            },
            SHA512withECDSA: {
              family: "ECDSA",
              algorithm: "ECDSA with SHA-512",
              key_bits: null,
              function: "signature"
            },
            SHA512withDSA: {
              family: "DSA",
              algorithm: "DSA with SHA-512",
              key_bits: null,
              function: "signature"
            },
            RIPEMD160withRSA: {
              family: "RSA",
              algorithm: "RSASSA-PKCS1-v1_5 with RIPEMD-160",
              key_bits: null,
              function: "signature"
            },
            RIPEMD160withRSAandMGF1: {
              family: "RSA",
              algorithm: "RSASSA-PSS with RIPEMD-160",
              key_bits: null,
              function: "signature"
            },
            RIPEMD160withECDSA: {
              family: "ECDSA",
              algorithm: "ECDSA with RIPEMD-160",
              key_bits: null,
              function: "signature"
            },
            RIPEMD160withDSA: {
              family: "DSA",
              algorithm: "DSA with RIPEMD-160",
              key_bits: null,
              function: "signature"
            },
            HmacSHA1: "symmetric",
            HmacSHA224: "symmetric",
            HmacSHA256: "symmetric",
            HmacSHA384: "symmetric",
            HmacSHA512: "symmetric",
            HmacMD5: "symmetric",
            HmacRIPEMD160: "symmetric"
          }
        }
      ],
      note: "no alg option: the Signature object needs one (`{ alg: \"SHA256withRSA\" }`); `setAlgAndProvider` is not read"
    },
    {
      api: "KJUR.crypto.Signature().sign",
      operation: "sign",
      function: "signature",
      algorithm: [
        {
          fromMaker: true
        }
      ],
      note: "no alg option: the Signature object needs one (`{ alg: \"SHA256withRSA\" }`); `setAlgAndProvider` is not read"
    },
    {
      api: "crypto.Signature().sign",
      operation: "sign",
      function: "signature",
      algorithm: [
        {
          fromMaker: true
        }
      ],
      note: "no alg option: the Signature object needs one (`{ alg: \"SHA256withRSA\" }`); `setAlgAndProvider` is not read"
    },
    {
      api: "KJUR.crypto.Signature().signString",
      operation: "sign",
      function: "signature",
      algorithm: [
        {
          fromMaker: true
        }
      ],
      note: "no alg option: the Signature object needs one (`{ alg: \"SHA256withRSA\" }`); `setAlgAndProvider` is not read"
    },
    {
      api: "crypto.Signature().signString",
      operation: "sign",
      function: "signature",
      algorithm: [
        {
          fromMaker: true
        }
      ],
      note: "no alg option: the Signature object needs one (`{ alg: \"SHA256withRSA\" }`); `setAlgAndProvider` is not read"
    },
    {
      api: "KJUR.crypto.Signature().signHex",
      operation: "sign",
      function: "signature",
      algorithm: [
        {
          fromMaker: true
        }
      ],
      note: "no alg option: the Signature object needs one (`{ alg: \"SHA256withRSA\" }`); `setAlgAndProvider` is not read"
    },
    {
      api: "crypto.Signature().signHex",
      operation: "sign",
      function: "signature",
      algorithm: [
        {
          fromMaker: true
        }
      ],
      note: "no alg option: the Signature object needs one (`{ alg: \"SHA256withRSA\" }`); `setAlgAndProvider` is not read"
    },
    {
      api: "KJUR.crypto.Signature().verify",
      operation: "verify",
      function: "signature",
      algorithm: [
        {
          fromMaker: true
        }
      ],
      note: "no alg option: the Signature object needs one (`{ alg: \"SHA256withRSA\" }`); `setAlgAndProvider` is not read"
    },
    {
      api: "crypto.Signature().verify",
      operation: "verify",
      function: "signature",
      algorithm: [
        {
          fromMaker: true
        }
      ],
      note: "no alg option: the Signature object needs one (`{ alg: \"SHA256withRSA\" }`); `setAlgAndProvider` is not read"
    },
    {
      api: "KJUR.crypto.ECDSA",
      operation: "other",
      function: "signature",
      algorithm: [
        {
          fixed: {
            family: "ECDSA",
            algorithm: "ECDSA",
            key_bits: null,
            function: "signature"
          }
        },
        {
          absent: [{ arg: 0, option: "curve" }],
          default: { family: "ECDSA", algorithm: "ECDSA P-256", parameters: "P-256", key_bits: 256, function: "signature" },
          note: "no curve option: KJUR.crypto.ECDSA uses secp256r1 (P-256) (jsrsasign.js:237)"
        }
      ],
      curve: {
        arg: 0,
        option: "curve"
      },
      note: "no curve option: KJUR.crypto.ECDSA uses secp256r1 (P-256) by default (jsrsasign.js:237: `var g=\"secp256r1\"`, `if(this.curveName===undefined){this.curveName=g}`)"
    },
    {
      api: "crypto.ECDSA",
      operation: "other",
      function: "signature",
      algorithm: [
        {
          fixed: {
            family: "ECDSA",
            algorithm: "ECDSA",
            key_bits: null,
            function: "signature"
          }
        },
        {
          absent: [{ arg: 0, option: "curve" }],
          default: { family: "ECDSA", algorithm: "ECDSA P-256", parameters: "P-256", key_bits: 256, function: "signature" },
          note: "no curve option: KJUR.crypto.ECDSA uses secp256r1 (P-256) (jsrsasign.js:237)"
        }
      ],
      curve: {
        arg: 0,
        option: "curve"
      },
      note: "no curve option: KJUR.crypto.ECDSA uses secp256r1 (P-256) by default (jsrsasign.js:237: `var g=\"secp256r1\"`, `if(this.curveName===undefined){this.curveName=g}`)"
    },
    {
      api: "KJUR.crypto.ECDSA().generateKeyPairHex",
      operation: "keygen",
      function: "other",
      algorithm: [
        {
          fromMaker: true
        }
      ],
      note: "no curve option: KJUR.crypto.ECDSA uses secp256r1 (P-256) by default (jsrsasign.js:237: `var g=\"secp256r1\"`, `if(this.curveName===undefined){this.curveName=g}`)"
    },
    {
      api: "crypto.ECDSA().generateKeyPairHex",
      operation: "keygen",
      function: "other",
      algorithm: [
        {
          fromMaker: true
        }
      ],
      note: "no curve option: KJUR.crypto.ECDSA uses secp256r1 (P-256) by default (jsrsasign.js:237: `var g=\"secp256r1\"`, `if(this.curveName===undefined){this.curveName=g}`)"
    },
    {
      api: "KJUR.crypto.ECDSA().signHex",
      operation: "sign",
      function: "signature",
      algorithm: [
        {
          fromMaker: true
        }
      ],
      note: "no curve option: KJUR.crypto.ECDSA uses secp256r1 (P-256) by default (jsrsasign.js:237: `var g=\"secp256r1\"`, `if(this.curveName===undefined){this.curveName=g}`)"
    },
    {
      api: "crypto.ECDSA().signHex",
      operation: "sign",
      function: "signature",
      algorithm: [
        {
          fromMaker: true
        }
      ],
      note: "no curve option: KJUR.crypto.ECDSA uses secp256r1 (P-256) by default (jsrsasign.js:237: `var g=\"secp256r1\"`, `if(this.curveName===undefined){this.curveName=g}`)"
    },
    {
      api: "KJUR.crypto.ECDSA().signWithMessageHash",
      operation: "sign",
      function: "signature",
      algorithm: [
        {
          fromMaker: true
        }
      ],
      note: "no curve option: KJUR.crypto.ECDSA uses secp256r1 (P-256) by default (jsrsasign.js:237: `var g=\"secp256r1\"`, `if(this.curveName===undefined){this.curveName=g}`)"
    },
    {
      api: "crypto.ECDSA().signWithMessageHash",
      operation: "sign",
      function: "signature",
      algorithm: [
        {
          fromMaker: true
        }
      ],
      note: "no curve option: KJUR.crypto.ECDSA uses secp256r1 (P-256) by default (jsrsasign.js:237: `var g=\"secp256r1\"`, `if(this.curveName===undefined){this.curveName=g}`)"
    },
    {
      api: "KJUR.crypto.ECDSA().verifyHex",
      operation: "verify",
      function: "signature",
      algorithm: [
        {
          fromMaker: true
        }
      ],
      note: "no curve option: KJUR.crypto.ECDSA uses secp256r1 (P-256) by default (jsrsasign.js:237: `var g=\"secp256r1\"`, `if(this.curveName===undefined){this.curveName=g}`)"
    },
    {
      api: "crypto.ECDSA().verifyHex",
      operation: "verify",
      function: "signature",
      algorithm: [
        {
          fromMaker: true
        }
      ],
      note: "no curve option: KJUR.crypto.ECDSA uses secp256r1 (P-256) by default (jsrsasign.js:237: `var g=\"secp256r1\"`, `if(this.curveName===undefined){this.curveName=g}`)"
    },
    {
      api: "KJUR.crypto.ECDSA().verifyWithMessageHash",
      operation: "verify",
      function: "signature",
      algorithm: [
        {
          fromMaker: true
        }
      ],
      note: "no curve option: KJUR.crypto.ECDSA uses secp256r1 (P-256) by default (jsrsasign.js:237: `var g=\"secp256r1\"`, `if(this.curveName===undefined){this.curveName=g}`)"
    },
    {
      api: "crypto.ECDSA().verifyWithMessageHash",
      operation: "verify",
      function: "signature",
      algorithm: [
        {
          fromMaker: true
        }
      ],
      note: "no curve option: KJUR.crypto.ECDSA uses secp256r1 (P-256) by default (jsrsasign.js:237: `var g=\"secp256r1\"`, `if(this.curveName===undefined){this.curveName=g}`)"
    },
    {
      api: "KJUR.crypto.Cipher.encrypt",
      operation: "other",
      scope: "symmetric",
      note: "11.x encrypts only with DES-EDE3-CBC / AES-CBC (jsrsasign.js:236); the RSA encryption @types/jsrsasign 10.5 documents is gone"
    },
    {
      api: "crypto.Cipher.encrypt",
      operation: "other",
      scope: "symmetric",
      note: "11.x encrypts only with DES-EDE3-CBC / AES-CBC (jsrsasign.js:236); the RSA encryption @types/jsrsasign 10.5 documents is gone"
    },
    {
      api: "KJUR.crypto.Cipher.decrypt",
      operation: "other",
      scope: "symmetric",
      note: "11.x decrypts only DES-EDE3-CBC / AES-CBC (jsrsasign.js:236)"
    },
    {
      api: "crypto.Cipher.decrypt",
      operation: "other",
      scope: "symmetric",
      note: "11.x decrypts only DES-EDE3-CBC / AES-CBC (jsrsasign.js:236)"
    },
    {
      api: "KJUR.crypto.MessageDigest",
      operation: "other",
      scope: "symmetric"
    },
    {
      api: "crypto.MessageDigest",
      operation: "other",
      scope: "symmetric"
    },
    {
      api: "KJUR.crypto.Mac",
      operation: "other",
      scope: "symmetric"
    },
    {
      api: "crypto.Mac",
      operation: "other",
      scope: "symmetric"
    },
    {
      api: "KJUR.crypto.Util.hashString",
      operation: "other",
      scope: "symmetric"
    },
    {
      api: "crypto.Util.hashString",
      operation: "other",
      scope: "symmetric"
    },
    {
      api: "KJUR.crypto.Util.hashHex",
      operation: "other",
      scope: "symmetric"
    },
    {
      api: "crypto.Util.hashHex",
      operation: "other",
      scope: "symmetric"
    },
    {
      api: "KJUR.crypto.Util.sha1",
      operation: "other",
      scope: "symmetric"
    },
    {
      api: "crypto.Util.sha1",
      operation: "other",
      scope: "symmetric"
    },
    {
      api: "KJUR.crypto.Util.sha256",
      operation: "other",
      scope: "symmetric"
    },
    {
      api: "crypto.Util.sha256",
      operation: "other",
      scope: "symmetric"
    },
    {
      api: "KJUR.crypto.Util.sha256Hex",
      operation: "other",
      scope: "symmetric"
    },
    {
      api: "crypto.Util.sha256Hex",
      operation: "other",
      scope: "symmetric"
    },
    {
      api: "KJUR.crypto.Util.sha512",
      operation: "other",
      scope: "symmetric"
    },
    {
      api: "crypto.Util.sha512",
      operation: "other",
      scope: "symmetric"
    },
    {
      api: "KJUR.crypto.Util.md5",
      operation: "other",
      scope: "symmetric"
    },
    {
      api: "crypto.Util.md5",
      operation: "other",
      scope: "symmetric"
    },
    {
      api: "KJUR.crypto.Util.ripemd160",
      operation: "other",
      scope: "symmetric"
    },
    {
      api: "crypto.Util.ripemd160",
      operation: "other",
      scope: "symmetric"
    },
    {
      api: "KJUR.crypto.Util.getRandomHexOfNbytes",
      operation: "other",
      scope: "symmetric"
    },
    {
      api: "crypto.Util.getRandomHexOfNbytes",
      operation: "other",
      scope: "symmetric"
    },
    {
      api: "KJUR.crypto.Util.getRandomHexOfNbits",
      operation: "other",
      scope: "symmetric"
    },
    {
      api: "crypto.Util.getRandomHexOfNbits",
      operation: "other",
      scope: "symmetric"
    },
    {
      api: "KJUR.crypto.Util.getRandomBigIntegerOfNbytes",
      operation: "other",
      scope: "symmetric"
    },
    {
      api: "crypto.Util.getRandomBigIntegerOfNbytes",
      operation: "other",
      scope: "symmetric"
    },
    {
      api: "KJUR.crypto.Util.getRandomBigIntegerOfNbits",
      operation: "other",
      scope: "symmetric"
    },
    {
      api: "crypto.Util.getRandomBigIntegerOfNbits",
      operation: "other",
      scope: "symmetric"
    },
    {
      api: "KJUR.jws.JWS.sign",
      operation: "jwt-sign",
      function: "signature",
      protocol: "JWS",
      algorithm: [
        {
          from: 0,
          names: "jwa"
        },
        {
          from: {
            arg: 1,
            option: "alg"
          },
          names: "jwa"
        }
      ],
      payload: 2,
      note: "the alg argument is not a literal in reach; an empty alg takes the header's alg (jsrsasign.js:245)"
    },
    {
      api: "jws.JWS.sign",
      operation: "jwt-sign",
      function: "signature",
      protocol: "JWS",
      algorithm: [
        {
          from: 0,
          names: "jwa"
        },
        {
          from: {
            arg: 1,
            option: "alg"
          },
          names: "jwa"
        }
      ],
      payload: 2,
      note: "the alg argument is not a literal in reach; an empty alg takes the header's alg (jsrsasign.js:245)"
    },
    {
      api: "KJUR.jws.JWS.verify",
      operation: "jwt-verify",
      function: "signature",
      protocol: "JWS",
      algorithm: [
        {
          from: 2,
          names: "jwa",
          list: true
        },
        {
          fromKey: true
        }
      ],
      key: 1,
      note: "no acceptAlgs: JWS.verify accepts the token header's alg, any of RS*, PS*, ES*, HS* (jsrsasign.js:245), so a string key can verify an HS* token"
    },
    {
      api: "jws.JWS.verify",
      operation: "jwt-verify",
      function: "signature",
      protocol: "JWS",
      algorithm: [
        {
          from: 2,
          names: "jwa",
          list: true
        },
        {
          fromKey: true
        }
      ],
      key: 1,
      note: "no acceptAlgs: JWS.verify accepts the token header's alg, any of RS*, PS*, ES*, HS* (jsrsasign.js:245), so a string key can verify an HS* token"
    },
    {
      api: "KJUR.jws.JWS.verifyJWT",
      operation: "jwt-verify",
      function: "signature",
      protocol: "JWT",
      algorithm: [
        {
          from: {
            arg: 2,
            option: "alg"
          },
          names: "jwa",
          list: true
        },
        {
          fromKey: true
        }
      ],
      key: 1,
      note: "acceptField.alg is required (jsrsasign.js:245) but not a literal list in reach"
    },
    {
      api: "jws.JWS.verifyJWT",
      operation: "jwt-verify",
      function: "signature",
      protocol: "JWT",
      algorithm: [
        {
          from: {
            arg: 2,
            option: "alg"
          },
          names: "jwa",
          list: true
        },
        {
          fromKey: true
        }
      ],
      key: 1,
      note: "acceptField.alg is required (jsrsasign.js:245) but not a literal list in reach"
    },
    {
      api: "KJUR.jws.JWS.parse",
      operation: "other",
      scope: "symmetric",
      note: "parses a JWS without verifying it"
    },
    {
      api: "jws.JWS.parse",
      operation: "other",
      scope: "symmetric",
      note: "parses a JWS without verifying it"
    },
    {
      api: "KJUR.jws.JWS.readSafeJSONString",
      operation: "other",
      scope: "symmetric",
      note: "parses JSON"
    },
    {
      api: "jws.JWS.readSafeJSONString",
      operation: "other",
      scope: "symmetric",
      note: "parses JSON"
    },
    {
      api: "KJUR.asn1.x509.Certificate",
      operation: "sign",
      function: "signature",
      protocol: "X.509",
      algorithm: [
        {
          from: {
            arg: 0,
            option: "sigalg"
          },
          names: {
            MD5withRSA: {
              family: "RSA",
              algorithm: "RSASSA-PKCS1-v1_5 with MD5",
              key_bits: null,
              function: "signature"
            },
            MD5withRSAandMGF1: {
              family: "RSA",
              algorithm: "RSASSA-PSS with MD5",
              key_bits: null,
              function: "signature"
            },
            MD5withECDSA: {
              family: "ECDSA",
              algorithm: "ECDSA with MD5",
              key_bits: null,
              function: "signature"
            },
            MD5withDSA: {
              family: "DSA",
              algorithm: "DSA with MD5",
              key_bits: null,
              function: "signature"
            },
            SHA1withRSA: {
              family: "RSA",
              algorithm: "RSASSA-PKCS1-v1_5 with SHA-1",
              key_bits: null,
              function: "signature"
            },
            SHA1withRSAandMGF1: {
              family: "RSA",
              algorithm: "RSASSA-PSS with SHA-1",
              key_bits: null,
              function: "signature"
            },
            SHA1withECDSA: {
              family: "ECDSA",
              algorithm: "ECDSA with SHA-1",
              key_bits: null,
              function: "signature"
            },
            SHA1withDSA: {
              family: "DSA",
              algorithm: "DSA with SHA-1",
              key_bits: null,
              function: "signature"
            },
            SHA224withRSA: {
              family: "RSA",
              algorithm: "RSASSA-PKCS1-v1_5 with SHA-224",
              key_bits: null,
              function: "signature"
            },
            SHA224withRSAandMGF1: {
              family: "RSA",
              algorithm: "RSASSA-PSS with SHA-224",
              key_bits: null,
              function: "signature"
            },
            SHA224withECDSA: {
              family: "ECDSA",
              algorithm: "ECDSA with SHA-224",
              key_bits: null,
              function: "signature"
            },
            SHA224withDSA: {
              family: "DSA",
              algorithm: "DSA with SHA-224",
              key_bits: null,
              function: "signature"
            },
            SHA256withRSA: {
              family: "RSA",
              algorithm: "RSASSA-PKCS1-v1_5 with SHA-256",
              key_bits: null,
              function: "signature"
            },
            SHA256withRSAandMGF1: {
              family: "RSA",
              algorithm: "RSASSA-PSS with SHA-256",
              key_bits: null,
              function: "signature"
            },
            SHA256withECDSA: {
              family: "ECDSA",
              algorithm: "ECDSA with SHA-256",
              key_bits: null,
              function: "signature"
            },
            SHA256withDSA: {
              family: "DSA",
              algorithm: "DSA with SHA-256",
              key_bits: null,
              function: "signature"
            },
            SHA384withRSA: {
              family: "RSA",
              algorithm: "RSASSA-PKCS1-v1_5 with SHA-384",
              key_bits: null,
              function: "signature"
            },
            SHA384withRSAandMGF1: {
              family: "RSA",
              algorithm: "RSASSA-PSS with SHA-384",
              key_bits: null,
              function: "signature"
            },
            SHA384withECDSA: {
              family: "ECDSA",
              algorithm: "ECDSA with SHA-384",
              key_bits: null,
              function: "signature"
            },
            SHA384withDSA: {
              family: "DSA",
              algorithm: "DSA with SHA-384",
              key_bits: null,
              function: "signature"
            },
            SHA512withRSA: {
              family: "RSA",
              algorithm: "RSASSA-PKCS1-v1_5 with SHA-512",
              key_bits: null,
              function: "signature"
            },
            SHA512withRSAandMGF1: {
              family: "RSA",
              algorithm: "RSASSA-PSS with SHA-512",
              key_bits: null,
              function: "signature"
            },
            SHA512withECDSA: {
              family: "ECDSA",
              algorithm: "ECDSA with SHA-512",
              key_bits: null,
              function: "signature"
            },
            SHA512withDSA: {
              family: "DSA",
              algorithm: "DSA with SHA-512",
              key_bits: null,
              function: "signature"
            },
            RIPEMD160withRSA: {
              family: "RSA",
              algorithm: "RSASSA-PKCS1-v1_5 with RIPEMD-160",
              key_bits: null,
              function: "signature"
            },
            RIPEMD160withRSAandMGF1: {
              family: "RSA",
              algorithm: "RSASSA-PSS with RIPEMD-160",
              key_bits: null,
              function: "signature"
            },
            RIPEMD160withECDSA: {
              family: "ECDSA",
              algorithm: "ECDSA with RIPEMD-160",
              key_bits: null,
              function: "signature"
            },
            RIPEMD160withDSA: {
              family: "DSA",
              algorithm: "DSA with RIPEMD-160",
              key_bits: null,
              function: "signature"
            },
            HmacSHA1: "symmetric",
            HmacSHA224: "symmetric",
            HmacSHA256: "symmetric",
            HmacSHA384: "symmetric",
            HmacSHA512: "symmetric",
            HmacMD5: "symmetric",
            HmacRIPEMD160: "symmetric"
          }
        },
        {
          fromKey: true
        }
      ],
      key: {
        arg: 0,
        option: "cakey"
      },
      note: "no sigalg literal in reach: the signing key (cakey) decides the family"
    },
    {
      api: "asn1.x509.Certificate",
      operation: "sign",
      function: "signature",
      protocol: "X.509",
      algorithm: [
        {
          from: {
            arg: 0,
            option: "sigalg"
          },
          names: {
            MD5withRSA: {
              family: "RSA",
              algorithm: "RSASSA-PKCS1-v1_5 with MD5",
              key_bits: null,
              function: "signature"
            },
            MD5withRSAandMGF1: {
              family: "RSA",
              algorithm: "RSASSA-PSS with MD5",
              key_bits: null,
              function: "signature"
            },
            MD5withECDSA: {
              family: "ECDSA",
              algorithm: "ECDSA with MD5",
              key_bits: null,
              function: "signature"
            },
            MD5withDSA: {
              family: "DSA",
              algorithm: "DSA with MD5",
              key_bits: null,
              function: "signature"
            },
            SHA1withRSA: {
              family: "RSA",
              algorithm: "RSASSA-PKCS1-v1_5 with SHA-1",
              key_bits: null,
              function: "signature"
            },
            SHA1withRSAandMGF1: {
              family: "RSA",
              algorithm: "RSASSA-PSS with SHA-1",
              key_bits: null,
              function: "signature"
            },
            SHA1withECDSA: {
              family: "ECDSA",
              algorithm: "ECDSA with SHA-1",
              key_bits: null,
              function: "signature"
            },
            SHA1withDSA: {
              family: "DSA",
              algorithm: "DSA with SHA-1",
              key_bits: null,
              function: "signature"
            },
            SHA224withRSA: {
              family: "RSA",
              algorithm: "RSASSA-PKCS1-v1_5 with SHA-224",
              key_bits: null,
              function: "signature"
            },
            SHA224withRSAandMGF1: {
              family: "RSA",
              algorithm: "RSASSA-PSS with SHA-224",
              key_bits: null,
              function: "signature"
            },
            SHA224withECDSA: {
              family: "ECDSA",
              algorithm: "ECDSA with SHA-224",
              key_bits: null,
              function: "signature"
            },
            SHA224withDSA: {
              family: "DSA",
              algorithm: "DSA with SHA-224",
              key_bits: null,
              function: "signature"
            },
            SHA256withRSA: {
              family: "RSA",
              algorithm: "RSASSA-PKCS1-v1_5 with SHA-256",
              key_bits: null,
              function: "signature"
            },
            SHA256withRSAandMGF1: {
              family: "RSA",
              algorithm: "RSASSA-PSS with SHA-256",
              key_bits: null,
              function: "signature"
            },
            SHA256withECDSA: {
              family: "ECDSA",
              algorithm: "ECDSA with SHA-256",
              key_bits: null,
              function: "signature"
            },
            SHA256withDSA: {
              family: "DSA",
              algorithm: "DSA with SHA-256",
              key_bits: null,
              function: "signature"
            },
            SHA384withRSA: {
              family: "RSA",
              algorithm: "RSASSA-PKCS1-v1_5 with SHA-384",
              key_bits: null,
              function: "signature"
            },
            SHA384withRSAandMGF1: {
              family: "RSA",
              algorithm: "RSASSA-PSS with SHA-384",
              key_bits: null,
              function: "signature"
            },
            SHA384withECDSA: {
              family: "ECDSA",
              algorithm: "ECDSA with SHA-384",
              key_bits: null,
              function: "signature"
            },
            SHA384withDSA: {
              family: "DSA",
              algorithm: "DSA with SHA-384",
              key_bits: null,
              function: "signature"
            },
            SHA512withRSA: {
              family: "RSA",
              algorithm: "RSASSA-PKCS1-v1_5 with SHA-512",
              key_bits: null,
              function: "signature"
            },
            SHA512withRSAandMGF1: {
              family: "RSA",
              algorithm: "RSASSA-PSS with SHA-512",
              key_bits: null,
              function: "signature"
            },
            SHA512withECDSA: {
              family: "ECDSA",
              algorithm: "ECDSA with SHA-512",
              key_bits: null,
              function: "signature"
            },
            SHA512withDSA: {
              family: "DSA",
              algorithm: "DSA with SHA-512",
              key_bits: null,
              function: "signature"
            },
            RIPEMD160withRSA: {
              family: "RSA",
              algorithm: "RSASSA-PKCS1-v1_5 with RIPEMD-160",
              key_bits: null,
              function: "signature"
            },
            RIPEMD160withRSAandMGF1: {
              family: "RSA",
              algorithm: "RSASSA-PSS with RIPEMD-160",
              key_bits: null,
              function: "signature"
            },
            RIPEMD160withECDSA: {
              family: "ECDSA",
              algorithm: "ECDSA with RIPEMD-160",
              key_bits: null,
              function: "signature"
            },
            RIPEMD160withDSA: {
              family: "DSA",
              algorithm: "DSA with RIPEMD-160",
              key_bits: null,
              function: "signature"
            },
            HmacSHA1: "symmetric",
            HmacSHA224: "symmetric",
            HmacSHA256: "symmetric",
            HmacSHA384: "symmetric",
            HmacSHA512: "symmetric",
            HmacMD5: "symmetric",
            HmacRIPEMD160: "symmetric"
          }
        },
        {
          fromKey: true
        }
      ],
      key: {
        arg: 0,
        option: "cakey"
      },
      note: "no sigalg literal in reach: the signing key (cakey) decides the family"
    },
    {
      api: "KJUR.asn1.x509.Certificate().sign",
      operation: "sign",
      function: "signature",
      protocol: "X.509",
      algorithm: [
        {
          fromMaker: true
        }
      ],
      note: "no sigalg literal in reach: the signing key (cakey) decides the family"
    },
    {
      api: "asn1.x509.Certificate().sign",
      operation: "sign",
      function: "signature",
      protocol: "X.509",
      algorithm: [
        {
          fromMaker: true
        }
      ],
      note: "no sigalg literal in reach: the signing key (cakey) decides the family"
    },
    {
      api: "KJUR.asn1.x509.X509Util.newCertPEM",
      operation: "sign",
      function: "signature",
      protocol: "X.509",
      algorithm: [
        {
          from: {
            arg: 0,
            option: "sigalg"
          },
          names: {
            MD5withRSA: {
              family: "RSA",
              algorithm: "RSASSA-PKCS1-v1_5 with MD5",
              key_bits: null,
              function: "signature"
            },
            MD5withRSAandMGF1: {
              family: "RSA",
              algorithm: "RSASSA-PSS with MD5",
              key_bits: null,
              function: "signature"
            },
            MD5withECDSA: {
              family: "ECDSA",
              algorithm: "ECDSA with MD5",
              key_bits: null,
              function: "signature"
            },
            MD5withDSA: {
              family: "DSA",
              algorithm: "DSA with MD5",
              key_bits: null,
              function: "signature"
            },
            SHA1withRSA: {
              family: "RSA",
              algorithm: "RSASSA-PKCS1-v1_5 with SHA-1",
              key_bits: null,
              function: "signature"
            },
            SHA1withRSAandMGF1: {
              family: "RSA",
              algorithm: "RSASSA-PSS with SHA-1",
              key_bits: null,
              function: "signature"
            },
            SHA1withECDSA: {
              family: "ECDSA",
              algorithm: "ECDSA with SHA-1",
              key_bits: null,
              function: "signature"
            },
            SHA1withDSA: {
              family: "DSA",
              algorithm: "DSA with SHA-1",
              key_bits: null,
              function: "signature"
            },
            SHA224withRSA: {
              family: "RSA",
              algorithm: "RSASSA-PKCS1-v1_5 with SHA-224",
              key_bits: null,
              function: "signature"
            },
            SHA224withRSAandMGF1: {
              family: "RSA",
              algorithm: "RSASSA-PSS with SHA-224",
              key_bits: null,
              function: "signature"
            },
            SHA224withECDSA: {
              family: "ECDSA",
              algorithm: "ECDSA with SHA-224",
              key_bits: null,
              function: "signature"
            },
            SHA224withDSA: {
              family: "DSA",
              algorithm: "DSA with SHA-224",
              key_bits: null,
              function: "signature"
            },
            SHA256withRSA: {
              family: "RSA",
              algorithm: "RSASSA-PKCS1-v1_5 with SHA-256",
              key_bits: null,
              function: "signature"
            },
            SHA256withRSAandMGF1: {
              family: "RSA",
              algorithm: "RSASSA-PSS with SHA-256",
              key_bits: null,
              function: "signature"
            },
            SHA256withECDSA: {
              family: "ECDSA",
              algorithm: "ECDSA with SHA-256",
              key_bits: null,
              function: "signature"
            },
            SHA256withDSA: {
              family: "DSA",
              algorithm: "DSA with SHA-256",
              key_bits: null,
              function: "signature"
            },
            SHA384withRSA: {
              family: "RSA",
              algorithm: "RSASSA-PKCS1-v1_5 with SHA-384",
              key_bits: null,
              function: "signature"
            },
            SHA384withRSAandMGF1: {
              family: "RSA",
              algorithm: "RSASSA-PSS with SHA-384",
              key_bits: null,
              function: "signature"
            },
            SHA384withECDSA: {
              family: "ECDSA",
              algorithm: "ECDSA with SHA-384",
              key_bits: null,
              function: "signature"
            },
            SHA384withDSA: {
              family: "DSA",
              algorithm: "DSA with SHA-384",
              key_bits: null,
              function: "signature"
            },
            SHA512withRSA: {
              family: "RSA",
              algorithm: "RSASSA-PKCS1-v1_5 with SHA-512",
              key_bits: null,
              function: "signature"
            },
            SHA512withRSAandMGF1: {
              family: "RSA",
              algorithm: "RSASSA-PSS with SHA-512",
              key_bits: null,
              function: "signature"
            },
            SHA512withECDSA: {
              family: "ECDSA",
              algorithm: "ECDSA with SHA-512",
              key_bits: null,
              function: "signature"
            },
            SHA512withDSA: {
              family: "DSA",
              algorithm: "DSA with SHA-512",
              key_bits: null,
              function: "signature"
            },
            RIPEMD160withRSA: {
              family: "RSA",
              algorithm: "RSASSA-PKCS1-v1_5 with RIPEMD-160",
              key_bits: null,
              function: "signature"
            },
            RIPEMD160withRSAandMGF1: {
              family: "RSA",
              algorithm: "RSASSA-PSS with RIPEMD-160",
              key_bits: null,
              function: "signature"
            },
            RIPEMD160withECDSA: {
              family: "ECDSA",
              algorithm: "ECDSA with RIPEMD-160",
              key_bits: null,
              function: "signature"
            },
            RIPEMD160withDSA: {
              family: "DSA",
              algorithm: "DSA with RIPEMD-160",
              key_bits: null,
              function: "signature"
            },
            HmacSHA1: "symmetric",
            HmacSHA224: "symmetric",
            HmacSHA256: "symmetric",
            HmacSHA384: "symmetric",
            HmacSHA512: "symmetric",
            HmacMD5: "symmetric",
            HmacRIPEMD160: "symmetric"
          }
        },
        {
          fromKey: true
        }
      ],
      key: {
        arg: 0,
        option: "cakey"
      },
      note: "no sigalg literal in reach: the signing key (cakey) decides the family"
    },
    {
      api: "asn1.x509.X509Util.newCertPEM",
      operation: "sign",
      function: "signature",
      protocol: "X.509",
      algorithm: [
        {
          from: {
            arg: 0,
            option: "sigalg"
          },
          names: {
            MD5withRSA: {
              family: "RSA",
              algorithm: "RSASSA-PKCS1-v1_5 with MD5",
              key_bits: null,
              function: "signature"
            },
            MD5withRSAandMGF1: {
              family: "RSA",
              algorithm: "RSASSA-PSS with MD5",
              key_bits: null,
              function: "signature"
            },
            MD5withECDSA: {
              family: "ECDSA",
              algorithm: "ECDSA with MD5",
              key_bits: null,
              function: "signature"
            },
            MD5withDSA: {
              family: "DSA",
              algorithm: "DSA with MD5",
              key_bits: null,
              function: "signature"
            },
            SHA1withRSA: {
              family: "RSA",
              algorithm: "RSASSA-PKCS1-v1_5 with SHA-1",
              key_bits: null,
              function: "signature"
            },
            SHA1withRSAandMGF1: {
              family: "RSA",
              algorithm: "RSASSA-PSS with SHA-1",
              key_bits: null,
              function: "signature"
            },
            SHA1withECDSA: {
              family: "ECDSA",
              algorithm: "ECDSA with SHA-1",
              key_bits: null,
              function: "signature"
            },
            SHA1withDSA: {
              family: "DSA",
              algorithm: "DSA with SHA-1",
              key_bits: null,
              function: "signature"
            },
            SHA224withRSA: {
              family: "RSA",
              algorithm: "RSASSA-PKCS1-v1_5 with SHA-224",
              key_bits: null,
              function: "signature"
            },
            SHA224withRSAandMGF1: {
              family: "RSA",
              algorithm: "RSASSA-PSS with SHA-224",
              key_bits: null,
              function: "signature"
            },
            SHA224withECDSA: {
              family: "ECDSA",
              algorithm: "ECDSA with SHA-224",
              key_bits: null,
              function: "signature"
            },
            SHA224withDSA: {
              family: "DSA",
              algorithm: "DSA with SHA-224",
              key_bits: null,
              function: "signature"
            },
            SHA256withRSA: {
              family: "RSA",
              algorithm: "RSASSA-PKCS1-v1_5 with SHA-256",
              key_bits: null,
              function: "signature"
            },
            SHA256withRSAandMGF1: {
              family: "RSA",
              algorithm: "RSASSA-PSS with SHA-256",
              key_bits: null,
              function: "signature"
            },
            SHA256withECDSA: {
              family: "ECDSA",
              algorithm: "ECDSA with SHA-256",
              key_bits: null,
              function: "signature"
            },
            SHA256withDSA: {
              family: "DSA",
              algorithm: "DSA with SHA-256",
              key_bits: null,
              function: "signature"
            },
            SHA384withRSA: {
              family: "RSA",
              algorithm: "RSASSA-PKCS1-v1_5 with SHA-384",
              key_bits: null,
              function: "signature"
            },
            SHA384withRSAandMGF1: {
              family: "RSA",
              algorithm: "RSASSA-PSS with SHA-384",
              key_bits: null,
              function: "signature"
            },
            SHA384withECDSA: {
              family: "ECDSA",
              algorithm: "ECDSA with SHA-384",
              key_bits: null,
              function: "signature"
            },
            SHA384withDSA: {
              family: "DSA",
              algorithm: "DSA with SHA-384",
              key_bits: null,
              function: "signature"
            },
            SHA512withRSA: {
              family: "RSA",
              algorithm: "RSASSA-PKCS1-v1_5 with SHA-512",
              key_bits: null,
              function: "signature"
            },
            SHA512withRSAandMGF1: {
              family: "RSA",
              algorithm: "RSASSA-PSS with SHA-512",
              key_bits: null,
              function: "signature"
            },
            SHA512withECDSA: {
              family: "ECDSA",
              algorithm: "ECDSA with SHA-512",
              key_bits: null,
              function: "signature"
            },
            SHA512withDSA: {
              family: "DSA",
              algorithm: "DSA with SHA-512",
              key_bits: null,
              function: "signature"
            },
            RIPEMD160withRSA: {
              family: "RSA",
              algorithm: "RSASSA-PKCS1-v1_5 with RIPEMD-160",
              key_bits: null,
              function: "signature"
            },
            RIPEMD160withRSAandMGF1: {
              family: "RSA",
              algorithm: "RSASSA-PSS with RIPEMD-160",
              key_bits: null,
              function: "signature"
            },
            RIPEMD160withECDSA: {
              family: "ECDSA",
              algorithm: "ECDSA with RIPEMD-160",
              key_bits: null,
              function: "signature"
            },
            RIPEMD160withDSA: {
              family: "DSA",
              algorithm: "DSA with RIPEMD-160",
              key_bits: null,
              function: "signature"
            },
            HmacSHA1: "symmetric",
            HmacSHA224: "symmetric",
            HmacSHA256: "symmetric",
            HmacSHA384: "symmetric",
            HmacSHA512: "symmetric",
            HmacMD5: "symmetric",
            HmacRIPEMD160: "symmetric"
          }
        },
        {
          fromKey: true
        }
      ],
      key: {
        arg: 0,
        option: "cakey"
      },
      note: "no sigalg literal in reach: the signing key (cakey) decides the family"
    },
    {
      api: "KJUR.asn1.csr.CertificationRequest",
      operation: "sign",
      function: "signature",
      protocol: "PKCS#10",
      algorithm: [
        {
          from: {
            arg: 0,
            option: "sigalg"
          },
          names: {
            MD5withRSA: {
              family: "RSA",
              algorithm: "RSASSA-PKCS1-v1_5 with MD5",
              key_bits: null,
              function: "signature"
            },
            MD5withRSAandMGF1: {
              family: "RSA",
              algorithm: "RSASSA-PSS with MD5",
              key_bits: null,
              function: "signature"
            },
            MD5withECDSA: {
              family: "ECDSA",
              algorithm: "ECDSA with MD5",
              key_bits: null,
              function: "signature"
            },
            MD5withDSA: {
              family: "DSA",
              algorithm: "DSA with MD5",
              key_bits: null,
              function: "signature"
            },
            SHA1withRSA: {
              family: "RSA",
              algorithm: "RSASSA-PKCS1-v1_5 with SHA-1",
              key_bits: null,
              function: "signature"
            },
            SHA1withRSAandMGF1: {
              family: "RSA",
              algorithm: "RSASSA-PSS with SHA-1",
              key_bits: null,
              function: "signature"
            },
            SHA1withECDSA: {
              family: "ECDSA",
              algorithm: "ECDSA with SHA-1",
              key_bits: null,
              function: "signature"
            },
            SHA1withDSA: {
              family: "DSA",
              algorithm: "DSA with SHA-1",
              key_bits: null,
              function: "signature"
            },
            SHA224withRSA: {
              family: "RSA",
              algorithm: "RSASSA-PKCS1-v1_5 with SHA-224",
              key_bits: null,
              function: "signature"
            },
            SHA224withRSAandMGF1: {
              family: "RSA",
              algorithm: "RSASSA-PSS with SHA-224",
              key_bits: null,
              function: "signature"
            },
            SHA224withECDSA: {
              family: "ECDSA",
              algorithm: "ECDSA with SHA-224",
              key_bits: null,
              function: "signature"
            },
            SHA224withDSA: {
              family: "DSA",
              algorithm: "DSA with SHA-224",
              key_bits: null,
              function: "signature"
            },
            SHA256withRSA: {
              family: "RSA",
              algorithm: "RSASSA-PKCS1-v1_5 with SHA-256",
              key_bits: null,
              function: "signature"
            },
            SHA256withRSAandMGF1: {
              family: "RSA",
              algorithm: "RSASSA-PSS with SHA-256",
              key_bits: null,
              function: "signature"
            },
            SHA256withECDSA: {
              family: "ECDSA",
              algorithm: "ECDSA with SHA-256",
              key_bits: null,
              function: "signature"
            },
            SHA256withDSA: {
              family: "DSA",
              algorithm: "DSA with SHA-256",
              key_bits: null,
              function: "signature"
            },
            SHA384withRSA: {
              family: "RSA",
              algorithm: "RSASSA-PKCS1-v1_5 with SHA-384",
              key_bits: null,
              function: "signature"
            },
            SHA384withRSAandMGF1: {
              family: "RSA",
              algorithm: "RSASSA-PSS with SHA-384",
              key_bits: null,
              function: "signature"
            },
            SHA384withECDSA: {
              family: "ECDSA",
              algorithm: "ECDSA with SHA-384",
              key_bits: null,
              function: "signature"
            },
            SHA384withDSA: {
              family: "DSA",
              algorithm: "DSA with SHA-384",
              key_bits: null,
              function: "signature"
            },
            SHA512withRSA: {
              family: "RSA",
              algorithm: "RSASSA-PKCS1-v1_5 with SHA-512",
              key_bits: null,
              function: "signature"
            },
            SHA512withRSAandMGF1: {
              family: "RSA",
              algorithm: "RSASSA-PSS with SHA-512",
              key_bits: null,
              function: "signature"
            },
            SHA512withECDSA: {
              family: "ECDSA",
              algorithm: "ECDSA with SHA-512",
              key_bits: null,
              function: "signature"
            },
            SHA512withDSA: {
              family: "DSA",
              algorithm: "DSA with SHA-512",
              key_bits: null,
              function: "signature"
            },
            RIPEMD160withRSA: {
              family: "RSA",
              algorithm: "RSASSA-PKCS1-v1_5 with RIPEMD-160",
              key_bits: null,
              function: "signature"
            },
            RIPEMD160withRSAandMGF1: {
              family: "RSA",
              algorithm: "RSASSA-PSS with RIPEMD-160",
              key_bits: null,
              function: "signature"
            },
            RIPEMD160withECDSA: {
              family: "ECDSA",
              algorithm: "ECDSA with RIPEMD-160",
              key_bits: null,
              function: "signature"
            },
            RIPEMD160withDSA: {
              family: "DSA",
              algorithm: "DSA with RIPEMD-160",
              key_bits: null,
              function: "signature"
            },
            HmacSHA1: "symmetric",
            HmacSHA224: "symmetric",
            HmacSHA256: "symmetric",
            HmacSHA384: "symmetric",
            HmacSHA512: "symmetric",
            HmacMD5: "symmetric",
            HmacRIPEMD160: "symmetric"
          }
        },
        {
          fromKey: true
        }
      ],
      key: {
        arg: 0,
        option: "sbjprvkey"
      },
      note: "no sigalg literal in reach: the subject's private key (sbjprvkey) decides the family"
    },
    {
      api: "asn1.csr.CertificationRequest",
      operation: "sign",
      function: "signature",
      protocol: "PKCS#10",
      algorithm: [
        {
          from: {
            arg: 0,
            option: "sigalg"
          },
          names: {
            MD5withRSA: {
              family: "RSA",
              algorithm: "RSASSA-PKCS1-v1_5 with MD5",
              key_bits: null,
              function: "signature"
            },
            MD5withRSAandMGF1: {
              family: "RSA",
              algorithm: "RSASSA-PSS with MD5",
              key_bits: null,
              function: "signature"
            },
            MD5withECDSA: {
              family: "ECDSA",
              algorithm: "ECDSA with MD5",
              key_bits: null,
              function: "signature"
            },
            MD5withDSA: {
              family: "DSA",
              algorithm: "DSA with MD5",
              key_bits: null,
              function: "signature"
            },
            SHA1withRSA: {
              family: "RSA",
              algorithm: "RSASSA-PKCS1-v1_5 with SHA-1",
              key_bits: null,
              function: "signature"
            },
            SHA1withRSAandMGF1: {
              family: "RSA",
              algorithm: "RSASSA-PSS with SHA-1",
              key_bits: null,
              function: "signature"
            },
            SHA1withECDSA: {
              family: "ECDSA",
              algorithm: "ECDSA with SHA-1",
              key_bits: null,
              function: "signature"
            },
            SHA1withDSA: {
              family: "DSA",
              algorithm: "DSA with SHA-1",
              key_bits: null,
              function: "signature"
            },
            SHA224withRSA: {
              family: "RSA",
              algorithm: "RSASSA-PKCS1-v1_5 with SHA-224",
              key_bits: null,
              function: "signature"
            },
            SHA224withRSAandMGF1: {
              family: "RSA",
              algorithm: "RSASSA-PSS with SHA-224",
              key_bits: null,
              function: "signature"
            },
            SHA224withECDSA: {
              family: "ECDSA",
              algorithm: "ECDSA with SHA-224",
              key_bits: null,
              function: "signature"
            },
            SHA224withDSA: {
              family: "DSA",
              algorithm: "DSA with SHA-224",
              key_bits: null,
              function: "signature"
            },
            SHA256withRSA: {
              family: "RSA",
              algorithm: "RSASSA-PKCS1-v1_5 with SHA-256",
              key_bits: null,
              function: "signature"
            },
            SHA256withRSAandMGF1: {
              family: "RSA",
              algorithm: "RSASSA-PSS with SHA-256",
              key_bits: null,
              function: "signature"
            },
            SHA256withECDSA: {
              family: "ECDSA",
              algorithm: "ECDSA with SHA-256",
              key_bits: null,
              function: "signature"
            },
            SHA256withDSA: {
              family: "DSA",
              algorithm: "DSA with SHA-256",
              key_bits: null,
              function: "signature"
            },
            SHA384withRSA: {
              family: "RSA",
              algorithm: "RSASSA-PKCS1-v1_5 with SHA-384",
              key_bits: null,
              function: "signature"
            },
            SHA384withRSAandMGF1: {
              family: "RSA",
              algorithm: "RSASSA-PSS with SHA-384",
              key_bits: null,
              function: "signature"
            },
            SHA384withECDSA: {
              family: "ECDSA",
              algorithm: "ECDSA with SHA-384",
              key_bits: null,
              function: "signature"
            },
            SHA384withDSA: {
              family: "DSA",
              algorithm: "DSA with SHA-384",
              key_bits: null,
              function: "signature"
            },
            SHA512withRSA: {
              family: "RSA",
              algorithm: "RSASSA-PKCS1-v1_5 with SHA-512",
              key_bits: null,
              function: "signature"
            },
            SHA512withRSAandMGF1: {
              family: "RSA",
              algorithm: "RSASSA-PSS with SHA-512",
              key_bits: null,
              function: "signature"
            },
            SHA512withECDSA: {
              family: "ECDSA",
              algorithm: "ECDSA with SHA-512",
              key_bits: null,
              function: "signature"
            },
            SHA512withDSA: {
              family: "DSA",
              algorithm: "DSA with SHA-512",
              key_bits: null,
              function: "signature"
            },
            RIPEMD160withRSA: {
              family: "RSA",
              algorithm: "RSASSA-PKCS1-v1_5 with RIPEMD-160",
              key_bits: null,
              function: "signature"
            },
            RIPEMD160withRSAandMGF1: {
              family: "RSA",
              algorithm: "RSASSA-PSS with RIPEMD-160",
              key_bits: null,
              function: "signature"
            },
            RIPEMD160withECDSA: {
              family: "ECDSA",
              algorithm: "ECDSA with RIPEMD-160",
              key_bits: null,
              function: "signature"
            },
            RIPEMD160withDSA: {
              family: "DSA",
              algorithm: "DSA with RIPEMD-160",
              key_bits: null,
              function: "signature"
            },
            HmacSHA1: "symmetric",
            HmacSHA224: "symmetric",
            HmacSHA256: "symmetric",
            HmacSHA384: "symmetric",
            HmacSHA512: "symmetric",
            HmacMD5: "symmetric",
            HmacRIPEMD160: "symmetric"
          }
        },
        {
          fromKey: true
        }
      ],
      key: {
        arg: 0,
        option: "sbjprvkey"
      },
      note: "no sigalg literal in reach: the subject's private key (sbjprvkey) decides the family"
    },
    {
      api: "KJUR.asn1.csr.CSRUtil.newCSRPEM",
      operation: "sign",
      function: "signature",
      protocol: "PKCS#10",
      algorithm: [
        {
          from: {
            arg: 0,
            option: "sigalg"
          },
          names: {
            MD5withRSA: {
              family: "RSA",
              algorithm: "RSASSA-PKCS1-v1_5 with MD5",
              key_bits: null,
              function: "signature"
            },
            MD5withRSAandMGF1: {
              family: "RSA",
              algorithm: "RSASSA-PSS with MD5",
              key_bits: null,
              function: "signature"
            },
            MD5withECDSA: {
              family: "ECDSA",
              algorithm: "ECDSA with MD5",
              key_bits: null,
              function: "signature"
            },
            MD5withDSA: {
              family: "DSA",
              algorithm: "DSA with MD5",
              key_bits: null,
              function: "signature"
            },
            SHA1withRSA: {
              family: "RSA",
              algorithm: "RSASSA-PKCS1-v1_5 with SHA-1",
              key_bits: null,
              function: "signature"
            },
            SHA1withRSAandMGF1: {
              family: "RSA",
              algorithm: "RSASSA-PSS with SHA-1",
              key_bits: null,
              function: "signature"
            },
            SHA1withECDSA: {
              family: "ECDSA",
              algorithm: "ECDSA with SHA-1",
              key_bits: null,
              function: "signature"
            },
            SHA1withDSA: {
              family: "DSA",
              algorithm: "DSA with SHA-1",
              key_bits: null,
              function: "signature"
            },
            SHA224withRSA: {
              family: "RSA",
              algorithm: "RSASSA-PKCS1-v1_5 with SHA-224",
              key_bits: null,
              function: "signature"
            },
            SHA224withRSAandMGF1: {
              family: "RSA",
              algorithm: "RSASSA-PSS with SHA-224",
              key_bits: null,
              function: "signature"
            },
            SHA224withECDSA: {
              family: "ECDSA",
              algorithm: "ECDSA with SHA-224",
              key_bits: null,
              function: "signature"
            },
            SHA224withDSA: {
              family: "DSA",
              algorithm: "DSA with SHA-224",
              key_bits: null,
              function: "signature"
            },
            SHA256withRSA: {
              family: "RSA",
              algorithm: "RSASSA-PKCS1-v1_5 with SHA-256",
              key_bits: null,
              function: "signature"
            },
            SHA256withRSAandMGF1: {
              family: "RSA",
              algorithm: "RSASSA-PSS with SHA-256",
              key_bits: null,
              function: "signature"
            },
            SHA256withECDSA: {
              family: "ECDSA",
              algorithm: "ECDSA with SHA-256",
              key_bits: null,
              function: "signature"
            },
            SHA256withDSA: {
              family: "DSA",
              algorithm: "DSA with SHA-256",
              key_bits: null,
              function: "signature"
            },
            SHA384withRSA: {
              family: "RSA",
              algorithm: "RSASSA-PKCS1-v1_5 with SHA-384",
              key_bits: null,
              function: "signature"
            },
            SHA384withRSAandMGF1: {
              family: "RSA",
              algorithm: "RSASSA-PSS with SHA-384",
              key_bits: null,
              function: "signature"
            },
            SHA384withECDSA: {
              family: "ECDSA",
              algorithm: "ECDSA with SHA-384",
              key_bits: null,
              function: "signature"
            },
            SHA384withDSA: {
              family: "DSA",
              algorithm: "DSA with SHA-384",
              key_bits: null,
              function: "signature"
            },
            SHA512withRSA: {
              family: "RSA",
              algorithm: "RSASSA-PKCS1-v1_5 with SHA-512",
              key_bits: null,
              function: "signature"
            },
            SHA512withRSAandMGF1: {
              family: "RSA",
              algorithm: "RSASSA-PSS with SHA-512",
              key_bits: null,
              function: "signature"
            },
            SHA512withECDSA: {
              family: "ECDSA",
              algorithm: "ECDSA with SHA-512",
              key_bits: null,
              function: "signature"
            },
            SHA512withDSA: {
              family: "DSA",
              algorithm: "DSA with SHA-512",
              key_bits: null,
              function: "signature"
            },
            RIPEMD160withRSA: {
              family: "RSA",
              algorithm: "RSASSA-PKCS1-v1_5 with RIPEMD-160",
              key_bits: null,
              function: "signature"
            },
            RIPEMD160withRSAandMGF1: {
              family: "RSA",
              algorithm: "RSASSA-PSS with RIPEMD-160",
              key_bits: null,
              function: "signature"
            },
            RIPEMD160withECDSA: {
              family: "ECDSA",
              algorithm: "ECDSA with RIPEMD-160",
              key_bits: null,
              function: "signature"
            },
            RIPEMD160withDSA: {
              family: "DSA",
              algorithm: "DSA with RIPEMD-160",
              key_bits: null,
              function: "signature"
            },
            HmacSHA1: "symmetric",
            HmacSHA224: "symmetric",
            HmacSHA256: "symmetric",
            HmacSHA384: "symmetric",
            HmacSHA512: "symmetric",
            HmacMD5: "symmetric",
            HmacRIPEMD160: "symmetric"
          }
        },
        {
          fromKey: true
        }
      ],
      key: {
        arg: 0,
        option: "sbjprvkey"
      },
      note: "no sigalg literal in reach: the subject's private key (sbjprvkey) decides the family"
    },
    {
      api: "asn1.csr.CSRUtil.newCSRPEM",
      operation: "sign",
      function: "signature",
      protocol: "PKCS#10",
      algorithm: [
        {
          from: {
            arg: 0,
            option: "sigalg"
          },
          names: {
            MD5withRSA: {
              family: "RSA",
              algorithm: "RSASSA-PKCS1-v1_5 with MD5",
              key_bits: null,
              function: "signature"
            },
            MD5withRSAandMGF1: {
              family: "RSA",
              algorithm: "RSASSA-PSS with MD5",
              key_bits: null,
              function: "signature"
            },
            MD5withECDSA: {
              family: "ECDSA",
              algorithm: "ECDSA with MD5",
              key_bits: null,
              function: "signature"
            },
            MD5withDSA: {
              family: "DSA",
              algorithm: "DSA with MD5",
              key_bits: null,
              function: "signature"
            },
            SHA1withRSA: {
              family: "RSA",
              algorithm: "RSASSA-PKCS1-v1_5 with SHA-1",
              key_bits: null,
              function: "signature"
            },
            SHA1withRSAandMGF1: {
              family: "RSA",
              algorithm: "RSASSA-PSS with SHA-1",
              key_bits: null,
              function: "signature"
            },
            SHA1withECDSA: {
              family: "ECDSA",
              algorithm: "ECDSA with SHA-1",
              key_bits: null,
              function: "signature"
            },
            SHA1withDSA: {
              family: "DSA",
              algorithm: "DSA with SHA-1",
              key_bits: null,
              function: "signature"
            },
            SHA224withRSA: {
              family: "RSA",
              algorithm: "RSASSA-PKCS1-v1_5 with SHA-224",
              key_bits: null,
              function: "signature"
            },
            SHA224withRSAandMGF1: {
              family: "RSA",
              algorithm: "RSASSA-PSS with SHA-224",
              key_bits: null,
              function: "signature"
            },
            SHA224withECDSA: {
              family: "ECDSA",
              algorithm: "ECDSA with SHA-224",
              key_bits: null,
              function: "signature"
            },
            SHA224withDSA: {
              family: "DSA",
              algorithm: "DSA with SHA-224",
              key_bits: null,
              function: "signature"
            },
            SHA256withRSA: {
              family: "RSA",
              algorithm: "RSASSA-PKCS1-v1_5 with SHA-256",
              key_bits: null,
              function: "signature"
            },
            SHA256withRSAandMGF1: {
              family: "RSA",
              algorithm: "RSASSA-PSS with SHA-256",
              key_bits: null,
              function: "signature"
            },
            SHA256withECDSA: {
              family: "ECDSA",
              algorithm: "ECDSA with SHA-256",
              key_bits: null,
              function: "signature"
            },
            SHA256withDSA: {
              family: "DSA",
              algorithm: "DSA with SHA-256",
              key_bits: null,
              function: "signature"
            },
            SHA384withRSA: {
              family: "RSA",
              algorithm: "RSASSA-PKCS1-v1_5 with SHA-384",
              key_bits: null,
              function: "signature"
            },
            SHA384withRSAandMGF1: {
              family: "RSA",
              algorithm: "RSASSA-PSS with SHA-384",
              key_bits: null,
              function: "signature"
            },
            SHA384withECDSA: {
              family: "ECDSA",
              algorithm: "ECDSA with SHA-384",
              key_bits: null,
              function: "signature"
            },
            SHA384withDSA: {
              family: "DSA",
              algorithm: "DSA with SHA-384",
              key_bits: null,
              function: "signature"
            },
            SHA512withRSA: {
              family: "RSA",
              algorithm: "RSASSA-PKCS1-v1_5 with SHA-512",
              key_bits: null,
              function: "signature"
            },
            SHA512withRSAandMGF1: {
              family: "RSA",
              algorithm: "RSASSA-PSS with SHA-512",
              key_bits: null,
              function: "signature"
            },
            SHA512withECDSA: {
              family: "ECDSA",
              algorithm: "ECDSA with SHA-512",
              key_bits: null,
              function: "signature"
            },
            SHA512withDSA: {
              family: "DSA",
              algorithm: "DSA with SHA-512",
              key_bits: null,
              function: "signature"
            },
            RIPEMD160withRSA: {
              family: "RSA",
              algorithm: "RSASSA-PKCS1-v1_5 with RIPEMD-160",
              key_bits: null,
              function: "signature"
            },
            RIPEMD160withRSAandMGF1: {
              family: "RSA",
              algorithm: "RSASSA-PSS with RIPEMD-160",
              key_bits: null,
              function: "signature"
            },
            RIPEMD160withECDSA: {
              family: "ECDSA",
              algorithm: "ECDSA with RIPEMD-160",
              key_bits: null,
              function: "signature"
            },
            RIPEMD160withDSA: {
              family: "DSA",
              algorithm: "DSA with RIPEMD-160",
              key_bits: null,
              function: "signature"
            },
            HmacSHA1: "symmetric",
            HmacSHA224: "symmetric",
            HmacSHA256: "symmetric",
            HmacSHA384: "symmetric",
            HmacSHA512: "symmetric",
            HmacMD5: "symmetric",
            HmacRIPEMD160: "symmetric"
          }
        },
        {
          fromKey: true
        }
      ],
      key: {
        arg: 0,
        option: "sbjprvkey"
      },
      note: "no sigalg literal in reach: the subject's private key (sbjprvkey) decides the family"
    },
    {
      api: "KJUR.asn1.cms.SignedData",
      operation: "sign",
      function: "signature",
      protocol: "CMS",
      note: "each signer info carries its sigalg and key: not read"
    },
    {
      api: "asn1.cms.SignedData",
      operation: "sign",
      function: "signature",
      protocol: "CMS",
      note: "each signer info carries its sigalg and key: not read"
    }
  ],
  inert: [
    "crypto.Signature().init",
    "crypto.Signature().updateString",
    "crypto.Signature().updateHex",
    "KJUR.crypto.Signature().init",
    "KJUR.crypto.Signature().updateString",
    "KJUR.crypto.Signature().updateHex",
    "asn1.x509.Certificate().getPEM",
    "KJUR.asn1.x509.Certificate().getPEM",
    "asn1.csr.CertificationRequest().getPEM",
    "KJUR.asn1.csr.CertificationRequest().getPEM",
    "hextob64",
    "b64tohex",
    "hextopem",
    "pemtohex",
    "b64utohex",
    "hextob64u",
    "utf8tob64u",
    "b64utoutf8",
    "rstrtohex",
    "hextorstr",
    "utf8tohex",
    "hextoutf8",
    "ArrayBuffertohex",
    "b64nltohex"
  ]
};

/**
 * jsrsasign 11. `KEYUTIL.generateKeypair("RSA", bits)` / `("EC", curve)` makes keys; `new KJUR.crypto.Signature({ alg })`,
 * `KJUR.jws.JWS.sign(alg, ...)` and the X.509 / CSR builders (`sigalg`) name the algorithm; `KJUR.crypto.ECDSA` defaults to
 * secp256r1. Each `KJUR.<ns>` path is also reached through the `crypto`, `asn1` and `jws` exports.
 */
export function jsrsasign() {
  return {
    /** The library's security facts. */
    security: (): LibrarySecurity[] => [SECURITY],
  };
}

export default jsrsasign;
