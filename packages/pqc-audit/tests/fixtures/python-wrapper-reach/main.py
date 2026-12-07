from cryptography.hazmat.primitives.asymmetric.ed25519 import Ed25519PrivateKey
from signing import sign_payload


def run():
    return issue()


def issue():
    key = Ed25519PrivateKey.generate()
    return sign_payload(key, b"entry")


class Notebook:
    def sign(self, payload):
        return payload


def lookalike():
    return Notebook().sign(b"local")


def another_lookalike():
    return sign_payload(Notebook(), b"local")
