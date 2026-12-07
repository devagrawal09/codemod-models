import oqs

oqs.Signature('ML-DSA-65').generate_keypair()


class Local:
    def generate_keypair(self, *args):
        return args


def use_local(obj: Local):
    obj.generate_keypair(b"not crypto")
