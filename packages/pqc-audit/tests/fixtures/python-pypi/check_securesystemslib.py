from securesystemslib.signer import CryptoSigner

CryptoSigner.generate_ed25519()


class Local:
    def generate_ed25519(self, *args):
        return args


def use_local(obj: Local):
    obj.generate_ed25519(b"not crypto")
