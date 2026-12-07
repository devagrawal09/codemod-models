import type { LibrarySecurity } from "@codemod-models/security-facts-1";

const ML_KEM: LibrarySecurity = {
  library: {
    name: "@noble/post-quantum",
    ecosystem: "npm",
    modules: [
      "@noble/post-quantum/ml-kem.js"
    ],
    modeledFor: "0.7.x"
  },
  crypto: [
    {
      api: "ml_kem512.keygen",
      operation: "keygen",
      algorithm: [
        {
          fixed: {
            family: "ML-KEM",
            algorithm: "ML-KEM-512",
            parameters: "ML-KEM-512",
            key_bits: null,
            function: "key_exchange"
          }
        }
      ]
    },
    {
      api: "ml_kem512.getPublicKey",
      operation: "key-export",
      algorithm: [
        {
          fixed: {
            family: "ML-KEM",
            algorithm: "ML-KEM-512",
            parameters: "ML-KEM-512",
            key_bits: null,
            function: "other"
          }
        }
      ]
    },
    {
      api: "ml_kem512.encapsulate",
      operation: "kem",
      algorithm: [
        {
          fixed: {
            family: "ML-KEM",
            algorithm: "ML-KEM-512",
            parameters: "ML-KEM-512",
            key_bits: null,
            function: "key_exchange"
          }
        }
      ]
    },
    {
      api: "ml_kem512.decapsulate",
      operation: "kem",
      algorithm: [
        {
          fixed: {
            family: "ML-KEM",
            algorithm: "ML-KEM-512",
            parameters: "ML-KEM-512",
            key_bits: null,
            function: "key_exchange"
          }
        }
      ]
    },
    {
      api: "ml_kem512.prepare",
      operation: "key-import",
      algorithm: [
        {
          fixed: {
            family: "ML-KEM",
            algorithm: "ML-KEM-512",
            parameters: "ML-KEM-512",
            key_bits: null,
            function: "other"
          }
        }
      ],
      note: "pre-expands an ML-KEM public key for repeated encapsulation"
    },
    {
      api: "ml_kem512.prepare().encapsulate",
      operation: "kem",
      algorithm: [
        {
          fixed: {
            family: "ML-KEM",
            algorithm: "ML-KEM-512",
            parameters: "ML-KEM-512",
            key_bits: null,
            function: "key_exchange"
          }
        }
      ]
    },
    {
      api: "ml_kem512.prepare().decapsulate",
      operation: "kem",
      algorithm: [
        {
          fixed: {
            family: "ML-KEM",
            algorithm: "ML-KEM-512",
            parameters: "ML-KEM-512",
            key_bits: null,
            function: "key_exchange"
          }
        }
      ]
    },
    {
      api: "ml_kem768.keygen",
      operation: "keygen",
      algorithm: [
        {
          fixed: {
            family: "ML-KEM",
            algorithm: "ML-KEM-768",
            parameters: "ML-KEM-768",
            key_bits: null,
            function: "key_exchange"
          }
        }
      ]
    },
    {
      api: "ml_kem768.getPublicKey",
      operation: "key-export",
      algorithm: [
        {
          fixed: {
            family: "ML-KEM",
            algorithm: "ML-KEM-768",
            parameters: "ML-KEM-768",
            key_bits: null,
            function: "other"
          }
        }
      ]
    },
    {
      api: "ml_kem768.encapsulate",
      operation: "kem",
      algorithm: [
        {
          fixed: {
            family: "ML-KEM",
            algorithm: "ML-KEM-768",
            parameters: "ML-KEM-768",
            key_bits: null,
            function: "key_exchange"
          }
        }
      ]
    },
    {
      api: "ml_kem768.decapsulate",
      operation: "kem",
      algorithm: [
        {
          fixed: {
            family: "ML-KEM",
            algorithm: "ML-KEM-768",
            parameters: "ML-KEM-768",
            key_bits: null,
            function: "key_exchange"
          }
        }
      ]
    },
    {
      api: "ml_kem768.prepare",
      operation: "key-import",
      algorithm: [
        {
          fixed: {
            family: "ML-KEM",
            algorithm: "ML-KEM-768",
            parameters: "ML-KEM-768",
            key_bits: null,
            function: "other"
          }
        }
      ],
      note: "pre-expands an ML-KEM public key for repeated encapsulation"
    },
    {
      api: "ml_kem768.prepare().encapsulate",
      operation: "kem",
      algorithm: [
        {
          fixed: {
            family: "ML-KEM",
            algorithm: "ML-KEM-768",
            parameters: "ML-KEM-768",
            key_bits: null,
            function: "key_exchange"
          }
        }
      ]
    },
    {
      api: "ml_kem768.prepare().decapsulate",
      operation: "kem",
      algorithm: [
        {
          fixed: {
            family: "ML-KEM",
            algorithm: "ML-KEM-768",
            parameters: "ML-KEM-768",
            key_bits: null,
            function: "key_exchange"
          }
        }
      ]
    },
    {
      api: "ml_kem1024.keygen",
      operation: "keygen",
      algorithm: [
        {
          fixed: {
            family: "ML-KEM",
            algorithm: "ML-KEM-1024",
            parameters: "ML-KEM-1024",
            key_bits: null,
            function: "key_exchange"
          }
        }
      ]
    },
    {
      api: "ml_kem1024.getPublicKey",
      operation: "key-export",
      algorithm: [
        {
          fixed: {
            family: "ML-KEM",
            algorithm: "ML-KEM-1024",
            parameters: "ML-KEM-1024",
            key_bits: null,
            function: "other"
          }
        }
      ]
    },
    {
      api: "ml_kem1024.encapsulate",
      operation: "kem",
      algorithm: [
        {
          fixed: {
            family: "ML-KEM",
            algorithm: "ML-KEM-1024",
            parameters: "ML-KEM-1024",
            key_bits: null,
            function: "key_exchange"
          }
        }
      ]
    },
    {
      api: "ml_kem1024.decapsulate",
      operation: "kem",
      algorithm: [
        {
          fixed: {
            family: "ML-KEM",
            algorithm: "ML-KEM-1024",
            parameters: "ML-KEM-1024",
            key_bits: null,
            function: "key_exchange"
          }
        }
      ]
    },
    {
      api: "ml_kem1024.prepare",
      operation: "key-import",
      algorithm: [
        {
          fixed: {
            family: "ML-KEM",
            algorithm: "ML-KEM-1024",
            parameters: "ML-KEM-1024",
            key_bits: null,
            function: "other"
          }
        }
      ],
      note: "pre-expands an ML-KEM public key for repeated encapsulation"
    },
    {
      api: "ml_kem1024.prepare().encapsulate",
      operation: "kem",
      algorithm: [
        {
          fixed: {
            family: "ML-KEM",
            algorithm: "ML-KEM-1024",
            parameters: "ML-KEM-1024",
            key_bits: null,
            function: "key_exchange"
          }
        }
      ]
    },
    {
      api: "ml_kem1024.prepare().decapsulate",
      operation: "kem",
      algorithm: [
        {
          fixed: {
            family: "ML-KEM",
            algorithm: "ML-KEM-1024",
            parameters: "ML-KEM-1024",
            key_bits: null,
            function: "key_exchange"
          }
        }
      ]
    }
  ],
  inert: [
    "PARAMS"
  ]
};

