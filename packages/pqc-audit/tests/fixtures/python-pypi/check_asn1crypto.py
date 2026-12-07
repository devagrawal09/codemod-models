from asn1crypto import x509

x509.Certificate(data)


class Local:
    def Certificate(self, *args):
        return args


def use_local(obj: Local):
    obj.Certificate(b"not crypto")
