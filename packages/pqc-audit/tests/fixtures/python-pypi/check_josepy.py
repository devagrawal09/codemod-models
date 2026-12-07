from josepy import jws, jwa

jws.JWS.sign(payload, key, jwa.RS256)


class Local:
    def sign(self, *args):
        return args


def use_local(obj: Local):
    obj.sign(b"not crypto")
