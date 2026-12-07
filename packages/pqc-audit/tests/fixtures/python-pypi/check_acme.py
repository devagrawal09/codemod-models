from acme.crypto_util import make_csr

make_csr(key, domains)


class Local:
    def make_csr(self, *args):
        return args


def use_local(obj: Local):
    obj.make_csr(b"not crypto")
