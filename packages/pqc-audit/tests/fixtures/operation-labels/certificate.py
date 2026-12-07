from cryptography import x509 as certificates

def extract(data):
    cert = certificates.load_pem_x509_certificate(data)
    return cert.public_key()

class LocalCertificate:
    def public_key(self):
        return "not a key"

def unrelated():
    return LocalCertificate().public_key()
