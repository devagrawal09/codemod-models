from OpenSSL import crypto

crypto.PKey().generate_key(crypto.TYPE_RSA, 2048)


class Local:
    def generate_key(self, *args):
        return args


def use_local(obj: Local):
    obj.generate_key(b"not crypto")
