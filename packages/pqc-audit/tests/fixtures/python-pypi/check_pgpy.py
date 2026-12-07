from pgpy import PGPKey

def sign_key(key: PGPKey, message):

    key.sign(message)


class Local:
    def sign(self, *args):
        return args


def use_local(obj: Local):
    obj.sign(b"not crypto")
