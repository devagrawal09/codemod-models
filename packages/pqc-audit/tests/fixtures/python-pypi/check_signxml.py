from signxml import SignatureMethod, XMLSigner

XMLSigner(signature_algorithm=SignatureMethod.RSA_SHA256).sign(data, key=key)


class Local:
    def sign(self, *args):
        return args


def use_local(obj: Local):
    obj.sign(b"not crypto")
