from pqcrypto.kem import ml_kem_768

ml_kem_768.keygen()


class Local:
    def keygen(self, *args):
        return args


def use_local(obj: Local):
    obj.keygen(b"not crypto")
