from rest_framework_simplejwt.backends import TokenBackend as backend_type

signed = backend_type(algorithm="RS256", signing_key=private_pem).encode(claims)


class TokenBackend:
    def encode(self, payload):
        return payload


TokenBackend().encode(claims)
