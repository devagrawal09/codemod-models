from cryptography.hazmat.primitives.asymmetric import ec
from nacl.signing import SigningKey


def make_ec():
    return ec.generate_private_key(ec.SECP384R1())


def make_signer():
    return SigningKey.generate()


def new_signer():
    return make_signer()


class LocalKey:
    def sign(self, message):
        return message


def make_local():
    return LocalKey()
