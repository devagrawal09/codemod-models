import type { LibrarySecurity } from "@codemod-models/security-facts-1";

const SECURITY: LibrarySecurity = {
  library: {
    name: "node-forge",
    ecosystem: "npm",
    modules: [
      "node-forge"
    ],
    modeledFor: "1.x"
  },
  crypto: [
    {
      api: "pki.rsa.generateKeyPair",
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
      keySize: {
        arg: 0,
        option: "bits"
      }
    },
    {
      api: "rsa.generateKeyPair",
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
      keySize: {
        arg: 0,
        option: "bits"
      }
    },
    {
      api: "pki.ed25519.generateKeyPair",
      operation: "keygen",
      algorithm: [
        {
          fixed: {
            family: "EdDSA",
            algorithm: "Ed25519",
            parameters: "Ed25519",
            key_bits: 256,
            function: "signature"
          }
        }
      ]
    },
    {
      api: "pki.ed25519.sign",
      operation: "sign",
      algorithm: [
        {
          fixed: {
            family: "EdDSA",
            algorithm: "Ed25519",
            parameters: "Ed25519",
            key_bits: 256,
            function: "signature"
          }
        }
      ]
    },
    {
      api: "pki.ed25519.verify",
      operation: "verify",
      algorithm: [
        {
          fixed: {
            family: "EdDSA",
            algorithm: "Ed25519",
            parameters: "Ed25519",
            key_bits: 256,
            function: "signature"
          }
        }
      ]
    },
    {
      api: "pki.ed25519.privateKeyFromAsn1",
      operation: "key-import",
      algorithm: [
        {
          fixed: {
            family: "EdDSA",
            algorithm: "Ed25519",
            parameters: "Ed25519",
            key_bits: 256,
            function: "signature"
          }
        }
      ]
    },
    {
      api: "pki.ed25519.publicKeyFromAsn1",
      operation: "key-import",
      algorithm: [
        {
          fixed: {
            family: "EdDSA",
            algorithm: "Ed25519",
            parameters: "Ed25519",
            key_bits: 256,
            function: "signature"
          }
        }
      ]
    },
    {
      api: "ed25519.generateKeyPair",
      operation: "keygen",
      algorithm: [
        {
          fixed: {
            family: "EdDSA",
            algorithm: "Ed25519",
            parameters: "Ed25519",
            key_bits: 256,
            function: "signature"
          }
        }
      ]
    },
    {
      api: "ed25519.sign",
      operation: "sign",
      algorithm: [
        {
          fixed: {
            family: "EdDSA",
            algorithm: "Ed25519",
            parameters: "Ed25519",
            key_bits: 256,
            function: "signature"
          }
        }
      ]
    },
    {
      api: "ed25519.verify",
      operation: "verify",
      algorithm: [
        {
          fixed: {
            family: "EdDSA",
            algorithm: "Ed25519",
            parameters: "Ed25519",
            key_bits: 256,
            function: "signature"
          }
        }
      ]
    },
    {
      api: "ed25519.privateKeyFromAsn1",
      operation: "key-import",
      algorithm: [
        {
          fixed: {
            family: "EdDSA",
            algorithm: "Ed25519",
            parameters: "Ed25519",
            key_bits: 256,
            function: "signature"
          }
        }
      ]
    },
    {
      api: "ed25519.publicKeyFromAsn1",
      operation: "key-import",
      algorithm: [
        {
          fixed: {
            family: "EdDSA",
            algorithm: "Ed25519",
            parameters: "Ed25519",
            key_bits: 256,
            function: "signature"
          }
        }
      ]
    },
    {
      api: "kem.rsa.create",
      operation: "kem",
      function: "public_key_encryption",
      algorithm: [
        {
          fixed: {
            family: "RSA",
            algorithm: "RSA",
            key_bits: null,
            function: "public_key_encryption"
          }
        }
      ],
      note: "RSA-KEM (ISO 18033-2): `create(kdf).encrypt(publicKey, keyLength)`"
    },
    {
      api: "pki.publicKeyFromPem",
      operation: "key-import",
      function: "other",
      algorithm: [
        {
          fixed: {
            family: "RSA",
            algorithm: "RSA",
            key_bits: null,
            function: "other"
          }
        }
      ]
    },
    {
      api: "pki.privateKeyFromPem",
      operation: "key-import",
      function: "other",
      algorithm: [
        {
          fixed: {
            family: "RSA",
            algorithm: "RSA",
            key_bits: null,
            function: "other"
          }
        }
      ]
    },
    {
      api: "pki.decryptRsaPrivateKey",
      operation: "key-import",
      function: "other",
      algorithm: [
        {
          fixed: {
            family: "RSA",
            algorithm: "RSA",
            key_bits: null,
            function: "other"
          }
        }
      ]
    },
    {
      api: "pki.publicKeyFromAsn1",
      operation: "key-import",
      function: "other",
      algorithm: [
        {
          fixed: {
            family: "RSA",
            algorithm: "RSA",
            key_bits: null,
            function: "other"
          }
        }
      ]
    },
    {
      api: "pki.privateKeyFromAsn1",
      operation: "key-import",
      function: "other",
      algorithm: [
        {
          fixed: {
            family: "RSA",
            algorithm: "RSA",
            key_bits: null,
            function: "other"
          }
        }
      ]
    },
    {
      api: "pki.setRsaPublicKey",
      operation: "key-import",
      function: "other",
      algorithm: [
        {
          fixed: {
            family: "RSA",
            algorithm: "RSA",
            key_bits: null,
            function: "other"
          }
        }
      ]
    },
    {
      api: "pki.setRsaPrivateKey",
      operation: "key-import",
      function: "other",
      algorithm: [
        {
          fixed: {
            family: "RSA",
            algorithm: "RSA",
            key_bits: null,
            function: "other"
          }
        }
      ]
    },
    {
      api: "pki.publicKeyFromPem().encrypt",
      operation: "encrypt",
      algorithm: [
        {
          fixed: {
            family: "RSA",
            algorithm: "RSA",
            key_bits: null,
            function: "public_key_encryption"
          }
        }
      ]
    },
    {
      api: "pki.privateKeyFromPem().decrypt",
      operation: "decrypt",
      algorithm: [
        {
          fixed: {
            family: "RSA",
            algorithm: "RSA",
            key_bits: null,
            function: "public_key_encryption"
          }
        }
      ]
    },
    {
      api: "pki.privateKeyFromPem().sign",
      operation: "sign",
      algorithm: [
        {
          fixed: {
            family: "RSA",
            algorithm: "RSA",
            key_bits: null,
            function: "signature"
          }
        }
      ]
    },
    {
      api: "pki.publicKeyFromPem().verify",
      operation: "verify",
      algorithm: [
        {
          fixed: {
            family: "RSA",
            algorithm: "RSA",
            key_bits: null,
            function: "signature"
          }
        }
      ]
    },
    {
      api: "pki.publicKeyToPem",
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
      api: "pki.privateKeyToPem",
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
      api: "pki.encryptRsaPrivateKey",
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
      api: "pki.publicKeyToAsn1",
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
      api: "pki.privateKeyToAsn1",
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
      api: "ssh.publicKeyToOpenSSH",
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
      api: "ssh.privateKeyToOpenSSH",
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
      api: "pkcs12.toPkcs12Asn1",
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
      api: "pki.createCertificate",
      operation: "other",
      function: "signature",
      protocol: "X.509",
      note: "a certificate object: the key set on it and the signing key decide"
    },
    {
      api: "pki.createCertificate().sign",
      operation: "sign",
      function: "signature",
      protocol: "X.509",
      algorithm: [
        {
          fromKey: true
        }
      ],
      key: 0,
      note: "the signing key decides the algorithm"
    },
    {
      api: "pki.createCertificationRequest",
      operation: "other",
      function: "signature",
      protocol: "X.509",
      note: "a certification request: the signing key decides"
    },
    {
      api: "pki.certificateFromPem",
      operation: "cert-parse",
      function: "other",
      protocol: "X.509",
      note: "the certificate's key and signature algorithm are data, not code"
    },
    {
      api: "pki.certificateFromAsn1",
      operation: "cert-parse",
      function: "other",
      protocol: "X.509",
      note: "the certificate's key and signature algorithm are data, not code"
    },
    {
      api: "pki.certificationRequestFromPem",
      operation: "cert-parse",
      function: "other",
      protocol: "X.509",
      note: "the certificate's key and signature algorithm are data, not code"
    },
    {
      api: "pkcs12.pkcs12FromAsn1",
      operation: "cert-parse",
      function: "other",
      protocol: "X.509",
      note: "the certificate's key and signature algorithm are data, not code"
    },
    {
      api: "pkcs7.messageFromPem",
      operation: "cert-parse",
      function: "other",
      protocol: "X.509",
      note: "the certificate's key and signature algorithm are data, not code"
    },
    {
      api: "pki.verifyCertificateChain",
      operation: "cert-verify",
      function: "signature",
      protocol: "X.509",
      note: "the certificates decide the algorithms"
    },
    {
      api: "pki.certificateFromPem().verify",
      operation: "cert-verify",
      function: "signature",
      protocol: "X.509",
      note: "the certificates decide the algorithms"
    },
    {
      api: "pki.createCaStore",
      operation: "cert-verify",
      function: "signature",
      protocol: "X.509",
      note: "the certificates decide the algorithms"
    },
    {
      api: "pkcs7.createSignedData",
      operation: "sign",
      function: "signature",
      protocol: "CMS",
      note: "the signer's key decides the algorithm"
    },
    {
      api: "pkcs7.createEnvelopedData",
      operation: "encrypt",
      function: "public_key_encryption",
      protocol: "CMS",
      note: "the recipient's certificate decides the algorithm"
    },
    {
      api: "tls.createConnection",
      operation: "tls-config",
      function: "key_exchange",
      protocol: "TLS",
      note: "forge's TLS: cipher suites and certificates are negotiated"
    },
    {
      api: "md.sha1.create",
      operation: "other",
      scope: "symmetric"
    },
    {
      api: "md.sha256.create",
      operation: "other",
      scope: "symmetric"
    },
    {
      api: "md.sha384.create",
      operation: "other",
      scope: "symmetric"
    },
    {
      api: "md.sha512.create",
      operation: "other",
      scope: "symmetric"
    },
    {
      api: "md.md5.create",
      operation: "other",
      scope: "symmetric"
    },
    {
      api: "hmac.create",
      operation: "other",
      scope: "symmetric"
    },
    {
      api: "cipher.createCipher",
      operation: "other",
      scope: "symmetric"
    },
    {
      api: "cipher.createDecipher",
      operation: "other",
      scope: "symmetric"
    },
    {
      api: "random.getBytesSync",
      operation: "other",
      scope: "symmetric"
    },
    {
      api: "random.getBytes",
      operation: "other",
      scope: "symmetric"
    },
    {
      api: "pkcs5.pbkdf2",
      operation: "other",
      scope: "symmetric"
    },
    {
      api: "util.encode64",
      operation: "other",
      scope: "symmetric"
    },
    {
      api: "util.decode64",
      operation: "other",
      scope: "symmetric"
    },
    {
      api: "util.createBuffer",
      operation: "other",
      scope: "symmetric"
    },
    {
      api: "util.bytesToHex",
      operation: "other",
      scope: "symmetric"
    },
    {
      api: "util.hexToBytes",
      operation: "other",
      scope: "symmetric"
    }
  ]
};

/**
 * node-forge. `pki.rsa.generateKeyPair({ bits })` makes an RSA key pair; keys read with `pki.publicKeyFromPem`
 * and `pki.privateKeyFromPem` are RSA keys. `pki.ed25519` holds Ed25519. `md`, `hmac`, `cipher` and `random` are
 * hash, MAC, symmetric and random APIs.
 */
export function nodeForge() {
  return {
    /** The library's security facts. */
    security: (): LibrarySecurity[] => [SECURITY],
  };
}

export default nodeForge;