const ML_DSA: LibrarySecurity = {
  library: {
    name: "@noble/post-quantum",
    ecosystem: "npm",
    modules: [
      "@noble/post-quantum/ml-dsa.js"
    ],
    modeledFor: "0.7.x"
  },
  crypto: [
    {
      api: "ml_dsa44.keygen",
      operation: "keygen",
      algorithm: [
        {
          fixed: {
            family: "ML-DSA",
            algorithm: "ML-DSA-44",
            parameters: "ML-DSA-44",
            key_bits: null,
            function: "signature"
          }
        }
      ]
    },
    {
      api: "ml_dsa44.getPublicKey",
      operation: "key-export",
      algorithm: [
        {
          fixed: {
            family: "ML-DSA",
            algorithm: "ML-DSA-44",
            parameters: "ML-DSA-44",
            key_bits: null,
            function: "other"
          }
        }
      ]
    },
    {
      api: "ml_dsa44.sign",
      operation: "sign",
      algorithm: [
        {
          fixed: {
            family: "ML-DSA",
            algorithm: "ML-DSA-44",
            parameters: "ML-DSA-44",
            key_bits: null,
            function: "signature"
          }
        }
      ]
    },
    {
      api: "ml_dsa44.verify",
      operation: "verify",
      algorithm: [
        {
          fixed: {
            family: "ML-DSA",
            algorithm: "ML-DSA-44",
            parameters: "ML-DSA-44",
            key_bits: null,
            function: "signature"
          }
        }
      ]
    },
    {
      api: "ml_dsa44.internal.keygen",
      operation: "keygen",
      algorithm: [
        {
          fixed: {
            family: "ML-DSA",
            algorithm: "ML-DSA-44",
            parameters: "ML-DSA-44",
            key_bits: null,
            function: "signature"
          }
        }
      ]
    },
    {
      api: "ml_dsa44.internal.getPublicKey",
      operation: "key-export",
      algorithm: [
        {
          fixed: {
            family: "ML-DSA",
            algorithm: "ML-DSA-44",
            parameters: "ML-DSA-44",
            key_bits: null,
            function: "other"
          }
        }
      ]
    },
    {
      api: "ml_dsa44.internal.sign",
      operation: "sign",
      algorithm: [
        {
          fixed: {
            family: "ML-DSA",
            algorithm: "ML-DSA-44",
            parameters: "ML-DSA-44",
            key_bits: null,
            function: "signature"
          }
        }
      ],
      note: "FIPS internal interface: the caller formats the message"
    },
    {
      api: "ml_dsa44.internal.verify",
      operation: "verify",
      algorithm: [
        {
          fixed: {
            family: "ML-DSA",
            algorithm: "ML-DSA-44",
            parameters: "ML-DSA-44",
            key_bits: null,
            function: "signature"
          }
        }
      ],
      note: "FIPS internal interface: the caller formats the message"
    },
    {
      api: "ml_dsa44.prehash",
      operation: "other",
      algorithm: [
        {
          fixed: {
            family: "ML-DSA",
            algorithm: "HashML-DSA-44",
            parameters: "ML-DSA-44",
            key_bits: null,
            function: "signature"
          }
        }
      ],
      note: "makes the pre-hash signer; the hash passed in is checked against the security level"
    },
    {
      api: "ml_dsa44.prehash().sign",
      operation: "sign",
      algorithm: [
        {
          fixed: {
            family: "ML-DSA",
            algorithm: "HashML-DSA-44",
            parameters: "ML-DSA-44",
            key_bits: null,
            function: "signature"
          }
        }
      ]
    },
    {
      api: "ml_dsa44.prehash().verify",
      operation: "verify",
      algorithm: [
        {
          fixed: {
            family: "ML-DSA",
            algorithm: "HashML-DSA-44",
            parameters: "ML-DSA-44",
            key_bits: null,
            function: "signature"
          }
        }
      ]
    },
    {
      api: "ml_dsa65.keygen",
      operation: "keygen",
      algorithm: [
        {
          fixed: {
            family: "ML-DSA",
            algorithm: "ML-DSA-65",
            parameters: "ML-DSA-65",
            key_bits: null,
            function: "signature"
          }
        }
      ]
    },
    {
      api: "ml_dsa65.getPublicKey",
      operation: "key-export",
      algorithm: [
        {
          fixed: {
            family: "ML-DSA",
            algorithm: "ML-DSA-65",
            parameters: "ML-DSA-65",
            key_bits: null,
            function: "other"
          }
        }
      ]
    },
    {
      api: "ml_dsa65.sign",
      operation: "sign",
      algorithm: [
        {
          fixed: {
            family: "ML-DSA",
            algorithm: "ML-DSA-65",
            parameters: "ML-DSA-65",
            key_bits: null,
            function: "signature"
          }
        }
      ]
    },
    {
      api: "ml_dsa65.verify",
      operation: "verify",
      algorithm: [
        {
          fixed: {
            family: "ML-DSA",
            algorithm: "ML-DSA-65",
            parameters: "ML-DSA-65",
            key_bits: null,
            function: "signature"
          }
        }
      ]
    },
    {
      api: "ml_dsa65.internal.keygen",
      operation: "keygen",
      algorithm: [
        {
          fixed: {
            family: "ML-DSA",
            algorithm: "ML-DSA-65",
            parameters: "ML-DSA-65",
            key_bits: null,
            function: "signature"
          }
        }
      ]
    },
    {
      api: "ml_dsa65.internal.getPublicKey",
      operation: "key-export",
      algorithm: [
        {
          fixed: {
            family: "ML-DSA",
            algorithm: "ML-DSA-65",
            parameters: "ML-DSA-65",
            key_bits: null,
            function: "other"
          }
        }
      ]
    },
    {
      api: "ml_dsa65.internal.sign",
      operation: "sign",
      algorithm: [
        {
          fixed: {
            family: "ML-DSA",
            algorithm: "ML-DSA-65",
            parameters: "ML-DSA-65",
            key_bits: null,
            function: "signature"
          }
        }
      ],
      note: "FIPS internal interface: the caller formats the message"
    },
    {
      api: "ml_dsa65.internal.verify",
      operation: "verify",
      algorithm: [
        {
          fixed: {
            family: "ML-DSA",
            algorithm: "ML-DSA-65",
            parameters: "ML-DSA-65",
            key_bits: null,
            function: "signature"
          }
        }
      ],
      note: "FIPS internal interface: the caller formats the message"
    },
    {
      api: "ml_dsa65.prehash",
      operation: "other",
      algorithm: [
        {
          fixed: {
            family: "ML-DSA",
            algorithm: "HashML-DSA-65",
            parameters: "ML-DSA-65",
            key_bits: null,
            function: "signature"
          }
        }
      ],
      note: "makes the pre-hash signer; the hash passed in is checked against the security level"
    },
    {
      api: "ml_dsa65.prehash().sign",
      operation: "sign",
      algorithm: [
        {
          fixed: {
            family: "ML-DSA",
            algorithm: "HashML-DSA-65",
            parameters: "ML-DSA-65",
            key_bits: null,
            function: "signature"
          }
        }
      ]
    },
    {
      api: "ml_dsa65.prehash().verify",
      operation: "verify",
      algorithm: [
        {
          fixed: {
            family: "ML-DSA",
            algorithm: "HashML-DSA-65",
            parameters: "ML-DSA-65",
            key_bits: null,
            function: "signature"
          }
        }
      ]
    },
    {
      api: "ml_dsa87.keygen",
      operation: "keygen",
      algorithm: [
        {
          fixed: {
            family: "ML-DSA",
            algorithm: "ML-DSA-87",
            parameters: "ML-DSA-87",
            key_bits: null,
            function: "signature"
          }
        }
      ]
    },
    {
      api: "ml_dsa87.getPublicKey",
      operation: "key-export",
      algorithm: [
        {
          fixed: {
            family: "ML-DSA",
            algorithm: "ML-DSA-87",
            parameters: "ML-DSA-87",
            key_bits: null,
            function: "other"
          }
        }
      ]
    },
    {
      api: "ml_dsa87.sign",
      operation: "sign",
      algorithm: [
        {
          fixed: {
            family: "ML-DSA",
            algorithm: "ML-DSA-87",
            parameters: "ML-DSA-87",
            key_bits: null,
            function: "signature"
          }
        }
      ]
    },
    {
      api: "ml_dsa87.verify",
      operation: "verify",
      algorithm: [
        {
          fixed: {
            family: "ML-DSA",
            algorithm: "ML-DSA-87",
            parameters: "ML-DSA-87",
            key_bits: null,
            function: "signature"
          }
        }
      ]
    },
    {
      api: "ml_dsa87.internal.keygen",
      operation: "keygen",
      algorithm: [
        {
          fixed: {
            family: "ML-DSA",
            algorithm: "ML-DSA-87",
            parameters: "ML-DSA-87",
            key_bits: null,
            function: "signature"
          }
        }
      ]
    },
    {
      api: "ml_dsa87.internal.getPublicKey",
      operation: "key-export",
      algorithm: [
        {
          fixed: {
            family: "ML-DSA",
            algorithm: "ML-DSA-87",
            parameters: "ML-DSA-87",
            key_bits: null,
            function: "other"
          }
        }
      ]
    },
    {
      api: "ml_dsa87.internal.sign",
      operation: "sign",
      algorithm: [
        {
          fixed: {
            family: "ML-DSA",
            algorithm: "ML-DSA-87",
            parameters: "ML-DSA-87",
            key_bits: null,
            function: "signature"
          }
        }
      ],
      note: "FIPS internal interface: the caller formats the message"
    },
    {
      api: "ml_dsa87.internal.verify",
      operation: "verify",
      algorithm: [
        {
          fixed: {
            family: "ML-DSA",
            algorithm: "ML-DSA-87",
            parameters: "ML-DSA-87",
            key_bits: null,
            function: "signature"
          }
        }
      ],
      note: "FIPS internal interface: the caller formats the message"
    },
    {
      api: "ml_dsa87.prehash",
      operation: "other",
      algorithm: [
        {
          fixed: {
            family: "ML-DSA",
            algorithm: "HashML-DSA-87",
            parameters: "ML-DSA-87",
            key_bits: null,
            function: "signature"
          }
        }
      ],
      note: "makes the pre-hash signer; the hash passed in is checked against the security level"
    },
    {
      api: "ml_dsa87.prehash().sign",
      operation: "sign",
      algorithm: [
        {
          fixed: {
            family: "ML-DSA",
            algorithm: "HashML-DSA-87",
            parameters: "ML-DSA-87",
            key_bits: null,
            function: "signature"
          }
        }
      ]
    },
    {
      api: "ml_dsa87.prehash().verify",
      operation: "verify",
      algorithm: [
        {
          fixed: {
            family: "ML-DSA",
            algorithm: "HashML-DSA-87",
            parameters: "ML-DSA-87",
            key_bits: null,
            function: "signature"
          }
        }
      ]
    }
  ],
  inert: [
    "PARAMS"
  ]
};

