from cryptography import x509 as certs
from cryptography.x509 import CertificateSigningRequestBuilder as CSR
from cryptography.hazmat.primitives.asymmetric import rsa


def certificate(name, issuer, public, extension, signer, digest):
    return (
        certs.CertificateBuilder()
        .subject_name(name)
        .issuer_name(issuer)
        .public_key(public)
        .add_extension(extension, False)
        .sign(signer, digest)
    )


def request(name, extension, signer, digest):
    builder = CSR()
    builder = builder.subject_name(name)
    builder = builder.add_extension(extension, False)
    return builder.sign(signer, digest)


def rsa_signature(values, data, padding, digest):
    key = rsa.RSAPrivateNumbers(**values).private_key()
    header = {"alg": "RS256"}
    return key.sign(data, padding, digest)


class CertificateBuilder:
    def subject_name(self, name):
        return self

    def issuer_name(self, name):
        return self

    def sign(self, *args):
        pass


class RSAPrivateNumbers:
    def private_key(self):
        return self

    def sign(self, *args):
        pass


def lookalikes(name, signer, digest, data, padding):
    CertificateBuilder().subject_name(name).issuer_name(name).sign(signer, digest)
    key = RSAPrivateNumbers().private_key()
    key.sign(data, padding, digest)


def rebound(name, signer, digest):
    builder = certs.CertificateBuilder().subject_name(name)
    builder = CertificateBuilder()
    builder.sign(signer, digest)


def shadowed(certs, name, signer, digest):
    certs.CertificateBuilder().subject_name(name).sign(signer, digest)


def unknown_result(name, signer, digest):
    certs.CertificateBuilder().customize(name).sign(signer, digest)


def conditional_rebind(name, signer, digest, override):
    builder = CSR().subject_name(name)
    if override:
        builder = CertificateBuilder()
    builder.sign(signer, digest)
