import type { LibrarySecurity } from "@codemod-models/security-facts-1";

const ACCOUNTS: LibrarySecurity = {
  library: {
    name: "viem",
    ecosystem: "npm",
    modules: [
      "viem/accounts"
    ],
    modeledFor: "2.x"
  },
  crypto: [
    {
      api: "generatePrivateKey",
      operation: "keygen",
      algorithm: [
        {
          fixed: {
            family: "ECDSA",
            algorithm: "ECDSA secp256k1",
            parameters: "secp256k1",
            key_bits: 256,
            function: "other"
          }
        }
      ]
    },
    {
      api: "privateKeyToAccount",
      operation: "key-import",
      algorithm: [
        {
          fixed: {
            family: "ECDSA",
            algorithm: "ECDSA secp256k1",
            parameters: "secp256k1",
            key_bits: 256,
            function: "other"
          }
        }
      ],
      key: 0
    },
    {
      api: "privateKeyToAddress",
      operation: "key-import",
      algorithm: [
        {
          fixed: {
            family: "ECDSA",
            algorithm: "ECDSA secp256k1",
            parameters: "secp256k1",
            key_bits: 256,
            function: "other"
          }
        }
      ],
      key: 0
    },
    {
      api: "mnemonicToAccount",
      operation: "key-import",
      algorithm: [
        {
          fixed: {
            family: "ECDSA",
            algorithm: "ECDSA secp256k1",
            parameters: "secp256k1",
            key_bits: 256,
            function: "other"
          }
        }
      ],
      note: "an HD (BIP-32) secp256k1 key derived from a mnemonic or seed"
    },
    {
      api: "hdKeyToAccount",
      operation: "key-import",
      algorithm: [
        {
          fixed: {
            family: "ECDSA",
            algorithm: "ECDSA secp256k1",
            parameters: "secp256k1",
            key_bits: 256,
            function: "other"
          }
        }
      ],
      note: "an HD (BIP-32) secp256k1 key derived from a mnemonic or seed"
    },
    {
      api: "publicKeyToAddress",
      operation: "other",
      algorithm: [
        {
          fixed: {
            family: "ECDSA",
            algorithm: "ECDSA secp256k1",
            parameters: "secp256k1",
            key_bits: 256,
            function: "other"
          }
        }
      ]
    },
    {
      api: "sign",
      operation: "sign",
      algorithm: [
        {
          fixed: {
            family: "ECDSA",
            algorithm: "ECDSA secp256k1",
            parameters: "secp256k1",
            key_bits: 256,
            function: "signature"
          }
        }
      ],
      key: {
        arg: 0,
        option: "privateKey"
      }
    },
    {
      api: "signTransaction",
      operation: "sign",
      algorithm: [
        {
          fixed: {
            family: "ECDSA",
            algorithm: "ECDSA secp256k1",
            parameters: "secp256k1",
            key_bits: 256,
            function: "signature"
          }
        }
      ],
      key: {
        arg: 0,
        option: "privateKey"
      }
    },
    {
      api: "signTypedData",
      operation: "sign",
      algorithm: [
        {
          fixed: {
            family: "ECDSA",
            algorithm: "ECDSA secp256k1",
            parameters: "secp256k1",
            key_bits: 256,
            function: "signature"
          }
        }
      ],
      key: {
        arg: 0,
        option: "privateKey"
      }
    },
    {
      api: "signAuthorization",
      operation: "sign",
      algorithm: [
        {
          fixed: {
            family: "ECDSA",
            algorithm: "ECDSA secp256k1",
            parameters: "secp256k1",
            key_bits: 256,
            function: "signature"
          }
        }
      ],
      key: {
        arg: 0,
        option: "privateKey"
      }
    },
    {
      api: "signMessage",
      operation: "sign",
      algorithm: [
        {
          fixed: {
            family: "ECDSA",
            algorithm: "ECDSA secp256k1",
            parameters: "secp256k1",
            key_bits: 256,
            function: "signature"
          }
        }
      ],
      key: {
        arg: 0,
        option: "privateKey"
      },
      payload: {
        arg: 0,
        option: "message"
      }
    },
    {
      api: "privateKeyToAccount().sign",
      operation: "sign",
      algorithm: [
        {
          fixed: {
            family: "ECDSA",
            algorithm: "ECDSA secp256k1",
            parameters: "secp256k1",
            key_bits: 256,
            function: "signature"
          }
        }
      ]
    },
    {
      api: "privateKeyToAccount().signMessage",
      operation: "sign",
      algorithm: [
        {
          fixed: {
            family: "ECDSA",
            algorithm: "ECDSA secp256k1",
            parameters: "secp256k1",
            key_bits: 256,
            function: "signature"
          }
        }
      ],
      payload: {
        arg: 0,
        option: "message"
      }
    },
    {
      api: "privateKeyToAccount().signTransaction",
      operation: "sign",
      algorithm: [
        {
          fixed: {
            family: "ECDSA",
            algorithm: "ECDSA secp256k1",
            parameters: "secp256k1",
            key_bits: 256,
            function: "signature"
          }
        }
      ]
    },
    {
      api: "privateKeyToAccount().signTypedData",
      operation: "sign",
      algorithm: [
        {
          fixed: {
            family: "ECDSA",
            algorithm: "ECDSA secp256k1",
            parameters: "secp256k1",
            key_bits: 256,
            function: "signature"
          }
        }
      ]
    },
    {
      api: "privateKeyToAccount().signAuthorization",
      operation: "sign",
      algorithm: [
        {
          fixed: {
            family: "ECDSA",
            algorithm: "ECDSA secp256k1",
            parameters: "secp256k1",
            key_bits: 256,
            function: "signature"
          }
        }
      ]
    },
    {
      api: "mnemonicToAccount().sign",
      operation: "sign",
      algorithm: [
        {
          fixed: {
            family: "ECDSA",
            algorithm: "ECDSA secp256k1",
            parameters: "secp256k1",
            key_bits: 256,
            function: "signature"
          }
        }
      ]
    },
    {
      api: "mnemonicToAccount().signMessage",
      operation: "sign",
      algorithm: [
        {
          fixed: {
            family: "ECDSA",
            algorithm: "ECDSA secp256k1",
            parameters: "secp256k1",
            key_bits: 256,
            function: "signature"
          }
        }
      ],
      payload: {
        arg: 0,
        option: "message"
      }
    },
    {
      api: "mnemonicToAccount().signTransaction",
      operation: "sign",
      algorithm: [
        {
          fixed: {
            family: "ECDSA",
            algorithm: "ECDSA secp256k1",
            parameters: "secp256k1",
            key_bits: 256,
            function: "signature"
          }
        }
      ]
    },
    {
      api: "mnemonicToAccount().signTypedData",
      operation: "sign",
      algorithm: [
        {
          fixed: {
            family: "ECDSA",
            algorithm: "ECDSA secp256k1",
            parameters: "secp256k1",
            key_bits: 256,
            function: "signature"
          }
        }
      ]
    },
    {
      api: "mnemonicToAccount().signAuthorization",
      operation: "sign",
      algorithm: [
        {
          fixed: {
            family: "ECDSA",
            algorithm: "ECDSA secp256k1",
            parameters: "secp256k1",
            key_bits: 256,
            function: "signature"
          }
        }
      ]
    },
    {
      api: "hdKeyToAccount().sign",
      operation: "sign",
      algorithm: [
        {
          fixed: {
            family: "ECDSA",
            algorithm: "ECDSA secp256k1",
            parameters: "secp256k1",
            key_bits: 256,
            function: "signature"
          }
        }
      ]
    },
    {
      api: "hdKeyToAccount().signMessage",
      operation: "sign",
      algorithm: [
        {
          fixed: {
            family: "ECDSA",
            algorithm: "ECDSA secp256k1",
            parameters: "secp256k1",
            key_bits: 256,
            function: "signature"
          }
        }
      ],
      payload: {
        arg: 0,
        option: "message"
      }
    },
    {
      api: "hdKeyToAccount().signTransaction",
      operation: "sign",
      algorithm: [
        {
          fixed: {
            family: "ECDSA",
            algorithm: "ECDSA secp256k1",
            parameters: "secp256k1",
            key_bits: 256,
            function: "signature"
          }
        }
      ]
    },
    {
      api: "hdKeyToAccount().signTypedData",
      operation: "sign",
      algorithm: [
        {
          fixed: {
            family: "ECDSA",
            algorithm: "ECDSA secp256k1",
            parameters: "secp256k1",
            key_bits: 256,
            function: "signature"
          }
        }
      ]
    },
    {
      api: "hdKeyToAccount().signAuthorization",
      operation: "sign",
      algorithm: [
        {
          fixed: {
            family: "ECDSA",
            algorithm: "ECDSA secp256k1",
            parameters: "secp256k1",
            key_bits: 256,
            function: "signature"
          }
        }
      ]
    },
    {
      api: "toAccount",
      operation: "other",
      function: "signature",
      note: "a custom account: its own sign functions decide"
    },
    {
      api: "generateMnemonic",
      operation: "other",
      scope: "symmetric",
      note: "a BIP-39 phrase: entropy, not a key operation"
    }
  ],
  inert: [
    "english",
    "HDKey",
    "nonceManager",
    "serializeSignature",
    "signatureToHex",
    "parseAccount"
  ]
};

