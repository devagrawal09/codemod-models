from google.auth.crypt import RSASigner as Signer

Signer.from_string(key).sign(message)


class Local:
    def sign(self, *args):
        return args


def use_local(obj: Local):
    obj.sign(b"not crypto")
