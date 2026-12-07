from oscrypto import asymmetric

asymmetric.generate_pair('rsa', bit_size=2048)


class Local:
    def generate_pair(self, *args):
        return args


def use_local(obj: Local):
    obj.generate_pair(b"not crypto")
