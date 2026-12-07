import jwt as token

token.encode(claims, key, algorithm='RS256')


class Local:
    def encode(self, *args):
        return args


def use_local(obj: Local):
    obj.encode(b"not crypto")