const ACTIONS: LibrarySecurity = {
  library: {
    name: "viem",
    ecosystem: "npm",
    modules: [
      "viem/actions"
    ],
    modeledFor: "2.x"
  },
  crypto: [
    {
      api: "signMessage",
      operation: "sign",
      algorithm: [
        {
          protocol: {
            family: "ECDSA",
            algorithm: "ECDSA secp256k1",
            parameters: "secp256k1",
            key_bits: 256,
            function: "signature"
          },
          why: "an Ethereum account (EOA) signs with secp256k1 ECDSA; a smart-contract account (ERC-1271) may use another scheme the contract defines"
        }
      ]
    },
    {
      api: "signTransaction",
      operation: "sign",
      algorithm: [
        {
          protocol: {
            family: "ECDSA",
            algorithm: "ECDSA secp256k1",
            parameters: "secp256k1",
            key_bits: 256,
            function: "signature"
          },
          why: "an Ethereum account (EOA) signs with secp256k1 ECDSA; a smart-contract account (ERC-1271) may use another scheme the contract defines"
        }
      ]
    },
    {
      api: "signTypedData",
      operation: "sign",
      algorithm: [
        {
          protocol: {
            family: "ECDSA",
            algorithm: "ECDSA secp256k1",
            parameters: "secp256k1",
            key_bits: 256,
            function: "signature"
          },
          why: "an Ethereum account (EOA) signs with secp256k1 ECDSA; a smart-contract account (ERC-1271) may use another scheme the contract defines"
        }
      ]
    },
    {
      api: "signAuthorization",
      operation: "sign",
      algorithm: [
        {
          protocol: {
            family: "ECDSA",
            algorithm: "ECDSA secp256k1",
            parameters: "secp256k1",
            key_bits: 256,
            function: "signature"
          },
          why: "an Ethereum account (EOA) signs with secp256k1 ECDSA; a smart-contract account (ERC-1271) may use another scheme the contract defines"
        }
      ]
    },
    {
      api: "verifyMessage",
      operation: "verify",
      algorithm: [
        {
          protocol: {
            family: "ECDSA",
            algorithm: "ECDSA secp256k1",
            parameters: "secp256k1",
            key_bits: 256,
            function: "signature"
          },
          why: "an Ethereum account (EOA) signs with secp256k1 ECDSA; a smart-contract account (ERC-1271) may use another scheme the contract defines"
        }
      ],
      note: "returns a boolean; may call an ERC-1271 / ERC-6492 contract"
    },
    {
      api: "verifyTypedData",
      operation: "verify",
      algorithm: [
        {
          protocol: {
            family: "ECDSA",
            algorithm: "ECDSA secp256k1",
            parameters: "secp256k1",
            key_bits: 256,
            function: "signature"
          },
          why: "an Ethereum account (EOA) signs with secp256k1 ECDSA; a smart-contract account (ERC-1271) may use another scheme the contract defines"
        }
      ],
      note: "returns a boolean; may call an ERC-1271 / ERC-6492 contract"
    },
    {
      api: "verifyHash",
      operation: "verify",
      algorithm: [
        {
          protocol: {
            family: "ECDSA",
            algorithm: "ECDSA secp256k1",
            parameters: "secp256k1",
            key_bits: 256,
            function: "signature"
          },
          why: "an Ethereum account (EOA) signs with secp256k1 ECDSA; a smart-contract account (ERC-1271) may use another scheme the contract defines"
        }
      ],
      note: "returns a boolean; may call an ERC-1271 / ERC-6492 contract"
    },
    {
      api: "verifySiweMessage",
      operation: "verify",
      algorithm: [
        {
          protocol: {
            family: "ECDSA",
            algorithm: "ECDSA secp256k1",
            parameters: "secp256k1",
            key_bits: 256,
            function: "signature"
          },
          why: "an Ethereum account (EOA) signs with secp256k1 ECDSA; a smart-contract account (ERC-1271) may use another scheme the contract defines"
        }
      ],
      note: "returns a boolean; may call an ERC-1271 / ERC-6492 contract"
    }
  ],
  inert: [
    "*"
  ]
};

