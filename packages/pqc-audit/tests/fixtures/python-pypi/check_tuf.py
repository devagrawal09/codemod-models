from tuf.api.metadata import Metadata

def sign_metadata(metadata: Metadata, signer):

    metadata.sign(signer)


class Local:
    def sign(self, *args):
        return args


def use_local(obj: Local):
    obj.sign(b"not crypto")
