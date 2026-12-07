import cryptography.hazmat.primitives.asymmetric.rsa as rsa

def make():
    return rsa.generate_private_key(public_exponent=65537, key_size=2048)