const SECURITY: LibrarySecurity = {
  library: {
    name: "viem",
    ecosystem: "npm",
    modules: [
      "viem"
    ],
    modeledFor: "2.x"
  },
  types: {
    "createWalletClient()": [
      "WalletClient"
    ],
    "createPublicClient()": [
      "PublicClient"
    ]
  },
  crypto: [
    {
      api: "verifyMessage",
      operation: "verify",
      algorithm: [
        {
          fixed: {
            family: "ECDSA",
            algorithm: "ECDSA secp256k1",
            parameters: "secp256k1",
            key_bits: 256,
            function: "signature"
          }
        }
      ],
      note: "recovers the signer and compares addresses; returns a boolean"
    },
    {
      api: "verifyTypedData",
      operation: "verify",
      algorithm: [
        {
          fixed: {
            family: "ECDSA",
            algorithm: "ECDSA secp256k1",
            parameters: "secp256k1",
            key_bits: 256,
            function: "signature"
          }
        }
      ],
      note: "recovers the signer and compares addresses; returns a boolean"
    },
    {
      api: "verifyHash",
      operation: "verify",
      algorithm: [
        {
          fixed: {
            family: "ECDSA",
            algorithm: "ECDSA secp256k1",
            parameters: "secp256k1",
            key_bits: 256,
            function: "signature"
          }
        }
      ],
      note: "recovers the signer and compares addresses; returns a boolean"
    },
    {
      api: "verifyAuthorization",
      operation: "verify",
      algorithm: [
        {
          fixed: {
            family: "ECDSA",
            algorithm: "ECDSA secp256k1",
            parameters: "secp256k1",
            key_bits: 256,
            function: "signature"
          }
        }
      ],
      note: "recovers the signer and compares addresses; returns a boolean"
    },
    {
      api: "recoverAddress",
      operation: "verify",
      algorithm: [
        {
          fixed: {
            family: "ECDSA",
            algorithm: "ECDSA secp256k1",
            parameters: "secp256k1",
            key_bits: 256,
            function: "signature"
          }
        }
      ],
      note: "recovers a secp256k1 signer from a signature"
    },
    {
      api: "recoverMessageAddress",
      operation: "verify",
      algorithm: [
        {
          fixed: {
            family: "ECDSA",
            algorithm: "ECDSA secp256k1",
            parameters: "secp256k1",
            key_bits: 256,
            function: "signature"
          }
        }
      ],
      note: "recovers a secp256k1 signer from a signature"
    },
    {
      api: "recoverTypedDataAddress",
      operation: "verify",
      algorithm: [
        {
          fixed: {
            family: "ECDSA",
            algorithm: "ECDSA secp256k1",
            parameters: "secp256k1",
            key_bits: 256,
            function: "signature"
          }
        }
      ],
      note: "recovers a secp256k1 signer from a signature"
    },
    {
      api: "recoverPublicKey",
      operation: "verify",
      algorithm: [
        {
          fixed: {
            family: "ECDSA",
            algorithm: "ECDSA secp256k1",
            parameters: "secp256k1",
            key_bits: 256,
            function: "signature"
          }
        }
      ],
      note: "recovers a secp256k1 signer from a signature"
    },
    {
      api: "recoverTransactionAddress",
      operation: "verify",
      algorithm: [
        {
          fixed: {
            family: "ECDSA",
            algorithm: "ECDSA secp256k1",
            parameters: "secp256k1",
            key_bits: 256,
            function: "signature"
          }
        }
      ],
      note: "recovers a secp256k1 signer from a signature"
    },
    {
      api: "recoverAuthorizationAddress",
      operation: "verify",
      algorithm: [
        {
          fixed: {
            family: "ECDSA",
            algorithm: "ECDSA secp256k1",
            parameters: "secp256k1",
            key_bits: 256,
            function: "signature"
          }
        }
      ],
      note: "recovers a secp256k1 signer from a signature"
    },
    {
      api: "publicKeyToAddress",
      operation: "other",
      algorithm: [
        {
          fixed: {
            family: "ECDSA",
            algorithm: "ECDSA secp256k1",
            parameters: "secp256k1",
            key_bits: 256,
            function: "other"
          }
        }
      ]
    },
    {
      api: "createWalletClient().signMessage",
      operation: "sign",
      algorithm: [
        {
          protocol: {
            family: "ECDSA",
            algorithm: "ECDSA secp256k1",
            parameters: "secp256k1",
            key_bits: 256,
            function: "signature"
          },
          why: "an Ethereum account (EOA) signs with secp256k1 ECDSA; a smart-contract account (ERC-1271) may use another scheme the contract defines"
        }
      ]
    },
    {
      api: "createWalletClient().signTransaction",
      operation: "sign",
      algorithm: [
        {
          protocol: {
            family: "ECDSA",
            algorithm: "ECDSA secp256k1",
            parameters: "secp256k1",
            key_bits: 256,
            function: "signature"
          },
          why: "an Ethereum account (EOA) signs with secp256k1 ECDSA; a smart-contract account (ERC-1271) may use another scheme the contract defines"
        }
      ]
    },
    {
      api: "createWalletClient().signTypedData",
      operation: "sign",
      algorithm: [
        {
          protocol: {
            family: "ECDSA",
            algorithm: "ECDSA secp256k1",
            parameters: "secp256k1",
            key_bits: 256,
            function: "signature"
          },
          why: "an Ethereum account (EOA) signs with secp256k1 ECDSA; a smart-contract account (ERC-1271) may use another scheme the contract defines"
        }
      ]
    },
    {
      api: "createWalletClient().signAuthorization",
      operation: "sign",
      algorithm: [
        {
          protocol: {
            family: "ECDSA",
            algorithm: "ECDSA secp256k1",
            parameters: "secp256k1",
            key_bits: 256,
            function: "signature"
          },
          why: "an Ethereum account (EOA) signs with secp256k1 ECDSA; a smart-contract account (ERC-1271) may use another scheme the contract defines"
        }
      ]
    },
    {
      api: "createPublicClient().verifyMessage",
      operation: "verify",
      algorithm: [
        {
          protocol: {
            family: "ECDSA",
            algorithm: "ECDSA secp256k1",
            parameters: "secp256k1",
            key_bits: 256,
            function: "signature"
          },
          why: "an Ethereum account (EOA) signs with secp256k1 ECDSA; a smart-contract account (ERC-1271) may use another scheme the contract defines"
        }
      ],
      note: "returns a boolean; may call an ERC-1271 / ERC-6492 contract"
    },
    {
      api: "createPublicClient().verifyTypedData",
      operation: "verify",
      algorithm: [
        {
          protocol: {
            family: "ECDSA",
            algorithm: "ECDSA secp256k1",
            parameters: "secp256k1",
            key_bits: 256,
            function: "signature"
          },
          why: "an Ethereum account (EOA) signs with secp256k1 ECDSA; a smart-contract account (ERC-1271) may use another scheme the contract defines"
        }
      ],
      note: "returns a boolean; may call an ERC-1271 / ERC-6492 contract"
    },
    {
      api: "createPublicClient().verifyHash",
      operation: "verify",
      algorithm: [
        {
          protocol: {
            family: "ECDSA",
            algorithm: "ECDSA secp256k1",
            parameters: "secp256k1",
            key_bits: 256,
            function: "signature"
          },
          why: "an Ethereum account (EOA) signs with secp256k1 ECDSA; a smart-contract account (ERC-1271) may use another scheme the contract defines"
        }
      ],
      note: "returns a boolean; may call an ERC-1271 / ERC-6492 contract"
    },
    {
      api: "createPublicClient().verifySiweMessage",
      operation: "verify",
      algorithm: [
        {
          protocol: {
            family: "ECDSA",
            algorithm: "ECDSA secp256k1",
            parameters: "secp256k1",
            key_bits: 256,
            function: "signature"
          },
          why: "an Ethereum account (EOA) signs with secp256k1 ECDSA; a smart-contract account (ERC-1271) may use another scheme the contract defines"
        }
      ],
      note: "returns a boolean; may call an ERC-1271 / ERC-6492 contract"
    },
    {
      api: "keccak256",
      operation: "other",
      scope: "symmetric",
      note: "hash"
    },
    {
      api: "sha256",
      operation: "other",
      scope: "symmetric",
      note: "hash"
    },
    {
      api: "hashMessage",
      operation: "other",
      scope: "symmetric",
      note: "hash"
    },
    {
      api: "hashTypedData",
      operation: "other",
      scope: "symmetric",
      note: "hash"
    },
    {
      api: "ripemd160",
      operation: "other",
      scope: "symmetric",
      note: "hash"
    }
  ],
  inert: [
    "createWalletClient",
    "createPublicClient",
    "createClient",
    "http",
    "webSocket",
    "custom",
    "parseSignature",
    "serializeSignature",
    "parseErc6492Signature",
    "serializeErc6492Signature",
    "createSiweMessage",
    "parseSiweMessage",
    "validateSiweMessage",
    "generateSiweNonce"
  ]
};

/**
 * viem. `privateKeyToAccount(key)`, `generatePrivateKey()`, `mnemonicToAccount(phrase)` and the signing utilities of
 * `viem/accounts` are secp256k1 ECDSA, fixed by the library (it signs with @noble/curves `secp256k1`).
 * `verifyMessage`, `recoverAddress` and relatives recover a secp256k1 signer. The wallet actions of `viem/actions`
 * and a wallet client sign through the connected account (secp256k1 for an Ethereum account).
 */
export function viem() {
  return {
    /** The library's security facts. */
    security: (): LibrarySecurity[] => [ACCOUNTS, ACTIONS, SECURITY],
  };
}

export default viem;
