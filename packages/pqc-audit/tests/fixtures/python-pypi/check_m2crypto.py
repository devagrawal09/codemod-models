from M2Crypto import RSA

RSA.gen_key(2048, 65537)


class Local:
    def gen_key(self, *args):
        return args


def use_local(obj: Local):
    obj.gen_key(b"not crypto")