const SLH_DSA: LibrarySecurity = {
  library: {
    name: "@noble/post-quantum",
    ecosystem: "npm",
    modules: [
      "@noble/post-quantum/slh-dsa.js"
    ],
    modeledFor: "0.7.x"
  },
  crypto: [
    {
      api: "slh_dsa_shake_128f.keygen",
      operation: "keygen",
      algorithm: [
        {
          fixed: {
            family: "SLH-DSA",
            algorithm: "SLH-DSA-SHAKE-128f",
            parameters: "SLH-DSA-SHAKE-128f",
            key_bits: null,
            function: "signature"
          }
        }
      ]
    },
    {
      api: "slh_dsa_shake_128f.getPublicKey",
      operation: "key-export",
      algorithm: [
        {
          fixed: {
            family: "SLH-DSA",
            algorithm: "SLH-DSA-SHAKE-128f",
            parameters: "SLH-DSA-SHAKE-128f",
            key_bits: null,
            function: "other"
          }
        }
      ]
    },
    {
      api: "slh_dsa_shake_128f.sign",
      operation: "sign",
      algorithm: [
        {
          fixed: {
            family: "SLH-DSA",
            algorithm: "SLH-DSA-SHAKE-128f",
            parameters: "SLH-DSA-SHAKE-128f",
            key_bits: null,
            function: "signature"
          }
        }
      ]
    },
    {
      api: "slh_dsa_shake_128f.verify",
      operation: "verify",
      algorithm: [
        {
          fixed: {
            family: "SLH-DSA",
            algorithm: "SLH-DSA-SHAKE-128f",
            parameters: "SLH-DSA-SHAKE-128f",
            key_bits: null,
            function: "signature"
          }
        }
      ]
    },
    {
      api: "slh_dsa_shake_128f.internal.keygen",
      operation: "keygen",
      algorithm: [
        {
          fixed: {
            family: "SLH-DSA",
            algorithm: "SLH-DSA-SHAKE-128f",
            parameters: "SLH-DSA-SHAKE-128f",
            key_bits: null,
            function: "signature"
          }
        }
      ]
    },
    {
      api: "slh_dsa_shake_128f.internal.getPublicKey",
      operation: "key-export",
      algorithm: [
        {
          fixed: {
            family: "SLH-DSA",
            algorithm: "SLH-DSA-SHAKE-128f",
            parameters: "SLH-DSA-SHAKE-128f",
            key_bits: null,
            function: "other"
          }
        }
      ]
    },
    {
      api: "slh_dsa_shake_128f.internal.sign",
      operation: "sign",
      algorithm: [
        {
          fixed: {
            family: "SLH-DSA",
            algorithm: "SLH-DSA-SHAKE-128f",
            parameters: "SLH-DSA-SHAKE-128f",
            key_bits: null,
            function: "signature"
          }
        }
      ],
      note: "FIPS internal interface: the caller formats the message"
    },
    {
      api: "slh_dsa_shake_128f.internal.verify",
      operation: "verify",
      algorithm: [
        {
          fixed: {
            family: "SLH-DSA",
            algorithm: "SLH-DSA-SHAKE-128f",
            parameters: "SLH-DSA-SHAKE-128f",
            key_bits: null,
            function: "signature"
          }
        }
      ],
      note: "FIPS internal interface: the caller formats the message"
    },
    {
      api: "slh_dsa_shake_128f.prehash",
      operation: "other",
      algorithm: [
        {
          fixed: {
            family: "SLH-DSA",
            algorithm: "HashSLH-DSA-SHAKE-128f",
            parameters: "SLH-DSA-SHAKE-128f",
            key_bits: null,
            function: "signature"
          }
        }
      ],
      note: "makes the pre-hash signer; the hash passed in is checked against the security level"
    },
    {
      api: "slh_dsa_shake_128f.prehash().sign",
      operation: "sign",
      algorithm: [
        {
          fixed: {
            family: "SLH-DSA",
            algorithm: "HashSLH-DSA-SHAKE-128f",
            parameters: "SLH-DSA-SHAKE-128f",
            key_bits: null,
            function: "signature"
          }
        }
      ]
    },
    {
      api: "slh_dsa_shake_128f.prehash().verify",
      operation: "verify",
      algorithm: [
        {
          fixed: {
            family: "SLH-DSA",
            algorithm: "HashSLH-DSA-SHAKE-128f",
            parameters: "SLH-DSA-SHAKE-128f",
            key_bits: null,
            function: "signature"
          }
        }
      ]
    },
    {
      api: "slh_dsa_shake_128s.keygen",
      operation: "keygen",
      algorithm: [
        {
          fixed: {
            family: "SLH-DSA",
            algorithm: "SLH-DSA-SHAKE-128s",
            parameters: "SLH-DSA-SHAKE-128s",
            key_bits: null,
            function: "signature"
          }
        }
      ]
    },
    {
      api: "slh_dsa_shake_128s.getPublicKey",
      operation: "key-export",
      algorithm: [
        {
          fixed: {
            family: "SLH-DSA",
            algorithm: "SLH-DSA-SHAKE-128s",
            parameters: "SLH-DSA-SHAKE-128s",
            key_bits: null,
            function: "other"
          }
        }
      ]
    },
    {
      api: "slh_dsa_shake_128s.sign",
      operation: "sign",
      algorithm: [
        {
          fixed: {
            family: "SLH-DSA",
            algorithm: "SLH-DSA-SHAKE-128s",
            parameters: "SLH-DSA-SHAKE-128s",
            key_bits: null,
            function: "signature"
          }
        }
      ]
    },
    {
      api: "slh_dsa_shake_128s.verify",
      operation: "verify",
      algorithm: [
        {
          fixed: {
            family: "SLH-DSA",
            algorithm: "SLH-DSA-SHAKE-128s",
            parameters: "SLH-DSA-SHAKE-128s",
            key_bits: null,
            function: "signature"
          }
        }
      ]
    },
    {
      api: "slh_dsa_shake_128s.internal.keygen",
      operation: "keygen",
      algorithm: [
        {
          fixed: {
            family: "SLH-DSA",
            algorithm: "SLH-DSA-SHAKE-128s",
            parameters: "SLH-DSA-SHAKE-128s",
            key_bits: null,
            function: "signature"
          }
        }
      ]
    },
    {
      api: "slh_dsa_shake_128s.internal.getPublicKey",
      operation: "key-export",
      algorithm: [
        {
          fixed: {
            family: "SLH-DSA",
            algorithm: "SLH-DSA-SHAKE-128s",
            parameters: "SLH-DSA-SHAKE-128s",
            key_bits: null,
            function: "other"
          }
        }
      ]
    },
    {
      api: "slh_dsa_shake_128s.internal.sign",
      operation: "sign",
      algorithm: [
        {
          fixed: {
            family: "SLH-DSA",
            algorithm: "SLH-DSA-SHAKE-128s",
            parameters: "SLH-DSA-SHAKE-128s",
            key_bits: null,
            function: "signature"
          }
        }
      ],
      note: "FIPS internal interface: the caller formats the message"
    },
    {
      api: "slh_dsa_shake_128s.internal.verify",
      operation: "verify",
      algorithm: [
        {
          fixed: {
            family: "SLH-DSA",
            algorithm: "SLH-DSA-SHAKE-128s",
            parameters: "SLH-DSA-SHAKE-128s",
            key_bits: null,
            function: "signature"
          }
        }
      ],
      note: "FIPS internal interface: the caller formats the message"
    },
    {
      api: "slh_dsa_shake_128s.prehash",
      operation: "other",
      algorithm: [
        {
          fixed: {
            family: "SLH-DSA",
            algorithm: "HashSLH-DSA-SHAKE-128s",
            parameters: "SLH-DSA-SHAKE-128s",
            key_bits: null,
            function: "signature"
          }
        }
      ],
      note: "makes the pre-hash signer; the hash passed in is checked against the security level"
    },
    {
      api: "slh_dsa_shake_128s.prehash().sign",
      operation: "sign",
      algorithm: [
        {
          fixed: {
            family: "SLH-DSA",
            algorithm: "HashSLH-DSA-SHAKE-128s",
            parameters: "SLH-DSA-SHAKE-128s",
            key_bits: null,
            function: "signature"
          }
        }
      ]
    },
    {
      api: "slh_dsa_shake_128s.prehash().verify",
      operation: "verify",
      algorithm: [
        {
          fixed: {
            family: "SLH-DSA",
            algorithm: "HashSLH-DSA-SHAKE-128s",
            parameters: "SLH-DSA-SHAKE-128s",
            key_bits: null,
            function: "signature"
          }
        }
      ]
    },
    {
      api: "slh_dsa_shake_192f.keygen",
      operation: "keygen",
      algorithm: [
        {
          fixed: {
            family: "SLH-DSA",
            algorithm: "SLH-DSA-SHAKE-192f",
            parameters: "SLH-DSA-SHAKE-192f",
            key_bits: null,
            function: "signature"
          }
        }
      ]
    },
    {
      api: "slh_dsa_shake_192f.getPublicKey",
      operation: "key-export",
      algorithm: [
        {
          fixed: {
            family: "SLH-DSA",
            algorithm: "SLH-DSA-SHAKE-192f",
            parameters: "SLH-DSA-SHAKE-192f",
            key_bits: null,
            function: "other"
          }
        }
      ]
    },
    {
      api: "slh_dsa_shake_192f.sign",
      operation: "sign",
      algorithm: [
        {
          fixed: {
            family: "SLH-DSA",
            algorithm: "SLH-DSA-SHAKE-192f",
            parameters: "SLH-DSA-SHAKE-192f",
            key_bits: null,
            function: "signature"
          }
        }
      ]
    },
    {
      api: "slh_dsa_shake_192f.verify",
      operation: "verify",
      algorithm: [
        {
          fixed: {
            family: "SLH-DSA",
            algorithm: "SLH-DSA-SHAKE-192f",
            parameters: "SLH-DSA-SHAKE-192f",
            key_bits: null,
            function: "signature"
          }
        }
      ]
    },
    {
      api: "slh_dsa_shake_192f.internal.keygen",
      operation: "keygen",
      algorithm: [
        {
          fixed: {
            family: "SLH-DSA",
            algorithm: "SLH-DSA-SHAKE-192f",
            parameters: "SLH-DSA-SHAKE-192f",
            key_bits: null,
            function: "signature"
          }
        }
      ]
    },
    {
      api: "slh_dsa_shake_192f.internal.getPublicKey",
      operation: "key-export",
      algorithm: [
        {
          fixed: {
            family: "SLH-DSA",
            algorithm: "SLH-DSA-SHAKE-192f",
            parameters: "SLH-DSA-SHAKE-192f",
            key_bits: null,
            function: "other"
          }
        }
      ]
    },
    {
      api: "slh_dsa_shake_192f.internal.sign",
      operation: "sign",
      algorithm: [
        {
          fixed: {
            family: "SLH-DSA",
            algorithm: "SLH-DSA-SHAKE-192f",
            parameters: "SLH-DSA-SHAKE-192f",
            key_bits: null,
            function: "signature"
          }
        }
      ],
      note: "FIPS internal interface: the caller formats the message"
    },
    {
      api: "slh_dsa_shake_192f.internal.verify",
      operation: "verify",
      algorithm: [
        {
          fixed: {
            family: "SLH-DSA",
            algorithm: "SLH-DSA-SHAKE-192f",
            parameters: "SLH-DSA-SHAKE-192f",
            key_bits: null,
            function: "signature"
          }
        }
      ],
      note: "FIPS internal interface: the caller formats the message"
    },
    {
      api: "slh_dsa_shake_192f.prehash",
      operation: "other",
      algorithm: [
        {
          fixed: {
            family: "SLH-DSA",
            algorithm: "HashSLH-DSA-SHAKE-192f",
            parameters: "SLH-DSA-SHAKE-192f",
            key_bits: null,
            function: "signature"
          }
        }
      ],
      note: "makes the pre-hash signer; the hash passed in is checked against the security level"
    },
    {
      api: "slh_dsa_shake_192f.prehash().sign",
      operation: "sign",
      algorithm: [
        {
          fixed: {
            family: "SLH-DSA",
            algorithm: "HashSLH-DSA-SHAKE-192f",
            parameters: "SLH-DSA-SHAKE-192f",
            key_bits: null,
            function: "signature"
          }
        }
      ]
    },
    {
      api: "slh_dsa_shake_192f.prehash().verify",
      operation: "verify",
      algorithm: [
        {
          fixed: {
            family: "SLH-DSA",
            algorithm: "HashSLH-DSA-SHAKE-192f",
            parameters: "SLH-DSA-SHAKE-192f",
            key_bits: null,
            function: "signature"
          }
        }
      ]
    },
    {
      api: "slh_dsa_shake_192s.keygen",
      operation: "keygen",
      algorithm: [
        {
          fixed: {
            family: "SLH-DSA",
            algorithm: "SLH-DSA-SHAKE-192s",
            parameters: "SLH-DSA-SHAKE-192s",
            key_bits: null,
            function: "signature"
          }
        }
      ]
    },
    {
      api: "slh_dsa_shake_192s.getPublicKey",
      operation: "key-export",
      algorithm: [
        {
          fixed: {
            family: "SLH-DSA",
            algorithm: "SLH-DSA-SHAKE-192s",
            parameters: "SLH-DSA-SHAKE-192s",
            key_bits: null,
            function: "other"
          }
        }
      ]
    },
    {
      api: "slh_dsa_shake_192s.sign",
      operation: "sign",
      algorithm: [
        {
          fixed: {
            family: "SLH-DSA",
            algorithm: "SLH-DSA-SHAKE-192s",
            parameters: "SLH-DSA-SHAKE-192s",
            key_bits: null,
            function: "signature"
          }
        }
      ]
    },
    {
      api: "slh_dsa_shake_192s.verify",
      operation: "verify",
      algorithm: [
        {
          fixed: {
            family: "SLH-DSA",
            algorithm: "SLH-DSA-SHAKE-192s",
            parameters: "SLH-DSA-SHAKE-192s",
            key_bits: null,
            function: "signature"
          }
        }
      ]
    },
    {
      api: "slh_dsa_shake_192s.internal.keygen",
      operation: "keygen",
      algorithm: [
        {
          fixed: {
            family: "SLH-DSA",
            algorithm: "SLH-DSA-SHAKE-192s",
            parameters: "SLH-DSA-SHAKE-192s",
            key_bits: null,
            function: "signature"
          }
        }
      ]
    },
    {
      api: "slh_dsa_shake_192s.internal.getPublicKey",
      operation: "key-export",
      algorithm: [
        {
          fixed: {
            family: "SLH-DSA",
            algorithm: "SLH-DSA-SHAKE-192s",
            parameters: "SLH-DSA-SHAKE-192s",
            key_bits: null,
            function: "other"
          }
        }
      ]
    },
    {
      api: "slh_dsa_shake_192s.internal.sign",
      operation: "sign",
      algorithm: [
        {
          fixed: {
            family: "SLH-DSA",
            algorithm: "SLH-DSA-SHAKE-192s",
            parameters: "SLH-DSA-SHAKE-192s",
            key_bits: null,
            function: "signature"
          }
        }
      ],
      note: "FIPS internal interface: the caller formats the message"
    },
    {
      api: "slh_dsa_shake_192s.internal.verify",
      operation: "verify",
      algorithm: [
        {
          fixed: {
            family: "SLH-DSA",
            algorithm: "SLH-DSA-SHAKE-192s",
            parameters: "SLH-DSA-SHAKE-192s",
            key_bits: null,
            function: "signature"
          }
        }
      ],
      note: "FIPS internal interface: the caller formats the message"
    },
    {
      api: "slh_dsa_shake_192s.prehash",
      operation: "other",
      algorithm: [
        {
          fixed: {
            family: "SLH-DSA",
            algorithm: "HashSLH-DSA-SHAKE-192s",
            parameters: "SLH-DSA-SHAKE-192s",
            key_bits: null,
            function: "signature"
          }
        }
      ],
      note: "makes the pre-hash signer; the hash passed in is checked against the security level"
    },
    {
      api: "slh_dsa_shake_192s.prehash().sign",
      operation: "sign",
      algorithm: [
        {
          fixed: {
            family: "SLH-DSA",
            algorithm: "HashSLH-DSA-SHAKE-192s",
            parameters: "SLH-DSA-SHAKE-192s",
            key_bits: null,
            function: "signature"
          }
        }
      ]
    },
    {
      api: "slh_dsa_shake_192s.prehash().verify",
      operation: "verify",
      algorithm: [
        {
          fixed: {
            family: "SLH-DSA",
            algorithm: "HashSLH-DSA-SHAKE-192s",
            parameters: "SLH-DSA-SHAKE-192s",
            key_bits: null,
            function: "signature"
          }
        }
      ]
    },
    {
      api: "slh_dsa_shake_256f.keygen",
      operation: "keygen",
      algorithm: [
        {
          fixed: {
            family: "SLH-DSA",
            algorithm: "SLH-DSA-SHAKE-256f",
            parameters: "SLH-DSA-SHAKE-256f",
            key_bits: null,
            function: "signature"
          }
        }
      ]
    },
    {
      api: "slh_dsa_shake_256f.getPublicKey",
      operation: "key-export",
      algorithm: [
        {
          fixed: {
            family: "SLH-DSA",
            algorithm: "SLH-DSA-SHAKE-256f",
            parameters: "SLH-DSA-SHAKE-256f",
            key_bits: null,
            function: "other"
          }
        }
      ]
    },
    {
      api: "slh_dsa_shake_256f.sign",
      operation: "sign",
      algorithm: [
        {
          fixed: {
            family: "SLH-DSA",
            algorithm: "SLH-DSA-SHAKE-256f",
            parameters: "SLH-DSA-SHAKE-256f",
            key_bits: null,
            function: "signature"
          }
        }
      ]
    },
    {
      api: "slh_dsa_shake_256f.verify",
      operation: "verify",
      algorithm: [
        {
          fixed: {
            family: "SLH-DSA",
            algorithm: "SLH-DSA-SHAKE-256f",
            parameters: "SLH-DSA-SHAKE-256f",
            key_bits: null,
            function: "signature"
          }
        }
      ]
    },
    {
      api: "slh_dsa_shake_256f.internal.keygen",
      operation: "keygen",
      algorithm: [
        {
          fixed: {
            family: "SLH-DSA",
            algorithm: "SLH-DSA-SHAKE-256f",
            parameters: "SLH-DSA-SHAKE-256f",
            key_bits: null,
            function: "signature"
          }
        }
      ]
    },
    {
      api: "slh_dsa_shake_256f.internal.getPublicKey",
      operation: "key-export",
      algorithm: [
        {
          fixed: {
            family: "SLH-DSA",
            algorithm: "SLH-DSA-SHAKE-256f",
            parameters: "SLH-DSA-SHAKE-256f",
            key_bits: null,
            function: "other"
          }
        }
      ]
    },
    {
      api: "slh_dsa_shake_256f.internal.sign",
      operation: "sign",
      algorithm: [
        {
          fixed: {
            family: "SLH-DSA",
            algorithm: "SLH-DSA-SHAKE-256f",
            parameters: "SLH-DSA-SHAKE-256f",
            key_bits: null,
            function: "signature"
          }
        }
      ],
      note: "FIPS internal interface: the caller formats the message"
    },
    {
      api: "slh_dsa_shake_256f.internal.verify",
      operation: "verify",
      algorithm: [
        {
          fixed: {
            family: "SLH-DSA",
            algorithm: "SLH-DSA-SHAKE-256f",
            parameters: "SLH-DSA-SHAKE-256f",
            key_bits: null,
            function: "signature"
          }
        }
      ],
      note: "FIPS internal interface: the caller formats the message"
    },
    {
      api: "slh_dsa_shake_256f.prehash",
      operation: "other",
      algorithm: [
        {
          fixed: {
            family: "SLH-DSA",
            algorithm: "HashSLH-DSA-SHAKE-256f",
            parameters: "SLH-DSA-SHAKE-256f",
            key_bits: null,
            function: "signature"
          }
        }
      ],
      note: "makes the pre-hash signer; the hash passed in is checked against the security level"
    },
    {
      api: "slh_dsa_shake_256f.prehash().sign",
      operation: "sign",
      algorithm: [
        {
          fixed: {
            family: "SLH-DSA",
            algorithm: "HashSLH-DSA-SHAKE-256f",
            parameters: "SLH-DSA-SHAKE-256f",
            key_bits: null,
            function: "signature"
          }
        }
      ]
    },
    {
      api: "slh_dsa_shake_256f.prehash().verify",
      operation: "verify",
      algorithm: [
        {
          fixed: {
            family: "SLH-DSA",
            algorithm: "HashSLH-DSA-SHAKE-256f",
            parameters: "SLH-DSA-SHAKE-256f",
            key_bits: null,
            function: "signature"
          }
        }
      ]
    },
    {
      api: "slh_dsa_shake_256s.keygen",
      operation: "keygen",
      algorithm: [
        {
          fixed: {
            family: "SLH-DSA",
            algorithm: "SLH-DSA-SHAKE-256s",
            parameters: "SLH-DSA-SHAKE-256s",
            key_bits: null,
            function: "signature"
          }
        }
      ]
    },
    {
      api: "slh_dsa_shake_256s.getPublicKey",
      operation: "key-export",
      algorithm: [
        {
          fixed: {
            family: "SLH-DSA",
            algorithm: "SLH-DSA-SHAKE-256s",
            parameters: "SLH-DSA-SHAKE-256s",
            key_bits: null,
            function: "other"
          }
        }
      ]
    },
    {
      api: "slh_dsa_shake_256s.sign",
      operation: "sign",
      algorithm: [
        {
          fixed: {
            family: "SLH-DSA",
            algorithm: "SLH-DSA-SHAKE-256s",
            parameters: "SLH-DSA-SHAKE-256s",
            key_bits: null,
            function: "signature"
          }
        }
      ]
    },
    {
      api: "slh_dsa_shake_256s.verify",
      operation: "verify",
      algorithm: [
        {
          fixed: {
            family: "SLH-DSA",
            algorithm: "SLH-DSA-SHAKE-256s",
            parameters: "SLH-DSA-SHAKE-256s",
            key_bits: null,
            function: "signature"
          }
        }
      ]
    },
    {
      api: "slh_dsa_shake_256s.internal.keygen",
      operation: "keygen",
      algorithm: [
        {
          fixed: {
            family: "SLH-DSA",
            algorithm: "SLH-DSA-SHAKE-256s",
            parameters: "SLH-DSA-SHAKE-256s",
            key_bits: null,
            function: "signature"
          }
        }
      ]
    },
    {
      api: "slh_dsa_shake_256s.internal.getPublicKey",
      operation: "key-export",
      algorithm: [
        {
          fixed: {
            family: "SLH-DSA",
            algorithm: "SLH-DSA-SHAKE-256s",
            parameters: "SLH-DSA-SHAKE-256s",
            key_bits: null,
            function: "other"
          }
        }
      ]
    },
    {
      api: "slh_dsa_shake_256s.internal.sign",
      operation: "sign",
      algorithm: [
        {
          fixed: {
            family: "SLH-DSA",
            algorithm: "SLH-DSA-SHAKE-256s",
            parameters: "SLH-DSA-SHAKE-256s",
            key_bits: null,
            function: "signature"
          }
        }
      ],
      note: "FIPS internal interface: the caller formats the message"
    },
    {
      api: "slh_dsa_shake_256s.internal.verify",
      operation: "verify",
      algorithm: [
        {
          fixed: {
            family: "SLH-DSA",
            algorithm: "SLH-DSA-SHAKE-256s",
            parameters: "SLH-DSA-SHAKE-256s",
            key_bits: null,
            function: "signature"
          }
        }
      ],
      note: "FIPS internal interface: the caller formats the message"
    },
    {
      api: "slh_dsa_shake_256s.prehash",
      operation: "other",
      algorithm: [
        {
          fixed: {
            family: "SLH-DSA",
            algorithm: "HashSLH-DSA-SHAKE-256s",
            parameters: "SLH-DSA-SHAKE-256s",
            key_bits: null,
            function: "signature"
          }
        }
      ],
      note: "makes the pre-hash signer; the hash passed in is checked against the security level"
    },
    {
      api: "slh_dsa_shake_256s.prehash().sign",
      operation: "sign",
      algorithm: [
        {
          fixed: {
            family: "SLH-DSA",
            algorithm: "HashSLH-DSA-SHAKE-256s",
            parameters: "SLH-DSA-SHAKE-256s",
            key_bits: null,
            function: "signature"
          }
        }
      ]
    },
    {
      api: "slh_dsa_shake_256s.prehash().verify",
      operation: "verify",
      algorithm: [
        {
          fixed: {
            family: "SLH-DSA",
            algorithm: "HashSLH-DSA-SHAKE-256s",
            parameters: "SLH-DSA-SHAKE-256s",
            key_bits: null,
            function: "signature"
          }
        }
      ]
    },
    {
      api: "slh_dsa_sha2_128f.keygen",
      operation: "keygen",
      algorithm: [
        {
          fixed: {
            family: "SLH-DSA",
            algorithm: "SLH-DSA-SHA2-128f",
            parameters: "SLH-DSA-SHA2-128f",
            key_bits: null,
            function: "signature"
          }
        }
      ]
    },
    {
      api: "slh_dsa_sha2_128f.getPublicKey",
      operation: "key-export",
      algorithm: [
        {
          fixed: {
            family: "SLH-DSA",
            algorithm: "SLH-DSA-SHA2-128f",
            parameters: "SLH-DSA-SHA2-128f",
            key_bits: null,
            function: "other"
          }
        }
      ]
    },
    {
      api: "slh_dsa_sha2_128f.sign",
      operation: "sign",
      algorithm: [
        {
          fixed: {
            family: "SLH-DSA",
            algorithm: "SLH-DSA-SHA2-128f",
            parameters: "SLH-DSA-SHA2-128f",
            key_bits: null,
            function: "signature"
          }
        }
      ]
    },
    {
      api: "slh_dsa_sha2_128f.verify",
      operation: "verify",
      algorithm: [
        {
          fixed: {
            family: "SLH-DSA",
            algorithm: "SLH-DSA-SHA2-128f",
            parameters: "SLH-DSA-SHA2-128f",
            key_bits: null,
            function: "signature"
          }
        }
      ]
    },
    {
      api: "slh_dsa_sha2_128f.internal.keygen",
      operation: "keygen",
      algorithm: [
        {
          fixed: {
            family: "SLH-DSA",
            algorithm: "SLH-DSA-SHA2-128f",
            parameters: "SLH-DSA-SHA2-128f",
            key_bits: null,
            function: "signature"
          }
        }
      ]
    },
    {
      api: "slh_dsa_sha2_128f.internal.getPublicKey",
      operation: "key-export",
      algorithm: [
        {
          fixed: {
            family: "SLH-DSA",
            algorithm: "SLH-DSA-SHA2-128f",
            parameters: "SLH-DSA-SHA2-128f",
            key_bits: null,
            function: "other"
          }
        }
      ]
    },
    {
      api: "slh_dsa_sha2_128f.internal.sign",
      operation: "sign",
      algorithm: [
        {
          fixed: {
            family: "SLH-DSA",
            algorithm: "SLH-DSA-SHA2-128f",
            parameters: "SLH-DSA-SHA2-128f",
            key_bits: null,
            function: "signature"
          }
        }
      ],
      note: "FIPS internal interface: the caller formats the message"
    },
    {
      api: "slh_dsa_sha2_128f.internal.verify",
      operation: "verify",
      algorithm: [
        {
          fixed: {
            family: "SLH-DSA",
            algorithm: "SLH-DSA-SHA2-128f",
            parameters: "SLH-DSA-SHA2-128f",
            key_bits: null,
            function: "signature"
          }
        }
      ],
      note: "FIPS internal interface: the caller formats the message"
    },
    {
      api: "slh_dsa_sha2_128f.prehash",
      operation: "other",
      algorithm: [
        {
          fixed: {
            family: "SLH-DSA",
            algorithm: "HashSLH-DSA-SHA2-128f",
            parameters: "SLH-DSA-SHA2-128f",
            key_bits: null,
            function: "signature"
          }
        }
      ],
      note: "makes the pre-hash signer; the hash passed in is checked against the security level"
    },
    {
      api: "slh_dsa_sha2_128f.prehash().sign",
      operation: "sign",
      algorithm: [
        {
          fixed: {
            family: "SLH-DSA",
            algorithm: "HashSLH-DSA-SHA2-128f",
            parameters: "SLH-DSA-SHA2-128f",
            key_bits: null,
            function: "signature"
          }
        }
      ]
    },
    {
      api: "slh_dsa_sha2_128f.prehash().verify",
      operation: "verify",
      algorithm: [
        {
          fixed: {
            family: "SLH-DSA",
            algorithm: "HashSLH-DSA-SHA2-128f",
            parameters: "SLH-DSA-SHA2-128f",
            key_bits: null,
            function: "signature"
          }
        }
      ]
    },
    {
      api: "slh_dsa_sha2_128s.keygen",
      operation: "keygen",
      algorithm: [
        {
          fixed: {
            family: "SLH-DSA",
            algorithm: "SLH-DSA-SHA2-128s",
            parameters: "SLH-DSA-SHA2-128s",
            key_bits: null,
            function: "signature"
          }
        }
      ]
    },
    {
      api: "slh_dsa_sha2_128s.getPublicKey",
      operation: "key-export",
      algorithm: [
        {
          fixed: {
            family: "SLH-DSA",
            algorithm: "SLH-DSA-SHA2-128s",
            parameters: "SLH-DSA-SHA2-128s",
            key_bits: null,
            function: "other"
          }
        }
      ]
    },
    {
      api: "slh_dsa_sha2_128s.sign",
      operation: "sign",
      algorithm: [
        {
          fixed: {
            family: "SLH-DSA",
            algorithm: "SLH-DSA-SHA2-128s",
            parameters: "SLH-DSA-SHA2-128s",
            key_bits: null,
            function: "signature"
          }
        }
      ]
    },
    {
      api: "slh_dsa_sha2_128s.verify",
      operation: "verify",
      algorithm: [
        {
          fixed: {
            family: "SLH-DSA",
            algorithm: "SLH-DSA-SHA2-128s",
            parameters: "SLH-DSA-SHA2-128s",
            key_bits: null,
            function: "signature"
          }
        }
      ]
    },
    {
      api: "slh_dsa_sha2_128s.internal.keygen",
      operation: "keygen",
      algorithm: [
        {
          fixed: {
            family: "SLH-DSA",
            algorithm: "SLH-DSA-SHA2-128s",
            parameters: "SLH-DSA-SHA2-128s",
            key_bits: null,
            function: "signature"
          }
        }
      ]
    },
    {
      api: "slh_dsa_sha2_128s.internal.getPublicKey",
      operation: "key-export",
      algorithm: [
        {
          fixed: {
            family: "SLH-DSA",
            algorithm: "SLH-DSA-SHA2-128s",
            parameters: "SLH-DSA-SHA2-128s",
            key_bits: null,
            function: "other"
          }
        }
      ]
    },
    {
      api: "slh_dsa_sha2_128s.internal.sign",
      operation: "sign",
      algorithm: [
        {
          fixed: {
            family: "SLH-DSA",
            algorithm: "SLH-DSA-SHA2-128s",
            parameters: "SLH-DSA-SHA2-128s",
            key_bits: null,
            function: "signature"
          }
        }
      ],
      note: "FIPS internal interface: the caller formats the message"
    },
    {
      api: "slh_dsa_sha2_128s.internal.verify",
      operation: "verify",
      algorithm: [
        {
          fixed: {
            family: "SLH-DSA",
            algorithm: "SLH-DSA-SHA2-128s",
            parameters: "SLH-DSA-SHA2-128s",
            key_bits: null,
            function: "signature"
          }
        }
      ],
      note: "FIPS internal interface: the caller formats the message"
    },
    {
      api: "slh_dsa_sha2_128s.prehash",
      operation: "other",
      algorithm: [
        {
          fixed: {
            family: "SLH-DSA",
            algorithm: "HashSLH-DSA-SHA2-128s",
            parameters: "SLH-DSA-SHA2-128s",
            key_bits: null,
            function: "signature"
          }
        }
      ],
      note: "makes the pre-hash signer; the hash passed in is checked against the security level"
    },
    {
      api: "slh_dsa_sha2_128s.prehash().sign",
      operation: "sign",
      algorithm: [
        {
          fixed: {
            family: "SLH-DSA",
            algorithm: "HashSLH-DSA-SHA2-128s",
            parameters: "SLH-DSA-SHA2-128s",
            key_bits: null,
            function: "signature"
          }
        }
      ]
    },
    {
      api: "slh_dsa_sha2_128s.prehash().verify",
      operation: "verify",
      algorithm: [
        {
          fixed: {
            family: "SLH-DSA",
            algorithm: "HashSLH-DSA-SHA2-128s",
            parameters: "SLH-DSA-SHA2-128s",
            key_bits: null,
            function: "signature"
          }
        }
      ]
    },
    {
      api: "slh_dsa_sha2_192f.keygen",
      operation: "keygen",
      algorithm: [
        {
          fixed: {
            family: "SLH-DSA",
            algorithm: "SLH-DSA-SHA2-192f",
            parameters: "SLH-DSA-SHA2-192f",
            key_bits: null,
            function: "signature"
          }
        }
      ]
    },
    {
      api: "slh_dsa_sha2_192f.getPublicKey",
      operation: "key-export",
      algorithm: [
        {
          fixed: {
            family: "SLH-DSA",
            algorithm: "SLH-DSA-SHA2-192f",
            parameters: "SLH-DSA-SHA2-192f",
            key_bits: null,
            function: "other"
          }
        }
      ]
    },
    {
      api: "slh_dsa_sha2_192f.sign",
      operation: "sign",
      algorithm: [
        {
          fixed: {
            family: "SLH-DSA",
            algorithm: "SLH-DSA-SHA2-192f",
            parameters: "SLH-DSA-SHA2-192f",
            key_bits: null,
            function: "signature"
          }
        }
      ]
    },
    {
      api: "slh_dsa_sha2_192f.verify",
      operation: "verify",
      algorithm: [
        {
          fixed: {
            family: "SLH-DSA",
            algorithm: "SLH-DSA-SHA2-192f",
            parameters: "SLH-DSA-SHA2-192f",
            key_bits: null,
            function: "signature"
          }
        }
      ]
    },
    {
      api: "slh_dsa_sha2_192f.internal.keygen",
      operation: "keygen",
      algorithm: [
        {
          fixed: {
            family: "SLH-DSA",
            algorithm: "SLH-DSA-SHA2-192f",
            parameters: "SLH-DSA-SHA2-192f",
            key_bits: null,
            function: "signature"
          }
        }
      ]
    },
    {
      api: "slh_dsa_sha2_192f.internal.getPublicKey",
      operation: "key-export",
      algorithm: [
        {
          fixed: {
            family: "SLH-DSA",
            algorithm: "SLH-DSA-SHA2-192f",
            parameters: "SLH-DSA-SHA2-192f",
            key_bits: null,
            function: "other"
          }
        }
      ]
    },
    {
      api: "slh_dsa_sha2_192f.internal.sign",
      operation: "sign",
      algorithm: [
        {
          fixed: {
            family: "SLH-DSA",
            algorithm: "SLH-DSA-SHA2-192f",
            parameters: "SLH-DSA-SHA2-192f",
            key_bits: null,
            function: "signature"
          }
        }
      ],
      note: "FIPS internal interface: the caller formats the message"
    },
    {
      api: "slh_dsa_sha2_192f.internal.verify",
      operation: "verify",
      algorithm: [
        {
          fixed: {
            family: "SLH-DSA",
            algorithm: "SLH-DSA-SHA2-192f",
            parameters: "SLH-DSA-SHA2-192f",
            key_bits: null,
            function: "signature"
          }
        }
      ],
      note: "FIPS internal interface: the caller formats the message"
    },
    {
      api: "slh_dsa_sha2_192f.prehash",
      operation: "other",
      algorithm: [
        {
          fixed: {
            family: "SLH-DSA",
            algorithm: "HashSLH-DSA-SHA2-192f",
            parameters: "SLH-DSA-SHA2-192f",
            key_bits: null,
            function: "signature"
          }
        }
      ],
      note: "makes the pre-hash signer; the hash passed in is checked against the security level"
    },
    {
      api: "slh_dsa_sha2_192f.prehash().sign",
      operation: "sign",
      algorithm: [
        {
          fixed: {
            family: "SLH-DSA",
            algorithm: "HashSLH-DSA-SHA2-192f",
            parameters: "SLH-DSA-SHA2-192f",
            key_bits: null,
            function: "signature"
          }
        }
      ]
    },
    {
      api: "slh_dsa_sha2_192f.prehash().verify",
      operation: "verify",
      algorithm: [
        {
          fixed: {
            family: "SLH-DSA",
            algorithm: "HashSLH-DSA-SHA2-192f",
            parameters: "SLH-DSA-SHA2-192f",
            key_bits: null,
            function: "signature"
          }
        }
      ]
    },
    {
      api: "slh_dsa_sha2_192s.keygen",
      operation: "keygen",
      algorithm: [
        {
          fixed: {
            family: "SLH-DSA",
            algorithm: "SLH-DSA-SHA2-192s",
            parameters: "SLH-DSA-SHA2-192s",
            key_bits: null,
            function: "signature"
          }
        }
      ]
    },
    {
      api: "slh_dsa_sha2_192s.getPublicKey",
      operation: "key-export",
      algorithm: [
        {
          fixed: {
            family: "SLH-DSA",
            algorithm: "SLH-DSA-SHA2-192s",
            parameters: "SLH-DSA-SHA2-192s",
            key_bits: null,
            function: "other"
          }
        }
      ]
    },
    {
      api: "slh_dsa_sha2_192s.sign",
      operation: "sign",
      algorithm: [
        {
          fixed: {
            family: "SLH-DSA",
            algorithm: "SLH-DSA-SHA2-192s",
            parameters: "SLH-DSA-SHA2-192s",
            key_bits: null,
            function: "signature"
          }
        }
      ]
    },
    {
      api: "slh_dsa_sha2_192s.verify",
      operation: "verify",
      algorithm: [
        {
          fixed: {
            family: "SLH-DSA",
            algorithm: "SLH-DSA-SHA2-192s",
            parameters: "SLH-DSA-SHA2-192s",
            key_bits: null,
            function: "signature"
          }
        }
      ]
    },
    {
      api: "slh_dsa_sha2_192s.internal.keygen",
      operation: "keygen",
      algorithm: [
        {
          fixed: {
            family: "SLH-DSA",
            algorithm: "SLH-DSA-SHA2-192s",
            parameters: "SLH-DSA-SHA2-192s",
            key_bits: null,
            function: "signature"
          }
        }
      ]
    },
    {
      api: "slh_dsa_sha2_192s.internal.getPublicKey",
      operation: "key-export",
      algorithm: [
        {
          fixed: {
            family: "SLH-DSA",
            algorithm: "SLH-DSA-SHA2-192s",
            parameters: "SLH-DSA-SHA2-192s",
            key_bits: null,
            function: "other"
          }
        }
      ]
    },
    {
      api: "slh_dsa_sha2_192s.internal.sign",
      operation: "sign",
      algorithm: [
        {
          fixed: {
            family: "SLH-DSA",
            algorithm: "SLH-DSA-SHA2-192s",
            parameters: "SLH-DSA-SHA2-192s",
            key_bits: null,
            function: "signature"
          }
        }
      ],
      note: "FIPS internal interface: the caller formats the message"
    },
    {
      api: "slh_dsa_sha2_192s.internal.verify",
      operation: "verify",
      algorithm: [
        {
          fixed: {
            family: "SLH-DSA",
            algorithm: "SLH-DSA-SHA2-192s",
            parameters: "SLH-DSA-SHA2-192s",
            key_bits: null,
            function: "signature"
          }
        }
      ],
      note: "FIPS internal interface: the caller formats the message"
    },
    {
      api: "slh_dsa_sha2_192s.prehash",
      operation: "other",
      algorithm: [
        {
          fixed: {
            family: "SLH-DSA",
            algorithm: "HashSLH-DSA-SHA2-192s",
            parameters: "SLH-DSA-SHA2-192s",
            key_bits: null,
            function: "signature"
          }
        }
      ],
      note: "makes the pre-hash signer; the hash passed in is checked against the security level"
    },
    {
      api: "slh_dsa_sha2_192s.prehash().sign",
      operation: "sign",
      algorithm: [
        {
          fixed: {
            family: "SLH-DSA",
            algorithm: "HashSLH-DSA-SHA2-192s",
            parameters: "SLH-DSA-SHA2-192s",
            key_bits: null,
            function: "signature"
          }
        }
      ]
    },
    {
      api: "slh_dsa_sha2_192s.prehash().verify",
      operation: "verify",
      algorithm: [
        {
          fixed: {
            family: "SLH-DSA",
            algorithm: "HashSLH-DSA-SHA2-192s",
            parameters: "SLH-DSA-SHA2-192s",
            key_bits: null,
            function: "signature"
          }
        }
      ]
    },
    {
      api: "slh_dsa_sha2_256f.keygen",
      operation: "keygen",
      algorithm: [
        {
          fixed: {
            family: "SLH-DSA",
            algorithm: "SLH-DSA-SHA2-256f",
            parameters: "SLH-DSA-SHA2-256f",
            key_bits: null,
            function: "signature"
          }
        }
      ]
    },
    {
      api: "slh_dsa_sha2_256f.getPublicKey",
      operation: "key-export",
      algorithm: [
        {
          fixed: {
            family: "SLH-DSA",
            algorithm: "SLH-DSA-SHA2-256f",
            parameters: "SLH-DSA-SHA2-256f",
            key_bits: null,
            function: "other"
          }
        }
      ]
    },
    {
      api: "slh_dsa_sha2_256f.sign",
      operation: "sign",
      algorithm: [
        {
          fixed: {
            family: "SLH-DSA",
            algorithm: "SLH-DSA-SHA2-256f",
            parameters: "SLH-DSA-SHA2-256f",
            key_bits: null,
            function: "signature"
          }
        }
      ]
    },
    {
      api: "slh_dsa_sha2_256f.verify",
      operation: "verify",
      algorithm: [
        {
          fixed: {
            family: "SLH-DSA",
            algorithm: "SLH-DSA-SHA2-256f",
            parameters: "SLH-DSA-SHA2-256f",
            key_bits: null,
            function: "signature"
          }
        }
      ]
    },
    {
      api: "slh_dsa_sha2_256f.internal.keygen",
      operation: "keygen",
      algorithm: [
        {
          fixed: {
            family: "SLH-DSA",
            algorithm: "SLH-DSA-SHA2-256f",
            parameters: "SLH-DSA-SHA2-256f",
            key_bits: null,
            function: "signature"
          }
        }
      ]
    },
    {
      api: "slh_dsa_sha2_256f.internal.getPublicKey",
      operation: "key-export",
      algorithm: [
        {
          fixed: {
            family: "SLH-DSA",
            algorithm: "SLH-DSA-SHA2-256f",
            parameters: "SLH-DSA-SHA2-256f",
            key_bits: null,
            function: "other"
          }
        }
      ]
    },
    {
      api: "slh_dsa_sha2_256f.internal.sign",
      operation: "sign",
      algorithm: [
        {
          fixed: {
            family: "SLH-DSA",
            algorithm: "SLH-DSA-SHA2-256f",
            parameters: "SLH-DSA-SHA2-256f",
            key_bits: null,
            function: "signature"
          }
        }
      ],
      note: "FIPS internal interface: the caller formats the message"
    },
    {
      api: "slh_dsa_sha2_256f.internal.verify",
      operation: "verify",
      algorithm: [
        {
          fixed: {
            family: "SLH-DSA",
            algorithm: "SLH-DSA-SHA2-256f",
            parameters: "SLH-DSA-SHA2-256f",
            key_bits: null,
            function: "signature"
          }
        }
      ],
      note: "FIPS internal interface: the caller formats the message"
    },
    {
      api: "slh_dsa_sha2_256f.prehash",
      operation: "other",
      algorithm: [
        {
          fixed: {
            family: "SLH-DSA",
            algorithm: "HashSLH-DSA-SHA2-256f",
            parameters: "SLH-DSA-SHA2-256f",
            key_bits: null,
            function: "signature"
          }
        }
      ],
      note: "makes the pre-hash signer; the hash passed in is checked against the security level"
    },
    {
      api: "slh_dsa_sha2_256f.prehash().sign",
      operation: "sign",
      algorithm: [
        {
          fixed: {
            family: "SLH-DSA",
            algorithm: "HashSLH-DSA-SHA2-256f",
            parameters: "SLH-DSA-SHA2-256f",
            key_bits: null,
            function: "signature"
          }
        }
      ]
    },
    {
      api: "slh_dsa_sha2_256f.prehash().verify",
      operation: "verify",
      algorithm: [
        {
          fixed: {
            family: "SLH-DSA",
            algorithm: "HashSLH-DSA-SHA2-256f",
            parameters: "SLH-DSA-SHA2-256f",
            key_bits: null,
            function: "signature"
          }
        }
      ]
    },
    {
      api: "slh_dsa_sha2_256s.keygen",
      operation: "keygen",
      algorithm: [
        {
          fixed: {
            family: "SLH-DSA",
            algorithm: "SLH-DSA-SHA2-256s",
            parameters: "SLH-DSA-SHA2-256s",
            key_bits: null,
            function: "signature"
          }
        }
      ]
    },
    {
      api: "slh_dsa_sha2_256s.getPublicKey",
      operation: "key-export",
      algorithm: [
        {
          fixed: {
            family: "SLH-DSA",
            algorithm: "SLH-DSA-SHA2-256s",
            parameters: "SLH-DSA-SHA2-256s",
            key_bits: null,
            function: "other"
          }
        }
      ]
    },
    {
      api: "slh_dsa_sha2_256s.sign",
      operation: "sign",
      algorithm: [
        {
          fixed: {
            family: "SLH-DSA",
            algorithm: "SLH-DSA-SHA2-256s",
            parameters: "SLH-DSA-SHA2-256s",
            key_bits: null,
            function: "signature"
          }
        }
      ]
    },
    {
      api: "slh_dsa_sha2_256s.verify",
      operation: "verify",
      algorithm: [
        {
          fixed: {
            family: "SLH-DSA",
            algorithm: "SLH-DSA-SHA2-256s",
            parameters: "SLH-DSA-SHA2-256s",
            key_bits: null,
            function: "signature"
          }
        }
      ]
    },
    {
      api: "slh_dsa_sha2_256s.internal.keygen",
      operation: "keygen",
      algorithm: [
        {
          fixed: {
            family: "SLH-DSA",
            algorithm: "SLH-DSA-SHA2-256s",
            parameters: "SLH-DSA-SHA2-256s",
            key_bits: null,
            function: "signature"
          }
        }
      ]
    },
    {
      api: "slh_dsa_sha2_256s.internal.getPublicKey",
      operation: "key-export",
      algorithm: [
        {
          fixed: {
            family: "SLH-DSA",
            algorithm: "SLH-DSA-SHA2-256s",
            parameters: "SLH-DSA-SHA2-256s",
            key_bits: null,
            function: "other"
          }
        }
      ]
    },
    {
      api: "slh_dsa_sha2_256s.internal.sign",
      operation: "sign",
      algorithm: [
        {
          fixed: {
            family: "SLH-DSA",
            algorithm: "SLH-DSA-SHA2-256s",
            parameters: "SLH-DSA-SHA2-256s",
            key_bits: null,
            function: "signature"
          }
        }
      ],
      note: "FIPS internal interface: the caller formats the message"
    },
    {
      api: "slh_dsa_sha2_256s.internal.verify",
      operation: "verify",
      algorithm: [
        {
          fixed: {
            family: "SLH-DSA",
            algorithm: "SLH-DSA-SHA2-256s",
            parameters: "SLH-DSA-SHA2-256s",
            key_bits: null,
            function: "signature"
          }
        }
      ],
      note: "FIPS internal interface: the caller formats the message"
    },
    {
      api: "slh_dsa_sha2_256s.prehash",
      operation: "other",
      algorithm: [
        {
          fixed: {
            family: "SLH-DSA",
            algorithm: "HashSLH-DSA-SHA2-256s",
            parameters: "SLH-DSA-SHA2-256s",
            key_bits: null,
            function: "signature"
          }
        }
      ],
      note: "makes the pre-hash signer; the hash passed in is checked against the security level"
    },
    {
      api: "slh_dsa_sha2_256s.prehash().sign",
      operation: "sign",
      algorithm: [
        {
          fixed: {
            family: "SLH-DSA",
            algorithm: "HashSLH-DSA-SHA2-256s",
            parameters: "SLH-DSA-SHA2-256s",
            key_bits: null,
            function: "signature"
          }
        }
      ]
    },
    {
      api: "slh_dsa_sha2_256s.prehash().verify",
      operation: "verify",
      algorithm: [
        {
          fixed: {
            family: "SLH-DSA",
            algorithm: "HashSLH-DSA-SHA2-256s",
            parameters: "SLH-DSA-SHA2-256s",
            key_bits: null,
            function: "signature"
          }
        }
      ]
    }
  ],
  inert: [
    "PARAMS"
  ]
};

