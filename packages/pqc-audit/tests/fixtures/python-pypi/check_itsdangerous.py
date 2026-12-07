from itsdangerous import Signer

Signer(secret).sign(value)


class Local:
    def sign(self, *args):
        return args


def use_local(obj: Local):
    obj.sign(b"not crypto")
