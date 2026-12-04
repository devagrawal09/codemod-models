import type { LibrarySecurity } from "@codemod-models/security-facts-1";

const SECURITY: LibrarySecurity = {
  library: {
    name: "crypto-js",
    ecosystem: "npm",
    modules: [
      "crypto-js"
    ],
    modeledFor: "4.x"
  },
  crypto: [
    {
      api: "MD5",
      operation: "other",
      scope: "symmetric",
      note: "hash"
    },
    {
      api: "HmacMD5",
      operation: "other",
      scope: "symmetric",
      note: "HMAC"
    },
    {
      api: "algo.MD5.create",
      operation: "other",
      scope: "symmetric",
      note: "hash"
    },
    {
      api: "SHA1",
      operation: "other",
      scope: "symmetric",
      note: "hash"
    },
    {
      api: "HmacSHA1",
      operation: "other",
      scope: "symmetric",
      note: "HMAC"
    },
    {
      api: "algo.SHA1.create",
      operation: "other",
      scope: "symmetric",
      note: "hash"
    },
    {
      api: "SHA256",
      operation: "other",
      scope: "symmetric",
      note: "hash"
    },
    {
      api: "HmacSHA256",
      operation: "other",
      scope: "symmetric",
      note: "HMAC"
    },
    {
      api: "algo.SHA256.create",
      operation: "other",
      scope: "symmetric",
      note: "hash"
    },
    {
      api: "SHA224",
      operation: "other",
      scope: "symmetric",
      note: "hash"
    },
    {
      api: "HmacSHA224",
      operation: "other",
      scope: "symmetric",
      note: "HMAC"
    },
    {
      api: "algo.SHA224.create",
      operation: "other",
      scope: "symmetric",
      note: "hash"
    },
    {
      api: "SHA512",
      operation: "other",
      scope: "symmetric",
      note: "hash"
    },
    {
      api: "HmacSHA512",
      operation: "other",
      scope: "symmetric",
      note: "HMAC"
    },
    {
      api: "algo.SHA512.create",
      operation: "other",
      scope: "symmetric",
      note: "hash"
    },
    {
      api: "SHA384",
      operation: "other",
      scope: "symmetric",
      note: "hash"
    },
    {
      api: "HmacSHA384",
      operation: "other",
      scope: "symmetric",
      note: "HMAC"
    },
    {
      api: "algo.SHA384.create",
      operation: "other",
      scope: "symmetric",
      note: "hash"
    },
    {
      api: "SHA3",
      operation: "other",
      scope: "symmetric",
      note: "hash"
    },
    {
      api: "HmacSHA3",
      operation: "other",
      scope: "symmetric",
      note: "HMAC"
    },
    {
      api: "algo.SHA3.create",
      operation: "other",
      scope: "symmetric",
      note: "hash"
    },
    {
      api: "RIPEMD160",
      operation: "other",
      scope: "symmetric",
      note: "hash"
    },
    {
      api: "HmacRIPEMD160",
      operation: "other",
      scope: "symmetric",
      note: "HMAC"
    },
    {
      api: "algo.RIPEMD160.create",
      operation: "other",
      scope: "symmetric",
      note: "hash"
    },
    {
      api: "PBKDF2",
      operation: "other",
      scope: "symmetric",
      note: "password-based key derivation"
    },
    {
      api: "EvpKDF",
      operation: "other",
      scope: "symmetric",
      note: "OpenSSL EVP key derivation"
    },
    {
      api: "lib.WordArray.random",
      operation: "other",
      scope: "symmetric",
      note: "random bytes"
    },
    {
      api: "AES.encrypt",
      operation: "other",
      scope: "symmetric",
      note: "symmetric cipher"
    },
    {
      api: "AES.decrypt",
      operation: "other",
      scope: "symmetric",
      note: "symmetric cipher"
    },
    {
      api: "DES.encrypt",
      operation: "other",
      scope: "symmetric",
      note: "symmetric cipher"
    },
    {
      api: "DES.decrypt",
      operation: "other",
      scope: "symmetric",
      note: "symmetric cipher"
    },
    {
      api: "TripleDES.encrypt",
      operation: "other",
      scope: "symmetric",
      note: "symmetric cipher"
    },
    {
      api: "TripleDES.decrypt",
      operation: "other",
      scope: "symmetric",
      note: "symmetric cipher"
    },
    {
      api: "RC4.encrypt",
      operation: "other",
      scope: "symmetric",
      note: "symmetric cipher"
    },
    {
      api: "RC4.decrypt",
      operation: "other",
      scope: "symmetric",
      note: "symmetric cipher"
    },
    {
      api: "RC4Drop.encrypt",
      operation: "other",
      scope: "symmetric",
      note: "symmetric cipher"
    },
    {
      api: "RC4Drop.decrypt",
      operation: "other",
      scope: "symmetric",
      note: "symmetric cipher"
    },
    {
      api: "Rabbit.encrypt",
      operation: "other",
      scope: "symmetric",
      note: "symmetric cipher"
    },
    {
      api: "Rabbit.decrypt",
      operation: "other",
      scope: "symmetric",
      note: "symmetric cipher"
    },
    {
      api: "RabbitLegacy.encrypt",
      operation: "other",
      scope: "symmetric",
      note: "symmetric cipher"
    },
    {
      api: "RabbitLegacy.decrypt",
      operation: "other",
      scope: "symmetric",
      note: "symmetric cipher"
    },
    {
      api: "Blowfish.encrypt",
      operation: "other",
      scope: "symmetric",
      note: "symmetric cipher"
    },
    {
      api: "Blowfish.decrypt",
      operation: "other",
      scope: "symmetric",
      note: "symmetric cipher"
    },
    {
      api: "default",
      operation: "other",
      scope: "symmetric",
      note: "a per-algorithm module's hash or HMAC (`crypto-js/sha256`)"
    },
    {
      api: "encrypt",
      operation: "other",
      scope: "symmetric",
      note: "a per-algorithm module's cipher (`crypto-js/aes`)"
    },
    {
      api: "decrypt",
      operation: "other",
      scope: "symmetric",
      note: "a per-algorithm module's cipher (`crypto-js/aes`)"
    }
  ],
  inert: [
    "enc.*",
    "enc.*.parse",
    "enc.*.stringify",
    "mode.*",
    "pad.*",
    "format.*",
    "lib.WordArray.create",
    "parse",
    "stringify"
  ]
};

/**
 * crypto-js. Hashes (`SHA256`, `MD5`, ...), HMAC (`HmacSHA256`, ...), key derivation (`PBKDF2`, `EvpKDF`) and
 * symmetric ciphers (`AES`, `TripleDES`, `RC4`, `Rabbit`, ...). It has no public-key operation: every API is
 * listed with `scope: "symmetric"`, so a call to it is known and never a public-key record.
 */
export function cryptoJs() {
  return {
    /** The library's security facts. */
    security: (): LibrarySecurity[] => [SECURITY],
  };
}

export default cryptoJs;