const FALCON: LibrarySecurity = {
  library: {
    name: "@noble/post-quantum",
    ecosystem: "npm",
    modules: [
      "@noble/post-quantum/falcon.js"
    ],
    modeledFor: "0.7.x"
  },
  crypto: [
    {
      api: "falcon512.keygen",
      operation: "keygen",
      algorithm: [
        {
          fixed: {
            family: "FN-DSA",
            algorithm: "Falcon-512",
            parameters: "Falcon-512",
            key_bits: null,
            function: "signature"
          }
        }
      ]
    },
    {
      api: "falcon512.getPublicKey",
      operation: "key-export",
      algorithm: [
        {
          fixed: {
            family: "FN-DSA",
            algorithm: "Falcon-512",
            parameters: "Falcon-512",
            key_bits: null,
            function: "other"
          }
        }
      ]
    },
    {
      api: "falcon512.sign",
      operation: "sign",
      algorithm: [
        {
          fixed: {
            family: "FN-DSA",
            algorithm: "Falcon-512",
            parameters: "Falcon-512",
            key_bits: null,
            function: "signature"
          }
        }
      ]
    },
    {
      api: "falcon512.verify",
      operation: "verify",
      algorithm: [
        {
          fixed: {
            family: "FN-DSA",
            algorithm: "Falcon-512",
            parameters: "Falcon-512",
            key_bits: null,
            function: "signature"
          }
        }
      ]
    },
    {
      api: "falcon512.attached.keygen",
      operation: "keygen",
      algorithm: [
        {
          fixed: {
            family: "FN-DSA",
            algorithm: "Falcon-512",
            parameters: "Falcon-512",
            key_bits: null,
            function: "signature"
          }
        }
      ]
    },
    {
      api: "falcon512.attached.getPublicKey",
      operation: "key-export",
      algorithm: [
        {
          fixed: {
            family: "FN-DSA",
            algorithm: "Falcon-512",
            parameters: "Falcon-512",
            key_bits: null,
            function: "other"
          }
        }
      ]
    },
    {
      api: "falcon512.attached.seal",
      operation: "sign",
      algorithm: [
        {
          fixed: {
            family: "FN-DSA",
            algorithm: "Falcon-512",
            parameters: "Falcon-512",
            key_bits: null,
            function: "signature"
          }
        }
      ],
      note: "attached signature: the message is returned inside it"
    },
    {
      api: "falcon512.attached.open",
      operation: "verify",
      algorithm: [
        {
          fixed: {
            family: "FN-DSA",
            algorithm: "Falcon-512",
            parameters: "Falcon-512",
            key_bits: null,
            function: "signature"
          }
        }
      ],
      note: "attached signature: returns the message when valid"
    },
    {
      api: "falcon512padded.keygen",
      operation: "keygen",
      algorithm: [
        {
          fixed: {
            family: "FN-DSA",
            algorithm: "Falcon-512 (padded)",
            parameters: "Falcon-512",
            key_bits: null,
            function: "signature"
          }
        }
      ]
    },
    {
      api: "falcon512padded.getPublicKey",
      operation: "key-export",
      algorithm: [
        {
          fixed: {
            family: "FN-DSA",
            algorithm: "Falcon-512 (padded)",
            parameters: "Falcon-512",
            key_bits: null,
            function: "other"
          }
        }
      ]
    },
    {
      api: "falcon512padded.sign",
      operation: "sign",
      algorithm: [
        {
          fixed: {
            family: "FN-DSA",
            algorithm: "Falcon-512 (padded)",
            parameters: "Falcon-512",
            key_bits: null,
            function: "signature"
          }
        }
      ]
    },
    {
      api: "falcon512padded.verify",
      operation: "verify",
      algorithm: [
        {
          fixed: {
            family: "FN-DSA",
            algorithm: "Falcon-512 (padded)",
            parameters: "Falcon-512",
            key_bits: null,
            function: "signature"
          }
        }
      ]
    },
    {
      api: "falcon512padded.attached.keygen",
      operation: "keygen",
      algorithm: [
        {
          fixed: {
            family: "FN-DSA",
            algorithm: "Falcon-512 (padded)",
            parameters: "Falcon-512",
            key_bits: null,
            function: "signature"
          }
        }
      ]
    },
    {
      api: "falcon512padded.attached.getPublicKey",
      operation: "key-export",
      algorithm: [
        {
          fixed: {
            family: "FN-DSA",
            algorithm: "Falcon-512 (padded)",
            parameters: "Falcon-512",
            key_bits: null,
            function: "other"
          }
        }
      ]
    },
    {
      api: "falcon512padded.attached.seal",
      operation: "sign",
      algorithm: [
        {
          fixed: {
            family: "FN-DSA",
            algorithm: "Falcon-512 (padded)",
            parameters: "Falcon-512",
            key_bits: null,
            function: "signature"
          }
        }
      ],
      note: "attached signature: the message is returned inside it"
    },
    {
      api: "falcon512padded.attached.open",
      operation: "verify",
      algorithm: [
        {
          fixed: {
            family: "FN-DSA",
            algorithm: "Falcon-512 (padded)",
            parameters: "Falcon-512",
            key_bits: null,
            function: "signature"
          }
        }
      ],
      note: "attached signature: returns the message when valid"
    },
    {
      api: "falcon1024.keygen",
      operation: "keygen",
      algorithm: [
        {
          fixed: {
            family: "FN-DSA",
            algorithm: "Falcon-1024",
            parameters: "Falcon-1024",
            key_bits: null,
            function: "signature"
          }
        }
      ]
    },
    {
      api: "falcon1024.getPublicKey",
      operation: "key-export",
      algorithm: [
        {
          fixed: {
            family: "FN-DSA",
            algorithm: "Falcon-1024",
            parameters: "Falcon-1024",
            key_bits: null,
            function: "other"
          }
        }
      ]
    },
    {
      api: "falcon1024.sign",
      operation: "sign",
      algorithm: [
        {
          fixed: {
            family: "FN-DSA",
            algorithm: "Falcon-1024",
            parameters: "Falcon-1024",
            key_bits: null,
            function: "signature"
          }
        }
      ]
    },
    {
      api: "falcon1024.verify",
      operation: "verify",
      algorithm: [
        {
          fixed: {
            family: "FN-DSA",
            algorithm: "Falcon-1024",
            parameters: "Falcon-1024",
            key_bits: null,
            function: "signature"
          }
        }
      ]
    },
    {
      api: "falcon1024.attached.keygen",
      operation: "keygen",
      algorithm: [
        {
          fixed: {
            family: "FN-DSA",
            algorithm: "Falcon-1024",
            parameters: "Falcon-1024",
            key_bits: null,
            function: "signature"
          }
        }
      ]
    },
    {
      api: "falcon1024.attached.getPublicKey",
      operation: "key-export",
      algorithm: [
        {
          fixed: {
            family: "FN-DSA",
            algorithm: "Falcon-1024",
            parameters: "Falcon-1024",
            key_bits: null,
            function: "other"
          }
        }
      ]
    },
    {
      api: "falcon1024.attached.seal",
      operation: "sign",
      algorithm: [
        {
          fixed: {
            family: "FN-DSA",
            algorithm: "Falcon-1024",
            parameters: "Falcon-1024",
            key_bits: null,
            function: "signature"
          }
        }
      ],
      note: "attached signature: the message is returned inside it"
    },
    {
      api: "falcon1024.attached.open",
      operation: "verify",
      algorithm: [
        {
          fixed: {
            family: "FN-DSA",
            algorithm: "Falcon-1024",
            parameters: "Falcon-1024",
            key_bits: null,
            function: "signature"
          }
        }
      ],
      note: "attached signature: returns the message when valid"
    },
    {
      api: "falcon1024padded.keygen",
      operation: "keygen",
      algorithm: [
        {
          fixed: {
            family: "FN-DSA",
            algorithm: "Falcon-1024 (padded)",
            parameters: "Falcon-1024",
            key_bits: null,
            function: "signature"
          }
        }
      ]
    },
    {
      api: "falcon1024padded.getPublicKey",
      operation: "key-export",
      algorithm: [
        {
          fixed: {
            family: "FN-DSA",
            algorithm: "Falcon-1024 (padded)",
            parameters: "Falcon-1024",
            key_bits: null,
            function: "other"
          }
        }
      ]
    },
    {
      api: "falcon1024padded.sign",
      operation: "sign",
      algorithm: [
        {
          fixed: {
            family: "FN-DSA",
            algorithm: "Falcon-1024 (padded)",
            parameters: "Falcon-1024",
            key_bits: null,
            function: "signature"
          }
        }
      ]
    },
    {
      api: "falcon1024padded.verify",
      operation: "verify",
      algorithm: [
        {
          fixed: {
            family: "FN-DSA",
            algorithm: "Falcon-1024 (padded)",
            parameters: "Falcon-1024",
            key_bits: null,
            function: "signature"
          }
        }
      ]
    },
    {
      api: "falcon1024padded.attached.keygen",
      operation: "keygen",
      algorithm: [
        {
          fixed: {
            family: "FN-DSA",
            algorithm: "Falcon-1024 (padded)",
            parameters: "Falcon-1024",
            key_bits: null,
            function: "signature"
          }
        }
      ]
    },
    {
      api: "falcon1024padded.attached.getPublicKey",
      operation: "key-export",
      algorithm: [
        {
          fixed: {
            family: "FN-DSA",
            algorithm: "Falcon-1024 (padded)",
            parameters: "Falcon-1024",
            key_bits: null,
            function: "other"
          }
        }
      ]
    },
    {
      api: "falcon1024padded.attached.seal",
      operation: "sign",
      algorithm: [
        {
          fixed: {
            family: "FN-DSA",
            algorithm: "Falcon-1024 (padded)",
            parameters: "Falcon-1024",
            key_bits: null,
            function: "signature"
          }
        }
      ],
      note: "attached signature: the message is returned inside it"
    },
    {
      api: "falcon1024padded.attached.open",
      operation: "verify",
      algorithm: [
        {
          fixed: {
            family: "FN-DSA",
            algorithm: "Falcon-1024 (padded)",
            parameters: "Falcon-1024",
            key_bits: null,
            function: "signature"
          }
        }
      ],
      note: "attached signature: returns the message when valid"
    }
  ]
};

