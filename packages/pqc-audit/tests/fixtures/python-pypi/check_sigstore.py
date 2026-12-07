from sigstore.sign import Signer

def sign_artifact(signer: Signer, artifact):

    signer.sign_artifact(artifact)


class Local:
    def sign_artifact(self, *args):
        return args


def use_local(obj: Local):
    obj.sign_artifact(b"not crypto")
