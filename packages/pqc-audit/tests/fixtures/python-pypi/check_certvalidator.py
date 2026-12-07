from certvalidator import CertificateValidator

CertificateValidator(cert).validate_tls(hostname)


class Local:
    def validate_tls(self, *args):
        return args


def use_local(obj: Local):
    obj.validate_tls(b"not crypto")