const HYBRID: LibrarySecurity = {
  library: {
    name: "@noble/post-quantum",
    ecosystem: "npm",
    modules: [
      "@noble/post-quantum/hybrid.js"
    ],
    modeledFor: "0.7.x"
  },
  crypto: [
    {
      api: "ml_kem768_x25519.keygen",
      operation: "keygen",
      algorithm: [
        {
          fixed: {
            family: "ML-KEM",
            algorithm: "X-Wing (ML-KEM-768 + X25519)",
            parameters: "ML-KEM-768+X25519",
            key_bits: null,
            function: "key_exchange"
          }
        }
      ]
    },
    {
      api: "ml_kem768_x25519.getPublicKey",
      operation: "key-export",
      algorithm: [
        {
          fixed: {
            family: "ML-KEM",
            algorithm: "X-Wing (ML-KEM-768 + X25519)",
            parameters: "ML-KEM-768+X25519",
            key_bits: null,
            function: "other"
          }
        }
      ]
    },
    {
      api: "ml_kem768_x25519.encapsulate",
      operation: "kem",
      algorithm: [
        {
          fixed: {
            family: "ML-KEM",
            algorithm: "X-Wing (ML-KEM-768 + X25519)",
            parameters: "ML-KEM-768+X25519",
            key_bits: null,
            function: "key_exchange"
          }
        }
      ]
    },
    {
      api: "ml_kem768_x25519.decapsulate",
      operation: "kem",
      algorithm: [
        {
          fixed: {
            family: "ML-KEM",
            algorithm: "X-Wing (ML-KEM-768 + X25519)",
            parameters: "ML-KEM-768+X25519",
            key_bits: null,
            function: "key_exchange"
          }
        }
      ]
    },
    {
      api: "ml_kem768_p256.keygen",
      operation: "keygen",
      algorithm: [
        {
          fixed: {
            family: "ML-KEM",
            algorithm: "ML-KEM-768 + P-256",
            parameters: "ML-KEM-768+P-256",
            key_bits: null,
            function: "key_exchange"
          }
        }
      ]
    },
    {
      api: "ml_kem768_p256.getPublicKey",
      operation: "key-export",
      algorithm: [
        {
          fixed: {
            family: "ML-KEM",
            algorithm: "ML-KEM-768 + P-256",
            parameters: "ML-KEM-768+P-256",
            key_bits: null,
            function: "other"
          }
        }
      ]
    },
    {
      api: "ml_kem768_p256.encapsulate",
      operation: "kem",
      algorithm: [
        {
          fixed: {
            family: "ML-KEM",
            algorithm: "ML-KEM-768 + P-256",
            parameters: "ML-KEM-768+P-256",
            key_bits: null,
            function: "key_exchange"
          }
        }
      ]
    },
    {
      api: "ml_kem768_p256.decapsulate",
      operation: "kem",
      algorithm: [
        {
          fixed: {
            family: "ML-KEM",
            algorithm: "ML-KEM-768 + P-256",
            parameters: "ML-KEM-768+P-256",
            key_bits: null,
            function: "key_exchange"
          }
        }
      ]
    },
    {
      api: "ml_kem1024_p384.keygen",
      operation: "keygen",
      algorithm: [
        {
          fixed: {
            family: "ML-KEM",
            algorithm: "ML-KEM-1024 + P-384",
            parameters: "ML-KEM-1024+P-384",
            key_bits: null,
            function: "key_exchange"
          }
        }
      ]
    },
    {
      api: "ml_kem1024_p384.getPublicKey",
      operation: "key-export",
      algorithm: [
        {
          fixed: {
            family: "ML-KEM",
            algorithm: "ML-KEM-1024 + P-384",
            parameters: "ML-KEM-1024+P-384",
            key_bits: null,
            function: "other"
          }
        }
      ]
    },
    {
      api: "ml_kem1024_p384.encapsulate",
      operation: "kem",
      algorithm: [
        {
          fixed: {
            family: "ML-KEM",
            algorithm: "ML-KEM-1024 + P-384",
            parameters: "ML-KEM-1024+P-384",
            key_bits: null,
            function: "key_exchange"
          }
        }
      ]
    },
    {
      api: "ml_kem1024_p384.decapsulate",
      operation: "kem",
      algorithm: [
        {
          fixed: {
            family: "ML-KEM",
            algorithm: "ML-KEM-1024 + P-384",
            parameters: "ML-KEM-1024+P-384",
            key_bits: null,
            function: "key_exchange"
          }
        }
      ]
    },
    {
      api: "KitchenSink_ml_kem768_x25519.keygen",
      operation: "keygen",
      algorithm: [
        {
          fixed: {
            family: "ML-KEM",
            algorithm: "KitchenSink (ML-KEM-768 + X25519)",
            parameters: "ML-KEM-768+X25519",
            key_bits: null,
            function: "key_exchange"
          }
        }
      ]
    },
    {
      api: "KitchenSink_ml_kem768_x25519.getPublicKey",
      operation: "key-export",
      algorithm: [
        {
          fixed: {
            family: "ML-KEM",
            algorithm: "KitchenSink (ML-KEM-768 + X25519)",
            parameters: "ML-KEM-768+X25519",
            key_bits: null,
            function: "other"
          }
        }
      ]
    },
    {
      api: "KitchenSink_ml_kem768_x25519.encapsulate",
      operation: "kem",
      algorithm: [
        {
          fixed: {
            family: "ML-KEM",
            algorithm: "KitchenSink (ML-KEM-768 + X25519)",
            parameters: "ML-KEM-768+X25519",
            key_bits: null,
            function: "key_exchange"
          }
        }
      ]
    },
    {
      api: "KitchenSink_ml_kem768_x25519.decapsulate",
      operation: "kem",
      algorithm: [
        {
          fixed: {
            family: "ML-KEM",
            algorithm: "KitchenSink (ML-KEM-768 + X25519)",
            parameters: "ML-KEM-768+X25519",
            key_bits: null,
            function: "key_exchange"
          }
        }
      ]
    },
    {
      api: "QSF_ml_kem768_p256.keygen",
      operation: "keygen",
      algorithm: [
        {
          fixed: {
            family: "ML-KEM",
            algorithm: "QSF (ML-KEM-768 + P-256)",
            parameters: "ML-KEM-768+P-256",
            key_bits: null,
            function: "key_exchange"
          }
        }
      ]
    },
    {
      api: "QSF_ml_kem768_p256.getPublicKey",
      operation: "key-export",
      algorithm: [
        {
          fixed: {
            family: "ML-KEM",
            algorithm: "QSF (ML-KEM-768 + P-256)",
            parameters: "ML-KEM-768+P-256",
            key_bits: null,
            function: "other"
          }
        }
      ]
    },
    {
      api: "QSF_ml_kem768_p256.encapsulate",
      operation: "kem",
      algorithm: [
        {
          fixed: {
            family: "ML-KEM",
            algorithm: "QSF (ML-KEM-768 + P-256)",
            parameters: "ML-KEM-768+P-256",
            key_bits: null,
            function: "key_exchange"
          }
        }
      ]
    },
    {
      api: "QSF_ml_kem768_p256.decapsulate",
      operation: "kem",
      algorithm: [
        {
          fixed: {
            family: "ML-KEM",
            algorithm: "QSF (ML-KEM-768 + P-256)",
            parameters: "ML-KEM-768+P-256",
            key_bits: null,
            function: "key_exchange"
          }
        }
      ]
    },
    {
      api: "QSF_ml_kem1024_p384.keygen",
      operation: "keygen",
      algorithm: [
        {
          fixed: {
            family: "ML-KEM",
            algorithm: "QSF (ML-KEM-1024 + P-384)",
            parameters: "ML-KEM-1024+P-384",
            key_bits: null,
            function: "key_exchange"
          }
        }
      ]
    },
    {
      api: "QSF_ml_kem1024_p384.getPublicKey",
      operation: "key-export",
      algorithm: [
        {
          fixed: {
            family: "ML-KEM",
            algorithm: "QSF (ML-KEM-1024 + P-384)",
            parameters: "ML-KEM-1024+P-384",
            key_bits: null,
            function: "other"
          }
        }
      ]
    },
    {
      api: "QSF_ml_kem1024_p384.encapsulate",
      operation: "kem",
      algorithm: [
        {
          fixed: {
            family: "ML-KEM",
            algorithm: "QSF (ML-KEM-1024 + P-384)",
            parameters: "ML-KEM-1024+P-384",
            key_bits: null,
            function: "key_exchange"
          }
        }
      ]
    },
    {
      api: "QSF_ml_kem1024_p384.decapsulate",
      operation: "kem",
      algorithm: [
        {
          fixed: {
            family: "ML-KEM",
            algorithm: "QSF (ML-KEM-1024 + P-384)",
            parameters: "ML-KEM-1024+P-384",
            key_bits: null,
            function: "key_exchange"
          }
        }
      ]
    },
    {
      api: "combineKEMS",
      operation: "other",
      function: "key_exchange",
      note: "a composite KEM built in code: the components passed in decide the algorithms"
    },
    {
      api: "combineKEMS().keygen",
      operation: "keygen",
      function: "key_exchange",
      note: "a composite KEM built in code: the components passed in decide the algorithms"
    },
    {
      api: "combineKEMS().encapsulate",
      operation: "kem",
      function: "key_exchange",
      note: "a composite KEM built in code: the components passed in decide the algorithms"
    },
    {
      api: "combineKEMS().decapsulate",
      operation: "kem",
      function: "key_exchange",
      note: "a composite KEM built in code: the components passed in decide the algorithms"
    },
    {
      api: "combineSigners",
      operation: "other",
      function: "signature",
      note: "a composite signer built in code: the components passed in decide the algorithms"
    },
    {
      api: "combineSigners().keygen",
      operation: "keygen",
      function: "signature",
      note: "a composite signer built in code: the components passed in decide the algorithms"
    },
    {
      api: "combineSigners().sign",
      operation: "sign",
      function: "signature",
      note: "a composite signer built in code: the components passed in decide the algorithms"
    },
    {
      api: "combineSigners().verify",
      operation: "verify",
      function: "signature",
      note: "a composite signer built in code: the components passed in decide the algorithms"
    },
    {
      api: "QSF",
      operation: "other",
      function: "key_exchange",
      note: "a composite QSF KEM built in code: the components passed in decide the algorithms"
    },
    {
      api: "createKitchenSink",
      operation: "other",
      function: "key_exchange",
      note: "a composite KitchenSink KEM built in code: the components passed in decide the algorithms"
    },
    {
      api: "_ecdhKem",
      operation: "other",
      function: "key_exchange",
      note: "wraps a classical curve passed in as a KEM (ECDH): the curve decides"
    },
    {
      api: "ecSigner",
      operation: "other",
      function: "signature",
      note: "wraps a classical curve signer passed in: the curve decides"
    },
    {
      api: "expandSeedXof",
      operation: "other",
      scope: "symmetric",
      note: "a seed expander over an XOF"
    }
  ]
};

