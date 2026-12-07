from coincurve import PrivateKey

PrivateKey().sign(message)


class Local:
    def sign(self, *args):
        return args


def use_local(obj: Local):
    obj.sign(b"not crypto")
