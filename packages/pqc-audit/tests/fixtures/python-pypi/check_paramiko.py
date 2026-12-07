from paramiko import ECDSAKey

ECDSAKey.generate(bits=384)


class Local:
    def generate(self, *args):
        return args


def use_local(obj: Local):
    obj.generate(b"not crypto")
