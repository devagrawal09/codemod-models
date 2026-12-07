from cryptography.hazmat.primitives.asymmetric.ed25519 import Ed25519PrivateKey as SigningKey

SigningKey.generate().sign(message)


class Local:
    def sign(self, *args):
        return args


def use_local(obj: Local):
    obj.sign(b"not crypto")
