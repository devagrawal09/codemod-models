from cryptography.hazmat.primitives.asymmetric.ed25519 import Ed25519PrivateKey


def seal(key: Ed25519PrivateKey, data: bytes) -> bytes:
    return key.sign(data)
