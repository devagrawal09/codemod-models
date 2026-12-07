from cryptography.hazmat.primitives.asymmetric.ed25519 import Ed25519PrivateKey


def sign_release(data: bytes) -> bytes:
    key = Ed25519PrivateKey.generate()
    return key.sign(data)
