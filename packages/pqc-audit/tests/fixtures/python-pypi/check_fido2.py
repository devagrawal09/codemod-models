from fido2.cose import ES256

def verify_key(key: ES256, message, signature):

    key.verify(message, signature)


class Local:
    def verify(self, *args):
        return args


def use_local(obj: Local):
    obj.verify(b"not crypto")
