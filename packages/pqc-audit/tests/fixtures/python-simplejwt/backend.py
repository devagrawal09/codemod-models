from rest_framework_simplejwt.backends import TokenBackend as Backend
import rest_framework_simplejwt.backends as backends

rsa = Backend("RS256", signing_key=rsa_private_pem, verifying_key=rsa_public_pem)
rsa.encode(claims)
rsa.decode(token)
ec = backends.TokenBackend(algorithm="ES384", verifying_key=ec_public_pem)
ec.get_verifying_key(token)
ec.decode(token)
pss = Backend("PS256", jwk_url="https://issuer.example/keys")
pss.get_verifying_key(token)
Backend("EdDSA", signing_key=ed_private_pem).encode(claims)

hmac = Backend("HS256", signing_key=secret)
hmac.encode(claims)
hmac.decode(token)
Backend("HS384", signing_key=secret).encode(claims)
Backend("HS512", signing_key=secret).get_verifying_key(token)


class TokenBackend:
    def __init__(self, algorithm, signing_key=None):
        pass

    def encode(self, payload):
        return payload

    def decode(self, token):
        return token

    def get_verifying_key(self, token):
        return None


ours = TokenBackend("RS256", signing_key=rsa_private_pem)
ours.encode(claims)
ours.decode(token)
ours.get_verifying_key(token)


def decode_with_local_backend(backend: TokenBackend, token):
    return backend.decode(token)
