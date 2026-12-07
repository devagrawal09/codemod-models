import type { Arg, Asset, CryptoOp, LibrarySecurity } from "@codemod-models/security-facts-1";

const p = (arg: number, option: string): Arg => ({ arg, option });
const SECP: Asset = { family: "ECDSA", algorithm: "ECDSA secp256k1", parameters: "secp256k1", key_bits: 256, function: "signature" };

const sign = (api: string, payload: string): CryptoOp => ({
  api,
  operation: "sign",
  function: "signature",
  algorithm: [{ fixed: SECP }],
  payload: p(0, payload),
  note: "ECDSA secp256k1. There is no other curve (account.py)",
});

const SECURITY: LibrarySecurity = {
  library: { name: "eth-account", ecosystem: "pypi", modules: ["eth_account"], modeledFor: "0.14.x" },
  types: { "Account()": ["Account"], "account.Account()": ["Account"] },
  crypto: [
    ...["Account.create", "account.Account.create"].map((api): CryptoOp => ({
      api,
      operation: "keygen",
      function: "signature",
      algorithm: [{ fixed: SECP }],
      note: "32 bytes from keccak(os.urandom(32)); secp256k1 only (account.py:160-161). No size argument",
    })),
    ...["Account.from_key", "account.Account.from_key"].map((api): CryptoOp => ({
      api,
      operation: "key-import",
      function: "signature",
      algorithm: [{ fixed: SECP }],
      note: "a secp256k1 private key",
    })),
    sign("Account.sign_message", "signable_message"),
    sign("account.Account.sign_message", "signable_message"),
    sign("Account.sign_transaction", "transaction_dict"),
    sign("account.Account.sign_transaction", "transaction_dict"),
    sign("Account.sign_typed_data", "full_message"),
    sign("account.Account.sign_typed_data", "full_message"),
  ],
  inert: ["account", "messages", "signers", "hdaccount"],
};

/**
 * eth-account 0.14 (`import eth_account`, usually `from eth_account import Account`).
 * `Account.create()` and every sign method are **secp256k1**. There is no other curve and no
 * post-quantum algorithm.
 */
export function ethAccount() {
  return {
    /** The library's security facts. */
    security: (): LibrarySecurity[] => [SECURITY],
  };
}

export default ethAccount;
