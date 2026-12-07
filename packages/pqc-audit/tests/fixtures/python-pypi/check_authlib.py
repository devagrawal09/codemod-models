from authlib.jose import jwt

jwt.encode({'alg': 'RS256'}, claims, key)


class Local:
    def encode(self, *args):
        return args


def use_local(obj: Local):
    obj.encode(b"not crypto")
