<script setup lang="ts">
import { SignJWT as Builder, importJWK as load } from "jose";
import * as jose from "jose";

export async function fixture(payload: object, key: CryptoKey, secretJwk: JsonWebKey, options: JsonWebKey, alg: string) {
  await new Builder(payload).setProtectedHeader({ alg: "HS256" }).sign(key); // omit-hs
  await (new Builder(payload)).setProtectedHeader({ alg: "RS256" }).setIssuedAt().sign(key); // rsa-builder
  await new jose.CompactSign(new Uint8Array()).setProtectedHeader({ alg: "ES256" }).sign(key); // ec-builder
  await new Builder(payload).setProtectedHeader({ alg }).sign(key); // unknown-builder
  consume(new Builder(payload)).setProtectedHeader({ alg: "HS256" }); // unknown-other-receiver
  await new Builder(payload).setProtectedHeader({ alg: "HS256", ...options }).sign(key); // unknown-header-spread
  await new jose.GeneralSign(new Uint8Array()).addSignature(key).setProtectedHeader({ alg: "HS256" }).done().sign(); // omit-hs-general
  await new jose.GeneralSign(new Uint8Array()).addSignature(key).setProtectedHeader({ alg: "HS256" }).done().addSignature(key).setProtectedHeader({ alg: "RS256" }).done().sign(); // unknown-multiple
  await load({ kty: "oct", k: "YQ" }); // omit-oct-inline
  const literal = { kty: "oct", k: "YQ" };
  await load(literal); // omit-oct-local
  const publicKey = { kty: "RSA", n: "YQ", e: "AQAB" };
  await jose.importJWK(publicKey); // rsa-jwk
  await load({ kty: "EC", alg: "ES256" }); // ec-jwk
  await load(secretJwk, "RS256"); // rsa-name-irrelevant
  await load(secretJwk, "HS256"); // unknown-opaque-hs
  await load(secretJwk); // unknown-name-irrelevant
  await load({ kty: "oct", ...options }); // unknown-jwk-spread
  await load({ alg: "HS256" }, alg); // unknown-jwk-override
  await load({ kty: "RSA", alg: "HS256" }); // rsa-jwk-conflict
  const escaped = { kty: "oct" };
  consume(escaped);
  await load(escaped); // unknown-local-escape
}
</script>
