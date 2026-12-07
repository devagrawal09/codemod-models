from Cryptodome.PublicKey import RSA

RSA.generate(3072)


class Local:
    def generate(self, *args):
        return args


def use_local(obj: Local):
    obj.generate(b"not crypto")
