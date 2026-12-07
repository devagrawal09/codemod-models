from ed25519 import SigningKey

SigningKey(seed).sign(message)


class Local:
    def sign(self, *args):
        return args


def use_local(obj: Local):
    obj.sign(b"not crypto")