const WEBCRYPTO: LibrarySecurity = {
  library: {
    name: "@noble/post-quantum",
    ecosystem: "npm",
    modules: [
      "@noble/post-quantum/webcrypto.js"
    ],
    modeledFor: "0.7.x"
  },
  crypto: [
    {
      api: "ml_kem512.keygen",
      operation: "keygen",
      algorithm: [
        {
          fixed: {
            family: "ML-KEM",
            algorithm: "ML-KEM-512",
            parameters: "ML-KEM-512",
            key_bits: null,
            function: "key_exchange"
          }
        }
      ]
    },
    {
      api: "ml_kem512.getPublicKey",
      operation: "key-export",
      algorithm: [
        {
          fixed: {
            family: "ML-KEM",
            algorithm: "ML-KEM-512",
            parameters: "ML-KEM-512",
            key_bits: null,
            function: "other"
          }
        }
      ]
    },
    {
      api: "ml_kem512.encapsulate",
      operation: "kem",
      algorithm: [
        {
          fixed: {
            family: "ML-KEM",
            algorithm: "ML-KEM-512",
            parameters: "ML-KEM-512",
            key_bits: null,
            function: "key_exchange"
          }
        }
      ]
    },
    {
      api: "ml_kem512.decapsulate",
      operation: "kem",
      algorithm: [
        {
          fixed: {
            family: "ML-KEM",
            algorithm: "ML-KEM-512",
            parameters: "ML-KEM-512",
            key_bits: null,
            function: "key_exchange"
          }
        }
      ]
    },
    {
      api: "ml_kem768.keygen",
      operation: "keygen",
      algorithm: [
        {
          fixed: {
            family: "ML-KEM",
            algorithm: "ML-KEM-768",
            parameters: "ML-KEM-768",
            key_bits: null,
            function: "key_exchange"
          }
        }
      ]
    },
    {
      api: "ml_kem768.getPublicKey",
      operation: "key-export",
      algorithm: [
        {
          fixed: {
            family: "ML-KEM",
            algorithm: "ML-KEM-768",
            parameters: "ML-KEM-768",
            key_bits: null,
            function: "other"
          }
        }
      ]
    },
    {
      api: "ml_kem768.encapsulate",
      operation: "kem",
      algorithm: [
        {
          fixed: {
            family: "ML-KEM",
            algorithm: "ML-KEM-768",
            parameters: "ML-KEM-768",
            key_bits: null,
            function: "key_exchange"
          }
        }
      ]
    },
    {
      api: "ml_kem768.decapsulate",
      operation: "kem",
      algorithm: [
        {
          fixed: {
            family: "ML-KEM",
            algorithm: "ML-KEM-768",
            parameters: "ML-KEM-768",
            key_bits: null,
            function: "key_exchange"
          }
        }
      ]
    },
    {
      api: "ml_kem1024.keygen",
      operation: "keygen",
      algorithm: [
        {
          fixed: {
            family: "ML-KEM",
            algorithm: "ML-KEM-1024",
            parameters: "ML-KEM-1024",
            key_bits: null,
            function: "key_exchange"
          }
        }
      ]
    },
    {
      api: "ml_kem1024.getPublicKey",
      operation: "key-export",
      algorithm: [
        {
          fixed: {
            family: "ML-KEM",
            algorithm: "ML-KEM-1024",
            parameters: "ML-KEM-1024",
            key_bits: null,
            function: "other"
          }
        }
      ]
    },
    {
      api: "ml_kem1024.encapsulate",
      operation: "kem",
      algorithm: [
        {
          fixed: {
            family: "ML-KEM",
            algorithm: "ML-KEM-1024",
            parameters: "ML-KEM-1024",
            key_bits: null,
            function: "key_exchange"
          }
        }
      ]
    },
    {
      api: "ml_kem1024.decapsulate",
      operation: "kem",
      algorithm: [
        {
          fixed: {
            family: "ML-KEM",
            algorithm: "ML-KEM-1024",
            parameters: "ML-KEM-1024",
            key_bits: null,
            function: "key_exchange"
          }
        }
      ]
    },
    {
      api: "ml_kem768_x25519.keygen",
      operation: "keygen",
      algorithm: [
        {
          fixed: {
            family: "ML-KEM",
            algorithm: "X-Wing (ML-KEM-768 + X25519)",
            parameters: "ML-KEM-768+X25519",
            key_bits: null,
            function: "key_exchange"
          }
        }
      ]
    },
    {
      api: "ml_kem768_x25519.getPublicKey",
      operation: "key-export",
      algorithm: [
        {
          fixed: {
            family: "ML-KEM",
            algorithm: "X-Wing (ML-KEM-768 + X25519)",
            parameters: "ML-KEM-768+X25519",
            key_bits: null,
            function: "other"
          }
        }
      ]
    },
    {
      api: "ml_kem768_x25519.encapsulate",
      operation: "kem",
      algorithm: [
        {
          fixed: {
            family: "ML-KEM",
            algorithm: "X-Wing (ML-KEM-768 + X25519)",
            parameters: "ML-KEM-768+X25519",
            key_bits: null,
            function: "key_exchange"
          }
        }
      ]
    },
    {
      api: "ml_kem768_x25519.decapsulate",
      operation: "kem",
      algorithm: [
        {
          fixed: {
            family: "ML-KEM",
            algorithm: "X-Wing (ML-KEM-768 + X25519)",
            parameters: "ML-KEM-768+X25519",
            key_bits: null,
            function: "key_exchange"
          }
        }
      ]
    }
  ],
  inert: [
    "ml_kem512.isSupported",
    "ml_kem768.isSupported",
    "ml_kem1024.isSupported",
    "ml_kem768_x25519.isSupported"
  ]
};

const UTILS: LibrarySecurity = {
  library: {
    name: "@noble/post-quantum",
    ecosystem: "npm",
    modules: [
      "@noble/post-quantum/utils.js"
    ],
    modeledFor: "0.7.x"
  },
  crypto: [
    {
      api: "randomBytes",
      operation: "other",
      scope: "symmetric"
    }
  ],
  inert: [
    "equalBytes",
    "copyBytes",
    "concatBytes",
    "abytes"
  ]
};

/**
 * @noble/post-quantum 0.7. The package root exports nothing: algorithms come from subpaths (`ml-kem.js`,
 * `ml-dsa.js`, `slh-dsa.js`, `falcon.js`, `hybrid.js`, `webcrypto.js`). Each export is one parameter set: `ml_kem768.encapsulate` is ML-KEM-768,
 * `ml_dsa65.sign` is ML-DSA-65, `ml_kem768_x25519` is the X-Wing hybrid (recorded as family ML-KEM with both parts named).
 */
export function noblePostQuantum() {
  return {
    /** The library's security facts. */
    security: (): LibrarySecurity[] => [ML_KEM, ML_DSA, SLH_DSA, FALCON, HYBRID, WEBCRYPTO, UTILS],
  };
}

export default noblePostQuantum;
