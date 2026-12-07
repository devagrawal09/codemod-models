from nacl.signing import SigningKey

def sign_with_key(key: SigningKey, message):

    key.sign(message)


class Local:
    def sign(self, *args):
        return args


def use_local(obj: Local):
    obj.sign(b"not crypto")
