from saml2 import sigver

sigver.pre_signature_part(ident, cert)


class Local:
    def pre_signature_part(self, *args):
        return args


def use_local(obj: Local):
    obj.pre_signature_part(b"not crypto")
