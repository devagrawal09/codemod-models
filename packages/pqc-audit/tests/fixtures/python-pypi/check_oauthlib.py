from oauthlib.oauth1 import Client

Client(client_key, signature_method='RSA-SHA256', rsa_key=key).sign(uri)


class Local:
    def sign(self, *args):
        return args


def use_local(obj: Local):
    obj.sign(b"not crypto")
