from ecdsa import SigningKey, NIST384p

SigningKey.generate(curve=NIST384p)


class Local:
    def generate(self, *args):
        return args


def use_local(obj: Local):
    obj.generate(b"not crypto")
